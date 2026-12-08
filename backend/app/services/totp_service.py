import base64
import io
import time
from typing import Tuple

import pyotp
import qrcode
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.rate_limit import otp_rate_limiter
from app.core.security import (
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_recovery_codes,
    hash_recovery_code,
)
from app.models.models import RecoveryCode, User

ISSUER_NAME = "RAAHI Travel Planner"


def generate_totp_setup(db: Session, user: User) -> dict:
    """Return existing pending TOTP secret (if any) or generate a fresh one for Google Authenticator setup."""
    secret: str | None = None
    if not user.totp_enabled and user.totp_secret_encrypted:
        try:
            secret = decrypt_totp_secret(user.totp_secret_encrypted)
        except Exception:
            secret = None

    if not secret:
        secret = pyotp.random_base32()
        user.totp_secret_encrypted = encrypt_totp_secret(secret)
        db.add(user)
        db.commit()
        db.refresh(user)

    totp = pyotp.TOTP(secret)
    otpauth_uri = totp.provisioning_uri(name=user.email, issuer_name=ISSUER_NAME)

    qr = qrcode.QRCode(version=1, box_size=8, border=2)
    qr.add_data(otpauth_uri)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1C1C1E", back_color="#FFFFFF")

    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    qr_b64 = base64.b64encode(buffer.getvalue()).decode("utf-8")

    return {
        "secret": secret,
        "otpauth_uri": otpauth_uri,
        "qr_code_data_url": f"data:image/png;base64,{qr_b64}",
        "issuer": ISSUER_NAME,
        "account_name": user.email,
    }


def _verify_totp_code_with_replay_guard(db: Session, user: User, code: str) -> None:
    if not user.totp_secret_encrypted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Authenticator setup has not been initialized.",
        )

    rate_key = f"totp:user:{user.id}"
    otp_rate_limiter.check_allowed(rate_key)

    cleaned = code.strip().replace(" ", "")
    if not cleaned.isdigit() or len(cleaned) != 6:
        otp_rate_limiter.record_failure(rate_key)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Enter a valid 6-digit verification code from Google Authenticator.",
        )

    try:
        secret = decrypt_totp_secret(user.totp_secret_encrypted)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Authenticator key could not be verified. Please sign in again to re-link Google Authenticator.",
        ) from exc
    totp = pyotp.TOTP(secret)
    now_ts = int(time.time())
    current_step = now_ts // totp.interval

    matched_step = None
    for offset in (0, -1, 1, -2, 2):
        candidate_step = current_step + offset
        if totp.verify(cleaned, for_time=candidate_step * totp.interval, valid_window=0):
            matched_step = candidate_step
            break

    if matched_step is None:
        otp_rate_limiter.record_failure(rate_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google Authenticator code.",
        )

    if user.last_totp_timestep is not None and matched_step <= user.last_totp_timestep:
        otp_rate_limiter.record_failure(rate_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This 6-digit code was already used. Wait for the next code in Google Authenticator.",
        )

    user.last_totp_timestep = matched_step
    otp_rate_limiter.reset(rate_key)
    db.add(user)
    db.commit()


def _issue_new_recovery_codes(db: Session, user: User) -> list[str]:
    db.query(RecoveryCode).filter(RecoveryCode.user_id == user.id).delete()
    raw_codes = generate_recovery_codes(8)
    for raw in raw_codes:
        db.add(RecoveryCode(user_id=user.id, code_hash=hash_recovery_code(raw), used=False))
    db.commit()
    return raw_codes


def verify_and_enable_totp(db: Session, user: User, code: str) -> list[str]:
    """Verify the first 6-digit TOTP code and activate 2FA + generate one-time recovery codes."""
    _verify_totp_code_with_replay_guard(db, user, code)
    user.totp_enabled = True
    db.add(user)
    db.commit()
    db.refresh(user)
    return _issue_new_recovery_codes(db, user)


def verify_login_totp_or_recovery(db: Session, user: User, code: str) -> Tuple[bool, str]:
    """Verify either a 6-digit TOTP code or an unused recovery code."""
    cleaned = code.strip().replace(" ", "")
    if cleaned.isdigit() and len(cleaned) == 6:
        _verify_totp_code_with_replay_guard(db, user, cleaned)
        return True, "totp"

    rate_key = f"totp:user:{user.id}"
    otp_rate_limiter.check_allowed(rate_key)

    candidate_hash = hash_recovery_code(cleaned)
    rec = (
        db.query(RecoveryCode)
        .filter(
            RecoveryCode.user_id == user.id,
            RecoveryCode.code_hash == candidate_hash,
            RecoveryCode.used.is_(False),
        )
        .first()
    )
    if not rec:
        otp_rate_limiter.record_failure(rate_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authenticator code or recovery code.",
        )

    rec.used = True
    otp_rate_limiter.reset(rate_key)
    db.add(rec)
    db.commit()
    return True, "recovery"


def disable_totp(db: Session, user: User, code: str) -> None:
    if not user.totp_enabled:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is not enabled.")
    verify_login_totp_or_recovery(db, user, code)
    user.totp_enabled = False
    user.totp_secret_encrypted = None
    user.last_totp_timestep = None
    db.query(RecoveryCode).filter(RecoveryCode.user_id == user.id).delete()
    db.add(user)
    db.commit()


def regenerate_recovery_codes(db: Session, user: User) -> list[str]:
    if not user.totp_enabled:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enable 2FA first.")
    return _issue_new_recovery_codes(db, user)
