from sqlalchemy.orm import Session

from app.models.notification import Notification


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str
):
    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        notification_type=notification_type,
        is_read=False
    )

    db.add(notification)

    return notification


def create_notifications_for_users(
    db: Session,
    user_ids: list[int],
    title: str,
    message: str,
    notification_type: str
):
    unique_user_ids = set(user_ids)

    for user_id in unique_user_ids:
        if user_id is None:
            continue

        create_notification(
            db=db,
            user_id=user_id,
            title=title,
            message=message,
            notification_type=notification_type
        )