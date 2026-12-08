from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.models import User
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
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return authenticate_credentials(db, payload.email, payload.password, payload.country_code)


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user
