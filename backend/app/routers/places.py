from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.models import User
from app.schemas.schemas import OcrExtractResponse, PlaceCreate, PlaceOut
from app.services.ocr_service import extract_places_from_image
from app.services.trip_service import (
    add_place_to_trip,
    get_trip_for_user,
    remove_place_from_trip,
)

router = APIRouter(prefix="/trips/{trip_id}/places", tags=["Places & OCR"])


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


@router.post("/ocr-extract", response_model=OcrExtractResponse)
async def ocr_extract_places(
    trip_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trip = get_trip_for_user(db, trip_id, current_user.id)
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a PNG, JPG, or WEBP travel screenshot.",
        )
    image_bytes = await file.read()
    if len(image_bytes) > 8 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Screenshot file must be smaller than 8 MB.",
        )
    try:
        return extract_places_from_image(image_bytes, file.filename or "screenshot.png", trip.destination)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not read image file: {exc}",
        )
