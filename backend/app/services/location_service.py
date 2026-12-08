import logging
import math
from typing import Literal, Optional, Tuple

import httpx

from app.config.settings import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

CategoryType = Literal["Landmark", "Food", "Museum", "Nature", "Market"]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two coordinates in kilometers."""
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c, 2)


def _map_google_type_to_category(types: list[str]) -> CategoryType:
    tset = set(types)
    if tset & {"restaurant", "cafe", "bakery", "meal_takeaway", "food"}:
        return "Food"
    if tset & {"museum", "art_gallery"}:
        return "Museum"
    if tset & {"park", "natural_feature", "campground", "zoo"}:
        return "Nature"
    if tset & {"shopping_mall", "market", "store"}:
        return "Market"
    return "Landmark"


def _map_osm_tags_to_category(tags: dict) -> CategoryType:
    amenity = tags.get("amenity", "")
    tourism = tags.get("tourism", "")
    leisure = tags.get("leisure", "")
    shop = tags.get("shop", "")
    if amenity in {"restaurant", "cafe", "fast_food", "ice_cream", "food_court"}:
        return "Food"
    if tourism in {"museum", "gallery"}:
        return "Museum"
    if leisure in {"park", "garden", "nature_reserve"} or tags.get("natural"):
        return "Nature"
    if amenity == "marketplace" or shop in {"mall", "department_store", "spices"}:
        return "Market"
    return "Landmark"


def search_locations_india(query: str, limit: int = 6) -> list[dict]:
    """Search real Indian locations via Google Geocoding/Places (if key set) or Nominatim."""
    cleaned = query.strip()
    if len(cleaned) < 2:
        return []

    if settings.GOOGLE_MAPS_API_KEY:
        try:
            with httpx.Client(timeout=5.0) as client:
                resp = client.get(
                    "https://maps.googleapis.com/maps/api/place/textsearch/json",
                    params={
                        "query": cleaned,
                        "region": "in",
                        "key": settings.GOOGLE_MAPS_API_KEY,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if data.get("status") == "OK":
                        results = []
                        for item in data.get("results", [])[:limit]:
                            loc = item.get("geometry", {}).get("location", {})
                            if "lat" in loc and "lng" in loc:
                                results.append(
                                    {
                                        "name": item.get("name", cleaned),
                                        "display_name": item.get("formatted_address", item.get("name", cleaned)),
                                        "latitude": round(float(loc["lat"]), 6),
                                        "longitude": round(float(loc["lng"]), 6),
                                        "provider": "Google Places API",
                                    }
                                )
                        if results:
                            return results
        except Exception as exc:
            logger.warning("Google Places text search failed (%s); falling back to Nominatim.", exc)

    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "q": cleaned,
                    "format": "jsonv2",
                    "limit": limit,
                    "countrycodes": "in",
                    "addressdetails": 1,
                },
                headers={"User-Agent": settings.NOMINATIM_USER_AGENT},
            )
            if resp.status_code == 200:
                rows = resp.json()
                results = []
                seen = set()
                for r in rows:
                    disp = r.get("display_name", "")
                    short = r.get("name") or disp.split(",")[0].strip()
                    key = f"{short.lower()}:{round(float(r['lat']), 3)}:{round(float(r['lon']), 3)}"
                    if key in seen:
                        continue
                    seen.add(key)
                    results.append(
                        {
                            "name": short,
                            "display_name": disp,
                            "latitude": round(float(r["lat"]), 6),
                            "longitude": round(float(r["lon"]), 6),
                            "provider": "OpenStreetMap Nominatim",
                        }
                    )
                return results
    except Exception as exc:
        logger.warning("Nominatim search failed: %s", exc)

    return []


def geocode_place_accurate(place_name: str, destination: str) -> Optional[Tuple[float, float, str]]:
    """Geocode a place accurately within its destination in India. Returns None if not verified."""
    queries = [f"{place_name}, {destination}, India", f"{place_name}, India"]
    for q in queries:
        matches = search_locations_india(q, limit=1)
        if matches:
            top = matches[0]
            return top["latitude"], top["longitude"], top["display_name"]
    return None


def find_nearby_places_accurate(
    latitude: float,
    longitude: float,
    radius_km: float = 5.0,
    category: Optional[str] = None,
    limit: int = 20,
) -> dict:
    """Find genuinely nearby places around (latitude, longitude), sorted by Haversine distance."""
    radius_m = int(max(500, min(25000, radius_km * 1000)))
    google_configured = bool(settings.GOOGLE_MAPS_API_KEY)

    if google_configured:
        try:
            g_type = {
                "Food": "restaurant",
                "Museum": "museum",
                "Nature": "park",
                "Market": "shopping_mall",
                "Landmark": "tourist_attraction",
            }.get(category or "", "tourist_attraction")

            with httpx.Client(timeout=6.0) as client:
                resp = client.get(
                    "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
                    params={
                        "location": f"{latitude},{longitude}",
                        "radius": radius_m,
                        "type": g_type,
                        "key": settings.GOOGLE_MAPS_API_KEY,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if data.get("status") in ("OK", "ZERO_RESULTS"):
                        places = []
                        for item in data.get("results", []):
                            loc = item.get("geometry", {}).get("location", {})
                            if "lat" not in loc or "lng" not in loc:
                                continue
                            plat = round(float(loc["lat"]), 6)
                            plon = round(float(loc["lng"]), 6)
                            dist = haversine_km(latitude, longitude, plat, plon)
                            if dist > radius_km:
                                continue
                            places.append(
                                {
                                    "external_id": item.get("place_id", f"g-{plat}-{plon}"),
                                    "name": item.get("name", "Unnamed Place"),
                                    "category": _map_google_type_to_category(item.get("types", [])),
                                    "address": item.get("vicinity") or item.get("formatted_address") or "Near selected location",
                                    "latitude": plat,
                                    "longitude": plon,
                                    "distance_km": dist,
                                    "provider": "Google Places API",
                                }
                            )
                        places.sort(key=lambda x: x["distance_km"])
                        return {
                            "provider": "Google Places API",
                            "google_places_configured": True,
                            "origin_latitude": latitude,
                            "origin_longitude": longitude,
                            "radius_km": radius_km,
                            "places": places[:limit],
                        }
        except Exception as exc:
            logger.warning("Google Places nearby search failed (%s); falling back to Overpass.", exc)

    # Real OpenStreetMap Overpass API fallback (actual geographic POIs around coordinates)
    overpass_query = f"""
    [out:json][timeout:10];
    (
      node(around:{radius_m},{latitude},{longitude})["tourism"~"attraction|museum|gallery|viewpoint|monument"];
      node(around:{radius_m},{latitude},{longitude})["historic"~"monument|fort|palace|temple|memorial"];
      node(around:{radius_m},{latitude},{longitude})["amenity"~"restaurant|cafe|marketplace"];
      node(around:{radius_m},{latitude},{longitude})["leisure"~"park|garden"];
    );
    out body 60;
    """
    places: list[dict] = []
    seen_names: set[str] = set()
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                "https://overpass-api.de/api/interpreter",
                data={"data": overpass_query},
                headers={"User-Agent": settings.NOMINATIM_USER_AGENT},
            )
            if resp.status_code == 200:
                elements = resp.json().get("elements", [])
                for el in elements:
                    tags = el.get("tags", {})
                    name = (tags.get("name:en") or tags.get("name") or "").strip()
                    if not name:
                        continue
                    cat = _map_osm_tags_to_category(tags)
                    if category and category != "All" and cat != category:
                        continue
                    norm = name.lower()
                    if norm in seen_names:
                        continue
                    seen_names.add(norm)

                    plat = round(float(el["lat"]), 6)
                    plon = round(float(el["lon"]), 6)
                    dist = haversine_km(latitude, longitude, plat, plon)
                    if dist > radius_km:
                        continue

                    addr_parts = [
                        tags.get("addr:street"),
                        tags.get("addr:suburb"),
                        tags.get("addr:city") or tags.get("addr:state"),
                    ]
                    address = ", ".join([p for p in addr_parts if p]) or f"{dist} km from selected point"

                    places.append(
                        {
                            "external_id": f"osm-{el['id']}",
                            "name": name,
                            "category": cat,
                            "address": address,
                            "latitude": plat,
                            "longitude": plon,
                            "distance_km": dist,
                            "provider": "OpenStreetMap Overpass",
                        }
                    )
    except Exception as exc:
        logger.warning("Overpass API failed: %s", exc)

    places.sort(key=lambda x: x["distance_km"])
    return {
        "provider": "OpenStreetMap Overpass",
        "google_places_configured": google_configured,
        "origin_latitude": latitude,
        "origin_longitude": longitude,
        "radius_km": radius_km,
        "places": places[:limit],
    }
