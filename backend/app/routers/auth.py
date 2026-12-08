from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config.settings import get_settings
from app.core.deps import get_current_user
from app.core.security import create_access_token, create_challenge_token, hash_password
from app.database.session import get_db
from app.models.models import Notification, PasswordResetToken, User
from app.schemas.schemas import (
    ForgotPasswordRequest,
    GoogleLoginRequest,
    LoginChallengeResponse,
    LoginRequest,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    UserOut,
)
from app.services.auth_service import authenticate_credentials, enforce_india_eligibility, register_user

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()


def _hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(f"{settings.SECRET_KEY}:{raw_token}".encode("utf-8")).hexdigest()


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    user, setup_token = register_user(db, payload)
    return {
        "user": user,
        "setup_token": setup_token,
        "message": "Account created. Complete Google Authenticator setup to secure your account.",
    }


@router.post("/login", response_model=LoginChallengeResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return authenticate_credentials(db, payload.email, payload.password, payload.country_code)


@router.get("/google-config")
def google_config():
    return {
        "enabled": bool(settings.GOOGLE_CLIENT_ID),
        "client_id": settings.GOOGLE_CLIENT_ID or None,
    }


@router.post("/google", response_model=LoginChallengeResponse)
def google_login(payload: GoogleLoginRequest, db: Session = Depends(get_db)):
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google login is not configured: GOOGLE_CLIENT_ID is missing in backend/.env.",
        )
    enforce_india_eligibility(payload.country_code)
    try:
        from google.auth.transport import requests as google_requests
        from google.oauth2 import id_token as google_id_token

        idinfo = google_id_token.verify_oauth2_token(
            payload.id_token,
            google_requests.Request(),
            settings.GOOGLE_CLIENT_ID,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google ID token: {exc}",
        ) from exc

    email = (idinfo.get("email") or "").lower().strip()
    if not email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Google account email is missing.")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            full_name=(idinfo.get("name") or email.split("@")[0])[:120],
            email=email,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            country_code=settings.ALLOWED_COUNTRY_CODE,
            locale=settings.DEFAULT_LOCALE,
            timezone=settings.DEFAULT_TIMEZONE,
            currency=settings.DEFAULT_CURRENCY,
            totp_enabled=False,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        db.add(
            Notification(
                user_id=user.id,
                title="Welcome to RAAHI",
                message="Signed in with Google. You can enable Google Authenticator 2FA anytime in Settings.",
                kind="info",
            )
        )
        db.commit()

    if user.totp_enabled:
        challenge_token = create_challenge_token(user.id, user.email, purpose="login_2fa")
        return {
            "requires_2fa": True,
            "challenge_token": challenge_token,
            "access_token": None,
            "user": None,
            "message": "Enter the 6-digit code from Google Authenticator to continue.",
        }

    access_token = create_access_token(user.id, user.email)
    return {
        "requires_2fa": False,
        "challenge_token": None,
        "access_token": access_token,
        "user": user,
        "message": "Signed in with Google.",
    }


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    dev_reset_token = None
    if user:
        raw_token = secrets.token_urlsafe(32)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=_hash_reset_token(raw_token),
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
                used=False,
            )
        )
        db.commit()
        if settings.DEBUG:
            dev_reset_token = raw_token

    response = {
        "message": f"If an account exists for {payload.email}, password recovery instructions have been generated.",
    }
    if dev_reset_token:
        response["dev_reset_token"] = dev_reset_token
    return response


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Passwords do not match.")

    token_hash = _hash_reset_token(payload.token.strip())
    record = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash, PasswordResetToken.used.is_(False))
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or already used reset token.")

    now = datetime.now(timezone.utc)
    expires = record.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < now:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token has expired.")

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    user.password_hash = hash_password(payload.new_password)
    record.used = True
    db.add(user)
    db.add(record)
    db.commit()
    return {"message": "Your password has been reset. You can now sign in with your new password."}


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user
