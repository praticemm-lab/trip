import json
import logging
from typing import List

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config.settings import get_settings
from app.models.models import ItineraryItem, Notification, Place, Trip
from app.schemas.schemas import ItineraryItemIn

logger = logging.getLogger(__name__)
settings = get_settings()

TIME_SLOTS = ["09:00 AM", "11:30 AM", "01:30 PM", "04:00 PM", "06:30 PM"]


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
            "Use ONLY the following confirmed places:\n"
            + "\n".join(place_lines)
            + "\nReturn ONLY a JSON array of objects with keys: "
            "place_id (int or null), day_number (1..days), order_index (0..), title (str), "
            "category (Landmark|Food|Museum|Nature|Market), time_slot (e.g. '09:30 AM'), "
            "duration_minutes (int), notes (short str)."
        )
        response = model.generate_content(prompt)
        raw = response.text.strip()
        if raw.startswith("```"):
            raw = raw.strip("`")
            if raw.startswith("json"):
                raw = raw[4:].strip()
        parsed = json.loads(raw)
        if isinstance(parsed, list) and parsed:
            return parsed
    except Exception as exc:
        logger.warning("Gemini itinerary generation unavailable (%s); using deterministic planner.", exc)
    return None


def _generate_deterministic(trip: Trip, places: List[Place]) -> List[dict]:
    """Order places by geographic proximity (lat/lon sweep) and distribute evenly across days."""
    sorted_places = sorted(
        places,
        key=lambda p: (
            round(p.latitude or 20.0, 3),
            round(p.longitude or 78.0, 3),
            p.category,
        ),
    )

    days = max(1, trip.days)
    buckets: list[list[Place]] = [[] for _ in range(days)]
    for idx, place in enumerate(sorted_places):
        buckets[idx % days].append(place)

    items: list[dict] = []
    for day_idx, bucket in enumerate(buckets, start=1):
        for order_idx, place in enumerate(bucket):
            slot = TIME_SLOTS[min(order_idx, len(TIME_SLOTS) - 1)]
            duration = 60 if place.category == "Food" else 90 if place.category == "Market" else 120
            items.append(
                {
                    "place_id": place.id,
                    "day_number": day_idx,
                    "order_index": order_idx,
                    "title": place.name,
                    "category": place.category,
                    "time_slot": slot,
                    "duration_minutes": duration,
                    "latitude": place.latitude,
                    "longitude": place.longitude,
                    "notes": place.notes or f"Scheduled in {trip.destination} ({place.category})",
                }
            )
    return items


def generate_itinerary(db: Session, trip: Trip) -> list[ItineraryItem]:
    places = db.query(Place).filter(Place.trip_id == trip.id).all()
    if not places:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one place before generating an itinerary.",
        )

    place_by_id = {p.id: p for p in places}
    generated = _generate_with_gemini(trip, places) or _generate_deterministic(trip, places)

    db.query(ItineraryItem).filter(ItineraryItem.trip_id == trip.id).delete()

    created: list[ItineraryItem] = []
    for entry in generated:
        pid = entry.get("place_id")
        matched_place = place_by_id.get(pid) if pid in place_by_id else None
        item = ItineraryItem(
            trip_id=trip.id,
            place_id=matched_place.id if matched_place else None,
            day_number=max(1, min(trip.days, int(entry.get("day_number", 1)))),
            order_index=max(0, int(entry.get("order_index", 0))),
            title=str(entry.get("title") or (matched_place.name if matched_place else "Visit")).strip(),
            category=str(entry.get("category") or (matched_place.category if matched_place else "Landmark")),
            time_slot=str(entry.get("time_slot") or "09:30 AM"),
            duration_minutes=int(entry.get("duration_minutes", 90)),
            latitude=entry.get("latitude") if entry.get("latitude") is not None else (matched_place.latitude if matched_place else None),
            longitude=entry.get("longitude") if entry.get("longitude") is not None else (matched_place.longitude if matched_place else None),
            notes=entry.get("notes"),
        )
        db.add(item)
        created.append(item)

    db.add(
        Notification(
            user_id=trip.user_id,
            title="Itinerary generated",
            message=f"Day-wise {trip.days}-day itinerary for {trip.destination} is ready to review and edit.",
            kind="success",
        )
    )
    db.commit()

    return (
        db.query(ItineraryItem)
        .filter(ItineraryItem.trip_id == trip.id)
        .order_by(ItineraryItem.day_number, ItineraryItem.order_index)
        .all()
    )


def save_itinerary(db: Session, trip: Trip, items: list[ItineraryItemIn]) -> list[ItineraryItem]:
    db.query(ItineraryItem).filter(ItineraryItem.trip_id == trip.id).delete()

    for idx, entry in enumerate(items):
        db.add(
            ItineraryItem(
                trip_id=trip.id,
                place_id=entry.place_id,
                day_number=entry.day_number,
                order_index=entry.order_index if entry.order_index is not None else idx,
                title=entry.title.strip(),
                category=entry.category,
                time_slot=entry.time_slot,
                duration_minutes=entry.duration_minutes,
                latitude=entry.latitude,
                longitude=entry.longitude,
                notes=entry.notes,
            )
        )
    db.commit()

    return (
        db.query(ItineraryItem)
        .filter(ItineraryItem.trip_id == trip.id)
        .order_by(ItineraryItem.day_number, ItineraryItem.order_index)
        .all()
    )
