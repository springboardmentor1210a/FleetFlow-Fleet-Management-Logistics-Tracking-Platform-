"""Driver Management Module: Registration, Attendance, Assignments, Activity Logs & Analytics."""

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models import Driver, DriverAttendanceLog, Trip, User
from app.schemas.domain import AttendanceAction, DriverCreate, DriverUpdate

router = APIRouter(prefix="/drivers", tags=["Driver Management"])


def _serialize_driver(d: Driver) -> dict:
    return {
        "id": d.id,
        "driver_code": d.driver_code,
        "full_name": d.full_name,
        "phone": d.phone,
        "email": d.email,
        "license_number": d.license_number,
        "license_type": d.license_type,
        "license_expiry": str(d.license_expiry),
        "home_city": d.home_city,
        "home_state": d.home_state,
        "status": d.status,
        "attendance_status": d.attendance_status,
        "last_check_in": d.last_check_in.isoformat() if d.last_check_in else None,
        "rating": d.rating,
        "on_time_rate": d.on_time_rate,
        "total_trips": d.total_trips,
        "total_distance_km": d.total_distance_km,
        "safety_score": d.safety_score,
        "assigned_vehicle": {
            "id": d.assigned_vehicle.id,
            "vehicle_code": d.assigned_vehicle.vehicle_code,
            "registration_number": d.assigned_vehicle.registration_number,
        }
        if d.assigned_vehicle
        else None,
    }


@router.get("")
def list_drivers(
    status: Optional[str] = None,
    attendance_status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Driver)
    if status:
        query = query.filter(Driver.status == status)
    if attendance_status:
        query = query.filter(Driver.attendance_status == attendance_status)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            (Driver.full_name.ilike(like))
            | (Driver.driver_code.ilike(like))
            | (Driver.license_number.ilike(like))
            | (Driver.home_city.ilike(like))
        )

    total = query.count()
    items = query.order_by(Driver.id.desc()).offset((page - 1) * page_size).limit(page_size).all()

    all_drivers = db.query(Driver).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_drivers": len(all_drivers),
            "available": sum(1 for d in all_drivers if d.status == "Available"),
            "on_trip": sum(1 for d in all_drivers if d.status == "On Trip"),
            "checked_in": sum(1 for d in all_drivers if d.attendance_status == "Checked In"),
            "avg_safety_score": round(sum(d.safety_score for d in all_drivers) / max(len(all_drivers), 1), 1),
        },
        "items": [_serialize_driver(d) for d in items],
    }


@router.post("", status_code=201)
def register_driver(
    payload: DriverCreate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    if db.query(Driver).filter(Driver.license_number == payload.license_number.upper()).first():
        raise HTTPException(status_code=409, detail="Driver with this license number already exists.")

    count = db.query(Driver).count() + 1
    code = payload.driver_code or f"DRV-IN-{100 + count}"

    driver = Driver(
        driver_code=code.upper(),
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        email=payload.email.strip(),
        license_number=payload.license_number.upper(),
        license_type=payload.license_type,
        license_expiry=payload.license_expiry,
        home_city=payload.home_city,
        home_state=payload.home_state,
        status="Available",
        attendance_status="Checked In",
        last_check_in=datetime.now(timezone.utc),
    )
    db.add(driver)
    db.commit()
    db.refresh(driver)
    return _serialize_driver(driver)


@router.patch("/{driver_id}")
def update_driver(
    driver_id: int,
    payload: DriverUpdate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    driver = db.query(Driver).filter(Driver.id == driver_id).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found.")
    for field in ("phone", "status", "attendance_status", "home_city", "home_state", "license_expiry"):
        val = getattr(payload, field)
        if val is not None:
            setattr(driver, field, val)
    db.commit()
    db.refresh(driver)
    return _serialize_driver(driver)


@router.post("/{driver_id}/attendance")
def record_attendance(
    driver_id: int,
    payload: AttendanceAction,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    driver = db.query(Driver).filter(Driver.id == driver_id).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found.")

    now = datetime.now(timezone.utc)
    if payload.action == "CHECK_IN":
        driver.attendance_status = "Checked In"
        driver.last_check_in = now
        if driver.status == "Off Duty":
            driver.status = "Available"
    elif payload.action == "CHECK_OUT":
        driver.attendance_status = "Checked Out"
        if driver.status == "Available":
            driver.status = "Off Duty"
    elif payload.action == "BREAK_START":
        driver.attendance_status = "On Break"
    elif payload.action == "BREAK_END":
        driver.attendance_status = "Checked In"

    log = DriverAttendanceLog(
        driver_id=driver.id,
        action=payload.action,
        city=payload.city,
        notes=payload.notes,
        recorded_at=now,
    )
    db.add(log)
    db.commit()
    db.refresh(driver)
    return {"driver": _serialize_driver(driver), "recorded_action": payload.action}


@router.get("/{driver_id}/activity")
def get_driver_activity(
    driver_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    driver = db.query(Driver).filter(Driver.id == driver_id).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found.")

    attendance = (
        db.query(DriverAttendanceLog)
        .filter(DriverAttendanceLog.driver_id == driver_id)
        .order_by(DriverAttendanceLog.recorded_at.desc())
        .limit(20)
        .all()
    )
    trips = (
        db.query(Trip)
        .filter(Trip.driver_id == driver_id)
        .order_by(Trip.created_at.desc())
        .limit(15)
        .all()
    )
    return {
        "driver": _serialize_driver(driver),
        "attendance_logs": [
            {
                "id": a.id,
                "action": a.action,
                "city": a.city,
                "notes": a.notes,
                "recorded_at": a.recorded_at.isoformat() if a.recorded_at else None,
            }
            for a in attendance
        ],
        "recent_trips": [
            {
                "id": t.id,
                "trip_code": t.trip_code,
                "route": f"{t.origin_city} -> {t.destination_city}",
                "distance_km": t.planned_distance_km,
                "status": t.status,
                "scheduled_start": t.scheduled_start.isoformat() if t.scheduled_start else None,
            }
            for t in trips
        ],
    }
