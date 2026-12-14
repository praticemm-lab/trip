import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import pyotp
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./test_raahi_trips.db"

from app.core.rate_limit import otp_rate_limiter  # noqa: E402
from app.database.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.location_service import haversine_km  # noqa: E402


def setup_module(_module):
    otp_rate_limiter._attempts.clear()
    otp_rate_limiter._lockouts.clear()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def teardown_module(_module):
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if os.path.exists("test_raahi_trips.db"):
        os.remove("test_raahi_trips.db")


client = TestClient(app)


def _get_auth_headers(email: str = "priya@raahi.in", name: str = "Priya Nair") -> dict[str, str]:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "Password@2026",
            "confirm_password": "Password@2026",
            "country_code": "IN",
            "date_of_birth": "1996-04-20",
            "accepted_privacy_policy": True,
            "privacy_policy_version": "2026-12-v1",
        },
    )
    if reg.status_code == 201:
        setup_token = reg.json()["setup_token"]
        setup = client.post(f"/api/v1/2fa/setup?setup_token={setup_token}")
        code = pyotp.TOTP(setup.json()["secret"]).now()
        ver = client.post("/api/v1/2fa/verify-setup", json={"code": code, "setup_token": setup_token})
        assert ver.status_code == 200, ver.text
        return {"Authorization": f"Bearer {ver.json()['access_token']}"}

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password@2026", "country_code": "IN"},
    ).json()
    if login.get("requires_2fa_setup") and login.get("setup_token"):
        setup_token = login["setup_token"]
        setup = client.post(f"/api/v1/2fa/setup?setup_token={setup_token}")
        code = pyotp.TOTP(setup.json()["secret"]).now()
        ver = client.post("/api/v1/2fa/verify-setup", json={"code": code, "setup_token": setup_token})
        assert ver.status_code == 200, ver.text
        return {"Authorization": f"Bearer {ver.json()['access_token']}"}
    return {"Authorization": f"Bearer {login['access_token']}"}


def test_haversine_distance_accuracy():
    # Bengaluru MG Road to Lalbagh ~ 3.4 km
    dist = haversine_km(12.9756, 77.6066, 12.9507, 77.5848)
    assert 2.5 < dist < 4.5


def _ist_date(offset_days: int) -> str:
    return (datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=offset_days)).isoformat()


def test_trip_dates_reorganisation_pricing_and_delete():
    headers = _get_auth_headers()

    # 1. Past start_date & invalid date range rejected
    past_trip = client.post(
        "/api/v1/trips",
        json={
            "title": "Past Dates",
            "destination": "Jaipur",
            "days": 3,
            "start_date": "2020-01-01",
            "end_date": "2020-01-03",
        },
        headers=headers,
    )
    assert past_trip.status_code == 400

    bad_trip = client.post(
        "/api/v1/trips",
        json={
            "title": "Invalid Dates",
            "destination": "Jaipur",
            "days": 3,
            "start_date": _ist_date(10),
            "end_date": _ist_date(5),
        },
        headers=headers,
    )
    assert bad_trip.status_code == 400

    # 2. Valid date range computes days=4 (today+5..today+8)
    trip_res = client.post(
        "/api/v1/trips",
        json={
            "title": "Jaipur Heritage",
            "destination": "Jaipur",
            "days": 1,
            "start_date": _ist_date(5),
            "end_date": _ist_date(8),
            "budget_inr": 18000,
        },
        headers=headers,
    )
    assert trip_res.status_code == 201
    trip = trip_res.json()
    assert trip["days"] == 4
    trip_id = trip["id"]

    # 3. Add places manually with explicit coords to avoid external network dependency
    for name, cat, lat, lon in [
        ("Hawa Mahal", "Landmark", 26.9239, 75.8267),
        ("Amer Fort", "Landmark", 26.9855, 75.8513),
        ("Albert Hall Museum", "Museum", 26.9116, 75.8195),
        ("Johari Bazaar", "Market", 26.9196, 75.8279),
    ]:
        p = client.post(
            f"/api/v1/trips/{trip_id}/places",
            json={"name": name, "category": cat, "source": "manual", "latitude": lat, "longitude": lon},
            headers=headers,
        )
        assert p.status_code == 201

    # 4. Duplicate place warning (409)
    dup = client.post(
        f"/api/v1/trips/{trip_id}/places",
        json={"name": "hawa mahal", "category": "Landmark", "source": "manual"},
        headers=headers,
    )
    assert dup.status_code == 409

    # 5. Generate 4-day itinerary
    gen = client.post(f"/api/v1/trips/{trip_id}/itinerary/generate", headers=headers)
    assert gen.status_code == 200
    assert len(gen.json()) == 4
    assert any(item["day_number"] == 4 for item in gen.json())

    # 7. Reduce end_date to 2 days -> all 4 stops must be reorganised into Days 1..2, not dropped!
    upd = client.patch(
        f"/api/v1/trips/{trip_id}",
        json={"start_date": _ist_date(5), "end_date": _ist_date(6)},
        headers=headers,
    )
    assert upd.status_code == 200
    updated_trip = upd.json()
    assert updated_trip["days"] == 2
    assert len(updated_trip["itinerary_items"]) == 4
    assert all(1 <= item["day_number"] <= 2 for item in updated_trip["itinerary_items"])
    assert len(updated_trip["places"]) == 4
    assert updated_trip["pricing_breakdown"]["days"] == 2

    # 8. Delete trip and verify 404 after deletion
    del_res = client.delete(f"/api/v1/trips/{trip_id}", headers=headers)
    assert del_res.status_code == 204
    after_del = client.get(f"/api/v1/trips/{trip_id}", headers=headers)
    assert after_del.status_code == 404


def test_duration_reduction_expansion_pricing_and_ownership():
    headers = _get_auth_headers("ananya@raahi.in", "Ananya Rao")

    # Create 7-day trip with 7 places across Bengaluru
    res = client.post(
        "/api/v1/trips",
        json={
            "title": "Bengaluru Week",
            "destination": "Bengaluru",
            "days": 7,
            "travellers_count": 2,
            "origin_city": "Mumbai",
            "budget_inr": 60000,
        },
        headers=headers,
    )
    assert res.status_code == 201
    trip = res.json()
    trip_id = trip["id"]
    initial_total = trip["pricing_breakdown"]["total_estimated_inr"]
    assert trip["pricing_breakdown"]["intercity_travel_inr"] > 0

    places = [
        ("Lalbagh Botanical Garden", "Nature", 12.9507, 77.5848),
        ("Cubbon Park", "Nature", 12.9764, 77.5929),
        ("Bangalore Palace", "Landmark", 12.9988, 77.5921),
        ("ISKCON Temple", "Landmark", 13.0098, 77.5511),
        ("Visvesvaraya Museum", "Museum", 12.9752, 77.5963),
        ("VV Puram Food Street", "Food", 12.9482, 77.5754),
        ("Commercial Street", "Market", 12.9822, 77.6083),
    ]
    for name, cat, lat, lon in places:
        p = client.post(
            f"/api/v1/trips/{trip_id}/places",
            json={"name": name, "category": cat, "source": "manual", "latitude": lat, "longitude": lon},
            headers=headers,
        )
        assert p.status_code == 201

    gen = client.post(f"/api/v1/trips/{trip_id}/itinerary/generate", headers=headers)
    assert gen.status_code == 200
    assert len(gen.json()) == 7

    # Reduce 7 -> 5 -> 3 -> 2 -> 1 -> 4 days; all 7 places must stay preserved and reorganised
    for next_days in (5, 3, 2, 1, 4):
        upd = client.patch(f"/api/v1/trips/{trip_id}", json={"days": next_days}, headers=headers)
        assert upd.status_code == 200
        body = upd.json()
        assert body["days"] == next_days
        assert len(body["itinerary_items"]) == 7
        assert all(1 <= it["day_number"] <= next_days for it in body["itinerary_items"])
        if next_days == 1:
            # 7 places in 1 day triggers packed-schedule warning
            assert body["scheduling_warnings"] is not None

    # Update travellers_count 2 -> 4 and verify pricing scales up
    upd_trav = client.patch(f"/api/v1/trips/{trip_id}", json={"travellers_count": 4}, headers=headers)
    assert upd_trav.status_code == 200
    assert upd_trav.json()["pricing_breakdown"]["total_estimated_inr"] > initial_total

    # Cross-user ownership check
    headers2 = _get_auth_headers("rohan@raahi.in", "Rohan Mehta")
    assert client.get(f"/api/v1/trips/{trip_id}", headers=headers2).status_code == 404
    assert client.patch(f"/api/v1/trips/{trip_id}", json={"days": 3}, headers=headers2).status_code == 404

    # States (28 states + 8 UTs = 36) & Route calculation
    states_res = client.get("/api/v1/locations/states", headers=headers)
    assert states_res.status_code == 200
    states = states_res.json()
    assert len(states) == 36
    for required_region in (
        "Karnataka", "Kerala", "Maharashtra", "Rajasthan",
        "Assam", "Delhi (NCT)", "Jammu and Kashmir", "Ladakh",
        "Andaman and Nicobar Islands", "Lakshadweep", "Puducherry",
    ):
        assert required_region in states

    # Dynamic budget estimate tests: 2 -> 3 -> 5 -> 2 days, travellers, destination, preferences
    est2 = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Jaipur", "destination_state": "Rajasthan", "days": 2, "travellers_count": 2, "origin_city": "Mumbai"},
        headers=headers,
    ).json()
    est3 = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Jaipur", "destination_state": "Rajasthan", "days": 3, "travellers_count": 2, "origin_city": "Mumbai"},
        headers=headers,
    ).json()
    est5 = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Jaipur", "destination_state": "Rajasthan", "days": 5, "travellers_count": 2, "origin_city": "Mumbai"},
        headers=headers,
    ).json()
    est2_again = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Jaipur", "destination_state": "Rajasthan", "days": 2, "travellers_count": 2, "origin_city": "Mumbai"},
        headers=headers,
    ).json()
    assert est2["total_estimated_inr"] < est3["total_estimated_inr"] < est5["total_estimated_inr"]
    assert est2_again["total_estimated_inr"] == est2["total_estimated_inr"]
    assert est2["fixed_cost_inr"] == est5["fixed_cost_inr"] > 0

    est_4trav = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Jaipur", "destination_state": "Rajasthan", "days": 3, "travellers_count": 4, "origin_city": "Mumbai"},
        headers=headers,
    ).json()
    assert est_4trav["total_estimated_inr"] > est3["total_estimated_inr"]

    est_ladakh = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Leh", "destination_state": "Ladakh", "days": 3, "travellers_count": 2, "origin_city": "Mumbai"},
        headers=headers,
    ).json()
    assert est_ladakh["total_estimated_inr"] > est3["total_estimated_inr"]

    est_luxury = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Jaipur", "destination_state": "Rajasthan", "days": 3, "travellers_count": 2, "preferences": "Luxury resort"},
        headers=headers,
    ).json()
    est_budget = client.post(
        "/api/v1/trips/estimate",
        json={"destination": "Jaipur", "destination_state": "Rajasthan", "days": 3, "travellers_count": 2, "preferences": "Budget hostel"},
        headers=headers,
    ).json()
    assert est_luxury["total_estimated_inr"] > est_budget["total_estimated_inr"]

    # Create trip with destination_state & coords and verify persisted budget + reopen + duration reduction
    saved_trip = client.post(
        "/api/v1/trips",
        json={
            "title": "Ladakh Expedition",
            "destination": "Leh",
            "destination_state": "Ladakh",
            "destination_latitude": 34.1526,
            "destination_longitude": 77.5771,
            "days": 5,
            "travellers_count": 2,
        },
        headers=headers,
    )
    assert saved_trip.status_code == 201
    sid = saved_trip.json()["id"]
    reopened = client.get(f"/api/v1/trips/{sid}", headers=headers).json()
    assert reopened["destination_state"] == "Ladakh"
    assert reopened["destination_latitude"] == 34.1526
    assert reopened["budget_inr"] == reopened["pricing_breakdown"]["total_estimated_inr"]

    reduced = client.patch(f"/api/v1/trips/{sid}", json={"days": 2}, headers=headers).json()
    assert reduced["days"] == 2
    assert reduced["budget_inr"] < reopened["budget_inr"]
    client.delete(f"/api/v1/trips/{sid}", headers=headers)

    route_res = client.post(
        "/api/v1/locations/route",
        json={
            "waypoints": [
                {"latitude": 12.9507, "longitude": 77.5848, "name": "Lalbagh"},
                {"latitude": 12.9764, "longitude": 77.5929, "name": "Cubbon Park"},
            ]
        },
        headers=headers,
    )
    assert route_res.status_code == 200
    route_data = route_res.json()
    assert route_data["total_distance_km"] > 0
    assert route_data["total_duration_minutes"] > 0
    assert route_data["mode"] in ("road", "straight_line_estimate")

    client.delete(f"/api/v1/trips/{trip_id}", headers=headers)


def test_past_dated_trip_can_be_edited_and_completed():
    from app.database.session import SessionLocal
    from app.models.models import Trip, User

    headers = _get_auth_headers("past@raahi.in", "Past Tester")
    me = client.get("/api/v1/auth/me", headers=headers).json()

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == me["id"]).first()
        assert user is not None
        past_trip = Trip(
            user_id=user.id,
            title="Old Goa Trip",
            destination="Goa",
            days=3,
            start_date="2020-01-10",
            end_date="2020-01-12",
            status="planned",
        )
        db.add(past_trip)
        db.commit()
        db.refresh(past_trip)
        past_id = past_trip.id
    finally:
        db.close()

    # Renaming a past-dated trip must succeed
    rename_res = client.patch(f"/api/v1/trips/{past_id}", json={"title": "Renamed Goa Trip"}, headers=headers)
    assert rename_res.status_code == 200
    assert rename_res.json()["title"] == "Renamed Goa Trip"

    # Marking a past-dated trip completed must succeed
    complete_res = client.patch(f"/api/v1/trips/{past_id}", json={"status": "completed"}, headers=headers)
    assert complete_res.status_code == 200
    assert complete_res.json()["status"] == "completed"

    # Changing start_date to a past date on an upcoming/planned trip must be rejected (400)
    upcoming = client.post(
        "/api/v1/trips",
        json={"title": "Upcoming Trip", "destination": "Jaipur", "days": 2},
        headers=headers,
    )
    assert upcoming.status_code == 201
    upcoming_id = upcoming.json()["id"]

    bad_patch = client.patch(
        f"/api/v1/trips/{upcoming_id}",
        json={"start_date": "2020-01-01", "end_date": "2020-01-02"},
        headers=headers,
    )
    assert bad_patch.status_code == 400

    client.delete(f"/api/v1/trips/{past_id}", headers=headers)
    client.delete(f"/api/v1/trips/{upcoming_id}", headers=headers)


def test_travel_mode_and_route_distance_pricing():
    headers = _get_auth_headers("mode@raahi.in", "Mode Tester")
    base_payload = {
        "title": "Mode Comparison",
        "destination": "Mysuru",
        "destination_state": "Karnataka",
        "destination_latitude": 12.2958,
        "destination_longitude": 76.6394,
        "origin_city": "Bengaluru",
        "origin_latitude": 12.9716,
        "origin_longitude": 77.5946,
        "route_distance_km": 145.0,
        "days": 2,
        "travellers_count": 2,
        "vehicle_mileage_kmpl": 15.0,
        "fuel_price_inr": 102.0,
    }

    created_ids = []
    results = {}
    for mode in ("walking", "bus", "car"):
        res = client.post(
            "/api/v1/trips",
            json={**base_payload, "travel_mode": mode},
            headers=headers,
        )
        assert res.status_code == 201
        data = res.json()
        created_ids.append(data["id"])
        results[mode] = data["pricing_breakdown"]["intercity_travel_inr"]

    assert results["walking"] == 0
    assert results["bus"] == 812
    assert results["car"] > results["bus"] > 0

    for tid in created_ids:
        client.delete(f"/api/v1/trips/{tid}", headers=headers)


def test_round_trip_fuel_cost():
    from app.services.trip_service import calculate_pricing_estimate

    est = calculate_pricing_estimate(
        days=3,
        travellers_count=2,
        destination="ACS College of Engineering",
        origin_city="Subramanyapura",
        travel_mode="bike",
        route_distance_km=11.47,
        vehicle_mileage_kmpl=45.0,
        fuel_price_inr=102.0,
    )
    assert est["intercity_travel_inr"] == 52
    assert "round-trip bike fuel" in est["fee_basis"]


def test_local_trip_excludes_stay_by_default():
    from app.services.trip_service import calculate_pricing_estimate

    local = calculate_pricing_estimate(
        days=3,
        travellers_count=2,
        destination="ACS College of Engineering",
        origin_city="Subramanyapura",
        travel_mode="bike",
        route_distance_km=11.47,
        vehicle_mileage_kmpl=45.0,
        fuel_price_inr=102.0,
    )
    assert local["is_local_trip"] is True
    assert local["stay_inr"] == 0
    assert local["destination_tier"] == "Local trip - no hotel stay included"

    long_trip = calculate_pricing_estimate(
        days=3,
        travellers_count=2,
        destination="Jaipur",
        origin_city="Delhi",
        travel_mode="car",
        route_distance_km=400.0,
    )
    assert long_trip["is_local_trip"] is False
    assert long_trip["stay_inr"] > 0

    local_with_stay = calculate_pricing_estimate(
        days=3,
        travellers_count=2,
        destination="ACS College of Engineering",
        origin_city="Subramanyapura",
        travel_mode="bike",
        route_distance_km=11.47,
        include_stay=True,
    )
    assert local_with_stay["is_local_trip"] is True
    assert local_with_stay["stay_inr"] > 0


def test_ocr_upload_rejects_oversized_and_invalid_images():
    headers = _get_auth_headers("ocr@raahi.in", "OCR Tester")
    trip_res = client.post(
        "/api/v1/trips",
        json={"title": "OCR Test Trip", "destination": "Jaipur", "days": 2},
        headers=headers,
    )
    assert trip_res.status_code == 201
    trip_id = trip_res.json()["id"]

    # > 8 MB upload -> 413
    oversized = b"\x89PNG\r\n\x1a\n" + (b"0" * (8 * 1024 * 1024 + 1024))
    res_413 = client.post(
        f"/api/v1/trips/{trip_id}/places/ocr-extract",
        files={"file": ("big.png", oversized, "image/png")},
        headers=headers,
    )
    assert res_413.status_code == 413

    # Corrupt image -> 400 with generic message
    res_400 = client.post(
        f"/api/v1/trips/{trip_id}/places/ocr-extract",
        files={"file": ("bad.png", b"not-a-valid-image", "image/png")},
        headers=headers,
    )
    assert res_400.status_code == 400
    assert res_400.json()["detail"] == "Could not read image file."

    client.delete(f"/api/v1/trips/{trip_id}", headers=headers)


def test_search_locations_uses_real_address_state_not_requested_state(monkeypatch):
    from types import SimpleNamespace
    from app.services import location_service

    def fake_request(_method, _url, **_kwargs):
        return SimpleNamespace(
            status_code=200,
            json=lambda: [
                {
                    "name": "Hampi",
                    "display_name": "Hampi, Vijayanagara, Karnataka, India",
                    "lat": "15.3350",
                    "lon": "76.4600",
                    "address": {"state": "Karnataka"},
                }
            ],
        )

    monkeypatch.setattr(location_service, "_request_with_retry", fake_request)
    monkeypatch.setattr(location_service.settings, "GOOGLE_MAPS_API_KEY", "")
    results = location_service.search_locations_india("Hampi", limit=5, state=None)
    assert len(results) == 1
    assert results[0]["state"] == "Karnataka"


def test_local_day_trip_college_and_attraction_pricing_acceptance():
    from app.services.trip_service import calculate_pricing_estimate

    # 1. College destination, 1 day, bike -> entry fees == 0, transit == 0, food == 300, fuel == 77
    bike = calculate_pricing_estimate(
        days=1,
        travellers_count=2,
        destination="APS College Somanahalli",
        origin_city="Subramanyapura",
        travel_mode="bike",
        route_distance_km=16.98,
        vehicle_mileage_kmpl=45.0,
        fuel_price_inr=102.0,
        preferences="Heritage landmarks, local food",
    )
    assert bike["is_local_day_trip"] is True
    assert bike["destination_category"] == "errand/institution"
    assert bike["entry_fees_inr"] == 0
    assert bike["local_transport_inr"] == 0
    assert bike["food_inr"] == 300
    assert bike["intercity_travel_inr"] == 77

    bike_park = calculate_pricing_estimate(
        days=1,
        travellers_count=2,
        destination="APS College Somanahalli",
        origin_city="Subramanyapura",
        travel_mode="bike",
        route_distance_km=16.98,
        vehicle_mileage_kmpl=45.0,
        fuel_price_inr=102.0,
        include_parking=True,
    )
    assert bike_park["parking_inr"] == 30
    assert bike_park["total_estimated_inr"] == 407
    assert bike_park["estimated_min_inr"] == 350
    assert bike_park["estimated_max_inr"] == 480

    # 2. Same trip with car selected -> fuel == 231, changing mode changes only fuel/transport line
    car = calculate_pricing_estimate(
        days=1,
        travellers_count=2,
        destination="APS College Somanahalli",
        origin_city="Subramanyapura",
        travel_mode="car",
        route_distance_km=16.98,
        vehicle_mileage_kmpl=15.0,
        fuel_price_inr=102.0,
        preferences="Heritage landmarks, local food",
    )
    assert car["intercity_travel_inr"] == 231
    assert car["food_inr"] == bike["food_inr"]
    assert car["local_transport_inr"] == bike["local_transport_inr"]
    assert car["entry_fees_inr"] == bike["entry_fees_inr"]

    # 3. Attraction ("Lalbagh Botanical Garden") -> entry fees > 0
    attraction = calculate_pricing_estimate(
        days=1,
        travellers_count=2,
        destination="Lalbagh Botanical Garden",
        origin_city="Subramanyapura",
        travel_mode="car",
        route_distance_km=12.0,
    )
    assert attraction["destination_category"] == "attraction"
    assert attraction["entry_fees_inr"] > 0

    # 4. Changing preferences text does not change the total
    luxury_prefs = calculate_pricing_estimate(
        days=1,
        travellers_count=2,
        destination="APS College Somanahalli",
        origin_city="Subramanyapura",
        travel_mode="car",
        route_distance_km=16.98,
        preferences="5-star luxury resort private cab",
    )
    assert luxury_prefs["total_estimated_inr"] == car["total_estimated_inr"]

    # 5. Multi-day trip with hotel still uses existing higher-cost tier
    multi_day = calculate_pricing_estimate(
        days=3,
        travellers_count=2,
        destination="Jaipur",
        origin_city="Delhi",
        travel_mode="car",
        route_distance_km=280.0,
    )
    assert multi_day["is_local_day_trip"] is False
    assert multi_day["stay_inr"] > 0
    assert multi_day["food_inr"] > 1000


def test_karnataka_public_transport_and_metro_fares():
    from app.config.karnataka_fares import KARNATAKA_FARES, estimate_metro_fare_per_person
    from app.services.trip_service import calculate_pricing_estimate

    assert KARNATAKA_FARES["lastUpdated"] == "12 Dec 2026"
    assert "feb_2025" in KARNATAKA_FARES["metro"]["versions"]
    assert "feb_2026_proposed" in KARNATAKA_FARES["metro"]["versions"]
    assert estimate_metro_fare_per_person(14.5) == 60
    assert estimate_metro_fare_per_person(16.98) == 70

    # Bengaluru -> Mysuru (145 km), Public transport -> ~203 one-way per person (203 * 2 * 2 = 812 round trip for 2)
    mysuru_bus = calculate_pricing_estimate(
        days=2,
        travellers_count=2,
        destination="Mysuru",
        origin_city="Bengaluru",
        travel_mode="public_transport",
        route_distance_km=145.0,
    )
    assert mysuru_bus["intercity_travel_inr"] == 812
    assert mysuru_bus["local_transport_inr"] == 0

    # Switching mode changes only travel-cost line on local day trip
    metro_local = calculate_pricing_estimate(
        days=1,
        travellers_count=2,
        destination="APS College Somanahalli",
        origin_city="Subramanyapura",
        travel_mode="metro",
        route_distance_km=16.98,
    )
    assert metro_local["intercity_travel_inr"] == 70 * 2 * 2
    assert metro_local["local_transport_inr"] == 0
    assert metro_local["food_inr"] == 300
    assert metro_local["entry_fees_inr"] == 0
