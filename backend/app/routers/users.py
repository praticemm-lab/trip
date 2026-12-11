from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.deps import bearer_scheme, get_current_jti, get_current_user, revoke_other_sessions
from app.core.rate_limit import contact_rate_limiter, get_client_ip
from app.core.security import hash_password, verify_password
from app.database.session import get_db
from app.models.models import ContactMessage, Notification, User
from app.schemas.schemas import (
    ChangePasswordRequest,
    ContactRequest,
    NotificationOut,
    UpdateProfileRequest,
    UserOut,
)

router = APIRouter(tags=["Users & Notifications"])


@router.patch("/users/profile", response_model=UserOut)
def update_profile(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.full_name = payload.full_name.strip()
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/users/change-password")
def change_password(
    payload: ChangePasswordRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect.")
    current_user.password_hash = hash_password(payload.new_password)
    db.add(current_user)
    db.commit()
    revoke_other_sessions(db, current_user.id, get_current_jti(credentials))
    return {"message": "Password updated successfully."}


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .all()
    )


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if notif:
        notif.is_read = True
        db.add(notif)
        db.commit()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read.is_(False),
    ).update({"is_read": True})
    db.commit()
    return {"ok": True}


@router.post("/contact")
def submit_contact(payload: ContactRequest, request: Request, db: Session = Depends(get_db)):
    contact_key = f"contact:{get_client_ip(request)}"
    contact_rate_limiter.check_allowed(contact_key)
    contact_rate_limiter.record_failure(contact_key)
    msg = ContactMessage(
        name=payload.name.strip(),
        email=payload.email.lower().strip(),
        subject=payload.subject.strip(),
        message=payload.message.strip(),
    )
    db.add(msg)
    db.commit()
    return {"message": "Thank you for reaching out. Our Bengaluru team will respond within 1 business day."}
