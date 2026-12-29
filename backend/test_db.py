from database import SessionLocal
from models import Vehicle

db = SessionLocal()

vehicle = Vehicle(
    vehicle_number="AP05AB1234",
    vehicle_type="Truck",
    model="Tata Ace",
    status="Available"
)

db.add(vehicle)
db.commit()

print("Vehicle saved to PostgreSQL successfully!")

db.close()