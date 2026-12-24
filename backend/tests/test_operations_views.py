"""Database-backed checks for the operations dashboard data."""

import unittest
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database import Base
from app.main import list_notifications, list_trips
from app.models import DeliveryNotification, Driver, Shipment, Trip, User, Vehicle
from app.schemas import NotificationRead


class OperationsViewsTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.user = User(full_name="Manager", email="manager@example.com",
                         password_hash="unused", role="fleet_manager")
        self.driver = Driver(full_name="Driver", email="driver@example.com", phone="1234567890",
                             license_number="L1", license_expiry=date(2099, 1, 1))
        self.vehicle = Vehicle(registration_no="V1", vehicle_type="Truck", capacity_kg=1000, fuel_type="Diesel")
        self.db.add_all([self.user, self.driver, self.vehicle])
        self.db.flush()
        self.shipment = Shipment(tracking_number="S1", description="Cargo", origin="Pickup",
                                 destination="Destination", created_by=self.user.user_id)
        self.db.add(self.shipment)
        self.db.flush()
        now = datetime.now(timezone.utc)
        self.db.add(Trip(shipment_id=self.shipment.shipment_id, vehicle_id=self.vehicle.vehicle_id,
                         driver_id=self.driver.driver_id, planned_departure=now,
                         planned_arrival=now + timedelta(hours=1), created_by=self.user.user_id))
        self.db.add(DeliveryNotification(notification_key="n1", shipment_id=self.shipment.shipment_id,
                                        driver_id=self.driver.driver_id, audience="driver",
                                        title="S1", description="Shipment updated"))
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_notification_items(self):
        items = list_notifications(self.db, self.user)
        self.assertEqual(len(items), 1)
        item = NotificationRead.model_validate(items[0])
        self.assertEqual((item.title, item.audience), ("S1", "driver"))

    def test_trip_details(self):
        trips = list_trips(self.db, self.user)
        self.assertEqual(len(trips), 1)
        self.assertEqual((trips[0].origin, trips[0].destination), ("Pickup", "Destination"))
        self.assertEqual(trips[0].registration_no, "V1")


if __name__ == "__main__":
    unittest.main()
