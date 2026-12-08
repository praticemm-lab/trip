from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.models import User
from app.schemas.schemas import TripCreate, TripOut, TripUpdate
from app.services.trip_service import (
    create_trip,
    delete_trip,
    get_trip_for_user,
    list_trips,
    update_trip,
)

router = APIRouter(prefix="/trips", tags=["Trips"])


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
