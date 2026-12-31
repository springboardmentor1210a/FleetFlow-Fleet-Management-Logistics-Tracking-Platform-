from datetime import datetime, timezone
from ipaddress import ip_address
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field, HttpUrl
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models import Notification, NotificationPreference, PushSubscription, User

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])
PUSH_PROVIDER_SUFFIXES = (
    "fcm.googleapis.com",
    "push.services.mozilla.com",
    "notify.windows.com",
    "push.apple.com",
)


class PreferenceUpdate(BaseModel):
    email_enabled: bool = True
    sms_enabled: bool = True
    push_enabled: bool = False
    email: EmailStr
    phone_number: str = Field(min_length=8, max_length=30)


class PushSubscriptionInput(BaseModel):
    endpoint: HttpUrl
    keys: dict[str, str]


def _notification_data(notification: Notification) -> dict:
    return {
        "id": notification.id,
        "category": notification.category,
        "title": notification.title,
        "message": notification.message,
        "link_url": notification.link_url,
        "delivery_results": notification.delivery_results,
        "read_at": notification.read_at,
        "created_at": notification.created_at,
    }


@router.get("/config")
def notification_config(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    preference = db.get(NotificationPreference, user.id)
    return {
        "email_configured": bool(settings.smtp_host and settings.smtp_from_email),
        "sms_configured": bool(settings.twilio_account_sid and settings.twilio_auth_token and settings.twilio_from_number),
        "push_configured": bool(settings.vapid_public_key and settings.vapid_private_key),
        "vapid_public_key": settings.vapid_public_key or None,
        "preferences": {
            "email": user.email,
            "email_enabled": preference.email_enabled if preference else True,
            "sms_enabled": preference.sms_enabled if preference else True,
            "push_enabled": preference.push_enabled if preference else False,
            "phone_number": user.phone_number or "",
        },
    }


@router.get("")
def list_notifications(
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    notifications = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(limit)
        .all()
    )
    return {
        "items": [_notification_data(notification) for notification in notifications],
        "unread_count": db.query(Notification).filter(
            Notification.user_id == user.id,
            Notification.read_at.is_(None),
        ).count(),
    }


@router.patch("/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == user.id,
    ).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")
    if notification.read_at is None:
        notification.read_at = datetime.now(timezone.utc)
        db.commit()
    return _notification_data(notification)


@router.post("/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    db.query(Notification).filter(
        Notification.user_id == user.id,
        Notification.read_at.is_(None),
    ).update({Notification.read_at: datetime.now(timezone.utc)}, synchronize_session=False)
    db.commit()
    return {"updated": True}


@router.put("/preferences")
def update_preferences(
    payload: PreferenceUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    preference = db.get(NotificationPreference, user.id)
    if preference is None:
        preference = NotificationPreference(user_id=user.id)
        db.add(preference)
    preference.email_enabled = payload.email_enabled
    preference.sms_enabled = payload.sms_enabled
    preference.push_enabled = payload.push_enabled
    email = str(payload.email).strip().lower()
    if db.query(User.id).filter(User.email.ilike(email), User.id != user.id).first():
        raise HTTPException(status_code=409, detail="Email address is already in use")
    user.email = email
    user.phone_number = payload.phone_number.strip()
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email address is already in use") from exc
    return {"updated": True}


@router.post("/push-subscriptions")
def save_push_subscription(
    payload: PushSubscriptionInput,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    parsed = urlparse(str(payload.endpoint))
    hostname = parsed.hostname or ""
    normalized_host = hostname.lower().rstrip(".")
    try:
        address = ip_address(hostname)
    except ValueError:
        address = None
    is_supported_push_host = any(
        normalized_host == suffix or normalized_host.endswith(f".{suffix}")
        for suffix in PUSH_PROVIDER_SUFFIXES
    )
    if parsed.scheme != "https" or not is_supported_push_host or (
        address and (address.is_private or address.is_loopback or address.is_link_local or address.is_reserved)
    ):
        raise HTTPException(status_code=422, detail="Push endpoint must use a public HTTPS host")
    p256dh = payload.keys.get("p256dh")
    auth_key = payload.keys.get("auth")
    if not p256dh or not auth_key:
        raise HTTPException(status_code=422, detail="Push subscription must include p256dh and auth keys")
    subscription = db.query(PushSubscription).filter(PushSubscription.endpoint == str(payload.endpoint)).first()
    if subscription is None:
        subscription = PushSubscription(
            user_id=user.id,
            endpoint=str(payload.endpoint),
            p256dh_key=p256dh,
            auth_key=auth_key,
        )
        db.add(subscription)
    else:
        subscription.user_id = user.id
        subscription.p256dh_key = p256dh
        subscription.auth_key = auth_key
    db.commit()
    return {"saved": True}


@router.delete("/push-subscriptions")
def delete_push_subscription(
    endpoint: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    db.query(PushSubscription).filter(
        PushSubscription.user_id == user.id,
        PushSubscription.endpoint == endpoint,
    ).delete(synchronize_session=False)
    db.commit()
    return {"deleted": True}
