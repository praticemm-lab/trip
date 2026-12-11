from datetime import datetime, timezone
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.database.session import get_db
from app.models.models import User, UserSession

INACTIVITY_TIMEOUT_SECONDS = 20 * 60
bearer_scheme = HTTPBearer(auto_error=False)


def _validate_and_touch_session(db: Session, payload: dict) -> None:
    jti = payload.get("jti")
    if not jti:
        return
    session_row = db.query(UserSession).filter(UserSession.jti == jti).first()
    if not session_row:
        return
    if session_row.revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been signed out. Please sign in again.",
            headers={"X-Session-Invalid": "1"},
        )

    now = datetime.now(timezone.utc)
    last_act = session_row.last_activity_at
    if last_act.tzinfo is None:
        last_act = last_act.replace(tzinfo=timezone.utc)

    if (now - last_act).total_seconds() > INACTIVITY_TIMEOUT_SECONDS:
        session_row.revoked = True
        db.add(session_row)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired after 20 minutes of inactivity. Please sign in again.",
            headers={"X-Session-Invalid": "1"},
        )

    if (now - last_act).total_seconds() >= 30:
        session_row.last_activity_at = now
        db.add(session_row)
        db.commit()


def get_current_jti(credentials: HTTPAuthorizationCredentials | None) -> str | None:
    if not credentials or not credentials.credentials:
        return None
    payload = decode_token(credentials.credentials, expected_scope="access")
    return payload.get("jti") if payload else None


def revoke_other_sessions(db: Session, user_id: int, keep_jti: str | None) -> None:
    query = db.query(UserSession).filter(UserSession.user_id == user_id, UserSession.revoked.is_(False))
    if keep_jti:
        query = query.filter(UserSession.jti != keep_jti)
    query.update({"revoked": True}, synchronize_session=False)
    db.commit()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    payload = decode_token(credentials.credentials, expected_scope="access")
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token.",
        )

    _validate_and_touch_session(db, payload)

    user = db.query(User).filter(User.id == int(payload["sub"])).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    return user


def get_user_from_challenge_or_access(
    token: str | None = None,
    expected_purpose: str | None = None,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials and credentials.credentials:
        payload = decode_token(credentials.credentials, expected_scope="access")
        if payload and payload.get("sub"):
            user = db.query(User).filter(User.id == int(payload["sub"])).first()
            if user:
                return user

    if token:
        payload = decode_token(token, expected_scope="challenge")
        if payload and payload.get("sub"):
            if expected_purpose and payload.get("purpose") != expected_purpose:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid challenge token purpose.",
                )
            user = db.query(User).filter(User.id == int(payload["sub"])).first()
            if user:
                return user

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Valid authentication or setup token required.",
    )
