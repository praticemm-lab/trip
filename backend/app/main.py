from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.config.settings import get_settings
from app.core.security import validate_security_startup
from app.database.session import Base, engine
from app.routers import auth, itinerary, locations, places, trips, two_factor, users

settings = get_settings()


def _datetime_column_type(dialect_name: str) -> str:
    return "TIMESTAMP WITH TIME ZONE" if dialect_name == "postgresql" else "DATETIME"


def _ensure_migrations() -> None:
    insp = inspect(engine)
    dt_type = _datetime_column_type(engine.dialect.name)
    if insp.has_table("users"):
        user_cols = {c["name"] for c in insp.get_columns("users")}
        user_migrations = [
            ("date_of_birth", "ALTER TABLE users ADD COLUMN date_of_birth VARCHAR(16)"),
            ("privacy_policy_version", "ALTER TABLE users ADD COLUMN privacy_policy_version VARCHAR(32)"),
            ("privacy_policy_accepted_at", f"ALTER TABLE users ADD COLUMN privacy_policy_accepted_at {dt_type}"),
        ]
        with engine.begin() as conn:
            for col_name, ddl in user_migrations:
                if col_name not in user_cols:
                    conn.execute(text(ddl))

    if insp.has_table("trips"):
        cols = {c["name"] for c in insp.get_columns("trips")}
        migrations = [
            ("end_date", "ALTER TABLE trips ADD COLUMN end_date VARCHAR(32)"),
            ("travellers_count", "ALTER TABLE trips ADD COLUMN travellers_count INTEGER NOT NULL DEFAULT 2"),
            ("origin_city", "ALTER TABLE trips ADD COLUMN origin_city VARCHAR(120)"),
            ("scheduling_warnings", "ALTER TABLE trips ADD COLUMN scheduling_warnings TEXT"),
            ("destination_state", "ALTER TABLE trips ADD COLUMN destination_state VARCHAR(120)"),
            ("destination_latitude", "ALTER TABLE trips ADD COLUMN destination_latitude FLOAT"),
            ("destination_longitude", "ALTER TABLE trips ADD COLUMN destination_longitude FLOAT"),
            ("origin_latitude", "ALTER TABLE trips ADD COLUMN origin_latitude FLOAT"),
            ("origin_longitude", "ALTER TABLE trips ADD COLUMN origin_longitude FLOAT"),
            ("travel_mode", "ALTER TABLE trips ADD COLUMN travel_mode VARCHAR(24) DEFAULT 'driving'"),
            ("route_distance_km", "ALTER TABLE trips ADD COLUMN route_distance_km FLOAT"),
            ("vehicle_mileage_kmpl", "ALTER TABLE trips ADD COLUMN vehicle_mileage_kmpl FLOAT"),
            ("fuel_price_inr", "ALTER TABLE trips ADD COLUMN fuel_price_inr FLOAT"),
        ]
        with engine.begin() as conn:
            for col_name, ddl in migrations:
                if col_name not in cols:
                    conn.execute(text(ddl))

    if insp.has_table("itinerary_items"):
        item_cols = {c["name"] for c in insp.get_columns("itinerary_items")}
        item_migrations = [
            ("distance_from_prev_km", "ALTER TABLE itinerary_items ADD COLUMN distance_from_prev_km FLOAT"),
            ("travel_time_minutes", "ALTER TABLE itinerary_items ADD COLUMN travel_time_minutes INTEGER"),
            ("route_mode", "ALTER TABLE itinerary_items ADD COLUMN route_mode VARCHAR(32)"),
        ]
        with engine.begin() as conn:
            for col_name, ddl in item_migrations:
                if col_name not in item_cols:
                    conn.execute(text(ddl))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    validate_security_startup()
    Base.metadata.create_all(bind=engine)
    _ensure_migrations()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="AI-Based Smart Trip Planner with Automated Day-Wise Itinerary Generation, OCR Place Extraction, and Google Authenticator 2FA.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Session-Invalid", "X-Gmp-Quota-Exceeded"],
)


@app.get("/api/v1/health")
def health():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "country": settings.ALLOWED_COUNTRY_CODE,
        "locale": settings.DEFAULT_LOCALE,
        "timezone": settings.DEFAULT_TIMEZONE,
        "currency": settings.DEFAULT_CURRENCY,
    }


app.include_router(auth.router, prefix="/api/v1")
app.include_router(two_factor.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(trips.router, prefix="/api/v1")
app.include_router(places.router, prefix="/api/v1")
app.include_router(itinerary.router, prefix="/api/v1")
app.include_router(locations.router, prefix="/api/v1")
