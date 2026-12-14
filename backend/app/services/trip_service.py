import math
from datetime import date, datetime
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config.karnataka_fares import (
    estimate_metro_fare_per_person,
    estimate_public_transport_fare_per_person,
)
from app.models.models import Notification, Place, Trip
from app.schemas.schemas import PlaceCreate, TripCreate, TripUpdate
from app.services.itinerary_service import reorganise_itinerary_for_duration
from app.services.location_service import geocode_place_accurate, haversine_km, search_locations_india

LOCAL_TRIP_MAX_KM = 50

ERRAND_INSTITUTION_KEYWORDS = (
    "college", "university", "school", "institute", "office",
    "hospital", "bank", "campus", "tech park", "railway station", "airport",
)
ATTRACTION_KEYWORDS = (
    "temple", "fort", "palace", "museum", "park", "falls", "zoo", "beach", "garden",
)


def classify_destination_category(destination: str, place_type: Optional[str] = None) -> str:
    haystack = f"{destination or ''} {place_type or ''}".lower()
    if any(k in haystack for k in ERRAND_INSTITUTION_KEYWORDS):
        return "errand/institution"
    if any(k in haystack for k in ATTRACTION_KEYWORDS):
        return "attraction"
    return "default"


def _round_to_nearest_10(value: float) -> int:
    return int(round(value / 10.0) * 10)


def _destination_cost_factor(destination: str, state: Optional[str]) -> tuple[float, str]:
    haystack = f"{destination} {state or ''}".lower()
    premium_keywords = (
        "ladakh", "leh", "andaman", "nicobar", "lakshadweep", "goa",
        "mumbai", "delhi", "new delhi", "bengaluru", "bangalore", "sikkim", "gangtok",
    )
    value_keywords = (
        "varanasi", "hampi", "puri", "odisha", "bihar", "jharkhand",
        "chhattisgarh", "tripura", "madhya pradesh", "uttar pradesh",
    )
    if any(k in haystack for k in premium_keywords):
        return 1.25, "Metro / Island / High-Altitude"
    if any(k in haystack for k in value_keywords):
        return 0.9, "Value Heritage / Regional"
    return 1.0, "Standard"


def _preference_cost_factor(preferences: Optional[str]) -> tuple[float, str]:
    text = (preferences or "").lower()
    if any(k in text for k in ("luxury", "boutique", "resort", "5-star", "premium", "private cab")):
        return 1.4, "Premium / Resort"
    if any(k in text for k in ("budget", "backpack", "hostel", "econom", "low cost")):
        return 0.75, "Budget / Hostel"
    return 1.0, "Balanced"


def calculate_pricing_estimate(
    *,
    days: int,
    travellers_count: int = 2,
    destination: str = "",
    destination_state: Optional[str] = None,
    origin_city: Optional[str] = None,
    travel_mode: Optional[str] = "driving",
    route_distance_km: Optional[float] = None,
    vehicle_mileage_kmpl: Optional[float] = None,
    fuel_price_inr: Optional[float] = None,
    preferences: Optional[str] = None,
    budget_inr: Optional[int] = None,
    route_km: float = 0.0,
    entry_source: Optional[list] = None,
    include_stay: Optional[bool] = None,
    include_parking: bool = False,
    destination_place_type: Optional[str] = None,
) -> dict:
    """Compute a dynamic, transparent INR cost breakdown separating daily costs, transport, and fixed costs."""
    days = max(1, int(days or 1))
    travellers = max(1, int(travellers_count or 2))
    nights = max(0, days - 1)
    rooms = math.ceil(travellers / 2)

    dest_category = classify_destination_category(destination, destination_place_type)
    is_local_trip = bool(route_distance_km is not None and route_distance_km <= LOCAL_TRIP_MAX_KM)
    should_include_stay = include_stay if include_stay is not None else (not is_local_trip)
    is_local_day_trip = bool(
        days == 1 and route_distance_km is not None and route_distance_km < LOCAL_TRIP_MAX_KM and not should_include_stay
    )

    dest_factor, dest_tier = _destination_cost_factor(destination, destination_state)
    pref_factor, pref_tier = _preference_cost_factor(preferences)
    combined_factor = dest_factor * pref_factor

    if is_local_day_trip:
        stay_inr = 0
        food_per_person = 150 if dest_category == "errand/institution" else 300
        food_inr = food_per_person * travellers
        local_transport_inr = 0
        dest_tier = "Local day trip"
    else:
        stay_inr = round(nights * rooms * 2800 * combined_factor) if should_include_stay else 0
        food_inr = round(days * travellers * 950 * combined_factor)
        local_transport_inr = max(round(days * 450 * dest_factor), round(route_km * 18))
        if is_local_trip and not should_include_stay:
            dest_tier = "Local trip - no hotel stay included"

    origin = (origin_city or "").strip()
    dest = (destination or "").strip()
    mode = (travel_mode or "car").lower()
    if mode in ("bus", "public_transport", "metro"):
        local_transport_inr = 0

    if mode in ("driving", "car") and route_distance_km and route_distance_km > 0:
        mileage = float(vehicle_mileage_kmpl or 15.0)
        fuel_price = float(fuel_price_inr or 102.0)
        intercity_travel_inr = round(((route_distance_km * 2.0) / max(1.0, mileage)) * fuel_price)
    elif mode == "bike" and route_distance_km and route_distance_km > 0:
        mileage = float(vehicle_mileage_kmpl or 45.0)
        fuel_price = float(fuel_price_inr or 102.0)
        intercity_travel_inr = round(((route_distance_km * 2.0) / max(1.0, mileage)) * fuel_price)
    elif mode in ("bus", "public_transport") and route_distance_km and route_distance_km > 0:
        one_way_fare, _ = estimate_public_transport_fare_per_person(route_distance_km)
        intercity_travel_inr = one_way_fare * travellers * 2
    elif mode == "metro" and route_distance_km and route_distance_km > 0:
        one_way_fare = estimate_metro_fare_per_person(route_distance_km)
        intercity_travel_inr = one_way_fare * travellers * 2
    elif mode in ("walking", "cycling", "bus", "public_transport", "metro"):
        intercity_travel_inr = 0
    elif origin and dest and origin.lower() != dest.lower() and not is_local_trip:
        intercity_travel_inr = round(travellers * 2400 * (1.2 if dest_factor > 1.1 else 1.0))
    else:
        intercity_travel_inr = 0

    parking_inr = 0
    if is_local_day_trip and include_parking:
        if mode in ("driving", "car"):
            parking_inr = 60
        elif mode == "bike":
            parking_inr = 30

    fee_map = {
        "Landmark": 150,
        "Museum": 200,
        "Nature": 100,
        "Food": 0,
        "Market": 0,
    }
    if entry_source:
        entry_fees_inr = sum(fee_map.get(item.category, 100) for item in entry_source) * travellers
    elif dest_category == "attraction":
        entry_fees_inr = round(days * travellers * 200)
    else:
        entry_fees_inr = 0

    daily_variable_total = stay_inr + food_inr + local_transport_inr + entry_fees_inr + parking_inr
    fixed_total = intercity_travel_inr
    transportation_cost_inr = local_transport_inr + intercity_travel_inr
    total_estimated_inr = daily_variable_total + fixed_total
    estimated_min_inr = _round_to_nearest_10(total_estimated_inr * 0.85)
    estimated_max_inr = _round_to_nearest_10(total_estimated_inr * 1.18)
    daily_cost_inr = round(daily_variable_total / days)
    per_person_inr = round(total_estimated_inr / travellers)
    budget_delta_inr = (budget_inr - total_estimated_inr) if budget_inr is not None else None

    return {
        "travellers_count": travellers,
        "days": days,
        "stay_inr": stay_inr,
        "food_inr": food_inr,
        "local_transport_inr": local_transport_inr,
        "intercity_travel_inr": intercity_travel_inr,
        "parking_inr": parking_inr,
        "transportation_cost_inr": transportation_cost_inr,
        "entry_fees_inr": entry_fees_inr,
        "daily_cost_inr": daily_cost_inr,
        "daily_expenses_total_inr": daily_variable_total,
        "fixed_cost_inr": fixed_total,
        "destination_tier": dest_tier,
        "destination_category": dest_category,
        "preference_tier": pref_tier,
        "is_local_trip": is_local_trip,
        "is_local_day_trip": is_local_day_trip,
        "total_estimated_inr": total_estimated_inr,
        "estimated_min_inr": estimated_min_inr,
        "estimated_max_inr": estimated_max_inr,
        "per_person_inr": per_person_inr,
        "budget_inr": budget_inr,
        "budget_delta_inr": budget_delta_inr,
        "fee_basis": (
            f"Estimated {'local day trip' if is_local_day_trip else pref_tier.lower()} rates ({dest_tier}): "
            + ("food & entry fees" if is_local_day_trip else "daily stay, food, local transit & entry fees")
            + ", "
            + (
                f"plus estimated round-trip {mode} fuel cost (tolls excluded)."
                if mode in ("car", "driving", "bike")
                else "plus estimated round-trip fare (BMTC/KSRTC, rates from 4 Nov 2026)."
                if mode in ("bus", "public_transport")
                else "plus estimated round-trip fare (Namma Metro)."
                if mode == "metro"
                else f"travel mode: {mode}."
            )
        ),
    }


def compute_pricing_breakdown(trip: Trip) -> dict:
    """Compute a dynamic, transparent INR cost breakdown for an existing Trip ORM record."""
    route_km = sum(
        float(it.distance_from_prev_km or 0.0)
        for it in (trip.itinerary_items or [])
    )
    route_distance_km = getattr(trip, "route_distance_km", None)
    if (
        route_distance_km is None
        and trip.origin_latitude is not None
        and trip.origin_longitude is not None
        and trip.destination_latitude is not None
        and trip.destination_longitude is not None
    ):
        route_distance_km = round(
            haversine_km(
                trip.origin_latitude,
                trip.origin_longitude,
                trip.destination_latitude,
                trip.destination_longitude,
            )
            * 1.25,
            2,
        )
    entry_source = trip.itinerary_items if trip.itinerary_items else (trip.places or [])
    return calculate_pricing_estimate(
        days=trip.days,
        travellers_count=getattr(trip, "travellers_count", 2),
        destination=trip.destination,
        destination_state=getattr(trip, "destination_state", None),
        origin_city=getattr(trip, "origin_city", None),
        travel_mode=getattr(trip, "travel_mode", "driving"),
        route_distance_km=route_distance_km,
        vehicle_mileage_kmpl=getattr(trip, "vehicle_mileage_kmpl", None),
        fuel_price_inr=getattr(trip, "fuel_price_inr", None),
        preferences=trip.preferences,
        budget_inr=trip.budget_inr,
        route_km=route_km,
        entry_source=entry_source,
    )


def _attach_pricing(trip: Trip) -> Trip:
    setattr(trip, "pricing_breakdown", compute_pricing_breakdown(trip))
    return trip


def _compute_days_from_dates(start_str: Optional[str], end_str: Optional[str], reject_past: bool = True) -> Optional[int]:
    if not start_str and not end_str:
        return None
    today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    start_d: Optional[date] = None
    end_d: Optional[date] = None
    try:
        if start_str:
            start_d = date.fromisoformat(start_str)
        if end_str:
            end_d = date.fromisoformat(end_str)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dates must be in YYYY-MM-DD format.",
        ) from exc

    if reject_past and start_d and start_d < today_ist:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Start date cannot be earlier than today.",
        )
    if reject_past and end_d and end_d < today_ist:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date cannot be earlier than today.",
        )
    if not start_d or not end_d:
        return None
    if end_d < start_d:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date cannot be earlier than start date.",
        )
    diff = (end_d - start_d).days + 1
    if diff > 21:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Trip duration cannot exceed 21 days.",
        )
    return diff


def list_trips(db: Session, user_id: int) -> list[Trip]:
    trips = db.query(Trip).filter(Trip.user_id == user_id).order_by(Trip.updated_at.desc()).all()
    return [_attach_pricing(t) for t in trips]


def get_trip_for_user(db: Session, trip_id: int, user_id: int) -> Trip:
    trip = db.query(Trip).filter(Trip.id == trip_id, Trip.user_id == user_id).first()
    if not trip:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found.")
    return _attach_pricing(trip)


def _resolve_city_coords(city_name: Optional[str], state: Optional[str] = None) -> tuple[Optional[float], Optional[float]]:
    if not city_name or len(city_name.strip()) < 2:
        return None, None
    matches = search_locations_india(city_name.strip(), limit=1, state=state)
    if matches:
        return matches[0]["latitude"], matches[0]["longitude"]
    return None, None


def create_trip(db: Session, user_id: int, payload: TripCreate) -> Trip:
    computed_days = _compute_days_from_dates(payload.start_date, payload.end_date)
    final_days = computed_days if computed_days is not None else payload.days

    dest_lat, dest_lon = payload.destination_latitude, payload.destination_longitude
    if dest_lat is None or dest_lon is None:
        dest_lat, dest_lon = _resolve_city_coords(payload.destination, payload.destination_state)

    orig_lat, orig_lon = payload.origin_latitude, payload.origin_longitude
    if payload.origin_city and (orig_lat is None or orig_lon is None):
        orig_lat, orig_lon = _resolve_city_coords(payload.origin_city)

    route_distance_km = payload.route_distance_km
    if (
        route_distance_km is None
        and orig_lat is not None
        and orig_lon is not None
        and dest_lat is not None
        and dest_lon is not None
    ):
        route_distance_km = round(haversine_km(orig_lat, orig_lon, dest_lat, dest_lon) * 1.25, 2)

    estimated = calculate_pricing_estimate(
        days=final_days,
        travellers_count=payload.travellers_count,
        destination=payload.destination.strip(),
        destination_state=payload.destination_state.strip() if payload.destination_state else None,
        origin_city=payload.origin_city.strip() if payload.origin_city else None,
        travel_mode=payload.travel_mode or "driving",
        route_distance_km=route_distance_km,
        vehicle_mileage_kmpl=payload.vehicle_mileage_kmpl,
        fuel_price_inr=payload.fuel_price_inr,
        preferences=payload.preferences,
        include_stay=payload.include_stay,
        include_parking=payload.include_parking,
        destination_place_type=payload.destination_place_type,
    )
    final_budget = payload.budget_inr if payload.budget_inr is not None else estimated["total_estimated_inr"]

    trip = Trip(
        user_id=user_id,
        title=payload.title.strip(),
        destination=payload.destination.strip(),
        destination_state=payload.destination_state.strip() if payload.destination_state else None,
        destination_latitude=dest_lat,
        destination_longitude=dest_lon,
        days=final_days,
        travellers_count=payload.travellers_count,
        origin_city=payload.origin_city.strip() if payload.origin_city else None,
        origin_latitude=orig_lat,
        origin_longitude=orig_lon,
        travel_mode=payload.travel_mode or "driving",
        route_distance_km=route_distance_km,
        vehicle_mileage_kmpl=payload.vehicle_mileage_kmpl,
        fuel_price_inr=payload.fuel_price_inr,
        status="upcoming",
        start_date=payload.start_date,
        end_date=payload.end_date,
        budget_inr=final_budget,
        preferences=payload.preferences,
    )
    db.add(trip)
    db.commit()
    db.refresh(trip)

    db.add(
        Notification(
            user_id=user_id,
            title="Trip created",
            message=f"'{trip.title}' for {trip.destination} ({trip.days} days) is ready for places.",
            kind="success",
        )
    )
    db.commit()
    db.refresh(trip)
    return _attach_pricing(trip)


def update_trip(db: Session, trip: Trip, payload: TripUpdate) -> Trip:
    previous_days = trip.days
    fields_set = payload.model_fields_set
    next_status = payload.status if ("status" in fields_set and payload.status is not None) else trip.status
    next_start = (payload.start_date.strip() if payload.start_date else None) if "start_date" in fields_set else trip.start_date
    next_end = (payload.end_date.strip() if payload.end_date else None) if "end_date" in fields_set else trip.end_date

    start_changed = "start_date" in fields_set and next_start != trip.start_date
    end_changed = "end_date" in fields_set and next_end != trip.end_date
    should_reject_past = next_status != "completed" and (start_changed or end_changed)

    if should_reject_past:
        today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        try:
            if start_changed and next_start and date.fromisoformat(next_start) < today_ist:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Start date cannot be earlier than today.",
                )
            if end_changed and next_end and date.fromisoformat(next_end) < today_ist:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="End date cannot be earlier than today.",
                )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Dates must be in YYYY-MM-DD format.",
            ) from exc

    computed_days = _compute_days_from_dates(next_start, next_end, reject_past=False)

    for field in (
        "title", "destination", "destination_state", "destination_latitude", "destination_longitude",
        "origin_city", "origin_latitude", "origin_longitude", "travel_mode", "route_distance_km",
        "vehicle_mileage_kmpl", "fuel_price_inr",
        "status", "start_date", "end_date", "budget_inr", "preferences", "travellers_count",
    ):
        if field not in fields_set:
            continue
        val = getattr(payload, field)
        if isinstance(val, str):
            cleaned = val.strip()
            setattr(trip, field, cleaned or None if field in (
                "destination_state", "origin_city", "start_date", "end_date", "preferences"
            ) else cleaned)
        else:
            setattr(trip, field, val)

    if "origin_city" in fields_set and not trip.origin_city:
        trip.origin_latitude = None
        trip.origin_longitude = None
        trip.route_distance_km = None

    if "origin_city" in fields_set and trip.origin_city and "origin_latitude" not in fields_set:
        olat, olon = _resolve_city_coords(trip.origin_city)
        if olat is not None and olon is not None:
            trip.origin_latitude, trip.origin_longitude = olat, olon

    if "destination" in fields_set and trip.destination and "destination_latitude" not in fields_set:
        state_hint = payload.destination_state if "destination_state" in fields_set else trip.destination_state
        matches = search_locations_india(trip.destination.strip(), limit=1, state=state_hint)
        if matches:
            trip.destination_latitude = matches[0]["latitude"]
            trip.destination_longitude = matches[0]["longitude"]
            if "destination_state" not in fields_set and matches[0].get("state"):
                trip.destination_state = matches[0]["state"]

    if computed_days is not None:
        trip.days = computed_days
    elif "days" in fields_set and payload.days is not None:
        trip.days = payload.days

    db.add(trip)
    db.commit()
    db.refresh(trip)

    # Intelligently reorganise all confirmed places & stops if duration changed
    if trip.days != previous_days:
        reorganise_itinerary_for_duration(db, trip, previous_days)
        db.refresh(trip)

    # Keep stored budget_inr synced when trip parameters changed and caller didn't pass an explicit override
    explicit_budget = "budget_inr" in fields_set and payload.budget_inr is not None
    if not explicit_budget and (
        trip.days != previous_days
        or "travellers_count" in fields_set
        or "destination" in fields_set
        or "preferences" in fields_set
        or "origin_city" in fields_set
        or "travel_mode" in fields_set
        or "route_distance_km" in fields_set
        or "vehicle_mileage_kmpl" in fields_set
        or "fuel_price_inr" in fields_set
    ):
        trip.budget_inr = compute_pricing_breakdown(trip)["total_estimated_inr"]
        db.add(trip)
        db.commit()
        db.refresh(trip)

    return _attach_pricing(trip)


def delete_trip(db: Session, trip: Trip) -> None:
    db.delete(trip)
    db.commit()


def add_place_to_trip(db: Session, trip: Trip, payload: PlaceCreate) -> Place:
    normalized = payload.name.strip().lower()
    existing_places = db.query(Place).filter(Place.trip_id == trip.id).all()
    for existing in existing_places:
        if existing.name.strip().lower() == normalized:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"'{payload.name.strip()}' is already in this trip.",
            )

    lat: Optional[float] = payload.latitude
    lon: Optional[float] = payload.longitude
    neighborhood: Optional[str] = payload.neighborhood

    if lat is None or lon is None:
        geocoded = geocode_place_accurate(payload.name, trip.destination)
        if geocoded:
            lat, lon, resolved_addr = geocoded
            if not neighborhood:
                neighborhood = resolved_addr
        else:
            dest_matches = search_locations_india(f"{trip.destination}, India", limit=1)
            if dest_matches:
                lat = dest_matches[0]["latitude"]
                lon = dest_matches[0]["longitude"]

    place = Place(
        trip_id=trip.id,
        name=payload.name.strip(),
        category=payload.category,
        neighborhood=neighborhood or trip.destination,
        source=payload.source,
        latitude=lat,
        longitude=lon,
        notes=payload.notes,
    )
    db.add(place)
    db.commit()
    db.refresh(place)
    return place


def remove_place_from_trip(db: Session, trip: Trip, place_id: int) -> None:
    place = db.query(Place).filter(Place.id == place_id, Place.trip_id == trip.id).first()
    if not place:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Place not found.")
    db.delete(place)
    db.commit()
