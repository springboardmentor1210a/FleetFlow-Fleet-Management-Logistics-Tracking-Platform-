from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import require_roles
from app.models import User, UserRole, Vehicle, VehicleStatus
from app.schemas import DashboardSummary

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])

@router.get("/summary", response_model=DashboardSummary)
def summary(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.administrator, UserRole.fleet_manager, UserRole.dispatcher)),
):
    total = db.query(Vehicle).count()
    active = db.query(Vehicle).filter(Vehicle.status == VehicleStatus.active).count()
    transit = db.query(Vehicle).filter(Vehicle.status == VehicleStatus.in_transit).count()
    maintenance = db.query(Vehicle).filter(Vehicle.status == VehicleStatus.maintenance).count()
    idle = db.query(Vehicle).filter(Vehicle.status == VehicleStatus.idle).count()
    drivers = db.query(User).filter(User.role == UserRole.driver, User.is_active.is_(True)).count()
    utilization = round(((active + transit) / total) * 100) if total else 0
    fuel_types = db.query(Vehicle.fuel_type, func.count(Vehicle.id)).group_by(Vehicle.fuel_type).order_by(Vehicle.fuel_type).all()
    return {
        "total_vehicles": total,
        "active_vehicles": active,
        "in_transit_vehicles": transit,
        "maintenance_vehicles": maintenance,
        "idle_vehicles": idle,
        "total_drivers": drivers,
        "fleet_utilization": utilization,
        "fuel_type_distribution": {fuel_type: count for fuel_type, count in fuel_types},
    }
