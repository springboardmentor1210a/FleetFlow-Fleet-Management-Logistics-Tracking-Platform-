"""Exercise FleetFlow on the configured database; roll back all sample records."""

import asyncio
from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.orm import Session

from app import main
from app.database import engine
from app.models import Driver, User
from app.route_optimizer import optimize_demo_routes
from app.schemas import (
    FuelRecordCreate, MaintenanceCreate, MaintenanceStatusUpdate, ShipmentCreate,
    ShipmentLocationCreate, ShipmentStatusUpdate, TripCreate, VehicleCreate,
)


def demonstrate():
    suffix = uuid4().hex[:8]
    now = datetime.now(timezone.utc)
    with engine.connect() as connection:
        transaction = connection.begin()
        try:
            with Session(bind=connection, join_transaction_mode="create_savepoint",
                         expire_on_commit=False) as db:
                # This fixture has no usable sign-in credential.
                user = User(full_name="Workflow demonstration", email=f"demo-{suffix}@example.com",
                            password_hash="unused", role="fleet_manager")
                driver = Driver(full_name="Sample driver", phone=str(int(suffix, 16)),
                                license_number=f"DEMO-{suffix}", license_expiry=date(2099, 1, 1))
                db.add_all([user, driver])
                db.commit()
                vehicle = main.create_vehicle(VehicleCreate(
                    registration_no=f"D-{suffix}", vehicle_type="Truck",
                    capacity_kg=1000, fuel_type="Diesel"), db, user)
                shipment = main.create_shipment(ShipmentCreate(
                    tracking_number=f"S-{suffix}", description="Sample cargo",
                    origin="Whitefield", destination="Yelahanka"), db, user)
                print("Fleet and shipment created")
                route = optimize_demo_routes("whitefield", "yelahanka", "normal", now)
                print("Sample route comparison completed", route["origin"], "to", route["destination"])
                main.create_trip(TripCreate(shipment_id=shipment.shipment_id,
                    vehicle_id=vehicle.vehicle_id, driver_id=driver.driver_id,
                    planned_departure=now, planned_arrival=now + timedelta(hours=2)), db, user)
                asyncio.run(main.update_shipment_status(shipment.shipment_id,
                    ShipmentStatusUpdate(status="picked_up"), db, user))
                asyncio.run(main.record_shipment_location(shipment.shipment_id,
                    ShipmentLocationCreate(latitude=12.97, longitude=77.75, source="manual"), db, user))
                tracking = main.shipment_tracking(shipment.shipment_id, db, user)
                print("Trip scheduled; tracking history events", len(tracking.status_history))
                service_vehicle = main.create_vehicle(VehicleCreate(
                    registration_no=f"M-{suffix}", vehicle_type="Truck",
                    capacity_kg=1000, fuel_type="Diesel"), db, user)
                maintenance = main.create_maintenance_record(MaintenanceCreate(
                    vehicle_id=service_vehicle.vehicle_id, service_type="Inspection",
                    scheduled_date=date.today()), db, user)
                main.update_maintenance_status(maintenance["maintenance_id"],
                    MaintenanceStatusUpdate(status="in_progress"), db, user)
                main.update_maintenance_status(maintenance["maintenance_id"],
                    MaintenanceStatusUpdate(status="completed"), db, user)
                main.create_fuel_record(FuelRecordCreate(vehicle_id=vehicle.vehicle_id,
                    recorded_on=date.today(), litres=50, total_cost=4750), db, user)
                main.analytics_overview(db, user)
                print("Maintenance, fuel and analytics completed")
        finally:
            transaction.rollback()
            print("Demonstration records rolled back")


if __name__ == "__main__":
    demonstrate()
