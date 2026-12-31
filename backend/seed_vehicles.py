"""Optional repeatable sample data for local demonstration."""
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models import Vehicle

rows = [
    ('VH001', 'TS09AB1234', 'Truck', 5000, 'Diesel', 'Available'),
    ('VH002', 'TS10CD5678', 'Van', 1500, 'Petrol', 'In Transit'),
    ('VH003', 'TS08EF9012', 'Truck', 4000, 'Diesel', 'Maintenance'),
]
with SessionLocal() as db:
    for vehicle_id, reg, vehicle_type, capacity, fuel, state in rows:
        if not db.scalar(select(Vehicle).where(Vehicle.vehicle_id == vehicle_id)):
            db.add(Vehicle(vehicle_id=vehicle_id, registration_number=reg, vehicle_type=vehicle_type, capacity=capacity, fuel_type=fuel, status=state))
    db.commit()
print('Sample vehicles ready')
