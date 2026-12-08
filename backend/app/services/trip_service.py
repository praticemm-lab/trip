from datetime import date
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.models import ItineraryItem, Notification, Place, Trip
from app.schemas.schemas import PlaceCreate, TripCreate, TripUpdate
from app.services.location_service import geocode_place_accurate, search_locations_india


def _compute_days_from_dates(start_str: Optional[str], end_str: Optional[str]) -> Optional[int]:
    if not start_str or not end_str:
        return None
    try:
        start_d = date.fromisoformat(start_str)
        end_d = date.fromisoformat(end_str)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dates must be in YYYY-MM-DD format.",
        ) from exc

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
    return db.query(Trip).filter(Trip.user_id == user_id).order_by(Trip.updated_at.desc()).all()


def get_trip_for_user(db: Session, trip_id: int, user_id: int) -> Trip:
    trip = db.query(Trip).filter(Trip.id == trip_id, Trip.user_id == user_id).first()
    if not trip:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found.")
    return trip


def create_trip(db: Session, user_id: int, payload: TripCreate) -> Trip:
    computed_days = _compute_days_from_dates(payload.start_date, payload.end_date)
    final_days = computed_days if computed_days is not None else payload.days

    trip = Trip(
        user_id=user_id,
        title=payload.title.strip(),
        destination=payload.destination.strip(),
        days=final_days,
        status="upcoming",
        start_date=payload.start_date,
        end_date=payload.end_date,
        budget_inr=payload.budget_inr,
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
    return trip


def update_trip(db: Session, trip: Trip, payload: TripUpdate) -> Trip:
    next_start = payload.start_date if payload.start_date is not None else trip.start_date
    next_end = payload.end_date if payload.end_date is not None else trip.end_date

    computed_days = _compute_days_from_dates(next_start, next_end)

    for field in ("title", "destination", "status", "start_date", "end_date", "budget_inr", "preferences"):
        val = getattr(payload, field)
        if val is not None:
            setattr(trip, field, val.strip() if isinstance(val, str) else val)

    if computed_days is not None:
        trip.days = computed_days
    elif payload.days is not None:
        trip.days = payload.days

    # Trim excess itinerary days when trip duration is reduced
    excess_items = (
        db.query(ItineraryItem)
        .filter(ItineraryItem.trip_id == trip.id, ItineraryItem.day_number > trip.days)
        .all()
    )
    if excess_items:
        for item in excess_items:
            db.delete(item)

    db.add(trip)
    db.commit()
    db.refresh(trip)
    return trip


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
