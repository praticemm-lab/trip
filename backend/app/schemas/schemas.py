from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    country_code: str
    locale: str
    timezone: str
    currency: str
    totp_enabled: bool
    privacy_policy_version: Optional[str] = None
    privacy_policy_accepted_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
    country_code: str = Field(default="IN", max_length=8)
    date_of_birth: date
    accepted_privacy_policy: bool
    privacy_policy_version: str = Field(default="2026-12-v1", min_length=1, max_length=32)


class RegisterResponse(BaseModel):
    user: UserOut
    setup_token: str
    message: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    country_code: str = Field(default="IN", max_length=8)


class LoginChallengeResponse(BaseModel):
    requires_2fa: bool
    requires_2fa_setup: bool = False
    challenge_token: Optional[str] = None
    setup_token: Optional[str] = None
    access_token: Optional[str] = None
    token_type: str = "bearer"
    user: Optional[UserOut] = None
    message: str


class AuthSessionResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class TwoFactorSetupResponse(BaseModel):
    secret: str
    otpauth_uri: str
    qr_code_data_url: str
    issuer: str
    account_name: str


class TwoFactorVerifySetupRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)
    setup_token: Optional[str] = None


class TwoFactorVerifySetupResponse(BaseModel):
    totp_enabled: bool
    recovery_codes: list[str]
    access_token: Optional[str] = None
    user: Optional[UserOut] = None
    message: str


class TwoFactorVerifyLoginRequest(BaseModel):
    challenge_token: str
    code: str = Field(min_length=6, max_length=12)


class TwoFactorDisableRequest(BaseModel):
    password: str = Field(min_length=1)
    code: str = Field(min_length=6, max_length=12)


class TwoFactorResetRequest(BaseModel):
    password: str = Field(min_length=1)


class TwoFactorStatusResponse(BaseModel):
    totp_enabled: bool
    recovery_codes_remaining: int


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8, max_length=128)


class PlaceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    category: Literal["Landmark", "Food", "Museum", "Nature", "Market"] = "Landmark"
    neighborhood: Optional[str] = None
    source: Literal["manual", "ocr", "nearby"] = "manual"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    distance_from_prev_km: Optional[float] = None
    travel_time_minutes: Optional[int] = None
    route_mode: Optional[str] = None
    notes: Optional[str] = None


class OcrCandidateOut(BaseModel):
    name: str
    category: str
    confidence: float
    raw_line: str
    verified_address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class OcrExtractResponse(BaseModel):
    engine: str
    candidates: list[OcrCandidateOut]
    raw_text_lines: list[str]
    note: Optional[str] = None


class PlaceOut(BaseModel):
    id: int
    trip_id: int
    name: str
    category: str
    neighborhood: Optional[str] = None
    source: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    distance_from_prev_km: Optional[float] = None
    travel_time_minutes: Optional[int] = None
    route_mode: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ItineraryItemIn(BaseModel):
    place_id: Optional[int] = None
    day_number: int = Field(ge=1, le=30)
    order_index: int = Field(ge=0)
    title: str = Field(min_length=1, max_length=200)
    category: str = "Landmark"
    time_slot: str = "09:30 AM"
    duration_minutes: int = Field(default=90, ge=15, le=720)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    distance_from_prev_km: Optional[float] = None
    travel_time_minutes: Optional[int] = None
    route_mode: Optional[str] = None
    notes: Optional[str] = None


class ItineraryItemOut(BaseModel):
    id: int
    trip_id: int
    place_id: Optional[int] = None
    day_number: int
    order_index: int
    title: str
    category: str
    time_slot: str
    duration_minutes: int
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    distance_from_prev_km: Optional[float] = None
    travel_time_minutes: Optional[int] = None
    route_mode: Optional[str] = None
    notes: Optional[str] = None

    model_config = {"from_attributes": True}


class ItinerarySaveRequest(BaseModel):
    items: list[ItineraryItemIn]


class TripCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    destination: str = Field(min_length=2, max_length=160)
    destination_state: Optional[str] = Field(default=None, max_length=120)
    destination_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    destination_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    days: int = Field(ge=1, le=21)
    travellers_count: int = Field(default=2, ge=1, le=20)
    origin_city: Optional[str] = Field(default=None, max_length=120)
    origin_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    origin_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    travel_mode: Optional[Literal["car", "bike", "bus", "public_transport", "metro", "walking", "driving", "cycling"]] = "car"
    route_distance_km: Optional[float] = Field(default=None, ge=0)
    vehicle_mileage_kmpl: Optional[float] = Field(default=None, gt=0, le=200)
    fuel_price_inr: Optional[float] = Field(default=None, gt=0, le=500)
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_inr: Optional[int] = Field(default=None, ge=0)
    preferences: Optional[str] = None
    include_stay: Optional[bool] = None
    include_parking: bool = False
    destination_place_type: Optional[str] = None


class TripUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=160)
    destination: Optional[str] = Field(default=None, min_length=2, max_length=160)
    destination_state: Optional[str] = Field(default=None, max_length=120)
    destination_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    destination_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    days: Optional[int] = Field(default=None, ge=1, le=21)
    travellers_count: Optional[int] = Field(default=None, ge=1, le=20)
    origin_city: Optional[str] = Field(default=None, max_length=120)
    origin_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    origin_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    travel_mode: Optional[Literal["car", "bike", "bus", "public_transport", "metro", "walking", "driving", "cycling"]] = None
    route_distance_km: Optional[float] = Field(default=None, ge=0)
    vehicle_mileage_kmpl: Optional[float] = Field(default=None, gt=0, le=200)
    fuel_price_inr: Optional[float] = Field(default=None, gt=0, le=500)
    status: Optional[Literal["upcoming", "draft", "completed"]] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_inr: Optional[int] = Field(default=None, ge=0)
    preferences: Optional[str] = None
    include_stay: Optional[bool] = None
    include_parking: bool = False
    destination_place_type: Optional[str] = None


class TripEstimateRequest(BaseModel):
    destination: str = Field(default="", max_length=160)
    destination_state: Optional[str] = Field(default=None, max_length=120)
    days: int = Field(default=3, ge=1, le=21)
    travellers_count: int = Field(default=2, ge=1, le=20)
    origin_city: Optional[str] = Field(default=None, max_length=120)
    travel_mode: Optional[Literal["car", "bike", "bus", "public_transport", "metro", "walking", "driving", "cycling"]] = "car"
    route_distance_km: Optional[float] = Field(default=None, ge=0)
    vehicle_mileage_kmpl: Optional[float] = Field(default=None, gt=0, le=200)
    fuel_price_inr: Optional[float] = Field(default=None, gt=0, le=500)
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    preferences: Optional[str] = None
    include_stay: Optional[bool] = None
    include_parking: bool = False
    destination_place_type: Optional[str] = None


class PricingBreakdownOut(BaseModel):
    travellers_count: int
    days: int
    stay_inr: int
    food_inr: int
    local_transport_inr: int
    intercity_travel_inr: int
    parking_inr: int = 0
    transportation_cost_inr: int = 0
    entry_fees_inr: int
    daily_cost_inr: int = 0
    daily_expenses_total_inr: int = 0
    fixed_cost_inr: int = 0
    destination_tier: str = "Standard"
    destination_category: str = "default"
    preference_tier: str = "Balanced"
    is_local_trip: bool = False
    is_local_day_trip: bool = False
    total_estimated_inr: int
    estimated_min_inr: int = 0
    estimated_max_inr: int = 0
    per_person_inr: int
    budget_inr: Optional[int] = None
    budget_delta_inr: Optional[int] = None
    fee_basis: str


class TripOut(BaseModel):
    id: int
    user_id: int
    title: str
    destination: str
    destination_state: Optional[str] = None
    destination_latitude: Optional[float] = None
    destination_longitude: Optional[float] = None
    days: int
    travellers_count: int = 2
    origin_city: Optional[str] = None
    origin_latitude: Optional[float] = None
    origin_longitude: Optional[float] = None
    travel_mode: Optional[str] = "driving"
    route_distance_km: Optional[float] = None
    vehicle_mileage_kmpl: Optional[float] = None
    fuel_price_inr: Optional[float] = None
    travel_mode: Optional[str] = "driving"
    vehicle_mileage_kmpl: Optional[float] = None
    fuel_price_inr: Optional[float] = None
    status: str
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_inr: Optional[int] = None
    preferences: Optional[str] = None
    scheduling_warnings: Optional[str] = None
    pricing_breakdown: Optional[PricingBreakdownOut] = None
    places: list[PlaceOut] = []
    itinerary_items: list[ItineraryItemOut] = []
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class LocationSearchOut(BaseModel):
    name: str
    display_name: str
    state: Optional[str] = None
    latitude: float
    longitude: float
    provider: str


class ReverseGeocodeOut(BaseModel):
    display_name: str
    locality: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country_code: str
    latitude: float
    longitude: float
    within_india: bool
    provider: str


class RouteWaypointIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    name: Optional[str] = None


class RouteRequest(BaseModel):
    waypoints: list[RouteWaypointIn] = Field(min_length=1, max_length=25)
    mode: Literal["driving", "walking", "cycling"] = "driving"


class RouteLegOut(BaseModel):
    from_index: int
    to_index: int
    distance_km: float
    duration_minutes: int
    mode: str


class RouteResponse(BaseModel):
    mode: str
    travel_mode: str = "driving"
    provider: str
    total_distance_km: float
    straight_line_km: float = 0.0
    total_duration_minutes: int
    legs: list[RouteLegOut]
    geometry: list[list[float]]


class RouteServicesRequest(BaseModel):
    points: list[RouteWaypointIn] = Field(min_length=1, max_length=25)
    radius_km: float = Field(default=5.0, ge=0.5, le=25.0)
    category: Optional[str] = None


class NearbyPlaceOut(BaseModel):
    external_id: str
    name: str
    category: str
    address: str
    latitude: float
    longitude: float
    distance_km: float
    provider: str
    rating: Optional[float] = None
    opening_hours: Optional[str] = None
    phone: Optional[str] = None
    google_maps_url: Optional[str] = None


class NearbySearchResponse(BaseModel):
    provider: str
    google_places_configured: bool
    origin_latitude: float
    origin_longitude: float
    radius_km: float
    places: list[NearbyPlaceOut]


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    kind: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ContactRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    subject: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=5, max_length=2000)
