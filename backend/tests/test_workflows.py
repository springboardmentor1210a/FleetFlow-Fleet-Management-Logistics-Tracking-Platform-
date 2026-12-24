"""Functional workflow checks using an isolated in-memory database."""

import asyncio
import unittest
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import main
from app.database import Base
from app.models import Driver, User, Vehicle
from app.schemas import (
    FuelRecordCreate, MaintenanceCreate, MaintenanceStatusUpdate, ShipmentCreate,
    ShipmentLocationCreate, ShipmentStatusUpdate, TripCreate, VehicleCreate,
)
from app.route_optimizer import optimize_demo_routes


class WorkflowTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, expire_on_commit=False)
        self.user = User(full_name="Demo Manager", email="demo@example.com",
                         password_hash="unused", role="fleet_manager")
        self.driver = Driver(full_name="Demo Driver", phone="1234567890",
                             license_number="DEMO-1", license_expiry=date(2099, 1, 1))
        self.db.add_all([self.user, self.driver])
        self.db.commit()
        self.vehicle = main.create_vehicle(
            VehicleCreate(registration_no="DEMO-1", vehicle_type="Truck",
                          capacity_kg=1000, fuel_type="Diesel"), self.db, self.user)

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_shipment_tracking_and_schedule(self):
        shipment = main.create_shipment(ShipmentCreate(
            tracking_number="DEMO-S1", description="Sample cargo",
            origin="Whitefield", destination="Yelahanka"), self.db, self.user)
        now = datetime.now(timezone.utc)
        schedule = TripCreate(shipment_id=shipment.shipment_id,
                              vehicle_id=self.vehicle.vehicle_id, driver_id=self.driver.driver_id,
                              planned_departure=now, planned_arrival=now + timedelta(hours=2))
        trip = main.create_trip(schedule, self.db, self.user)
        self.assertEqual(trip.tracking_number, "DEMO-S1")
        with self.assertRaises(HTTPException) as duplicate:
            main.create_trip(schedule, self.db, self.user)
        self.assertEqual(duplicate.exception.status_code, 409)
        with self.assertRaises(HTTPException) as invalid:
            asyncio.run(main.update_shipment_status(shipment.shipment_id,
                        ShipmentStatusUpdate(status="delivered"), self.db, self.user))
        self.assertEqual(invalid.exception.status_code, 409)
        asyncio.run(main.update_shipment_status(shipment.shipment_id,
                    ShipmentStatusUpdate(status="picked_up"), self.db, self.user))
        asyncio.run(main.record_shipment_location(shipment.shipment_id,
                    ShipmentLocationCreate(latitude=12.97, longitude=77.75, source="manual"),
                    self.db, self.user))
        tracking = main.shipment_tracking(shipment.shipment_id, self.db, self.user)
        self.assertEqual([event.status for event in tracking.status_history], ["pending", "picked_up"])
        self.assertEqual(len(tracking.locations), 1)
        asyncio.run(main.undo_shipment_status(shipment.shipment_id, self.db, self.user))
        self.assertEqual(shipment.current_status, "pending")

    def test_maintenance_and_fuel(self):
        record = main.create_maintenance_record(MaintenanceCreate(
            vehicle_id=self.vehicle.vehicle_id, service_type="Inspection",
            scheduled_date=date.today()), self.db, self.user)
        main.update_maintenance_status(record["maintenance_id"],
                                       MaintenanceStatusUpdate(status="in_progress"), self.db, self.user)
        self.assertEqual(self.vehicle.current_status, "maintenance")
        main.update_maintenance_status(record["maintenance_id"],
                                       MaintenanceStatusUpdate(status="completed"), self.db, self.user)
        self.assertEqual(self.vehicle.current_status, "available")
        for day, odometer in ((1, 1000), (2, 1500)):
            main.create_fuel_record(FuelRecordCreate(vehicle_id=self.vehicle.vehicle_id,
                recorded_on=date(2026, 1, day), litres=50, total_cost=4750,
                odometer_km=odometer), self.db, self.user)
        overview = main.analytics_overview(self.db, self.user)
        self.assertEqual(overview["fuel"]["entries"], 2)
        self.assertEqual(overview["fuel"]["spend"], 9500)

    def test_validation_and_route_comparison(self):
        with self.assertRaises(ValidationError):
            VehicleCreate(registration_no="X", vehicle_type="Truck", capacity_kg=0, fuel_type="Diesel")
        with self.assertRaises(ValidationError):
            ShipmentLocationCreate(latitude=100, longitude=0)
        now = datetime.now(timezone.utc)
        result = optimize_demo_routes("whitefield", "devanahalli", "peak", now, "yelahanka")
        for key in ("shortest_distance_route", "traffic_optimized_route"):
            route = result[key]
            self.assertEqual(route["route_points"][0]["node"], "whitefield")
            self.assertEqual(route["route_points"][-1]["node"], "devanahalli")
            self.assertIn("yelahanka", [point["node"] for point in route["route_points"]])
            self.assertGreater(route["distance_km"], 0)
        with self.assertRaises(ValueError):
            optimize_demo_routes("whitefield", "whitefield", "normal", now)
