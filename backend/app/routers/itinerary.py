from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.models import User
from app.schemas.schemas import ItineraryItemOut, ItinerarySaveRequest
from app.services.itinerary_service import generate_itinerary, save_itinerary
from app.services.trip_service import get_trip_for_user

router = APIRouter(prefix="/trips/{trip_id}/itinerary", tags=["Itinerary"])


@router.post("/generate", response_model=list[ItineraryItemOut])
def generate_trip_itinerary(
    trip_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trip = get_trip_for_user(db, trip_id, current_user.id)
    return generate_itinerary(db, trip)


@router.put("/save", response_model=list[ItineraryItemOut])
def save_trip_itinerary(
    trip_id: int,
    payload: ItinerarySaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trip = get_trip_for_user(db, trip_id, current_user.id)
    return save_itinerary(db, trip, payload.items)
