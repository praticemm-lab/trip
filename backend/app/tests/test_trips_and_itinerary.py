import io
import os
from PIL import Image, ImageDraw
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./test_raahi_trips.db"

from app.database.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.location_service import haversine_km  # noqa: E402


def setup_module(_module):
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def teardown_module(_module):
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if os.path.exists("test_raahi_trips.db"):
        os.remove("test_raahi_trips.db")


client = TestClient(app)


def _get_auth_headers() -> dict[str, str]:
    client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Priya Nair",
            "email": "priya@raahi.in",
            "password": "Password@2026",
            "confirm_password": "Password@2026",
            "country_code": "IN",
        },
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "priya@raahi.in", "password": "Password@2026", "country_code": "IN"},
    )
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_haversine_distance_accuracy():
    # Bengaluru MG Road to Lalbagh ~ 3.4 km
    dist = haversine_km(12.9756, 77.6066, 12.9507, 77.5848)
    assert 2.5 < dist < 4.5


def test_trip_dates_trimming_ocr_and_delete():
    headers = _get_auth_headers()

    # 1. Invalid date range rejected
    bad_trip = client.post(
        "/api/v1/trips",
        json={
            "title": "Invalid Dates",
            "destination": "Jaipur",
            "days": 3,
            "start_date": "2026-12-15",
            "end_date": "2026-12-10",
        },
        headers=headers,
    )
    assert bad_trip.status_code == 400

    # 2. Valid date range computes days=4 (Dec 10..13)
    trip_res = client.post(
        "/api/v1/trips",
        json={
            "title": "Jaipur Heritage",
            "destination": "Jaipur",
            "days": 1,
            "start_date": "2026-12-10",
            "end_date": "2026-12-13",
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

    # 5. Real RapidOCR extraction on an image with drawn text
    img = Image.new("RGB", (480, 180), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.text((24, 30), "Hawa Mahal", fill=(20, 20, 20))
    draw.text((24, 90), "Johari Bazaar", fill=(20, 20, 20))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    ocr_res = client.post(
        f"/api/v1/trips/{trip_id}/places/ocr-extract",
        files={"file": ("travel_notes.png", buf, "image/png")},
        headers=headers,
    )
    assert ocr_res.status_code == 200
    assert "RapidOCR" in ocr_res.json()["engine"]

    # 6. Generate 4-day itinerary
    gen = client.post(f"/api/v1/trips/{trip_id}/itinerary/generate", headers=headers)
    assert gen.status_code == 200
    assert len(gen.json()) == 4
    assert any(item["day_number"] == 4 for item in gen.json())

    # 7. Reduce end_date to 2 days (Dec 10..11) -> excess Day 3 & 4 items must be trimmed!
    upd = client.patch(
        f"/api/v1/trips/{trip_id}",
        json={"start_date": "2026-12-10", "end_date": "2026-12-11"},
        headers=headers,
    )
    assert upd.status_code == 200
    updated_trip = upd.json()
    assert updated_trip["days"] == 2
    assert all(item["day_number"] <= 2 for item in updated_trip["itinerary_items"])
    assert len(updated_trip["places"]) == 4

    # 8. Delete trip and verify 404 after deletion
    del_res = client.delete(f"/api/v1/trips/{trip_id}", headers=headers)
    assert del_res.status_code == 204
    after_del = client.get(f"/api/v1/trips/{trip_id}", headers=headers)
    assert after_del.status_code == 404
