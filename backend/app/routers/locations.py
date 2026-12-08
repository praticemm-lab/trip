from typing import Optional
from fastapi import APIRouter, Depends, Query

from app.core.deps import get_current_user
from app.models.models import User
from app.schemas.schemas import LocationSearchOut, NearbySearchResponse
from app.services.location_service import find_nearby_places_accurate, search_locations_india

router = APIRouter(prefix="/locations", tags=["Locations & Maps"])


@router.get("/search", response_model=list[LocationSearchOut])
def search_locations(
    q: str = Query(min_length=2, max_length=120),
    limit: int = Query(default=6, ge=1, le=12),
    _current_user: User = Depends(get_current_user),
):
    return search_locations_india(q, limit=limit)


@router.get("/nearby", response_model=NearbySearchResponse)
def get_nearby_places(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=5.0, ge=0.5, le=25.0),
    category: Optional[str] = Query(default=None),
    _current_user: User = Depends(get_current_user),
):
    return find_nearby_places_accurate(
        latitude=lat,
        longitude=lon,
        radius_km=radius_km,
        category=category,
    )
