from app.core.database import SessionLocal
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.maintenance import Maintenance

db = SessionLocal()

try:
    vehicles = db.query(Vehicle).all()

    updated_count = 0

    for vehicle in vehicles:

        maintenance = db.query(Maintenance).filter(
            Maintenance.vehicle_id == vehicle.id,
            Maintenance.status == "In Progress"
        ).first()

        if maintenance:
            correct_status = "Under Maintenance"

        else:
            assignment = db.query(Assignment).filter(
                Assignment.vehicle_id == vehicle.id,
                Assignment.status.in_(["Active", "In Progress"])
            ).first()

            if assignment:
                correct_status = "Assigned"
            else:
                correct_status = "Available"

        if vehicle.status != correct_status:
            vehicle.status = correct_status
            updated_count += 1

    db.commit()

    print("Vehicle status synchronization completed.")
    print(f"Total vehicles checked: {len(vehicles)}")
    print(f"Vehicle statuses updated: {updated_count}")

except Exception:
    db.rollback()
    raise

finally:
    db.close()