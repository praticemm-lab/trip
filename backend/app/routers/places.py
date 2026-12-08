from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.models import User
from app.schemas.schemas import PlaceCreate, PlaceOut
from app.services.trip_service import (
    add_place_to_trip,
    get_trip_for_user,
    remove_place_from_trip,
)

router = APIRouter(prefix="/trips/{trip_id}/places", tags=["Places"])


@router.post("", response_model=PlaceOut, status_code=status.HTTP_201_CREATED)
def add_place(
    trip_id: int,
    payload: PlaceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trip = get_trip_for_user(db, trip_id, current_user.id)
    return add_place_to_trip(db, trip, payload)


@router.delete("/{place_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_place(
    trip_id: int,
    place_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trip = get_trip_for_user(db, trip_id, current_user.id)
    remove_place_from_trip(db, trip, place_id)
    return None
