from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.config.settings import get_settings
from app.database.session import Base, engine
from app.routers import auth, itinerary, locations, places, trips, two_factor, users

settings = get_settings()


def _ensure_migrations() -> None:
    insp = inspect(engine)
    if insp.has_table("trips"):
        cols = {c["name"] for c in insp.get_columns("trips")}
        if "end_date" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE trips ADD COLUMN end_date VARCHAR(32)"))


@asynccontextmanager
async def lifespan(_app: FastAPI):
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
