from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.models import User
from app.schemas.schemas import PricingBreakdownOut, TripCreate, TripEstimateRequest, TripOut, TripUpdate
from app.services.trip_service import (
    _compute_days_from_dates,
    calculate_pricing_estimate,
    create_trip,
    delete_trip,
    get_trip_for_user,
    list_trips,
    update_trip,
)

router = APIRouter(prefix="/trips", tags=["Trips"])


@router.post("/estimate", response_model=PricingBreakdownOut)
def estimate_trip_budget(
    payload: TripEstimateRequest,
    _current_user: User = Depends(get_current_user),
):
    computed_days = _compute_days_from_dates(payload.start_date, payload.end_date)
    final_days = computed_days if computed_days is not None else payload.days
    return calculate_pricing_estimate(
        days=final_days,
        travellers_count=payload.travellers_count,
        destination=payload.destination,
        destination_state=payload.destination_state,
        origin_city=payload.origin_city,
        travel_mode=payload.travel_mode,
        route_distance_km=payload.route_distance_km,
        vehicle_mileage_kmpl=payload.vehicle_mileage_kmpl,
        fuel_price_inr=payload.fuel_price_inr,
        preferences=payload.preferences,
        include_stay=payload.include_stay,
        include_parking=payload.include_parking,
        destination_place_type=payload.destination_place_type,
    )


@router.get("", response_model=list[TripOut])
def get_trips(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return list_trips(db, current_user.id)


@router.post("", response_model=TripOut, status_code=status.HTTP_201_CREATED)
def create_new_trip(
    payload: TripCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return create_trip(db, current_user.id, payload)


@router.get("/{trip_id}", response_model=TripOut)
def get_trip(
    trip_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_trip_for_user(db, trip_id, current_user.id)


@router.patch("/{trip_id}", response_model=TripOut)
def patch_trip(
    trip_id: int,
    payload: TripUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trip = get_trip_for_user(db, trip_id, current_user.id)
    return update_trip(db, trip, payload)


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_trip(
    trip_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trip = get_trip_for_user(db, trip_id, current_user.id)
    delete_trip(db, trip)
    return None
