import unittest
from datetime import datetime, timezone

from fastapi import BackgroundTasks
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models import Notification, NotificationPreference, User, UserRole
from app.notification_delivery import create_notifications, deliver_notification_channels


class NotificationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.session = self.Session()
        self.user = User(
            username="notification-test",
            full_name="Notification Test",
            email="notification-test@example.com",
            hashed_password="not-a-real-password-hash",
            role=UserRole.driver,
            is_active=True,
            created_at=datetime.now(timezone.utc),
        )
        self.session.add(self.user)
        self.session.commit()

    def tearDown(self):
        self.session.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_creates_in_app_notification_and_suppresses_duplicate(self):
        recipients = {self.user.id}

        create_notifications(
            self.session,
            recipients,
            "shipment_status",
            "Shipment status updated",
            "Shipment FF-TEST is now In Transit.",
            "/shipments",
            dedupe_key="test-status-event",
            background_tasks=BackgroundTasks(),
        )
        create_notifications(
            self.session,
            recipients,
            "shipment_status",
            "Shipment status updated",
            "Shipment FF-TEST is now In Transit.",
            "/shipments",
            dedupe_key="test-status-event",
            background_tasks=BackgroundTasks(),
        )

        notifications = self.session.query(Notification).filter_by(user_id=self.user.id).all()
        self.assertEqual(len(notifications), 1)
        self.assertEqual(notifications[0].delivery_results["in_app"], "stored")

    def test_opted_in_external_channels_record_unconfigured_delivery(self):
        self.session.add(NotificationPreference(
            user_id=self.user.id,
            email_enabled=True,
            sms_enabled=True,
            push_enabled=True,
        ))
        self.session.commit()

        create_notifications(
            self.session,
            {self.user.id},
            "maintenance_alert",
            "Maintenance scheduled",
            "Oil change due.",
            "/maintenance",
            background_tasks=BackgroundTasks(),
        )

        notification = self.session.query(Notification).filter_by(user_id=self.user.id).one()
        notification_id = notification.id
        deliver_notification_channels([notification_id], self.Session)
        self.session.expire(notification)
        notification = self.session.get(Notification, notification_id)
        self.assertEqual(notification.delivery_results["email"], "not_configured")
        self.assertEqual(notification.delivery_results["sms"], "not_configured")
        self.assertEqual(notification.delivery_results["push"], "no_subscription")


if __name__ == "__main__":
    unittest.main()
