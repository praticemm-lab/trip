import logging
from datetime import date, datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

from app.config.settings import get_settings
from app.core.security import (
    create_challenge_token,
    decrypt_totp_secret,
    hash_password,
    verify_password,
)
from app.models.models import Notification, User
from app.schemas.schemas import RegisterRequest

settings = get_settings()


def enforce_india_eligibility(country_code: str) -> str:
    normalized = (country_code or "IN").strip().upper()
    if settings.ENFORCE_INDIA_ELIGIBILITY and normalized != settings.ALLOWED_COUNTRY_CODE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="RAAHI is currently available only for accounts registered in India (IN).",
        )
    return normalized


def _validate_adult_dob(dob: date) -> date:
    today = datetime.now(timezone.utc).date()
    if dob > today or dob.year < 1900:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid date of birth.",
        )
    age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    if age < 18:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must be at least 18 years old to create a RAAHI account.",
        )
    return dob


def register_user(db: Session, payload: RegisterRequest) -> tuple[User, str]:
    enforce_india_eligibility(payload.country_code)

    if not payload.accepted_privacy_policy:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must accept the RAAHI Privacy Policy to create an account.",
        )

    dob = _validate_adult_dob(payload.date_of_birth)

    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match.",
        )

    existing = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        password_hash=hash_password(payload.password),
        country_code=settings.ALLOWED_COUNTRY_CODE,
        locale=settings.DEFAULT_LOCALE,
        timezone=settings.DEFAULT_TIMEZONE,
        currency=settings.DEFAULT_CURRENCY,
        totp_enabled=False,
        date_of_birth=dob.isoformat(),
        privacy_policy_version=payload.privacy_policy_version.strip(),
        privacy_policy_accepted_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    db.add(
        Notification(
            user_id=user.id,
            title="Welcome to RAAHI",
            message="Complete Google Authenticator setup to protect your trips and itineraries.",
            kind="info",
        )
    )
    db.commit()

    setup_token = create_challenge_token(user.id, user.email, purpose="setup_2fa")
    return user, setup_token


def authenticate_credentials(db: Session, email: str, password: str, country_code: str = "IN") -> dict:
    enforce_india_eligibility(country_code)

    user = db.query(User).filter(User.email == email.lower().strip()).first()
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
        )

    if settings.ENFORCE_INDIA_ELIGIBILITY and user.country_code != settings.ALLOWED_COUNTRY_CODE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is not eligible for the India-only rollout.",
        )

    if user.totp_enabled and user.totp_secret_encrypted:
        try:
            decrypt_totp_secret(user.totp_secret_encrypted)
            challenge_token = create_challenge_token(user.id, user.email, purpose="login_2fa")
            return {
                "requires_2fa": True,
                "requires_2fa_setup": False,
                "challenge_token": challenge_token,
                "setup_token": None,
                "access_token": None,
                "user": None,
                "message": "Enter the 6-digit code from Google Authenticator to continue.",
            }
        except Exception:
            logger.exception("Failed to decrypt TOTP secret for user_id=%s", user.id)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Two-factor key problem. Please use a recovery code or contact support.",
            )

    setup_token = create_challenge_token(user.id, user.email, purpose="setup_2fa")
    return {
        "requires_2fa": True,
        "requires_2fa_setup": True,
        "challenge_token": None,
        "setup_token": setup_token,
        "access_token": None,
        "user": None,
        "message": "Complete Google Authenticator 2FA setup to sign in.",
    }
