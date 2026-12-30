
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.roles import UserRole
from app.dependencies.auth import require_roles

from app.models.maintenance import Maintenance
from app.models.vehicle import Vehicle
from app.models.user import User


router = APIRouter(
    prefix="/maintenance-reports",
    tags=["Maintenance Alerts & Reports"]
)


# Dispatcher can access operational alerts.
OPERATIONAL_ROLES = [
    UserRole.ADMINISTRATOR,
    UserRole.FLEET_MANAGER,
    UserRole.DISPATCHER
]

# Detailed reports remain restricted.
MANAGER_ROLES = [
    UserRole.ADMINISTRATOR,
    UserRole.FLEET_MANAGER
]


def get_vehicle_details(db: Session, vehicle_id: int):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        return {
            "vehicle_id": vehicle_id,
            "vehicle_number": "Unknown",
            "vehicle_type": "Unknown"
        }

    return {
        "vehicle_id": vehicle.id,
        "vehicle_number": vehicle.registration_number,
        "vehicle_type": vehicle.vehicle_type
    }


@router.get("/upcoming")
def upcoming_maintenance_alerts(
    days: int = 7,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*OPERATIONAL_ROLES)
    )
):
    today = date.today()
    end_date = today + timedelta(days=days)

    records = db.query(Maintenance).filter(
        Maintenance.status == "Scheduled",
        Maintenance.service_date >= today,
        Maintenance.service_date <= end_date
    ).order_by(Maintenance.service_date.asc()).all()

    return {
        "alert_type": "Upcoming Maintenance",
        "days_ahead": days,
        "total_alerts": len(records),
        "alerts": [
            {
                **get_vehicle_details(db, record.vehicle_id),
                "maintenance_id": record.id,
                "maintenance_number": record.maintenance_number,
                "maintenance_type": record.maintenance_type,
                "service_date": str(record.service_date),
                "scheduled_start_time": str(record.scheduled_start_time),
                "status": record.status
            }
            for record in records
        ]
    }


@router.get("/overdue")
def overdue_maintenance_alerts(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*OPERATIONAL_ROLES)
    )
):
    today = date.today()

    records = db.query(Maintenance).filter(
        Maintenance.status == "Scheduled",
        Maintenance.service_date < today
    ).order_by(Maintenance.service_date.asc()).all()

    return {
        "alert_type": "Overdue Maintenance",
        "total_alerts": len(records),
        "alerts": [
            {
                **get_vehicle_details(db, record.vehicle_id),
                "maintenance_id": record.id,
                "maintenance_number": record.maintenance_number,
                "maintenance_type": record.maintenance_type,
                "service_date": str(record.service_date),
                "expected_completion": str(record.expected_completion),
                "status": record.status,
                "days_overdue": (today - record.service_date).days
            }
            for record in records
        ]
    }


@router.get("/completion")
def maintenance_completion_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):
    records = db.query(Maintenance).order_by(
        Maintenance.id.desc()
    ).all()

    completed = [
        record for record in records
        if record.status == "Completed"
    ]

    return {
        "total_records": len(records),
        "completed": len(completed),
        "scheduled": sum(r.status == "Scheduled" for r in records),
        "in_progress": sum(r.status == "In Progress" for r in records),
        "cancelled": sum(r.status == "Cancelled" for r in records),
        "completion_rate": round(
            len(completed) / len(records) * 100, 2
        ) if records else 0,
        "completed_records": [
            {
                **get_vehicle_details(db, record.vehicle_id),
                "maintenance_number": record.maintenance_number,
                "maintenance_type": record.maintenance_type,
                "service_date": str(record.service_date),
                "actual_completion_date": (
                    str(record.actual_completion_date)
                    if record.actual_completion_date else None
                ),
                "cost": record.cost
            }
            for record in completed
        ]
    }


@router.get("/cost")
def maintenance_cost_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):
    records = db.query(Maintenance).filter(
        Maintenance.status == "Completed"
    ).all()

    total_cost = sum(record.cost or 0 for record in records)

    cost_by_type = {}

    for record in records:
        maintenance_type = record.maintenance_type
        cost_by_type[maintenance_type] = (
            cost_by_type.get(maintenance_type, 0) + (record.cost or 0)
        )

    return {
        "total_completed_maintenance": len(records),
        "total_maintenance_cost": round(total_cost, 2),
        "average_cost": round(
            total_cost / len(records), 2
        ) if records else 0,
        "cost_by_maintenance_type": [
            {
                "maintenance_type": key,
                "total_cost": round(value, 2)
            }
            for key, value in cost_by_type.items()
        ]
    }


@router.get("/vehicle/{vehicle_id}/history")
def vehicle_maintenance_history(
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    records = db.query(Maintenance).filter(
        Maintenance.vehicle_id == vehicle_id
    ).order_by(Maintenance.service_date.desc()).all()

    return {
        "vehicle_id": vehicle.id,
        "vehicle_number": vehicle.registration_number,
        "vehicle_type": vehicle.vehicle_type,
        "total_maintenance_records": len(records),
        "total_maintenance_cost": round(
            sum(record.cost or 0 for record in records), 2
        ),
        "maintenance_history": [
            {
                "maintenance_number": record.maintenance_number,
                "maintenance_type": record.maintenance_type,
                "description": record.description,
                "service_date": str(record.service_date),
                "expected_completion": str(record.expected_completion),
                "actual_completion_date": (
                    str(record.actual_completion_date)
                    if record.actual_completion_date else None
                ),
                "cost": record.cost,
                "status": record.status
            }
            for record in records
        ]
    }
