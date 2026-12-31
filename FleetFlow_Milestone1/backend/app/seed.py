import random
from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session
from app.database import SessionLocal
from app.models import (
    MaintenanceSchedule,
    MaintenanceStatus,
    FuelRecord,
    Shipment,
    ShipmentStatus,
    User,
    UserRole,
    Vehicle,
    VehicleStatus,
)
from app.security import hash_password

DEMO_PASSWORD = "FleetFlow@123"

def seed():
    db: Session = SessionLocal()
    try:
        admin = db.query(User).filter(User.username == "admin").first()
        if admin:
            admin.full_name = "Admin"
            db.commit()
        if db.query(User).count() == 0:
            users = [
                User(username="admin", full_name="Admin", email="admin@fleetflow.com", hashed_password=hash_password(DEMO_PASSWORD), role=UserRole.administrator),
                User(username="manager", full_name="Fleet Manager", email="manager@fleetflow.com", hashed_password=hash_password(DEMO_PASSWORD), role=UserRole.fleet_manager),
                User(username="dispatcher", full_name="Operations Dispatcher", email="dispatcher@fleetflow.com", hashed_password=hash_password(DEMO_PASSWORD), role=UserRole.dispatcher),
                User(
                    username="driver",
                    full_name="Demo Driver",
                    email="driver@fleetflow.com",
                    hashed_password=hash_password(DEMO_PASSWORD),
                    role=UserRole.driver,
                    license_number="DL-DEMO-001",
                    license_category="Heavy Vehicle",
                    license_expiry=date.today() + timedelta(days=365),
                ),
            ]
            db.add_all(users)
            db.commit()
        if db.query(Vehicle).count() == 0:
            vehicles = [
                Vehicle(vehicle_id="V001", registration_number="TN10AB1234", vehicle_type="Truck", capacity=12.0, fuel_type="Diesel", status=VehicleStatus.active),
                Vehicle(vehicle_id="V002", registration_number="TN10CD5678", vehicle_type="Van", capacity=3.5, fuel_type="Diesel", status=VehicleStatus.in_transit),
                Vehicle(vehicle_id="V003", registration_number="TN10EF9012", vehicle_type="Truck", capacity=10.0, fuel_type="Diesel", status=VehicleStatus.maintenance),
            ]
            db.add_all(vehicles)
            db.commit()
        if db.query(MaintenanceSchedule).count() == 0:
            admin = db.query(User).filter(User.username == "admin").first()
            vehicles = db.query(Vehicle).order_by(Vehicle.id.asc()).all()
            if admin and len(vehicles) >= 3:
                now = datetime.utcnow()
                db.add_all([
                    MaintenanceSchedule(
                        vehicle_id=vehicles[0].id,
                        service_type="Oil Change",
                        scheduled_at=now - timedelta(days=2),
                        notes="Overdue by two days; complete before next dispatch.",
                        status=MaintenanceStatus.scheduled,
                        created_by_user_id=admin.id,
                    ),
                    MaintenanceSchedule(
                        vehicle_id=vehicles[2].id,
                        service_type="Brake Service",
                        scheduled_at=now + timedelta(days=3),
                        notes="Inspect pads, discs, and brake fluid.",
                        status=MaintenanceStatus.in_progress,
                        created_by_user_id=admin.id,
                    ),
                    MaintenanceSchedule(
                        vehicle_id=vehicles[1].id,
                        service_type="General Inspection",
                        scheduled_at=now - timedelta(days=14),
                        notes="Safety certificate renewed.",
                        status=MaintenanceStatus.completed,
                        completed_at=now - timedelta(days=13),
                        created_by_user_id=admin.id,
                    ),
                ])
                db.commit()
        if db.query(FuelRecord).count() == 0:
            vehicles = db.query(Vehicle).order_by(Vehicle.id.asc()).all()
            if vehicles:
                now = datetime.utcnow()
                records = []
                for index, vehicle in enumerate(vehicles[:6]):
                    for fill_index in range(3):
                        records.append(FuelRecord(
                            vehicle_id=vehicle.id,
                            liters=round(55 + index * 7 + fill_index * 8.5, 1),
                            odometer_km=round(10000 + index * 2500 + fill_index * 420, 1),
                            cost=round((55 + index * 7 + fill_index * 8.5) * (98 if vehicle.fuel_type in ("Diesel", "CNG") else 104), 2),
                            recorded_at=now - timedelta(days=(6 - fill_index * 3) + index),
                            notes="Seeded fuel record",
                        ))
                db.add_all(records)
                db.commit()
        shipment_count = db.query(Shipment).count()
        if shipment_count < 10:
            routes = [
                ("Chennai", "Bengaluru", 13.0827, 80.2707, 12.9716, 77.5946),
                ("Mumbai", "Pune", 19.0760, 72.8777, 18.5204, 73.8567),
                ("Delhi", "Jaipur", 28.6139, 77.2090, 26.9124, 75.7873),
                ("Hyderabad", "Vijayawada", 17.3850, 78.4867, 16.5062, 80.6480),
                ("Kolkata", "Bhubaneswar", 22.5726, 88.3639, 20.2961, 85.8245),
                ("Ahmedabad", "Surat", 23.0225, 72.5714, 21.1702, 72.8311),
                ("Coimbatore", "Madurai", 11.0168, 76.9558, 9.9252, 78.1198),
                ("Lucknow", "Kanpur", 26.8467, 80.9462, 26.4499, 80.3319),
                ("Goa", "Mumbai", 15.2993, 74.1240, 19.0760, 72.8777),
                ("Tirunelveli", "Chennai", 8.7139, 77.7567, 13.0827, 80.2707),
                ("Mysuru", "Bengaluru", 12.2958, 76.6394, 12.9716, 77.5946),
                ("Nagpur", "Indore", 21.1458, 79.0882, 22.7196, 75.8577),
            ]
            packages = [
                "Electronics package",
                "Medical supplies",
                "Industrial components",
                "Retail inventory",
                "Fresh groceries",
                "Textile shipment",
                "Automotive parts",
                "Office equipment",
            ]
            statuses = list(ShipmentStatus)
            drivers = db.query(User).filter(User.role == UserRole.driver, User.is_active.is_(True)).all()
            vehicles = db.query(Vehicle).all()
            now = datetime.utcnow()

            for index in range(shipment_count + 1, 11):
                origin_name, destination_name, origin_lat, origin_lon, destination_lat, destination_lon = random.choice(routes)
                status = random.choice(statuses)
                departure = now - timedelta(hours=random.randint(1, 48))
                arrival = departure + timedelta(hours=random.randint(4, 36))
                tracking_number = f"FF{now.strftime('%y%m%d')}{index:04d}"
                shipment = Shipment(
                    tracking_number=tracking_number,
                    package_description=random.choice(packages),
                    weight_kg=round(random.uniform(2, 500), 1),
                    origin_name=origin_name,
                    origin_latitude=origin_lat,
                    origin_longitude=origin_lon,
                    destination_name=destination_name,
                    destination_latitude=destination_lat,
                    destination_longitude=destination_lon,
                    stops=[],
                    status=status,
                    assigned_driver_id=random.choice(drivers).id if drivers and status not in (ShipmentStatus.created, ShipmentStatus.cancelled) else None,
                    assigned_vehicle_id=random.choice(vehicles).id if vehicles and status not in (ShipmentStatus.created, ShipmentStatus.cancelled) else None,
                    scheduled_departure_at=departure,
                    estimated_arrival=arrival,
                    current_latitude=origin_lat if status not in (ShipmentStatus.created, ShipmentStatus.delivered) else None,
                    current_longitude=origin_lon if status not in (ShipmentStatus.created, ShipmentStatus.delivered) else None,
                )
                db.add(shipment)
            db.commit()
    finally:
        db.close()

if __name__ == "__main__":
    seed()
