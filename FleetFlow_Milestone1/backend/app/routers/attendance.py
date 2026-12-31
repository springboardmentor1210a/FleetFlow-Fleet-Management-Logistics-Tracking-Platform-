from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import DriverAttendance, DriverAttendanceStatus, User, UserRole
from app.schemas import DriverAttendanceUpdate, DriverCheckInRequest

router = APIRouter(prefix="/api/attendance", tags=["Driver Attendance"])
MANAGEMENT_ROLES = (UserRole.administrator, UserRole.fleet_manager)


def _attendance_data(driver: User, record: DriverAttendance | None) -> dict:
    return {
        "driver_id": driver.id,
        "driver_name": driver.full_name,
        "username": driver.username,
        "attendance_date": record.attendance_date if record else None,
        "status": record.status.value if record else "Not marked",
        "checked_in_at": record.checked_in_at if record else None,
        "checked_out_at": record.checked_out_at if record else None,
        "note": record.note if record else "",
    }


@router.get("")
def list_attendance(
    attendance_date: date | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    target_date = attendance_date or date.today()
    rows = (
        db.query(User, DriverAttendance)
        .outerjoin(
            DriverAttendance,
            and_(
                DriverAttendance.driver_id == User.id,
                DriverAttendance.attendance_date == target_date,
            ),
        )
        .filter(User.role == UserRole.driver)
        .order_by(User.full_name)
        .all()
    )
    return [_attendance_data(driver, record) for driver, record in rows]


@router.get("/me")
def my_attendance(
    attendance_date: date | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.driver)),
):
    target_date = attendance_date or date.today()
    record = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == user.id,
        DriverAttendance.attendance_date == target_date,
    ).first()
    return _attendance_data(user, record)


@router.post("/me/check-in")
def check_in(
    payload: DriverCheckInRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.driver)),
):
    if payload.attendance_date != date.today():
        raise HTTPException(status_code=422, detail="Drivers can only check in for the current date")
    record = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == user.id,
        DriverAttendance.attendance_date == payload.attendance_date,
    ).with_for_update().first()
    if record and record.status not in (DriverAttendanceStatus.present, DriverAttendanceStatus.late):
        raise HTTPException(status_code=409, detail="Attendance was already marked as absent or on leave")
    if record and record.checked_in_at is not None:
        raise HTTPException(status_code=409, detail="You are already checked in for this date")

    now = datetime.now(timezone.utc)
    if record is None:
        record = DriverAttendance(
            driver_id=user.id,
            attendance_date=payload.attendance_date,
            status=DriverAttendanceStatus(payload.status),
            checked_in_at=now,
        )
        db.add(record)
    else:
        record.status = DriverAttendanceStatus(payload.status)
        record.checked_in_at = now

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Attendance was updated concurrently. Please retry.") from exc
    db.refresh(record)
    return _attendance_data(user, record)


@router.post("/me/check-out")
def check_out(
    attendance_date: date,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.driver)),
):
    if attendance_date != date.today():
        raise HTTPException(status_code=422, detail="Drivers can only check out for the current date")
    record = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == user.id,
        DriverAttendance.attendance_date == attendance_date,
    ).with_for_update().first()
    if record is None:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    if record.status not in (DriverAttendanceStatus.present, DriverAttendanceStatus.late) or record.checked_in_at is None:
        raise HTTPException(status_code=409, detail="You must check in before checking out")
    if record.checked_out_at is not None:
        raise HTTPException(status_code=409, detail="You are already checked out")

    record.checked_out_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)
    return _attendance_data(user, record)


@router.put("/{driver_id}")
def record_attendance(
    driver_id: int,
    payload: DriverAttendanceUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    driver = db.query(User).filter(User.id == driver_id, User.role == UserRole.driver).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")

    record = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == driver_id,
        DriverAttendance.attendance_date == payload.attendance_date,
    ).with_for_update().first()
    if record is None:
        record = DriverAttendance(
            driver_id=driver_id,
            attendance_date=payload.attendance_date,
            status=payload.status,
        )
        db.add(record)

    record.status = payload.status
    record.note = payload.note.strip() if payload.note else None
    if payload.status in (DriverAttendanceStatus.present, DriverAttendanceStatus.late):
        if record.checked_in_at is None:
            record.checked_in_at = datetime.now(timezone.utc)
    else:
        record.checked_in_at = None
        record.checked_out_at = None

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Attendance was updated concurrently. Please retry.") from exc
    db.refresh(record)
    return _attendance_data(driver, record)


@router.post("/{driver_id}/check-out")
def check_out_driver(
    driver_id: int,
    attendance_date: date,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    record = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == driver_id,
        DriverAttendance.attendance_date == attendance_date,
    ).with_for_update().first()
    if record is None:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    if record.status not in (DriverAttendanceStatus.present, DriverAttendanceStatus.late) or record.checked_in_at is None:
        raise HTTPException(status_code=409, detail="The driver must be checked in before checking out")
    if record.checked_out_at is not None:
        raise HTTPException(status_code=409, detail="The driver has already been checked out")

    record.checked_out_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)
    driver = db.query(User).filter(User.id == driver_id).first()
    return _attendance_data(driver, record)
