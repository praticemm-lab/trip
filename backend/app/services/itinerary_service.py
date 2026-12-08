import json
import logging
from typing import List, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config.settings import get_settings
from app.models.models import ItineraryItem, Notification, Place, Trip
from app.schemas.schemas import ItineraryItemIn
from app.services.location_service import calculate_route_osrm, haversine_km

logger = logging.getLogger(__name__)
settings = get_settings()

TIME_SLOTS = [
    "09:00 AM",
    "11:15 AM",
    "01:30 PM",
    "03:45 PM",
    "06:00 PM",
    "08:00 PM",
]
MAX_COMFORTABLE_DAY_MINUTES = 570  # 9.5 hours (visiting + transit)
MAX_COMFORTABLE_DAY_STOPS = 5


def _default_duration_for_category(category: str) -> int:
    return {
        "Food": 60,
        "Market": 90,
        "Landmark": 105,
        "Museum": 120,
        "Nature": 120,
    }.get(category, 90)


def _nearest_neighbor_order(items: list[dict]) -> list[dict]:
    """Order a day's stops via greedy nearest-neighbor to minimize backtracking."""
    if len(items) <= 2:
        return items

    geocoded = [it for it in items if it.get("latitude") is not None and it.get("longitude") is not None]
    ungeocoded = [it for it in items if it.get("latitude") is None or it.get("longitude") is None]
    if len(geocoded) <= 2:
        return geocoded + ungeocoded

    # Start from northernmost-westernmost stop for deterministic sweep
    remaining = sorted(geocoded, key=lambda x: (-float(x["latitude"]), float(x["longitude"])))
    ordered = [remaining.pop(0)]
    while remaining:
        curr = ordered[-1]
        best_idx = min(
            range(len(remaining)),
            key=lambda i: haversine_km(
                float(curr["latitude"]),
                float(curr["longitude"]),
                float(remaining[i]["latitude"]),
                float(remaining[i]["longitude"]),
            ),
        )
        ordered.append(remaining.pop(best_idx))

    return ordered + ungeocoded


def _cluster_into_days(candidates: list[dict], days: int) -> list[list[dict]]:
    """Group stops into `days` contiguous geographic clusters along the widest coordinate axis."""
    days = max(1, days)
    if not candidates:
        return [[] for _ in range(days)]

    lats = [float(c["latitude"]) for c in candidates if c.get("latitude") is not None]
    lons = [float(c["longitude"]) for c in candidates if c.get("longitude") is not None]
    lat_span = (max(lats) - min(lats)) if len(lats) >= 2 else 0.0
    lon_span = (max(lons) - min(lons)) if len(lons) >= 2 else 0.0

    if lat_span >= lon_span:
        sorted_cands = sorted(
            candidates,
            key=lambda c: (float(c["latitude"]) if c.get("latitude") is not None else 20.0, float(c["longitude"]) if c.get("longitude") is not None else 78.0),
        )
    else:
        sorted_cands = sorted(
            candidates,
            key=lambda c: (float(c["longitude"]) if c.get("longitude") is not None else 78.0, float(c["latitude"]) if c.get("latitude") is not None else 20.0),
        )

    buckets: list[list[dict]] = [[] for _ in range(days)]
    total = len(sorted_cands)
    if total <= days:
        for idx, cand in enumerate(sorted_cands):
            buckets[idx].append(cand)
        return buckets

    base_size, remainder = divmod(total, days)
    cursor = 0
    for d in range(days):
        size = base_size + (1 if d < remainder else 0)
        buckets[d] = _nearest_neighbor_order(sorted_cands[cursor : cursor + size])
        cursor += size
    return buckets


def _enrich_and_validate_schedule(items: list[dict], days: int) -> tuple[list[dict], list[str]]:
    """Compute road/estimated leg distances & times per day, assign slots, and detect overflow warnings."""
    by_day: dict[int, list[dict]] = {d: [] for d in range(1, days + 1)}
    for raw in items:
        d = max(1, min(days, int(raw.get("day_number", 1))))
        by_day[d].append(dict(raw))

    final_items: list[dict] = []
    warnings: list[str] = []

    for day_num in range(1, days + 1):
        day_list = by_day.get(day_num, [])
        if not day_list:
            continue

        day_list.sort(key=lambda x: int(x.get("order_index", 0)))

        # Compute route across geocoded stops for this day
        geocoded_indices = [
            idx
            for idx, it in enumerate(day_list)
            if it.get("latitude") is not None and it.get("longitude") is not None
        ]
        route_legs_by_to_idx: dict[int, dict] = {}
        route_mode: Optional[str] = None
        if len(geocoded_indices) >= 2:
            waypoints = [
                {
                    "latitude": float(day_list[i]["latitude"]),
                    "longitude": float(day_list[i]["longitude"]),
                    "name": day_list[i].get("title", ""),
                }
                for i in geocoded_indices
            ]
            route = calculate_route_osrm(waypoints)
            route_mode = route.get("mode")
            for leg in route.get("legs", []):
                to_pos = leg["to_index"]
                if to_pos < len(geocoded_indices):
                    target_item_idx = geocoded_indices[to_pos]
                    route_legs_by_to_idx[target_item_idx] = leg

        day_visit_mins = 0
        day_travel_mins = 0
        for order_idx, it in enumerate(day_list):
            dur = int(it.get("duration_minutes") or _default_duration_for_category(str(it.get("category", "Landmark"))))
            leg = route_legs_by_to_idx.get(order_idx)
            dist_km = float(leg["distance_km"]) if leg else 0.0
            travel_mins = int(leg["duration_minutes"]) if leg else 0
            day_visit_mins += dur
            day_travel_mins += travel_mins

            it["day_number"] = day_num
            it["order_index"] = order_idx
            it["duration_minutes"] = dur
            it["time_slot"] = it.get("time_slot") or TIME_SLOTS[min(order_idx, len(TIME_SLOTS) - 1)]
            it["distance_from_prev_km"] = dist_km
            it["travel_time_minutes"] = travel_mins
            it["route_mode"] = leg["mode"] if leg else (route_mode or "none")
            final_items.append(it)

        total_day_mins = day_visit_mins + day_travel_mins
        if len(day_list) > MAX_COMFORTABLE_DAY_STOPS or total_day_mins > MAX_COMFORTABLE_DAY_MINUTES:
            hrs = round(total_day_mins / 60.0, 1)
            warnings.append(
                f"Day {day_num} has {len(day_list)} stops (~{hrs} hrs including travel). "
                "Consider extending trip duration or removing a stop for a relaxed pace."
            )

    return final_items, warnings


def _generate_with_gemini(trip: Trip, places: List[Place]) -> List[dict] | None:
    if not settings.GEMINI_API_KEY:
        return None
    try:
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel("gemini-flash-latest")
        place_lines = [
            f"- id={p.id}, name={p.name}, category={p.category}, lat={p.latitude}, lon={p.longitude}"
            for p in places
        ]
        prompt = (
            f"Create a structured {trip.days}-day travel itinerary for {trip.destination}, India.\n"
            f"Preferences: {trip.preferences or 'Balanced cultural, culinary, and scenic pacing'}.\n"
            "Group nearby places on the same day to minimize travel backtracking.\n"
            "Use ALL and ONLY the following confirmed places:\n"
            + "\n".join(place_lines)
            + "\nReturn ONLY a JSON array of objects with keys: "
            "place_id (int), day_number (1..days), order_index (0..), title (str), "
            "category (Landmark|Food|Museum|Nature|Market), time_slot (e.g. '09:30 AM'), "
            "duration_minutes (int), notes (short str)."
        )
        response = model.generate_content(prompt, request_options={"timeout": 8})
        raw = response.text.strip()
        if raw.startswith("```"):
            raw = raw.strip("`")
            if raw.startswith("json"):
                raw = raw[4:].strip()
        parsed = json.loads(raw)
        if isinstance(parsed, list) and parsed:
            # Ensure Gemini didn't silently omit any confirmed place
            place_by_id = {p.id: p for p in places}
            included_ids = {entry.get("place_id") for entry in parsed if entry.get("place_id") in place_by_id}
            for missing_id, missing_place in place_by_id.items():
                if missing_id not in included_ids:
                    parsed.append(
                        {
                            "place_id": missing_place.id,
                            "day_number": min(trip.days, max(1, (len(parsed) % trip.days) + 1)),
                            "order_index": len(parsed),
                            "title": missing_place.name,
                            "category": missing_place.category,
                            "time_slot": "04:00 PM",
                            "duration_minutes": _default_duration_for_category(missing_place.category),
                            "latitude": missing_place.latitude,
                            "longitude": missing_place.longitude,
                            "notes": missing_place.notes or f"Scheduled in {trip.destination}",
                        }
                    )
            return parsed
    except Exception as exc:
        logger.warning("Gemini itinerary generation unavailable (%s); using deterministic planner.", exc)
    return None


def _generate_deterministic(trip: Trip, candidates: List[dict]) -> List[dict]:
    """Group places into geographic day clusters and order each day via nearest-neighbor."""
    buckets = _cluster_into_days(candidates, trip.days)
    items: list[dict] = []
    for day_idx, bucket in enumerate(buckets, start=1):
        for order_idx, cand in enumerate(bucket):
            slot = TIME_SLOTS[min(order_idx, len(TIME_SLOTS) - 1)]
            cat = str(cand.get("category") or "Landmark")
            dur = int(cand.get("duration_minutes") or _default_duration_for_category(cat))
            items.append(
                {
                    "place_id": cand.get("place_id"),
                    "day_number": day_idx,
                    "order_index": order_idx,
                    "title": cand["title"],
                    "category": cat,
                    "time_slot": slot,
                    "duration_minutes": dur,
                    "latitude": cand.get("latitude"),
                    "longitude": cand.get("longitude"),
                    "notes": cand.get("notes") or f"Scheduled in {trip.destination} ({cat})",
                }
            )
    return items


def _persist_itinerary(
    db: Session,
    trip: Trip,
    enriched_items: list[dict],
    warnings: list[str],
    notification_title: Optional[str] = None,
    notification_message: Optional[str] = None,
) -> list[ItineraryItem]:
    trip.itinerary_items.clear()
    db.flush()

    for entry in enriched_items:
        db.add(
            ItineraryItem(
                trip_id=trip.id,
                place_id=entry.get("place_id"),
                day_number=entry["day_number"],
                order_index=entry["order_index"],
                title=str(entry["title"]).strip(),
                category=str(entry.get("category") or "Landmark"),
                time_slot=str(entry.get("time_slot") or "09:30 AM"),
                duration_minutes=int(entry.get("duration_minutes", 90)),
                latitude=entry.get("latitude"),
                longitude=entry.get("longitude"),
                distance_from_prev_km=entry.get("distance_from_prev_km"),
                travel_time_minutes=entry.get("travel_time_minutes"),
                route_mode=entry.get("route_mode"),
                notes=entry.get("notes"),
            )
        )

    trip.scheduling_warnings = json.dumps(warnings) if warnings else None
    db.add(trip)

    if notification_title and notification_message:
        db.add(
            Notification(
                user_id=trip.user_id,
                title=notification_title,
                message=notification_message,
                kind="warning" if warnings else "success",
            )
        )

    db.commit()
    return (
        db.query(ItineraryItem)
        .filter(ItineraryItem.trip_id == trip.id)
        .order_by(ItineraryItem.day_number, ItineraryItem.order_index)
        .all()
    )


def generate_itinerary(db: Session, trip: Trip) -> list[ItineraryItem]:
    places = db.query(Place).filter(Place.trip_id == trip.id).all()
    if not places:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one place before generating an itinerary.",
        )

    place_by_id = {p.id: p for p in places}
    raw_generated = _generate_with_gemini(trip, places)
    if not raw_generated:
        candidates = [
            {
                "place_id": p.id,
                "title": p.name,
                "category": p.category,
                "latitude": p.latitude,
                "longitude": p.longitude,
                "notes": p.notes,
            }
            for p in places
        ]
        raw_generated = _generate_deterministic(trip, candidates)
    else:
        for entry in raw_generated:
            pid = entry.get("place_id")
            matched = place_by_id.get(pid) if pid in place_by_id else None
            if matched:
                entry["place_id"] = matched.id
                entry["title"] = entry.get("title") or matched.name
                entry["category"] = entry.get("category") or matched.category
                entry["latitude"] = matched.latitude
                entry["longitude"] = matched.longitude
            else:
                entry["place_id"] = None

    enriched, warnings = _enrich_and_validate_schedule(raw_generated, trip.days)
    msg = f"Day-wise {trip.days}-day itinerary for {trip.destination} is ready to review and edit."
    if warnings:
        msg += f" Note: {warnings[0]}"

    return _persist_itinerary(
        db,
        trip,
        enriched,
        warnings,
        notification_title="Itinerary generated",
        notification_message=msg,
    )


def reorganise_itinerary_for_duration(db: Session, trip: Trip, previous_days: int) -> list[ItineraryItem]:
    """Intelligently re-allocate ALL confirmed places & existing stops when trip duration changes."""
    existing_items = (
        db.query(ItineraryItem)
        .filter(ItineraryItem.trip_id == trip.id)
        .order_by(ItineraryItem.day_number, ItineraryItem.order_index)
        .all()
    )
    places = db.query(Place).filter(Place.trip_id == trip.id).all()

    if not existing_items and not places:
        trip.scheduling_warnings = None
        db.add(trip)
        db.commit()
        return []

    # Build deduplicated candidate list preserving all user-selected places and custom itinerary items
    candidates: list[dict] = []
    seen_place_ids: set[int] = set()
    seen_titles: set[str] = set()

    for item in existing_items:
        if item.place_id:
            seen_place_ids.add(item.place_id)
        seen_titles.add(item.title.strip().lower())
        candidates.append(
            {
                "place_id": item.place_id,
                "title": item.title,
                "category": item.category,
                "duration_minutes": item.duration_minutes,
                "latitude": item.latitude,
                "longitude": item.longitude,
                "notes": item.notes,
            }
        )

    for p in places:
        if p.id in seen_place_ids or p.name.strip().lower() in seen_titles:
            continue
        candidates.append(
            {
                "place_id": p.id,
                "title": p.name,
                "category": p.category,
                "duration_minutes": _default_duration_for_category(p.category),
                "latitude": p.latitude,
                "longitude": p.longitude,
                "notes": p.notes,
            }
        )

    raw_reorg = _generate_deterministic(trip, candidates)
    enriched, warnings = _enrich_and_validate_schedule(raw_reorg, trip.days)

    direction = "reduced" if trip.days < previous_days else "expanded"
    msg = (
        f"Trip duration {direction} from {previous_days} to {trip.days} days. "
        f"All {len(candidates)} stops were reorganised across {trip.days} days."
    )
    if warnings:
        msg += f" {warnings[0]}"

    return _persist_itinerary(
        db,
        trip,
        enriched,
        warnings,
        notification_title="Itinerary reorganised for new duration",
        notification_message=msg,
    )


def save_itinerary(db: Session, trip: Trip, items: list[ItineraryItemIn]) -> list[ItineraryItem]:
    raw_items = [
        {
            "place_id": entry.place_id,
            "day_number": max(1, min(trip.days, entry.day_number)),
            "order_index": entry.order_index if entry.order_index is not None else idx,
            "title": entry.title.strip(),
            "category": entry.category,
            "time_slot": entry.time_slot,
            "duration_minutes": entry.duration_minutes,
            "latitude": entry.latitude,
            "longitude": entry.longitude,
            "notes": entry.notes,
        }
        for idx, entry in enumerate(items)
    ]
    enriched, warnings = _enrich_and_validate_schedule(raw_items, trip.days)
    return _persist_itinerary(db, trip, enriched, warnings)
