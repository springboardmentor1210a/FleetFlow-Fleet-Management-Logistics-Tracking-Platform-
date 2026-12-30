from datetime import date, datetime
from calendar import monthrange
from typing import Literal, Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.roles import UserRole
from app.dependencies.auth import get_current_user, require_roles

from app.models.attendance import Attendance
from app.models.user import User


router = APIRouter(
    prefix="/attendance",
    tags=["Driver Attendance"]
)


# --------------------------------------------------
# ROLE PERMISSIONS
# --------------------------------------------------

MANAGEMENT_ROLES = [
    UserRole.FLEET_MANAGER,
    UserRole.DISPATCHER
]

VIEW_ROLES = [
    UserRole.ADMINISTRATOR,
    UserRole.FLEET_MANAGER,
    UserRole.DISPATCHER
]


# --------------------------------------------------
# REQUEST SCHEMAS
# --------------------------------------------------

class AttendanceCreate(BaseModel):

    driver_id: int
    attendance_date: date
    status: Literal["Present", "Absent", "Leave"]
    check_in: Optional[datetime] = None
    check_out: Optional[datetime] = None
    notes: Optional[str] = None


class AttendanceUpdate(BaseModel):

    status: Optional[
        Literal["Present", "Absent", "Leave"]
    ] = None

    check_in: Optional[datetime] = None
    check_out: Optional[datetime] = None
    notes: Optional[str] = None


# --------------------------------------------------
# RESPONSE HELPER
# --------------------------------------------------

def attendance_response(record, driver):

    return {
        "id": record.id,
        "driver_id": record.driver_id,
        "driver_name": driver.full_name if driver else "Unknown",
        "username": driver.username if driver else "Unknown",
        "attendance_date": str(record.attendance_date),
        "status": record.status,
        "check_in": (
            record.check_in.isoformat()
            if record.check_in else None
        ),
        "check_out": (
            record.check_out.isoformat()
            if record.check_out else None
        ),
        "notes": record.notes,
        "recorded_by": record.recorded_by,
        "created_at": (
            record.created_at.isoformat()
            if record.created_at else None
        )
    }


# --------------------------------------------------
# DRIVER SELF CHECK-IN
# --------------------------------------------------

@router.post("/my-attendance/check-in")
def driver_check_in(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if current_user.role != UserRole.DRIVER.value:
        raise HTTPException(
            status_code=403,
            detail="Only drivers can mark their own attendance"
        )

    today = date.today()

    existing = db.query(Attendance).filter(
        Attendance.driver_id == current_user.id,
        Attendance.attendance_date == today
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Attendance has already been recorded for today"
        )

    now = datetime.now()

    record = Attendance(
        driver_id=current_user.id,
        attendance_date=today,
        status="Present",
        check_in=now,
        recorded_by=current_user.id
    )

    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "message": "Attendance check-in successful",
        "attendance": attendance_response(record, current_user)
    }


# --------------------------------------------------
# DRIVER SELF CHECK-OUT
# --------------------------------------------------

@router.post("/my-attendance/check-out")
def driver_check_out(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if current_user.role != UserRole.DRIVER.value:
        raise HTTPException(
            status_code=403,
            detail="Only drivers can mark their own attendance"
        )

    today = date.today()

    record = db.query(Attendance).filter(
        Attendance.driver_id == current_user.id,
        Attendance.attendance_date == today
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Please check in before checking out"
        )

    if record.status != "Present" or not record.check_in:
        raise HTTPException(
            status_code=400,
            detail="A valid check-in is required before check-out"
        )

    if record.check_out:
        raise HTTPException(
            status_code=400,
            detail="You have already checked out today"
        )

    now = datetime.now()

    if now < record.check_in:
        raise HTTPException(
            status_code=400,
            detail="Check-out cannot be earlier than check-in"
        )

    record.check_out = now

    db.commit()
    db.refresh(record)

    return {
        "message": "Attendance check-out successful",
        "attendance": attendance_response(record, current_user)
    }


# --------------------------------------------------
# CREATE ATTENDANCE
# Fleet Manager and Dispatcher
# --------------------------------------------------

@router.post("/", status_code=status.HTTP_201_CREATED)
def create_attendance(
    data: AttendanceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGEMENT_ROLES)
    )
):

    driver = db.query(User).filter(
        User.id == data.driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    existing = db.query(Attendance).filter(
        Attendance.driver_id == data.driver_id,
        Attendance.attendance_date == data.attendance_date
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Attendance already recorded for this driver and date"
        )

    if data.check_in and data.check_out:
        if data.check_out < data.check_in:
            raise HTTPException(
                status_code=400,
                detail="Check-out cannot be earlier than check-in"
            )

    record = Attendance(
        driver_id=data.driver_id,
        attendance_date=data.attendance_date,
        status=data.status,
        check_in=data.check_in,
        check_out=data.check_out,
        notes=data.notes,
        recorded_by=current_user.id
    )

    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "message": "Attendance recorded successfully",
        "attendance": attendance_response(record, driver)
    }


# --------------------------------------------------
# GET ALL ATTENDANCE RECORDS
# Administrator, Fleet Manager and Dispatcher
# --------------------------------------------------

@router.get("/")
def get_attendance_records(
    attendance_date: Optional[date] = None,
    driver_id: Optional[int] = None,
    attendance_status: Optional[
        Literal["Present", "Absent", "Leave"]
    ] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*VIEW_ROLES)
    )
):

    query = db.query(Attendance)

    if attendance_date:
        query = query.filter(
            Attendance.attendance_date == attendance_date
        )

    if driver_id:
        query = query.filter(
            Attendance.driver_id == driver_id
        )

    if attendance_status:
        query = query.filter(
            Attendance.status == attendance_status
        )

    records = query.order_by(
        Attendance.attendance_date.desc(),
        Attendance.id.desc()
    ).all()

    results = []

    for record in records:

        driver = db.query(User).filter(
            User.id == record.driver_id
        ).first()

        results.append(
            attendance_response(record, driver)
        )

    return {
        "total_records": len(results),
        "attendance": results
    }


# --------------------------------------------------
# UPDATE ATTENDANCE
# Fleet Manager and Dispatcher
# --------------------------------------------------

@router.put("/{attendance_id}")
def update_attendance(
    attendance_id: int,
    data: AttendanceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGEMENT_ROLES)
    )
):

    record = db.query(Attendance).filter(
        Attendance.id == attendance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Attendance record not found"
        )

    update_data = data.model_dump(
        exclude_unset=True
    )

    check_in = update_data.get(
        "check_in",
        record.check_in
    )

    check_out = update_data.get(
        "check_out",
        record.check_out
    )

    if check_in and check_out and check_out < check_in:
        raise HTTPException(
            status_code=400,
            detail="Check-out cannot be earlier than check-in"
        )

    for key, value in update_data.items():
        setattr(record, key, value)

    db.commit()
    db.refresh(record)

    driver = db.query(User).filter(
        User.id == record.driver_id
    ).first()

    return {
        "message": "Attendance updated successfully",
        "attendance": attendance_response(record, driver)
    }


# --------------------------------------------------
# DRIVER VIEW OWN ATTENDANCE
# --------------------------------------------------

@router.get("/my-attendance")
def get_my_attendance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if current_user.role != UserRole.DRIVER.value:
        raise HTTPException(
            status_code=403,
            detail="This endpoint is for drivers only"
        )

    records = db.query(Attendance).filter(
        Attendance.driver_id == current_user.id
    ).order_by(
        Attendance.attendance_date.desc()
    ).all()

    return {
        "driver_id": current_user.id,
        "driver_name": current_user.full_name,
        "total_records": len(records),
        "attendance": [
            attendance_response(record, current_user)
            for record in records
        ]
    }


# --------------------------------------------------
# INDIVIDUAL DRIVER MONTHLY ATTENDANCE
# --------------------------------------------------

@router.get("/monthly/{driver_id}/{year}/{month}")
def get_monthly_attendance(
    driver_id: int,
    year: int,
    month: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if current_user.role == UserRole.DRIVER.value:
        if current_user.id != driver_id:
            raise HTTPException(
                status_code=403,
                detail="You can only view your own attendance"
            )

    elif current_user.role not in [
        UserRole.ADMINISTRATOR.value,
        UserRole.FLEET_MANAGER.value,
        UserRole.DISPATCHER.value
    ]:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to view attendance"
        )

    if year < 2000 or month < 1 or month > 12:
        raise HTTPException(
            status_code=400,
            detail="Invalid year or month"
        )

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    start_date = date(year, month, 1)

    end_date = date(
        year,
        month,
        monthrange(year, month)[1]
    )

    records = db.query(Attendance).filter(
        Attendance.driver_id == driver_id,
        Attendance.attendance_date >= start_date,
        Attendance.attendance_date <= end_date
    ).order_by(
        Attendance.attendance_date.asc()
    ).all()

    present = sum(
        1 for r in records if r.status == "Present"
    )

    absent = sum(
        1 for r in records if r.status == "Absent"
    )

    leave = sum(
        1 for r in records if r.status == "Leave"
    )

    recorded_days = len(records)

    attendance_percentage = (
        round(present / recorded_days * 100, 2)
        if recorded_days else None
    )

    return {
        "driver_id": driver.id,
        "driver_name": driver.full_name,
        "year": year,
        "month": month,
        "recorded_days": recorded_days,
        "present_days": present,
        "absent_days": absent,
        "leave_days": leave,
        "attendance_percentage": attendance_percentage,
        "attendance": [
            attendance_response(record, driver)
            for record in records
        ]
    }