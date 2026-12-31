"""Create demo identities and sample records without overwriting existing accounts."""
import os
from datetime import date, timedelta, datetime, timezone
import json
from sqlalchemy import select
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import User, Vehicle, Shipment, Trip
from app.services.routing import haversine
from app.models.operations import Maintenance, Fuel, DriverProfile, Event

demo = os.getenv("DEMO_MODE", "false").lower() == "true"
email = os.getenv("ADMIN_EMAIL") or ("admin@fleetflow.example.com" if demo else "")
password = os.getenv("ADMIN_PASSWORD") or ("FleetFlowDemo2026!" if demo else "")
if not demo and (len(os.getenv("JWT_SECRET_KEY", "")) < 32 or (email and len(password) < 12)):
    raise SystemExit("Configure a signing key and a strong administrator password.")

def user(db, email, name, role, password):
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        return existing
    row = User(email=email, full_name=name, role=role, hashed_password=hash_password(password))
    db.add(row)
    db.flush()
    return row

with SessionLocal.begin() as db:
    if email and password:
        user(db, email.lower(), "FleetFlow Administrator", "admin", password)
    if demo:
        driver = user(db, "driver@fleetflow.example.com", "Asha Rao", "driver", password)
        user(db, "dispatch@fleetflow.example.com", "Ravi Shah", "dispatcher", password)
        user(db, "manager@fleetflow.example.com", "Maya Singh", "fleet_manager", password)
        if not db.get(DriverProfile, driver.id):
            db.add(DriverProfile(user_id=driver.id, license_number="DEMO-LIC-014"))
        if not db.scalar(select(Vehicle).where(Vehicle.vehicle_id == "FF-014")):
            van = Vehicle(vehicle_id="FF-014", registration_number="DEMO-014",
                          vehicle_type="Van", capacity=1200, assigned_driver_id=driver.id)
            db.add(van)
            db.flush()
            db.add(Maintenance(vehicle_id=van.id, category="Oil Change", due_on=date.today()+timedelta(days=2), notes="Demo service"))
            db.add(Fuel(vehicle_id=van.id, recorded_on=date.today(), liters=35, distance_km=280, cost=3150))
        if not db.scalar(select(Shipment).where(Shipment.shipment_id == "FF-S101")):
            db.add(Shipment(shipment_id="FF-S101", origin="Hyderabad depot", destination="Gachibowli",
                            origin_lat=17.385, origin_lon=78.4867, destination_lat=17.4401,
                            destination_lon=78.3489, weight_kg=180, priority="High"))

        if driver.is_active and driver.role == "driver" and not db.scalar(
                select(Shipment).where(Shipment.shipment_id == "FF-S102")):
            vehicle = db.scalar(select(Vehicle).where(Vehicle.vehicle_id == "FF-022"))
            if not vehicle:
                vehicle = Vehicle(vehicle_id="FF-022", registration_number="DEMO-022",
                                  vehicle_type="Van", capacity=900, assigned_driver_id=driver.id)
                db.add(vehicle)
                db.flush()
                shipment = Shipment(shipment_id="FF-S102", origin="Hyderabad", destination="Secunderabad",
                                    origin_lat=17.385, origin_lon=78.4867, destination_lat=17.4399,
                                    destination_lon=78.4983, weight_kg=140, status="Assigned", vehicle_id=vehicle.id)
                db.add(shipment)
                db.flush()
                distance = round(haversine((17.385, 78.4867), (17.4399, 78.4983)), 2)
                departure = datetime.now(timezone.utc) + timedelta(minutes=10)
                arrival = departure + timedelta(minutes=distance * 1.5)
                db.add(Trip(shipment_id=shipment.id, assigned_driver_id=driver.id,
                            scheduled_departure=departure, planned_arrival=arrival, estimated_arrival=arrival,
                            route_geometry=json.dumps([[78.4867,17.385],[78.4983,17.4399]]),
                            distance_km=distance, duration_minutes=distance * 1.5,
                            routing_source="straight-line fallback", traffic_source="none"))
                db.add(Event(kind="Trip assignment", subject="FF-S102", message="Demo trip scheduled", driver_id=driver.id))
