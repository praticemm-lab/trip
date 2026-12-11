import logging
import math
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Literal, Optional, Tuple

import httpx
from fastapi import HTTPException, status

from app.config.settings import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

CategoryType = Literal["Landmark", "Food", "Museum", "Nature", "Market"]

_CACHE_TTL_SECONDS = 600
_cache_lock = threading.Lock()
_ttl_cache: dict[str, tuple[float, Any]] = {}
_nominatim_lock = threading.Lock()
_nominatim_last_call = 0.0

INDIA_STATES_AND_UTS: tuple[str, ...] = (
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chhattisgarh",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
    "Andaman and Nicobar Islands",
    "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi (NCT)",
    "Jammu and Kashmir",
    "Ladakh",
    "Lakshadweep",
    "Puducherry",
)


def _normalize_state_for_search(state: Optional[str]) -> Optional[str]:
    if not state:
        return None
    cleaned = state.strip()
    if not cleaned:
        return None
    if cleaned.lower().startswith("delhi"):
        return "Delhi"
    return cleaned


def _cache_get(key: str) -> Any:
    now = time.monotonic()
    with _cache_lock:
        entry = _ttl_cache.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if now >= expires_at:
            _ttl_cache.pop(key, None)
            return None
        return value


def _cache_set(key: str, value: Any, ttl_seconds: int = _CACHE_TTL_SECONDS) -> None:
    with _cache_lock:
        if len(_ttl_cache) > 512:
            # Evict oldest 100 entries to keep memory bounded
            oldest = sorted(_ttl_cache.items(), key=lambda kv: kv[1][0])[:100]
            for k, _ in oldest:
                _ttl_cache.pop(k, None)
        _ttl_cache[key] = (time.monotonic() + ttl_seconds, value)


def _request_with_retry(
    method: str,
    url: str,
    *,
    params: Optional[dict] = None,
    data: Optional[dict] = None,
    headers: Optional[dict] = None,
    timeout: float = 8.0,
    retries: int = 2,
) -> Optional[httpx.Response]:
    """Perform an HTTP request with lightweight retry on 429/5xx/timeouts."""
    for attempt in range(retries + 1):
        try:
            if "nominatim.openstreetmap.org" in url:
                with _nominatim_lock:
                    global _nominatim_last_call
                    elapsed = time.monotonic() - _nominatim_last_call
                    if elapsed < 1.0:
                        time.sleep(1.0 - elapsed)
                    _nominatim_last_call = time.monotonic()
            with httpx.Client(timeout=timeout) as client:
                resp = client.request(method, url, params=params, data=data, headers=headers)
            if resp.status_code == 200:
                return resp
            if resp.status_code in (429, 502, 503, 504) and attempt < retries:
                time.sleep(0.4 * (attempt + 1))
                continue
            return resp
        except httpx.TimeoutException as exc:
            logger.warning("HTTP timeout on %s (%s), attempt %d", url, exc, attempt + 1)
            if attempt < retries:
                time.sleep(0.3 * (attempt + 1))
        except Exception as exc:
            logger.warning("HTTP request failed on %s: %s", url, exc)
            break
    return None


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


def is_within_india_bounds(latitude: float, longitude: float) -> bool:
    """Check whether coordinates fall within India's geographic bounding box (including islands)."""
    return 6.5 <= latitude <= 37.5 and 68.0 <= longitude <= 97.5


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


def _canonical_state_label(raw_state: Optional[str]) -> Optional[str]:
    if not raw_state:
        return None
    cleaned = " ".join(raw_state.split())
    low = cleaned.lower()
    if low in ("delhi", "nct of delhi", "new delhi", "delhi (nct)"):
        return "Delhi (NCT)"
    for st in INDIA_STATES_AND_UTS:
        if st.lower() == low:
            return st
    return cleaned


def search_locations_india(query: str, limit: int = 6, state: Optional[str] = None) -> list[dict]:
    """Search real Indian locations via Google Places (if key set) or Nominatim with 10-min cache."""
    cleaned = " ".join(query.split())
    state_norm = _normalize_state_for_search(state)
    if len(cleaned) < 2 and not state_norm:
        return []

    search_text = cleaned
    if state_norm:
        if not cleaned:
            search_text = f"{state_norm}, India"
        elif state_norm.lower() not in cleaned.lower():
            search_text = f"{cleaned}, {state_norm}, India"

    cache_key = f"loc_search:{search_text.lower()}:{(state_norm or '').lower()}:{limit}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached

    if settings.GOOGLE_MAPS_API_KEY:
        resp = _request_with_retry(
            "GET",
            "https://maps.googleapis.com/maps/api/place/textsearch/json",
            params={
                "query": search_text,
                "region": "in",
                "key": settings.GOOGLE_MAPS_API_KEY,
            },
            timeout=5.0,
        )
        if resp is not None and resp.status_code == 200:
            data = resp.json()
            if data.get("status") == "OK":
                results = []
                for item in data.get("results", [])[:limit]:
                    loc = item.get("geometry", {}).get("location", {})
                    if "lat" in loc and "lng" in loc:
                        results.append(
                            {
                                "name": item.get("name", cleaned or state_norm or ""),
                                "display_name": item.get("formatted_address", item.get("name", search_text)),
                                "state": state or None,
                                "latitude": round(float(loc["lat"]), 6),
                                "longitude": round(float(loc["lng"]), 6),
                                "provider": "Google Places API",
                            }
                        )
                if results:
                    _cache_set(cache_key, results)
                    return results

    resp = _request_with_retry(
        "GET",
        "https://nominatim.openstreetmap.org/search",
        params={
            "q": search_text,
            "format": "jsonv2",
            "limit": max(limit, 10) if state_norm else limit,
            "countrycodes": "in",
            "addressdetails": 1,
        },
        headers={"User-Agent": settings.NOMINATIM_USER_AGENT},
        timeout=6.0,
    )
    if resp is not None and resp.status_code == 200:
        rows = resp.json()
        results = []
        seen = set()
        for r in rows:
            disp = r.get("display_name", "")
            short = (r.get("name") or disp.split(",")[0]).strip()
            if not short:
                continue
            addr = r.get("address", {})
            raw_state = addr.get("state") or addr.get("state_district") or addr.get("region")
            row_state = _canonical_state_label(raw_state)
            if state_norm:
                haystack = f"{row_state or ''} {disp}".lower()
                if state_norm.lower() not in haystack:
                    continue
            dedupe_key = f"{short.lower()}:{(row_state or '').lower()}"
            if dedupe_key in seen:
                continue
            seen.add(dedupe_key)
            results.append(
                {
                    "name": short,
                    "display_name": disp,
                    "state": row_state,
                    "latitude": round(float(r["lat"]), 6),
                    "longitude": round(float(r["lon"]), 6),
                    "provider": "OpenStreetMap Nominatim",
                }
            )
            if len(results) >= limit:
                break
        _cache_set(cache_key, results)
        return results

    return []


def reverse_geocode_india(latitude: float, longitude: float) -> dict:
    """Reverse geocode coordinates into a human-readable locality, city, and state."""
    lat_r = round(float(latitude), 5)
    lon_r = round(float(longitude), 5)
    cache_key = f"rev_geo:{lat_r}:{lon_r}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached

    if settings.GOOGLE_MAPS_API_KEY:
        resp = _request_with_retry(
            "GET",
            "https://maps.googleapis.com/maps/api/geocode/json",
            params={
                "latlng": f"{lat_r},{lon_r}",
                "key": settings.GOOGLE_MAPS_API_KEY,
            },
            timeout=5.0,
        )
        if resp is not None and resp.status_code == 200:
            data = resp.json()
            if data.get("status") == "OK" and data.get("results"):
                top = data["results"][0]
                comps = {
                    c["types"][0]: c["long_name"]
                    for c in top.get("address_components", [])
                    if c.get("types")
                }
                result = {
                    "display_name": top.get("formatted_address", f"{lat_r}, {lon_r}"),
                    "locality": comps.get("sublocality_level_1") or comps.get("locality"),
                    "city": comps.get("locality") or comps.get("administrative_area_level_2"),
                    "state": comps.get("administrative_area_level_1"),
                    "country_code": comps.get("country", "IN"),
                    "latitude": lat_r,
                    "longitude": lon_r,
                    "within_india": is_within_india_bounds(lat_r, lon_r),
                    "provider": "Google Geocoding API",
                }
                _cache_set(cache_key, result)
                return result

    resp = _request_with_retry(
        "GET",
        "https://nominatim.openstreetmap.org/reverse",
        params={
            "lat": lat_r,
            "lon": lon_r,
            "format": "jsonv2",
            "addressdetails": 1,
            "zoom": 14,
        },
        headers={"User-Agent": settings.NOMINATIM_USER_AGENT},
        timeout=6.0,
    )
    if resp is not None and resp.status_code == 200:
        data = resp.json()
        addr = data.get("address", {})
        locality = (
            addr.get("suburb")
            or addr.get("neighbourhood")
            or addr.get("village")
            or addr.get("town")
        )
        city = addr.get("city") or addr.get("town") or addr.get("state_district") or addr.get("county")
        state = addr.get("state")
        cc = (addr.get("country_code") or "").upper() or ("IN" if is_within_india_bounds(lat_r, lon_r) else "UNKNOWN")
        result = {
            "display_name": data.get("display_name") or f"{locality or city or 'Selected Location'} ({lat_r}, {lon_r})",
            "locality": locality,
            "city": city,
            "state": state,
            "country_code": cc,
            "latitude": lat_r,
            "longitude": lon_r,
            "within_india": cc == "IN" or is_within_india_bounds(lat_r, lon_r),
            "provider": "OpenStreetMap Nominatim",
        }
        _cache_set(cache_key, result)
        return result

    return {
        "display_name": f"Coordinates ({lat_r}, {lon_r})",
        "locality": None,
        "city": None,
        "state": None,
        "country_code": "IN" if is_within_india_bounds(lat_r, lon_r) else "UNKNOWN",
        "latitude": lat_r,
        "longitude": lon_r,
        "within_india": is_within_india_bounds(lat_r, lon_r),
        "provider": "Coordinate Fallback",
    }


def geocode_place_accurate(place_name: str, destination: str) -> Optional[Tuple[float, float, str]]:
    """Geocode a place accurately within its destination in India. Returns None if not verified."""
    queries = [f"{place_name}, {destination}, India", f"{place_name}, India"]
    for q in queries:
        matches = search_locations_india(q, limit=1)
        if matches:
            top = matches[0]
            return top["latitude"], top["longitude"], top["display_name"]
    return None


def _find_nearby_via_nominatim(
    latitude: float,
    longitude: float,
    radius_km: float,
    category: Optional[str],
    limit: int,
) -> tuple[list[dict], bool]:
    """Query real POIs inside a bounded Nominatim viewbox around (latitude, longitude). Returns (places, any_succeeded)."""
    dlat = radius_km / 111.0
    cos_lat = max(0.2, math.cos(math.radians(latitude)))
    dlon = radius_km / (111.0 * cos_lat)
    viewbox = f"{longitude - dlon},{latitude + dlat},{longitude + dlon},{latitude - dlat}"

    cat_queries: list[tuple[str, str]] = [
        ("Landmark", "temple"),
        ("Landmark", "palace"),
        ("Landmark", "monument"),
        ("Food", "restaurant"),
        ("Food", "cafe"),
        ("Museum", "museum"),
        ("Nature", "park"),
        ("Nature", "lake"),
        ("Market", "mall"),
        ("Market", "market"),
        ("Fuel", "petrol pump"),
        ("Fuel", "fuel station"),
        ("Hotel", "hotel"),
        ("Restaurant", "restaurant"),
        ("Hospital", "hospital"),
        ("Pharmacy", "pharmacy"),
        ("ATM", "atm"),
        ("Parking", "parking"),
    ]
    if category and category != "All":
        selected_queries = [(c, q) for c, q in cat_queries if c == category]
    else:
        selected_queries = [
            ("Landmark", "temple"),
            ("Landmark", "monument"),
            ("Food", "restaurant"),
            ("Museum", "museum"),
            ("Nature", "park"),
            ("Market", "mall"),
        ]

    def _fetch_one(pair: tuple[str, str]) -> tuple[str, Optional[list[dict]]]:
        cat_label, q_term = pair
        resp = _request_with_retry(
            "GET",
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": q_term,
                "format": "jsonv2",
                "viewbox": viewbox,
                "bounded": 1,
                "limit": 10,
                "countrycodes": "in",
                "addressdetails": 1,
                "extratags": 1,
            },
            headers={"User-Agent": settings.NOMINATIM_USER_AGENT},
            timeout=5.5,
            retries=1,
        )
        if resp is None or resp.status_code != 200:
            return cat_label, None
        try:
            return cat_label, resp.json()
        except Exception:
            return cat_label, None

    places: list[dict] = []
    seen_names: set[str] = set()
    any_ok = False

    with ThreadPoolExecutor(max_workers=min(6, len(selected_queries))) as pool:
        for cat_label, rows in pool.map(_fetch_one, selected_queries):
            if rows is None:
                continue
            any_ok = True
            for r in rows:
                disp = r.get("display_name", "")
                name = (r.get("name") or disp.split(",")[0]).strip()
                if not name:
                    continue
                norm = name.lower()
                if norm in seen_names:
                    continue
                try:
                    plat = round(float(r["lat"]), 6)
                    plon = round(float(r["lon"]), 6)
                except (KeyError, TypeError, ValueError):
                    continue
                dist = haversine_km(latitude, longitude, plat, plon)
                if dist > radius_km:
                    continue
                seen_names.add(norm)
                addr = r.get("address", {})
                addr_parts = [
                    addr.get("road"),
                    addr.get("suburb") or addr.get("neighbourhood"),
                    addr.get("city") or addr.get("town") or addr.get("state"),
                ]
                address = ", ".join([p for p in addr_parts if p]) or disp or f"{dist} km from selected point"
                extratags = r.get("extratags") or {}
                places.append(
                    {
                        "external_id": f"nom-{r.get('place_id', f'{plat}-{plon}')}",
                        "name": name,
                        "category": cat_label,
                        "address": address,
                        "latitude": plat,
                        "longitude": plon,
                        "distance_km": dist,
                        "provider": "OpenStreetMap Nominatim",
                        "rating": None,
                        "opening_hours": extratags.get("opening_hours"),
                        "phone": extratags.get("phone") or extratags.get("contact:phone"),
                        "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={plat},{plon}",
                    }
                )

    places.sort(key=lambda x: x["distance_km"])
    return places[:limit], any_ok


def find_nearby_places_accurate(
    latitude: float,
    longitude: float,
    radius_km: float = 15.0,
    category: Optional[str] = None,
    limit: int = 25,
) -> dict:
    """Find genuinely nearby places around (latitude, longitude), sorted by Haversine distance."""
    radius_km = max(0.5, min(25.0, float(radius_km)))
    radius_m = int(radius_km * 1000)
    google_configured = bool(settings.GOOGLE_MAPS_API_KEY)
    cat_filter = category if (category and category != "All") else "All"

    cache_key = f"nearby:{round(latitude, 3)}:{round(longitude, 3)}:{radius_km}:{cat_filter}:{limit}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached

    if google_configured:
        g_type = {
            "Food": "restaurant",
            "Restaurant": "restaurant",
            "Hotel": "lodging",
            "Fuel": "gas_station",
            "Hospital": "hospital",
            "Pharmacy": "pharmacy",
            "ATM": "atm",
            "Parking": "parking",
            "Museum": "museum",
            "Nature": "park",
            "Market": "shopping_mall",
            "Landmark": "tourist_attraction",
        }.get(category or "", "tourist_attraction")

        resp = _request_with_retry(
            "GET",
            "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
            params={
                "location": f"{latitude},{longitude}",
                "radius": radius_m,
                "type": g_type,
                "key": settings.GOOGLE_MAPS_API_KEY,
            },
            timeout=6.0,
        )
        if resp is not None and resp.status_code == 200:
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
                            "rating": item.get("rating"),
                            "opening_hours": (
                                "Open now"
                                if item.get("opening_hours", {}).get("open_now") is True
                                else "Closed now"
                                if item.get("opening_hours", {}).get("open_now") is False
                                else None
                            ),
                            "phone": None,
                            "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={plat},{plon}",
                        }
                    )
                places.sort(key=lambda x: x["distance_km"])
                result = {
                    "provider": "Google Places API",
                    "google_places_configured": True,
                    "origin_latitude": latitude,
                    "origin_longitude": longitude,
                    "radius_km": radius_km,
                    "places": places[:limit],
                }
                _cache_set(cache_key, result)
                return result

    # 1. Try OpenStreetMap Overpass with a fast 5s timeout (avoid hanging when Overpass is overloaded)
    is_essential_only = cat_filter in ("Fuel", "Hotel", "Restaurant", "Hospital", "Pharmacy", "ATM", "Parking")
    overpass_ok = False
    if not is_essential_only:
        overpass_query = f"""
        [out:json][timeout:5];
        (
          node(around:{radius_m},{latitude},{longitude})["tourism"~"attraction|museum|gallery|viewpoint|monument"];
          node(around:{radius_m},{latitude},{longitude})["historic"~"monument|fort|palace|temple|memorial"];
          node(around:{min(radius_m, 5000)},{latitude},{longitude})["amenity"~"restaurant|cafe|marketplace"];
          node(around:{radius_m},{latitude},{longitude})["leisure"~"park|garden"];
        );
        out body 60;
        """
        resp = _request_with_retry(
            "POST",
            "https://overpass-api.de/api/interpreter",
            data={"data": overpass_query},
            headers={"User-Agent": settings.NOMINATIM_USER_AGENT},
            timeout=5.5,
            retries=0,
        )
    else:
        resp = None
    places: list[dict] = []
    seen_names: set[str] = set()
    if resp is not None and resp.status_code == 200:
        overpass_ok = True
        elements = resp.json().get("elements", [])
        for el in elements:
            tags = el.get("tags", {})
            name = (tags.get("name:en") or tags.get("name") or "").strip()
            if not name:
                continue
            cat = _map_osm_tags_to_category(tags)
            if cat_filter != "All" and cat != cat_filter:
                continue
            norm = name.lower()
            if norm in seen_names:
                continue
            seen_names.add(norm)

            raw_lat = el.get("lat") if el.get("lat") is not None else el.get("center", {}).get("lat")
            raw_lon = el.get("lon") if el.get("lon") is not None else el.get("center", {}).get("lon")
            if raw_lat is None or raw_lon is None:
                continue

            plat = round(float(raw_lat), 6)
            plon = round(float(raw_lon), 6)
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
                    "external_id": f"osm-{el.get('type', 'n')}-{el['id']}",
                    "name": name,
                    "category": cat,
                    "address": address,
                    "latitude": plat,
                    "longitude": plon,
                    "distance_km": dist,
                    "provider": "OpenStreetMap Overpass",
                    "rating": None,
                    "opening_hours": tags.get("opening_hours"),
                    "phone": tags.get("phone") or tags.get("contact:phone"),
                    "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={plat},{plon}",
                }
            )

    provider_label = "OpenStreetMap Overpass"
    nominatim_ok = False
    if not places:
        # 2. Reliable OpenStreetMap Nominatim bounded viewbox fallback when Overpass is slow/502/empty
        places, nominatim_ok = _find_nearby_via_nominatim(
            latitude=latitude,
            longitude=longitude,
            radius_km=radius_km,
            category=cat_filter,
            limit=limit,
        )
        if nominatim_ok:
            provider_label = "OpenStreetMap Nominatim"

    if not places and not overpass_ok and not nominatim_ok:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Nearby location services are temporarily unreachable. Please try again.",
        )

    places.sort(key=lambda x: x["distance_km"])
    result = {
        "provider": provider_label,
        "google_places_configured": google_configured,
        "origin_latitude": latitude,
        "origin_longitude": longitude,
        "radius_km": radius_km,
        "places": places[:limit],
    }
    _cache_set(cache_key, result)
    return result


def find_services_along_route(
    points: list[dict],
    radius_km: float = 5.0,
    category: Optional[str] = None,
    limit: int = 24,
) -> dict:
    """Sample up to 4 points along a route and return deduplicated nearby essential services."""
    if not points:
        return {
            "provider": "None",
            "google_places_configured": bool(settings.GOOGLE_MAPS_API_KEY),
            "origin_latitude": 0.0,
            "origin_longitude": 0.0,
            "radius_km": radius_km,
            "places": [],
        }

    if len(points) <= 3:
        sample_pts = points
    else:
        idxs = sorted({0, len(points) // 3, (2 * len(points)) // 3, len(points) - 1})
        sample_pts = [points[i] for i in idxs]

    merged: dict[str, dict] = {}
    provider_used = "OpenStreetMap Nominatim"
    for pt in sample_pts:
        res = find_nearby_places_accurate(
            latitude=float(pt["latitude"]),
            longitude=float(pt["longitude"]),
            radius_km=radius_km,
            category=category,
            limit=10,
        )
        provider_used = res.get("provider", provider_used)
        for p in res.get("places", []):
            key = p["name"].strip().lower()
            min_dist = min(
                haversine_km(float(sp["latitude"]), float(sp["longitude"]), p["latitude"], p["longitude"])
                for sp in sample_pts
            )
            p_copy = dict(p)
            p_copy["distance_km"] = min_dist
            if key not in merged or min_dist < merged[key]["distance_km"]:
                merged[key] = p_copy

    places = sorted(merged.values(), key=lambda x: x["distance_km"])[:limit]
    return {
        "provider": provider_used,
        "google_places_configured": bool(settings.GOOGLE_MAPS_API_KEY),
        "origin_latitude": float(points[0]["latitude"]),
        "origin_longitude": float(points[0]["longitude"]),
        "radius_km": radius_km,
        "places": places,
    }


def calculate_route_osrm(waypoints: list[dict], mode: str = "driving") -> dict:
    """Calculate real road distance and travel duration between waypoints via Google Directions or OSRM."""
    travel_mode = mode if mode in ("driving", "walking", "cycling") else "driving"
    straight_total = 0.0
    for idx in range(len(waypoints) - 1):
        w1, w2 = waypoints[idx], waypoints[idx + 1]
        straight_total += haversine_km(
            float(w1["latitude"]), float(w1["longitude"]), float(w2["latitude"]), float(w2["longitude"])
        )
    straight_total = round(straight_total, 2)

    if len(waypoints) < 2:
        return {
            "mode": "none",
            "travel_mode": travel_mode,
            "provider": "No route needed",
            "total_distance_km": 0.0,
            "straight_line_km": 0.0,
            "total_duration_minutes": 0,
            "legs": [],
            "geometry": [[float(w["latitude"]), float(w["longitude"])] for w in waypoints],
        }

    coord_str = ";".join(f"{round(float(w['longitude']), 6)},{round(float(w['latitude']), 6)}" for w in waypoints)
    cache_key = f"osrm_route:{travel_mode}:{coord_str}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached

    if settings.GOOGLE_MAPS_API_KEY:
        g_mode = {"driving": "driving", "walking": "walking", "cycling": "bicycling"}[travel_mode]
        origin_str = f"{waypoints[0]['latitude']},{waypoints[0]['longitude']}"
        dest_str = f"{waypoints[-1]['latitude']},{waypoints[-1]['longitude']}"
        wp_param = (
            "|".join(f"{w['latitude']},{w['longitude']}" for w in waypoints[1:-1])
            if len(waypoints) > 2
            else None
        )
        g_params = {
            "origin": origin_str,
            "destination": dest_str,
            "mode": g_mode,
            "key": settings.GOOGLE_MAPS_API_KEY,
        }
        if wp_param:
            g_params["waypoints"] = wp_param
        g_resp = _request_with_retry(
            "GET",
            "https://maps.googleapis.com/maps/api/directions/json",
            params=g_params,
            timeout=6.0,
        )
        if g_resp is not None and g_resp.status_code == 200:
            g_data = g_resp.json()
            if g_data.get("status") == "OK" and g_data.get("routes"):
                route = g_data["routes"][0]
                legs = []
                tot_m = 0
                tot_s = 0
                for idx, leg in enumerate(route.get("legs", [])):
                    d_m = leg.get("distance", {}).get("value", 0)
                    d_s = leg.get("duration", {}).get("value", 0)
                    tot_m += d_m
                    tot_s += d_s
                    legs.append(
                        {
                            "from_index": idx,
                            "to_index": idx + 1,
                            "distance_km": round(d_m / 1000.0, 2),
                            "duration_minutes": max(1, round(d_s / 60.0)),
                            "mode": "road",
                        }
                    )
                result = {
                    "mode": "road",
                    "travel_mode": travel_mode,
                    "provider": "Google Maps Directions API",
                    "total_distance_km": round(tot_m / 1000.0, 2),
                    "straight_line_km": straight_total,
                    "total_duration_minutes": max(1, round(tot_s / 60.0)),
                    "legs": legs,
                    "geometry": [[float(w["latitude"]), float(w["longitude"])] for w in waypoints],
                }
                _cache_set(cache_key, result)
                return result

    osrm_profile = {"driving": "driving", "walking": "foot", "cycling": "bike"}[travel_mode]
    resp = _request_with_retry(
        "GET",
        f"https://router.project-osrm.org/route/v1/{osrm_profile}/{coord_str}",
        params={"overview": "simplified", "geometries": "geojson", "steps": "false"},
        headers={"User-Agent": settings.NOMINATIM_USER_AGENT},
        timeout=7.0,
        retries=1,
    )
    if resp is not None and resp.status_code == 200:
        data = resp.json()
        routes = data.get("routes") or []
        if data.get("code") == "Ok" and routes:
            route = routes[0]
            legs = []
            for idx, leg in enumerate(route.get("legs", [])):
                legs.append(
                    {
                        "from_index": idx,
                        "to_index": idx + 1,
                        "distance_km": round(float(leg.get("distance", 0.0)) / 1000.0, 2),
                        "duration_minutes": max(1, round(float(leg.get("duration", 0.0)) / 60.0)),
                        "mode": "road",
                    }
                )
            coords = route.get("geometry", {}).get("coordinates", [])
            geometry = [[round(float(c[1]), 6), round(float(c[0]), 6)] for c in coords]
            total_km = round(float(route.get("distance", 0.0)) / 1000.0, 2)
            raw_dur_min = max(1, round(float(route.get("duration", 0.0)) / 60.0))
            # Public router.project-osrm.org only hosts the car graph; scale duration realistically for foot/bike
            if travel_mode == "walking":
                total_dur_min = max(1, round((total_km / 4.8) * 60.0))
                for leg in legs:
                    leg["duration_minutes"] = max(1, round((leg["distance_km"] / 4.8) * 60.0))
            elif travel_mode == "cycling":
                total_dur_min = max(1, round((total_km / 16.0) * 60.0))
                for leg in legs:
                    leg["duration_minutes"] = max(1, round((leg["distance_km"] / 16.0) * 60.0))
            else:
                total_dur_min = raw_dur_min
            result = {
                "mode": "road",
                "travel_mode": travel_mode,
                "provider": f"OSRM Road Routing ({travel_mode})",
                "total_distance_km": total_km,
                "straight_line_km": straight_total,
                "total_duration_minutes": total_dur_min,
                "legs": legs,
                "geometry": geometry,
            }
            _cache_set(cache_key, result)
            return result

    speed_kmh = {"driving": 36.0, "walking": 4.8, "cycling": 15.0}[travel_mode]
    legs = []
    total_km = 0.0
    total_min = 0
    geometry = []
    for idx in range(len(waypoints)):
        w1 = waypoints[idx]
        geometry.append([round(float(w1["latitude"]), 6), round(float(w1["longitude"]), 6)])
        if idx == len(waypoints) - 1:
            continue
        w2 = waypoints[idx + 1]
        straight_km = haversine_km(float(w1["latitude"]), float(w1["longitude"]), float(w2["latitude"]), float(w2["longitude"]))
        est_road_km = round(straight_km * 1.3, 2)
        est_min = max(5, round((est_road_km / speed_kmh) * 60.0))
        total_km += est_road_km
        total_min += est_min
        legs.append(
            {
                "from_index": idx,
                "to_index": idx + 1,
                "distance_km": est_road_km,
                "duration_minutes": est_min,
                "mode": "straight_line_estimate",
            }
        )

    return {
        "mode": "straight_line_estimate",
        "travel_mode": travel_mode,
        "provider": "Haversine Straight-Line Estimate (Road router unavailable)",
        "total_distance_km": round(total_km, 2),
        "straight_line_km": straight_total,
        "total_duration_minutes": total_min,
        "legs": legs,
        "geometry": geometry,
    }
