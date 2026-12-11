from typing import Optional
from fastapi import APIRouter, Depends, Query

from app.core.deps import get_current_user
from app.models.models import User
from app.schemas.schemas import (
    LocationSearchOut,
    NearbySearchResponse,
    ReverseGeocodeOut,
    RouteRequest,
    RouteResponse,
    RouteServicesRequest,
)
from app.services.location_service import (
    INDIA_STATES_AND_UTS,
    calculate_route_osrm,
    find_nearby_places_accurate,
    find_services_along_route,
    reverse_geocode_india,
    search_locations_india,
)

router = APIRouter(prefix="/locations", tags=["Locations & Maps"])


@router.get("/states", response_model=list[str])
def list_indian_states_and_uts(_current_user: User = Depends(get_current_user)):
    return list(INDIA_STATES_AND_UTS)


@router.get("/search", response_model=list[LocationSearchOut])
def search_locations(
    q: str = Query(default="", max_length=120),
    state: Optional[str] = Query(default=None, max_length=120),
    limit: int = Query(default=6, ge=1, le=12),
    _current_user: User = Depends(get_current_user),
):
    return search_locations_india(q, limit=limit, state=state)


@router.get("/reverse", response_model=ReverseGeocodeOut)
def reverse_geocode(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
    _current_user: User = Depends(get_current_user),
):
    return reverse_geocode_india(lat, lon)


@router.get("/nearby", response_model=NearbySearchResponse)
def get_nearby_places(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=15.0, ge=0.5, le=25.0),
    category: Optional[str] = Query(default=None),
    _current_user: User = Depends(get_current_user),
):
    return find_nearby_places_accurate(
        latitude=lat,
        longitude=lon,
        radius_km=radius_km,
        category=category,
    )


@router.post("/route", response_model=RouteResponse)
def compute_route(
    payload: RouteRequest,
    _current_user: User = Depends(get_current_user),
):
    return calculate_route_osrm([w.model_dump() for w in payload.waypoints], mode=payload.mode)


@router.post("/route-services", response_model=NearbySearchResponse)
def get_route_essential_services(
    payload: RouteServicesRequest,
    _current_user: User = Depends(get_current_user),
):
    return find_services_along_route(
        points=[p.model_dump() for p in payload.points],
        radius_km=payload.radius_km,
        category=payload.category,
    )
