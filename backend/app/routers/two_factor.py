from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.deps import (
    _validate_and_touch_session,
    bearer_scheme,
    get_current_jti,
    get_current_user,
    revoke_other_sessions,
)
from app.core.security import decode_token, issue_access_session, verify_password
from app.database.session import get_db
from app.models.models import RecoveryCode, User
from app.schemas.schemas import (
    AuthSessionResponse,
    TwoFactorDisableRequest,
    TwoFactorResetRequest,
    TwoFactorSetupResponse,
    TwoFactorStatusResponse,
    TwoFactorVerifyLoginRequest,
    TwoFactorVerifySetupRequest,
    TwoFactorVerifySetupResponse,
)
from app.services.totp_service import (
    disable_totp,
    generate_totp_setup,
    regenerate_recovery_codes,
    verify_and_enable_totp,
    verify_login_totp_or_recovery,
)

router = APIRouter(prefix="/2fa", tags=["Two-Factor Authentication"])


def _resolve_setup_user(
    setup_token: str | None,
    credentials: HTTPAuthorizationCredentials | None,
    db: Session,
) -> tuple[User, bool]:
    """Resolve user from either an authenticated session or a registration setup_token."""
    if credentials and credentials.credentials:
        payload = decode_token(credentials.credentials, expected_scope="access")
        if payload and payload.get("sub"):
            _validate_and_touch_session(db, payload)
            user = db.query(User).filter(User.id == int(payload["sub"])).first()
            if user:
                return user, False

    if setup_token:
        payload = decode_token(setup_token, expected_scope="challenge")
        if payload and payload.get("sub") and payload.get("purpose") == "setup_2fa":
            user = db.query(User).filter(User.id == int(payload["sub"])).first()
            if user:
                return user, True

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Valid session or registration setup token is required.",
    )


@router.get("/status", response_model=TwoFactorStatusResponse)
def get_two_factor_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    remaining = (
        db.query(RecoveryCode)
        .filter(RecoveryCode.user_id == current_user.id, RecoveryCode.used.is_(False))
        .count()
    )
    return {"totp_enabled": current_user.totp_enabled, "recovery_codes_remaining": remaining}


@router.post("/setup", response_model=TwoFactorSetupResponse)
def init_two_factor_setup(
    setup_token: str | None = Query(default=None),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    user, _is_registration = _resolve_setup_user(setup_token, credentials, db)
    if user.totp_enabled:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Two-factor authentication is already enabled. Use reset to reconfigure.",
        )
    return generate_totp_setup(db, user)


@router.post("/verify-setup", response_model=TwoFactorVerifySetupResponse)
def verify_two_factor_setup(
    payload: TwoFactorVerifySetupRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    user, is_registration = _resolve_setup_user(payload.setup_token, credentials, db)
    recovery_codes = verify_and_enable_totp(db, user, payload.code)
    access_token = issue_access_session(db, user.id, user.email) if is_registration else None
    return {
        "totp_enabled": True,
        "recovery_codes": recovery_codes,
        "access_token": access_token,
        "user": user if is_registration else None,
        "message": "Google Authenticator 2FA is now active on your account.",
    }


@router.post("/verify-login", response_model=AuthSessionResponse)
def verify_two_factor_login(
    payload: TwoFactorVerifyLoginRequest,
    db: Session = Depends(get_db),
):
    decoded = decode_token(payload.challenge_token, expected_scope="challenge")
    if not decoded or decoded.get("purpose") != "login_2fa" or not decoded.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your sign-in challenge has expired. Please sign in again.",
        )

    user = db.query(User).filter(User.id == int(decoded["sub"])).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    verify_login_totp_or_recovery(db, user, payload.code)
    access_token = issue_access_session(db, user.id, user.email)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/disable")
def disable_two_factor(
    payload: TwoFactorDisableRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect password.")
    disable_totp(db, current_user, payload.code)
    revoke_other_sessions(db, current_user.id, get_current_jti(credentials))
    return {"totp_enabled": False, "message": "Two-factor authentication has been disabled."}


@router.post("/reset", response_model=TwoFactorSetupResponse)
def reset_two_factor(
    payload: TwoFactorResetRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect password.")
    current_user.totp_enabled = False
    current_user.totp_secret_encrypted = None
    current_user.last_totp_timestep = None
    db.add(current_user)
    db.commit()
    revoke_other_sessions(db, current_user.id, get_current_jti(credentials))
    return generate_totp_setup(db, current_user)


@router.post("/recovery-codes/regenerate")
def regenerate_codes(
    payload: TwoFactorResetRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect password.")
    codes = regenerate_recovery_codes(db, current_user)
    return {"recovery_codes": codes}
