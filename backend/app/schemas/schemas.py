from datetime import datetime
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
    created_at: datetime

    model_config = {"from_attributes": True}


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
    country_code: str = Field(default="IN", max_length=8)


class RegisterResponse(BaseModel):
    user: UserOut
    setup_token: str
    message: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    country_code: str = Field(default="IN", max_length=8)


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(min_length=10)
    country_code: str = Field(default="IN", max_length=8)


class LoginChallengeResponse(BaseModel):
    requires_2fa: bool
    challenge_token: Optional[str] = None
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


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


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
    notes: Optional[str] = None


class PlaceOut(BaseModel):
    id: int
    trip_id: int
    name: str
    category: str
    neighborhood: Optional[str] = None
    source: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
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
    notes: Optional[str] = None

    model_config = {"from_attributes": True}


class ItinerarySaveRequest(BaseModel):
    items: list[ItineraryItemIn]


class TripCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    destination: str = Field(min_length=2, max_length=160)
    days: int = Field(ge=1, le=21)
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_inr: Optional[int] = Field(default=None, ge=0)
    preferences: Optional[str] = None


class TripUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=160)
    destination: Optional[str] = Field(default=None, min_length=2, max_length=160)
    days: Optional[int] = Field(default=None, ge=1, le=21)
    status: Optional[Literal["upcoming", "draft", "completed"]] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_inr: Optional[int] = Field(default=None, ge=0)
    preferences: Optional[str] = None


class TripOut(BaseModel):
    id: int
    user_id: int
    title: str
    destination: str
    days: int
    status: str
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_inr: Optional[int] = None
    preferences: Optional[str] = None
    places: list[PlaceOut] = []
    itinerary_items: list[ItineraryItemOut] = []
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class LocationSearchOut(BaseModel):
    name: str
    display_name: str
    latitude: float
    longitude: float
    provider: str


class NearbyPlaceOut(BaseModel):
    external_id: str
    name: str
    category: Literal["Landmark", "Food", "Museum", "Nature", "Market"]
    address: str
    latitude: float
    longitude: float
    distance_km: float
    provider: str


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


class OcrCandidateOut(BaseModel):
    name: str
    category: Literal["Landmark", "Food", "Museum", "Nature", "Market"]
    confidence: float
    raw_line: str
    verified_address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class OcrExtractResponse(BaseModel):
    engine: str
    candidates: list[OcrCandidateOut]
    raw_text_lines: list[str]


class ContactRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    subject: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=5, max_length=2000)
