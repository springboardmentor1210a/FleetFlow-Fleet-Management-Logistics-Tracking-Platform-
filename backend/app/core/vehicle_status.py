from sqlalchemy.orm import Session

from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.maintenance import Maintenance


ACTIVE_STATUSES = ["Active", "In Progress"]


def get_vehicle_status(db: Session, vehicle_id: int) -> str:
    """
    Calculate the correct status of a vehicle
    using its current maintenance and assignment records.
    """

    maintenance = db.query(Maintenance).filter(
        Maintenance.vehicle_id == vehicle_id,
        Maintenance.status == "In Progress"
    ).first()

    if maintenance:
        return "Under Maintenance"

    assignment = db.query(Assignment).filter(
        Assignment.vehicle_id == vehicle_id,
        Assignment.status.in_(ACTIVE_STATUSES)
    ).first()

    if assignment:
        return "Assigned"

    return "Available"


def sync_vehicle_status(db: Session, vehicle_id: int):
    """
    Update the vehicle's stored status automatically.
    """

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        return None

    vehicle.status = get_vehicle_status(db, vehicle_id)

    return vehicle.status