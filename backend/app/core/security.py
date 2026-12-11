import base64
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from cryptography.fernet import Fernet
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.config.settings import get_settings

settings = get_settings()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
ALGORITHM = "HS256"
DEFAULT_DEV_SECRET_KEY = "raahi-dev-secret-key-change-in-production-32chars"


def _get_fernet() -> Fernet:
    """Return a valid Fernet instance using TOTP_ENCRYPTION_KEY or a deterministic dev key derived from SECRET_KEY."""
    raw = (settings.TOTP_ENCRYPTION_KEY or "").strip()
    if raw:
        return Fernet(raw.encode("utf-8"))
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    derived_key = base64.urlsafe_b64encode(digest)
    return Fernet(derived_key)


def validate_security_startup() -> None:
    if (settings.ENVIRONMENT or "").strip().lower() == "production" and settings.SECRET_KEY == DEFAULT_DEV_SECRET_KEY:
        raise RuntimeError("SECRET_KEY must be changed from the default development value in production.")
    _get_fernet()


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def encrypt_totp_secret(secret: str) -> str:
    return _get_fernet().encrypt(secret.encode("utf-8")).decode("utf-8")


def decrypt_totp_secret(encrypted_secret: str) -> str:
    return _get_fernet().decrypt(encrypted_secret.encode("utf-8")).decode("utf-8")


def hash_recovery_code(code: str) -> str:
    normalized = code.strip().upper().replace("-", "")
    return hashlib.sha256(f"{settings.SECRET_KEY}:{normalized}".encode("utf-8")).hexdigest()


def generate_recovery_codes(count: int = 8) -> list[str]:
    codes: list[str] = []
    for _ in range(count):
        part1 = secrets.token_hex(2).upper()
        part2 = secrets.token_hex(2).upper()
        codes.append(f"{part1}-{part2}")
    return codes


def create_access_token(user_id: int, email: str, jti: Optional[str] = None) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "email": email,
        "scope": "access",
        "jti": jti or secrets.token_hex(16),
        "exp": expire,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def issue_access_session(db: Any, user_id: int, email: str) -> str:
    """Create a tracked UserSession row (20-min inactivity & logout revocation) and return its JWT."""
    from app.models.models import UserSession

    jti = secrets.token_hex(16)
    db.add(UserSession(user_id=user_id, jti=jti, revoked=False))
    db.commit()
    return create_access_token(user_id, email, jti=jti)


def create_challenge_token(user_id: int, email: str, purpose: str = "login_2fa") -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.CHALLENGE_TOKEN_EXPIRE_MINUTES)
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "email": email,
        "scope": "challenge",
        "purpose": purpose,
        "exp": expire,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str, expected_scope: str) -> Optional[Dict[str, Any]]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("scope") != expected_scope:
            return None
        return payload
    except JWTError:
        return None
