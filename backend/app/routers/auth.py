from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.deps import INACTIVITY_TIMEOUT_SECONDS, bearer_scheme, get_current_user
from app.core.rate_limit import get_client_ip, login_rate_limiter
from app.core.security import decode_token
from app.database.session import get_db
from app.models.models import User, UserSession
from app.schemas.schemas import (
    LoginChallengeResponse,
    LoginRequest,
    RegisterRequest,
    RegisterResponse,
    UserOut,
)
from app.services.auth_service import authenticate_credentials, register_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    user, setup_token = register_user(db, payload)
    return {
        "user": user,
        "setup_token": setup_token,
        "message": "Account created. Complete Google Authenticator setup to secure your account.",
    }


@router.post("/login", response_model=LoginChallengeResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    rate_key = f"{payload.email.lower().strip()}:{get_client_ip(request)}"
    login_rate_limiter.check_allowed(rate_key)
    try:
        result = authenticate_credentials(db, payload.email, payload.password, payload.country_code)
    except HTTPException as exc:
        if exc.status_code == status.HTTP_401_UNAUTHORIZED:
            login_rate_limiter.record_failure(rate_key)
        raise
    login_rate_limiter.reset(rate_key)
    return result


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/ping")
def ping_session(_current_user: User = Depends(get_current_user)):
    return {"ok": True, "inactivity_timeout_seconds": INACTIVITY_TIMEOUT_SECONDS}


@router.post("/logout")
def logout_session(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    if credentials and credentials.credentials:
        payload = decode_token(credentials.credentials, expected_scope="access")
        if payload and payload.get("jti"):
            sess = db.query(UserSession).filter(UserSession.jti == payload["jti"]).first()
            if sess:
                sess.revoked = True
                db.add(sess)
                db.commit()
    return {"ok": True}
