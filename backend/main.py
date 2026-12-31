
from websocket_manager import manager
from typing import Optional
from datetime import date
from zoneinfo import ZoneInfo
from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
    File,
    Form,
    UploadFile
)
import os
import secrets
import hashlib


from datetime import datetime, timedelta


from models import PasswordResetToken
from sqlalchemy.exc import IntegrityError
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
import json

from datetime import datetime, timedelta, date
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel, Field
from typing import Optional
from uuid import uuid4

import jwt
import requests
import time
import os
from pathlib import Path
from database import get_db

from auth import (
    verify_password,
    hash_password,
    create_access_token,
    get_current_user,
    require_roles,
    SECRET_KEY,
    ALGORITHM,
    ROLES
)

from models import (
    User,
    VehicleInspection,
    Vehicle,
    Shipment,
    ShipmentStatusHistory,
    Trip,
    TripStop,
    Driver,
    DriverAttendance,
    DriverActivityLog,
    Maintenance,
    FuelRecord,
    Notification,
    BackgroundTaskExecution,
    PasswordResetToken
)

from schemas import (
    DriverSignup,
    UserCreate,
    TripRouteSelection,
    VehicleInspectionCreate,
    VehicleInspectionResponse,
    ProfileUpdate,
    PasswordChange,
    DriverProfileUpdate,
    VehicleCreate,
    VehicleResponse,
    ShipmentCreate,
    ShipmentUpdate,
    ShipmentResponse,
    ShipmentStatusUpdate,
    TripScheduleUpdate,
    ShipmentLocationUpdate,
    TripCreate,
    TripStatusUpdate,
    TripResponse,
    TripStopUpdate,
    DriverCreate,
    DriverResponse,
    MaintenanceCreate,
    MaintenanceResponse,
    FuelRecordCreate,
    FuelRecordResponse
)
from celery_app import celery_app
from tasks.maintenance_tasks import check_maintenance_alerts

# ---------------- APPLICATION SETUP ----------------

app = FastAPI(title="FleetFlow - Fleet Management System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://verdant-kitsune-c24c36.netlify.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- REQUEST MODELS ----------------

class DriverStatusUpdate(BaseModel):
    status: str
class UserRoleUpdate(BaseModel):
    role: str


class UserPasswordUpdate(BaseModel):
    password: str = Field(min_length=8)


class ProfileUpdate(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None


class DriverProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    license_expiry: Optional[date] = None

class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8)
class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8)

@app.post("/auth/forgot-password")
def forgot_password(
    data: ForgotPasswordRequest,
    db: Session = Depends(get_db)
):
    email = data.email.strip().lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="No account found with this email."
        )

    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode()).hexdigest()

    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None)
    ).update({"used_at": datetime.utcnow()})

    reset_record = PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=datetime.utcnow() + timedelta(minutes=30)
    )

    try:
        db.add(reset_record)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to generate reset token."
        )

    return {
        "message": "Password reset token generated successfully.",
        "reset_token": token,
        "expires_in_minutes": 30
    }

@app.post("/auth/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    import hashlib
    from datetime import datetime

    token_hash = hashlib.sha256(data.token.encode()).hexdigest()

    reset_record = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > datetime.utcnow()
        )
        .first()
    )

    if not reset_record:
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired password reset link"
        )

    user = db.query(User).filter(User.id == reset_record.user_id).first()

    if not user:
        raise HTTPException(status_code=400, detail="Invalid password reset link")

    user.password = hash_password(data.new_password)
    user.token_version += 1

    # Make this token and all other outstanding tokens unusable.
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None)
    ).update(
        {"used_at": datetime.utcnow()},
        synchronize_session=False
    )

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Password reset failed")

    return {"message": "Password reset successfully"}

class DriverActivityCreate(BaseModel):
    driver_id: int
    action: str
    description: str


class AttendanceCreate(BaseModel):
    driver_id: int
    attendance_date: date
    status: str = "Present"
    remarks: Optional[str] = None

class AttendanceUpdate(BaseModel):
    status: Optional[str] = None
    remarks: Optional[str] = None
class MaintenanceStatusUpdate(BaseModel):
    status: str


class VehicleUpdate(BaseModel):
    registration_number: Optional[str] = None
    vehicle_type: Optional[str] = None
    capacity: Optional[float] = Field(default=None, gt=0)
    fuel_type: Optional[str] = None
    mileage_kmpl: Optional[float] = Field(default=None, gt=0)
    assigned_driver: Optional[str] = None
    status: Optional[str] = None

# ---------------- NOTIFICATION MANAGEMENT ----------------

@app.get("/notifications")
def get_notifications(
    db: Session = Depends(get_db),
    user=Depends(require_roles(
        "Administrator",
        "Fleet Manager",
        "Dispatcher",
        "Driver"
    ))
):
    notifications = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
        .all()
    )

    return [
        {
            "id": item.id,
            "maintenance_id": item.maintenance_id,
            "vehicle_id": item.vehicle_id,
            "alert_type": item.alert_type,
            "title": item.title,
            "message": item.message,
            "is_read": item.is_read,
            "created_at": item.created_at
        }
        for item in notifications
    ]


@app.get("/notifications/unread-count")
def get_unread_notification_count(
    db: Session = Depends(get_db),
    user=Depends(require_roles(
        "Administrator",
        "Fleet Manager",
        "Dispatcher",
        "Driver"
    ))
):
    count = db.query(Notification).filter(
        Notification.user_id == user.id,
        Notification.is_read == False
    ).count()

    return {"unread_count": count}


@app.patch("/notifications/{notification_id}/read")
def mark_notification_as_read(
    notification_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user)
):
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == user.id
    ).first()

    if not notification:
        raise HTTPException(
            status_code=404,
            detail="Notification not found"
        )

    notification.is_read = True
    db.commit()

    return {"message": "Notification marked as read"}


@app.patch("/notifications/read-all")
def mark_all_notifications_as_read(
    db: Session = Depends(get_db),
    user=Depends(get_current_user)
):
    db.query(Notification).filter(
        Notification.user_id == user.id,
        Notification.is_read == False
    ).update(
        {Notification.is_read: True},
        synchronize_session=False
    )

    db.commit()

    return {"message": "All notifications marked as read"}
# ---------------- HOME ----------------

@app.get("/")
def home():
    return {"message": "FleetFlow API is running"}

# TASK 5: JWT LOGIN

@app.post("/auth/signup")
async def signup(
    username: str = Form(...),
    email: str = Form(...),
    password: str = Form(...),
    role: str = Form(...),
    full_name: str = Form(None),
    license_number: str = Form(None),
    phone: str = Form(None),
    license_expiry: date = Form(None),
    license_document: UploadFile = File(None),
    db: Session = Depends(get_db)
):
    username = username.strip()
    email = email.strip().lower()

    allowed_roles = {
        "Administrator",
        "Fleet Manager",
        "Dispatcher",
        "Driver"
    }

    if role not in allowed_roles:
        raise HTTPException(
            status_code=400,
            detail="Invalid registration role"
        )

    existing_user = db.query(User).filter(
        (User.username == username) |
        (User.email == email)
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Username or email already exists"
        )

    file_path = None

    if role == "Driver":
        if not all([
            full_name,
            license_number,
            phone,
            license_expiry,
            license_document
        ]):
            raise HTTPException(
                status_code=400,
                detail="All driver and licence details are required"
            )

        full_name = full_name.strip()
        license_number = license_number.strip()
        phone = phone.strip()

        if license_expiry <= date.today():
            raise HTTPException(
                status_code=400,
                detail="Driving licence must not be expired"
            )

        existing_driver = db.query(Driver).filter(
            Driver.license_number == license_number
        ).first()

        if existing_driver:
            raise HTTPException(
                status_code=400,
                detail="Driving licence number already registered"
            )

        allowed_types = {
            ".pdf": "application/pdf",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png"
        }

        extension = Path(
            license_document.filename or ""
        ).suffix.lower()

        if extension not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail="Only PDF, JPG and PNG files are allowed"
            )

        if license_document.content_type != allowed_types[extension]:
            raise HTTPException(
                status_code=400,
                detail="Invalid licence document format"
            )

        file_content = await license_document.read(
            5 * 1024 * 1024 + 1
        )

        if not file_content:
            raise HTTPException(
                status_code=400,
                detail="Empty licence document"
            )

        if len(file_content) > 5 * 1024 * 1024:
            raise HTTPException(
                status_code=400,
                detail="Licence document must be 5 MB or smaller"
            )

        upload_dir = (
            Path(__file__).resolve().parent
            / "uploads"
            / "driver_licenses"
        )
        upload_dir.mkdir(parents=True, exist_ok=True)

        filename = f"{uuid4().hex}{extension}"
        file_path = upload_dir / filename

    new_user = User(
        username=username,
        email=email,
        password=hash_password(password),
        role=role,
        is_approved=(role not in ["Administrator", "Driver"])
    )

    try:
        if file_path:
            file_path.write_bytes(file_content)

        db.add(new_user)
        db.flush()

        if role == "Driver":
            new_driver = Driver(
                user_id=new_user.id,
                full_name=full_name,
                license_number=license_number,
                phone=phone,
                license_expiry=license_expiry,
                license_document=str(file_path),
                status="Available"
            )
            db.add(new_driver)

        db.commit()

        if role == "Administrator":
            message = (
                "Administrator registration submitted. "
                "Your account is pending approval."
            )
        else:
            message = "Registration successful. You can now sign in."

        return {"message": message}

    except Exception:
        db.rollback()

        if file_path and file_path.exists():
            file_path.unlink()

        raise HTTPException(
            status_code=500,
            detail="Registration failed. Please try again."
        )

@app.post("/auth/login")
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    username = form_data.username.strip()

    user = db.query(User).filter(
        User.username.ilike(username)
    ).first()

    if not user or not verify_password(
        form_data.password, user.password
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect username or password"
        )

    if not user.is_approved:
        raise HTTPException(
            status_code=403,
            detail="Your account is pending Administrator approval."
        )

    token = create_access_token({
        "sub": str(user.id),
        "role": user.role,
        "token_version": user.token_version
    })

    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role
    }



@app.get("/auth/me")
def my_profile(user=Depends(get_current_user)):
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "role": user.role
    }


# ---------------- USER PROFILE ----------------

@app.get("/profile")
def get_profile(
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    profile = {
    "id": user.id,
    "username": user.username,
    "email": user.email,
    "role": user.role,
    "is_approved": user.is_approved
}

    if user.role == "Driver":
        driver = db.query(Driver).filter(
            Driver.user_id == user.id
        ).first()

        profile["driver_details"] = None

        if driver:
            profile["driver_details"] = {
                "id": driver.id,
                "full_name": driver.full_name,
                "phone": driver.phone,
                "license_number": driver.license_number,
                "license_expiry": driver.license_expiry,
                "has_license_document": bool(driver.license_document)
            }

    return profile

@app.patch("/profile")
def update_profile(
    data: ProfileUpdate,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No profile changes provided"
        )

    if "username" in updates:
        value = updates["username"]

        if value is None or not value.strip():
            raise HTTPException(
                status_code=400,
                detail="Username cannot be empty"
            )

        updates["username"] = value.strip()

    if "email" in updates:
        value = updates["email"]

        if value is None or not str(value).strip():
            raise HTTPException(
                status_code=400,
                detail="Email cannot be empty"
            )

        updates["email"] = str(value).strip().lower()

    for field, value in updates.items():
        if field == "username":
            existing = db.query(User).filter(
                User.username.ilike(value),
                User.id != user.id
            ).first()

        elif field == "email":
            existing = db.query(User).filter(
                User.email.ilike(value),
                User.id != user.id
            ).first()

        else:
            continue

        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"{field.capitalize()} is already in use"
            )

        setattr(user, field, value)

    try:
        db.commit()
        db.refresh(user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Profile update failed. Username or email may already exist."
        )

    return {
        "message": "Profile updated successfully",
        "username": user.username,
        "email": user.email,
        "role": user.role
    }




@app.patch("/profile/driver")
def update_driver_profile(
    data: DriverProfileUpdate,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if user.role != "Driver":
        raise HTTPException(
            status_code=403,
            detail="Only Drivers can update driver details"
        )

    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver profile not found"
        )

    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No driver profile changes provided"
        )

    for field, value in updates.items():
        if field in ("full_name", "phone"):
            if value is None or not value.strip():
                raise HTTPException(
                    status_code=400,
                    detail=f"{field} cannot be empty"
                )

            value = value.strip()

        if (
            field == "full_name"
            and value.lower() != driver.full_name.strip().lower()
        ):
            raise HTTPException(
                status_code=400,
                detail="Contact your Fleet Manager to change your registered name."
            )

        setattr(driver, field, value)

    try:
        db.commit()
        db.refresh(driver)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Driver profile update failed"
        )

    return {
        "message": "Driver profile updated successfully",
        "full_name": driver.full_name,
        "phone": driver.phone,
        "license_expiry": driver.license_expiry
    }

@app.post("/profile/driver/license-document")
async def upload_own_license_document(
    license_document: UploadFile = File(...),
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if user.role != "Driver":
        raise HTTPException(
            status_code=403,
            detail="Only Drivers can upload licence documents"
        )

    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver profile not found"
        )

    allowed_types = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png"
    }

    extension = Path(
        license_document.filename or ""
    ).suffix.lower()

    if extension not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Only PDF, JPG and PNG files are allowed"
        )

    if license_document.content_type != allowed_types[extension]:
        raise HTTPException(
            status_code=400,
            detail="Invalid licence document format"
        )

    file_content = await license_document.read(5 * 1024 * 1024 + 1)

    if not file_content:
        raise HTTPException(
            status_code=400,
            detail="Empty licence document"
        )

    if len(file_content) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="Licence document must be 5 MB or smaller"
        )

    upload_dir = (
        Path(__file__).resolve().parent
        / "uploads"
        / "driver_licenses"
    )
    upload_dir.mkdir(parents=True, exist_ok=True)

    new_file_path = upload_dir / f"{uuid4().hex}{extension}"
    try:
        new_file_path.write_bytes(file_content)

        old_file_path = driver.license_document
        driver.license_document = str(new_file_path)

        db.commit()
        db.refresh(driver)
    except Exception:
        db.rollback()

        if new_file_path.exists():
            new_file_path.unlink()

        raise HTTPException(
            status_code=500,
            detail="Licence document upload failed"
        )

    # Delete the previous document only after the new one is saved.
    if old_file_path:
        try:
            old_path = Path(old_file_path).resolve()

            if (
                old_path.parent == upload_dir.resolve()
                and old_path.exists()
            ):
                old_path.unlink()
        except OSError:
            pass

    return {
        "message": "Licence document uploaded successfully",
        "has_license_document": True
    }


@app.get("/profile/driver/license-document")
def view_own_license_document(
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if user.role != "Driver":
        raise HTTPException(
            status_code=403,
            detail="Only Drivers can view their licence documents"
        )

    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver or not driver.license_document:
        raise HTTPException(
            status_code=404,
            detail="Licence document not found"
        )

    file_path = Path(driver.license_document).resolve()
    upload_dir = (
        Path(__file__).resolve().parent
        / "uploads"
        / "driver_licenses"
    ).resolve()

    if file_path.parent != upload_dir or not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Licence document not found"
        )

    extension = file_path.suffix.lower()

    media_types = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png"
    }

    if extension not in media_types:
        raise HTTPException(
            status_code=400,
            detail="Unsupported document format"
        )

    return FileResponse(
        path=str(file_path),
        media_type=media_types[extension],
        filename=f"driver_license{extension}"
    )


@app.patch("/profile/password")
def change_own_password(
    data: PasswordChange,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not verify_password(data.current_password, user.password):
        raise HTTPException(
            status_code=400,
            detail="Current password is incorrect"
        )

    if data.current_password == data.new_password:
        raise HTTPException(
            status_code=400,
            detail="New password must be different from current password"
        )

    user.password = hash_password(data.new_password)
    user.token_version += 1

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Password update failed"
        )

    return {
        "message": "Password changed successfully"
    }


# ---------------- DRIVER DASHBOARD ----------------

@app.get("/driver/dashboard")
def get_driver_dashboard(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Driver"))
):
    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver profile not linked to this account"
        )

    trips = db.query(Trip).options(
        joinedload(Trip.shipments),
        joinedload(Trip.stops)
    ).filter(
        Trip.driver_name.ilike(driver.full_name.strip())
    ).order_by(Trip.scheduled_start.desc()).all()

    shipments = db.query(Shipment).filter(
        Shipment.driver_name.ilike(driver.full_name.strip())
    ).order_by(Shipment.id.desc()).all()

    attendance = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == driver.id
    ).order_by(DriverAttendance.attendance_date.desc()).limit(10).all()

    notifications = db.query(Notification).filter(
        Notification.user_id == user.id
    ).order_by(Notification.created_at.desc()).limit(10).all()

    vehicle = db.query(Vehicle).filter(
        Vehicle.assigned_driver.ilike(driver.full_name.strip())
    ).first()

    return {
        "driver": {
            "id": driver.id,
            "name": driver.full_name,
            "status": driver.status,
            "license_number": driver.license_number,
            "license_expiry": driver.license_expiry,
            "phone": driver.phone,
            "has_license_document": bool(driver.license_document)
            },
        "notifications": [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "alert_type": n.alert_type,
            "is_read": n.is_read,
            "created_at": n.created_at
        }
        for n in notifications
        ],

        "vehicle": {
            "id": vehicle.id,
            "registration_number": vehicle.registration_number,
            "vehicle_type": vehicle.vehicle_type,
            "status": vehicle.status
        } if vehicle else None,
        "total_trips": len(trips),
        "active_trips": sum(
            1 for trip in trips if trip.status == "In Progress"
        ),
        "completed_trips": sum(
            1 for trip in trips if trip.status == "Completed"
        ),
        "trips": [
    {
        "id": trip.id,
        "trip_code": trip.trip_code,
        "status": trip.status,
        "scheduled_start": trip.scheduled_start,
        "expected_delivery": trip.expected_delivery,
        "shipment_count": len(trip.shipments),
        "recalculated_route_geometry": (
    json.loads(trip.recalculated_route_geometry)
    if trip.recalculated_route_geometry else None
),
"recalculated_route_legs": (
    json.loads(trip.recalculated_route_legs)
    if trip.recalculated_route_legs else []
),
"recalculated_distance_km": trip.recalculated_distance_km,
"recalculated_duration_minutes": trip.recalculated_duration_minutes,
"route_recalculated_at": (
    trip.route_recalculated_at.isoformat()
    if trip.route_recalculated_at else None
),
"route_disruption_stop_id": trip.route_disruption_stop_id,

        "shipments": [
            {
                "id": shipment.id,
                "tracking_number": shipment.tracking_number,
                "pickup_location": shipment.pickup_location,
                "delivery_location": shipment.delivery_location,
                "status": shipment.status,
                "estimated_delivery": shipment.estimated_delivery
            }
            for shipment in trip.shipments
        ],

        "stops": [
            {
                "id": stop.id,
                "shipment_id": stop.shipment_id,
                "location": stop.location,
                "stop_type": stop.stop_type,
                "sequence_number": stop.sequence_number,
                "planned_time": stop.planned_time,
                "actual_time": stop.actual_time,
                "status": stop.status,
                "disruption_reason": stop.disruption_reason,
                "disruption_notes": stop.disruption_notes,
                "disruption_reported_at": stop.disruption_reported_at
            }
            for stop in sorted(
                trip.stops,
                key=lambda stop: stop.sequence_number
            )
        ]
    }
    for trip in trips
],
        "shipments": [
            {
                "id": shipment.id,
                "tracking_number": shipment.tracking_number,
                "pickup_location": shipment.pickup_location,
                "delivery_location": shipment.delivery_location,
                "status": shipment.status,
                "estimated_delivery": shipment.estimated_delivery
            } for shipment in shipments
        ],
        "attendance": [
            {
                "id": record.id,
                "attendance_date": record.attendance_date,
                "check_in": record.check_in,
                "check_out": record.check_out,
                "status": record.status
            } for record in attendance
        ]
    }

# ---------------- USER MANAGEMENT ----------------

@app.get("/users")
def get_users(
    db: Session = Depends(get_db),
    admin=Depends(require_roles("Administrator"))
):
    users = db.query(User).order_by(User.id.asc()).all()

    return [
        {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "role": user.role,
            "is_approved": user.is_approved
        }
        for user in users
    ]

@app.post("/users")
def create_user(
    data: UserCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("Administrator"))
):
    if data.role not in ROLES:
        raise HTTPException(status_code=400, detail="Invalid user role")

    username = data.username.strip()
    email = str(data.email).strip().lower()

    existing = db.query(User).filter(
        (User.username.ilike(username)) |
        (User.email.ilike(email))
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Username or email already exists"
        )

    new_user = User(
        username=username,
        email=email,
        password=hash_password(data.password),
        role=data.role
    )

    db.add(new_user)

    try:
        db.commit()
        db.refresh(new_user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Could not create user. Username or email may already exist."
        )

    return {
        "message": "User created successfully",
        "id": new_user.id,
        "username": new_user.username,
        "email": new_user.email,
        "role": new_user.role
    }

@app.patch("/users/{user_id}/approve")
def approve_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("Administrator"))
):
    target = db.query(User).filter(User.id == user_id).first()

    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    if target.role not in ["Administrator", "Driver"]:
        raise HTTPException(
            status_code=400,
            detail="This account type does not require approval"
        )

    if target.is_approved:
        raise HTTPException(
            status_code=400,
            detail="This account is already approved"
        )

    if target.id == admin.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot approve your own account"
        )

    target.is_approved = True
    target.token_version += 1

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not approve account"
        )

    return {
        "message": f"{target.role} account {target.username} approved successfully"
    }



@app.delete("/users/{user_id}/reject")
def reject_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("Administrator"))
):
    target = db.query(User).filter(User.id == user_id).first()

    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    if target.role not in ["Administrator", "Driver"]:
        raise HTTPException(
            status_code=400,
            detail="This account type does not require approval"
        )

    if target.is_approved:
        raise HTTPException(
            status_code=400,
            detail="Approved accounts cannot be rejected"
        )

    if target.id == admin.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot reject your own account"
        )

    rejected_role = target.role

    driver = db.query(Driver).filter(
        Driver.user_id == user_id
    ).first()

    document_path = None

    if driver and driver.license_document:
        upload_dir = (
            Path(__file__).resolve().parent / "uploads" / "driver_licenses"
        ).resolve()

        candidate = Path(driver.license_document).resolve()

        if upload_dir in candidate.parents:
            document_path = candidate

    try:
        if driver:
            db.delete(driver)

        db.delete(target)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not reject registration"
        )

    if document_path and document_path.is_file():
        try:
            document_path.unlink()
        except OSError:
            pass

    return {
        "message": f"{rejected_role} registration rejected successfully"
    }



@app.get("/users/{user_id}/license-document")
def view_driver_license(
    user_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("Administrator"))
):
    target = db.query(User).filter(User.id == user_id).first()

    if not target or target.role != "Driver":
        raise HTTPException(status_code=404, detail="Driver not found")

    driver = db.query(Driver).filter(
        Driver.user_id == user_id
    ).first()

    if not driver or not driver.license_document:
        raise HTTPException(
            status_code=404,
            detail="Licence document not found"
        )

    upload_dir = (
        Path(__file__).resolve().parent / "uploads" / "driver_licenses"
    ).resolve()

    file_path = Path(driver.license_document).resolve()

    if upload_dir not in file_path.parents or not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Licence document unavailable"
        )

    media_types = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png"
    }

    return FileResponse(
        path=str(file_path),
        media_type=media_types.get(file_path.suffix.lower()),
        filename=file_path.name
    )


@app.patch("/users/{user_id}/role")
def update_user_role(
    user_id: int,
    data: UserRoleUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("Administrator"))
):
    if data.role not in ROLES:
        raise HTTPException(status_code=400, detail="Invalid user role")

    target = db.query(User).filter(User.id == user_id).first()

    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    if admin.id == user_id and data.role != "Administrator":
        raise HTTPException(
            status_code=400,
            detail="You cannot remove your own Administrator role"
        )

    if target.role == "Administrator" and data.role != "Administrator":
        admin_count = db.query(User).filter(
            User.role == "Administrator"
        ).count()

        if admin_count <= 1:
            raise HTTPException(
                status_code=400,
                detail="Cannot remove the last Administrator"
            )

    target.role = data.role
    target.token_version += 1
    db.commit()

    return {"message": "User role updated successfully"}


@app.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("Administrator"))
):
    if admin.id == user_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot delete your own account"
        )

    target = db.query(User).filter(User.id == user_id).first()

    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    if target.role == "Administrator":
        admin_count = db.query(User).filter(
            User.role == "Administrator"
        ).count()

        if admin_count <= 1:
            raise HTTPException(
                status_code=400,
                detail="Cannot delete the last Administrator"
            )

    db.delete(target)

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to delete this user because related records may exist."
        )

    return {"message": "User deleted successfully"}

# TASK 6: FLEET MONITORING DASHBOARD
@app.get("/dashboard")
def fleet_dashboard(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    total = db.query(Vehicle).count()

    available = db.query(Vehicle).filter(
        Vehicle.status == "Available"
    ).count()

    active = db.query(Vehicle).filter(
        Vehicle.status == "Active"
    ).count()

    maintenance = db.query(Vehicle).filter(
        Vehicle.status == "Maintenance"
    ).count()

    return {
        "total_vehicles": total,
        "available_vehicles": available,
        "active_vehicles": active,
        "vehicles_under_maintenance": maintenance
    }

# TASK 7: VEHICLE REGISTRATION
@app.post("/vehicles", response_model=VehicleResponse)
def register_vehicle(
    vehicle: VehicleCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    vehicle_data = vehicle.model_dump()
    vehicle_data["registration_number"] = (
        vehicle_data["registration_number"].strip().upper()
    )

    if isinstance(vehicle_data.get("assigned_driver"), str):
        vehicle_data["assigned_driver"] = (
            vehicle_data["assigned_driver"].strip() or None
        )

    existing = db.query(Vehicle).filter(
        Vehicle.registration_number ==
        vehicle_data["registration_number"]
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Vehicle already registered"
        )

    new_vehicle = Vehicle(**vehicle_data)

    db.add(new_vehicle)
    db.flush()

    assigned_driver_name = new_vehicle.assigned_driver

    if assigned_driver_name:
        assigned_driver = db.query(Driver).filter(
            Driver.full_name.ilike(assigned_driver_name)
        ).first()

        if assigned_driver and assigned_driver.user_id:
            notification = Notification(
                user_id=assigned_driver.user_id,
                maintenance_id=None,
                vehicle_id=new_vehicle.id,
                trip_id=None,
                alert_type="Vehicle Assigned",
                title="Vehicle Assigned",
                message=f"Vehicle {new_vehicle.registration_number} has been assigned to you."
            )
            db.add(notification)

    db.commit()
    db.refresh(new_vehicle)

    return new_vehicle

# VEHICLE LIST, SEARCH AND FILTER
@app.get("/vehicles", response_model=list[VehicleResponse])
def get_vehicles(
    search: str | None = None,
    status: str | None = None,
    vehicle_type: str | None = None,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher", "Administrator"))
):
    query = db.query(Vehicle)

    if search:
        query = query.filter(
            Vehicle.registration_number.ilike(f"%{search.strip()}%")
        )

    if status:
        query = query.filter(Vehicle.status == status)

    if vehicle_type:
        query = query.filter(Vehicle.vehicle_type == vehicle_type)

    return query.order_by(Vehicle.id.desc()).all()


# EDIT VEHICLE
@app.put("/vehicles/{vehicle_id}", response_model=VehicleResponse)
def update_vehicle(
    vehicle_id: int,
    vehicle: VehicleCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    existing_vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not existing_vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    vehicle_data = vehicle.model_dump()
    vehicle_data["registration_number"] = (
        vehicle_data["registration_number"].strip().upper()
    )

    duplicate = db.query(Vehicle).filter(
        Vehicle.registration_number ==
        vehicle_data["registration_number"],
        Vehicle.id != vehicle_id
    ).first()

    if duplicate:
        raise HTTPException(
            status_code=400,
            detail="Another vehicle already uses this registration number"
        )

    for key, value in vehicle_data.items():
        setattr(existing_vehicle, key, value)

    db.commit()
    db.refresh(existing_vehicle)

    return existing_vehicle

# PARTIAL VEHICLE UPDATE
@app.patch("/vehicles/{vehicle_id}", response_model=VehicleResponse)
def partial_update_vehicle(
    vehicle_id: int,
    updates: VehicleUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    update_data = updates.model_dump(exclude_unset=True)

    if not update_data:
        raise HTTPException(
            status_code=400,
            detail="No fields provided for update"
        )

    previous_driver = vehicle.assigned_driver
    new_driver_record = None

    required_fields = [
        "registration_number",
        "vehicle_type",
        "capacity",
        "fuel_type",
        "status"
    ]

    for field in required_fields:
        if field in update_data:
            value = update_data[field]

            if value is None or (
                isinstance(value, str) and not value.strip()
            ):
                raise HTTPException(
                    status_code=400,
                    detail=f"{field} cannot be empty"
                )

    if "registration_number" in update_data:
        update_data["registration_number"] = (
            update_data["registration_number"].strip().upper()
        )

        duplicate = db.query(Vehicle).filter(
            Vehicle.registration_number ==
            update_data["registration_number"],
            Vehicle.id != vehicle_id
        ).first()

        if duplicate:
            raise HTTPException(
                status_code=400,
                detail="Another vehicle already uses this registration number"
            )

    if "assigned_driver" in update_data:
        requested_driver = update_data["assigned_driver"]

        if isinstance(requested_driver, str):
            requested_driver = requested_driver.strip() or None

        if requested_driver:
            new_driver_record = db.query(Driver).filter(
                Driver.full_name.ilike(requested_driver)
            ).first()

            if not new_driver_record:
                raise HTTPException(
                    status_code=404,
                    detail=f"Driver '{requested_driver}' not found"
                )

            if new_driver_record.status == "On Leave":
                raise HTTPException(
                    status_code=400,
                    detail="Cannot assign a driver who is on leave"
                )

            driver_changed = (
                not previous_driver
                or previous_driver.strip().lower()
                != new_driver_record.full_name.strip().lower()
            )

            if driver_changed:
                active_trip = db.query(Trip).filter(
                    Trip.vehicle_id == vehicle.id,
                    Trip.status.in_(["Scheduled", "In Progress"])
                ).first()

                if active_trip:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Vehicle already has active trip {active_trip.trip_code}"
                    )

                driver_trip = db.query(Trip).filter(
                    Trip.driver_name.ilike(
                        new_driver_record.full_name.strip()
                    ),
                    Trip.status.in_(["Scheduled", "In Progress"])
                ).first()

                if driver_trip:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Driver already has active trip {driver_trip.trip_code}"
                    )

                other_vehicle = db.query(Vehicle).filter(
                    Vehicle.assigned_driver.ilike(
                        new_driver_record.full_name.strip()
                    ),
                    Vehicle.id != vehicle.id
                ).first()

                if other_vehicle:
                    raise HTTPException(
                        status_code=400,
                        detail=(
                            f"Driver is already assigned to vehicle "
                            f"{other_vehicle.registration_number}"
                        )
                    )

            update_data["assigned_driver"] = (
                new_driver_record.full_name
            )

        else:
            update_data["assigned_driver"] = None

    for field, value in update_data.items():
        setattr(vehicle, field, value)

    if (
        "assigned_driver" in update_data
        and vehicle.assigned_driver
        and vehicle.assigned_driver != previous_driver
        and new_driver_record
        and new_driver_record.user_id
    ):
        db.add(Notification(
            user_id=new_driver_record.user_id,
            maintenance_id=None,
            vehicle_id=vehicle.id,
            trip_id=None,
            alert_type="Vehicle Assigned",
            title="Vehicle Assigned",
            message=(
                f"Vehicle {vehicle.registration_number} "
                "has been assigned to you."
            )
        ))

    try:
        db.commit()
        db.refresh(vehicle)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update vehicle"
        )

    return vehicle


# DELETE VEHICLE
@app.delete("/vehicles/{vehicle_id}")
def delete_vehicle(
    vehicle_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    linked_trip = db.query(Trip).filter(
        Trip.vehicle_id == vehicle_id
    ).first()

    if linked_trip:
        raise HTTPException(
            status_code=400,
            detail=(
                "Cannot delete this vehicle because trip history "
                "is linked to it. Preserve the vehicle record."
            )
        )

    try:
        db.delete(vehicle)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not delete vehicle"
        )

    return {
        "message": "Vehicle deleted successfully",
        "vehicle_id": vehicle_id
    }
# ---------------- SHIPMENT VALIDATION HELPERS ----------------

def validate_shipment_vehicle(db: Session, vehicle_id: int):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    if vehicle.status != "Available":
        raise HTTPException(
            status_code=400,
            detail=f"Vehicle is not available. Current status: {vehicle.status}"
        )

    return vehicle


def validate_shipment_driver(db: Session, driver_name: str):
    if not driver_name or not driver_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Driver name is required"
        )

    driver = db.query(Driver).filter(
        Driver.full_name.ilike(driver_name.strip())
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail=f"Driver '{driver_name}' not found"
        )

    if driver.status != "Available":
        raise HTTPException(
            status_code=400,
            detail=f"Driver is not available. Current status: {driver.status}"
        )

    return driver
# CREATE SHIPMENT
@app.post("/shipments", response_model=ShipmentResponse)
def create_shipment(
    shipment: ShipmentCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    pickup = shipment.pickup_location.strip()
    delivery = shipment.delivery_location.strip()

    if not pickup or not delivery:
        raise HTTPException(
            status_code=400,
            detail="Pickup and delivery locations are required"
        )

    vehicle = None

    if shipment.vehicle_id is not None:
        vehicle = validate_shipment_vehicle(
            db,
            shipment.vehicle_id
        )

    driver_name = (
        shipment.driver_name.strip()
        if shipment.driver_name and shipment.driver_name.strip()
        else None
    )

    # Use the vehicle's assigned driver when no driver was selected.
    if not driver_name and vehicle and vehicle.assigned_driver:
        driver_name = vehicle.assigned_driver.strip()

    if driver_name:
        driver = validate_shipment_driver(db, driver_name)
        driver_name = driver.full_name

    tracking_number = f"FF-{uuid4().hex[:10].upper()}"

    new_shipment = Shipment(
        tracking_number=tracking_number,
        description=shipment.description,
        pickup_location=pickup,
        delivery_location=delivery,
        vehicle_id=shipment.vehicle_id,
        driver_name=driver_name,
        scheduled_pickup=shipment.scheduled_pickup,
        status="Pending"
    )

    try:
        db.add(new_shipment)
        db.flush()

        initial_history = ShipmentStatusHistory(
            shipment_id=new_shipment.id,
            status="Pending",
            remarks="Shipment created",
            updated_by=user.username
        )

        db.add(initial_history)
        db.commit()
        db.refresh(new_shipment)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to create shipment"
        )

    return new_shipment

# GET ALL SHIPMENTS
@app.get("/shipments", response_model=list[ShipmentResponse])
def get_shipments(
    status: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher","Administrator"))
):
    query = db.query(Shipment)

    if status:
        query = query.filter(Shipment.status == status)

    if search:
        search_term = f"%{search.strip()}%"
        query = query.filter(
            Shipment.tracking_number.ilike(search_term)
        )

    return query.order_by(Shipment.id.desc()).all()



# CREATE A NEW TRIP
@app.post("/trips", response_model=TripResponse)
def create_trip(
    trip_data: TripCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    if not trip_data.shipment_ids:
        raise HTTPException(
            status_code=400,
            detail="At least one shipment must be selected"
        )

    if len(trip_data.shipment_ids) != len(set(trip_data.shipment_ids)):
        raise HTTPException(
            status_code=400,
            detail="Duplicate shipment IDs are not allowed"
        )

    # Validate vehicle
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == trip_data.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    if vehicle.status != "Available":
        raise HTTPException(
            status_code=400,
            detail=f"Vehicle is not available. Current status: {vehicle.status}"
        )

    # Validate shipments
    shipments = db.query(Shipment).filter(
        Shipment.id.in_(trip_data.shipment_ids)
    ).all()

    if len(shipments) != len(trip_data.shipment_ids):
        raise HTTPException(
            status_code=404,
            detail="One or more shipments were not found"
        )

    for shipment in shipments:
        if shipment.trip_id is not None:
            raise HTTPException(
                status_code=400,
                detail=f"Shipment {shipment.tracking_number} is already assigned to a trip"
            )

        if shipment.status in ["Delivered", "Cancelled"]:
            raise HTTPException(
                status_code=400,
                detail=f"Shipment {shipment.tracking_number} cannot be assigned"
            )

    # Resolve driver
    driver_name = (
        trip_data.driver_name.strip()
        if trip_data.driver_name and trip_data.driver_name.strip()
        else vehicle.assigned_driver
    )

    assigned_driver = None

    if driver_name:
        assigned_driver = db.query(Driver).filter(
            Driver.full_name.ilike(driver_name.strip())
        ).first()

        if not assigned_driver:
            raise HTTPException(
                status_code=404,
                detail=f"Driver '{driver_name}' not found"
            )

        if assigned_driver.status != "Available":
            raise HTTPException(
                status_code=400,
                detail=f"Driver is not available. Current status: {assigned_driver.status}"
            )

        if (
            vehicle.assigned_driver
            and vehicle.assigned_driver.strip().lower()
            != assigned_driver.full_name.strip().lower()
        ):
            raise HTTPException(
                status_code=400,
                detail="Selected driver does not match the vehicle's assigned driver"
            )

    # Prevent duplicate active vehicle assignment
    active_statuses = ["Scheduled", "In Progress"]

    vehicle_trip = db.query(Trip).filter(
        Trip.vehicle_id == vehicle.id,
        Trip.status.in_(active_statuses)
    ).first()

    if vehicle_trip:
        raise HTTPException(
            status_code=400,
            detail=f"Vehicle is already assigned to trip {vehicle_trip.trip_code}"
        )

    # Prevent duplicate active driver assignment
    if assigned_driver:
        driver_trip = db.query(Trip).filter(
            Trip.driver_name.ilike(assigned_driver.full_name),
            Trip.status.in_(active_statuses)
        ).first()

        if driver_trip:
            raise HTTPException(
                status_code=400,
                detail=f"Driver is already assigned to trip {driver_trip.trip_code}"
            )

    # Create trip
    new_trip = Trip(
        trip_code=f"TR-{uuid4().hex[:8].upper()}",
        vehicle_id=vehicle.id,
        driver_name=driver_name,
        status="Scheduled",
        scheduled_start=trip_data.scheduled_start,
        expected_delivery=trip_data.expected_delivery
    )

    db.add(new_trip)
    db.flush()

    # Link shipments and generate pickup/delivery stops
    sequence = 1

    for shipment in shipments:
        shipment.trip_id = new_trip.id
        shipment.vehicle_id = vehicle.id
        shipment.driver_name = driver_name
        shipment.status = "Assigned"

        db.add(TripStop(
            trip_id=new_trip.id,
            shipment_id=shipment.id,
            location=shipment.pickup_location,
            stop_type="Pickup",
            sequence_number=sequence,
            status="Pending"
        ))

        sequence += 1

        db.add(TripStop(
            trip_id=new_trip.id,
            shipment_id=shipment.id,
            location=shipment.delivery_location,
            stop_type="Delivery",
            sequence_number=sequence,
            status="Pending"
        ))

        sequence += 1

    # Send one assignment notification per trip, not per shipment
    if assigned_driver and assigned_driver.user_id:
        db.add(Notification(
            user_id=assigned_driver.user_id,
            maintenance_id=None,
            vehicle_id=vehicle.id,
            trip_id=new_trip.id,
            alert_type="Trip Assigned",
            title="New Trip Assigned",
            message=f"Trip {new_trip.trip_code} has been assigned to you."
        ))

    db.commit()
    db.refresh(new_trip)

    return new_trip


# GET ALL TRIPS
@app.get("/trips", response_model=list[TripResponse])
def get_all_trips(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher","Administrator"))
):
    query = db.query(Trip).options(
        joinedload(Trip.shipments),
        joinedload(Trip.stops)
    )

    if status:
        query = query.filter(Trip.status == status)

    return query.order_by(Trip.scheduled_start.asc()).all()

# GET A SINGLE TRIP
@app.get("/trips/{trip_id}", response_model=TripResponse)
def get_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    trip = db.query(Trip).options(
        joinedload(Trip.shipments),
        joinedload(Trip.stops)
    ).filter(Trip.id == trip_id).first()

    if not trip:
        raise HTTPException(
            status_code=404,
            detail="Trip not found"
        )

    return trip

# UPDATE TRIP STATUS
@app.patch("/trips/{trip_id}/status", response_model=TripResponse)
def update_trip_status(
    trip_id: int,
    status_data: TripStatusUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher", "Driver"))
):
    new_status = status_data.status

    allowed_statuses = [
        "Scheduled",
        "In Progress",
        "Completed",
        "Cancelled"
    ]

    if new_status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid trip status"
        )

    trip = db.query(Trip).filter(
        Trip.id == trip_id
    ).first()

    if not trip:
        raise HTTPException(
            status_code=404,
            detail="Trip not found"
        )

    old_status = trip.status

    if old_status == new_status:
        return trip

    valid_transitions = {
        "Scheduled": ["In Progress", "Cancelled"],
        "In Progress": ["Completed", "Cancelled"],
        "Completed": [],
        "Cancelled": []
    }

    if new_status not in valid_transitions.get(old_status, []):
        raise HTTPException(
            status_code=400,
            detail="Invalid trip status transition"
        )

    # Resolve assigned vehicle.
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == trip.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Assigned vehicle not found"
        )

    # Resolve assigned driver.
    assigned_driver = None

    if trip.driver_name:
        assigned_driver = db.query(Driver).filter(
            Driver.full_name.ilike(trip.driver_name.strip())
        ).first()

    if not assigned_driver:
        raise HTTPException(
            status_code=400,
            detail="Assigned driver not found"
        )

    # Driver authorization.
    if user.role == "Driver":
        current_driver = db.query(Driver).filter(
            Driver.user_id == user.id
        ).first()

        if not current_driver:
            raise HTTPException(
                status_code=403,
                detail="Driver profile not found"
            )

        if current_driver.id != assigned_driver.id:
            raise HTTPException(
                status_code=403,
                detail="You can update only your assigned trips"
            )

        if new_status not in ["In Progress", "Completed"]:
            raise HTTPException(
                status_code=403,
                detail="Drivers cannot cancel trips"
            )

    # Validate resources before starting a trip.
    if new_status == "In Progress":
        if vehicle.status == "Maintenance":
            raise HTTPException(
                status_code=400,
                detail="Assigned vehicle is under maintenance"
            )

        other_vehicle_trip = db.query(Trip).filter(
            Trip.id != trip.id,
            Trip.vehicle_id == trip.vehicle_id,
            Trip.status == "In Progress"
        ).first()

        if other_vehicle_trip:
            raise HTTPException(
                status_code=400,
                detail="Vehicle is already being used by another active trip"
            )

        other_driver_trip = db.query(Trip).filter(
            Trip.id != trip.id,
            Trip.driver_name.ilike(assigned_driver.full_name),
            Trip.status == "In Progress"
        ).first()

        if other_driver_trip:
            raise HTTPException(
                status_code=400,
                detail="Driver is already assigned to another active trip"
            )

    # Validate trip completion.
    if new_status == "Completed":
        trip_shipments = db.query(Shipment).filter(
            Shipment.trip_id == trip.id
        ).all()

        trip_stops = db.query(TripStop).filter(
            TripStop.trip_id == trip.id
        ).all()

        if not trip_shipments:
            raise HTTPException(
                status_code=400,
                detail="Cannot complete a trip without shipments"
            )

        if not trip_stops:
            raise HTTPException(
                status_code=400,
                detail="Cannot complete a trip without stops"
            )

        incomplete_stops = [
            stop for stop in trip_stops
            if stop.status not in ["Completed", "Skipped"]
        ]

        if incomplete_stops:
            raise HTTPException(
                status_code=400,
                detail="Cannot complete trip. All stops must be completed or skipped."
            )

        undelivered = [
            shipment.tracking_number
            for shipment in trip_shipments
            if shipment.status != "Delivered"
        ]

        if undelivered:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Cannot complete trip. Undelivered shipments: "
                    + ", ".join(undelivered)
                )
            )

    # Prevent cancellation when shipments are already in transit
    # or delivered. This avoids losing active delivery records.
    if new_status == "Cancelled":
        trip_shipments = db.query(Shipment).filter(
            Shipment.trip_id == trip.id
        ).all()

        blocked_shipments = [
            shipment.tracking_number
            for shipment in trip_shipments
            if shipment.status in ["In Transit", "Delivered"]
        ]

        if blocked_shipments:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Cannot cancel this trip because shipments "
                    "are already in transit or delivered: "
                    + ", ".join(blocked_shipments)
                )
            )

    # Apply trip status.
    trip.status = new_status

    # Notify driver when Fleet Manager or Dispatcher updates status.
    if (
        user.role != "Driver"
        and assigned_driver.user_id
    ):
        db.add(Notification(
            user_id=assigned_driver.user_id,
            maintenance_id=None,
            vehicle_id=trip.vehicle_id,
            trip_id=trip.id,
            alert_type="Trip Status Updated",
            title="Trip Status Updated",
            message=(
                f"Trip {trip.trip_code} status changed "
                f"from {old_status} to {new_status}."
            )
        ))

    # Mark resources active when trip starts.
    if new_status == "In Progress":
        if vehicle.status != "Maintenance":
            vehicle.status = "Active"

        assigned_driver.status = "Assigned"

    # Release resources when trip is completed or cancelled.
    if new_status in ["Completed", "Cancelled"]:
        other_vehicle_trip = db.query(Trip).filter(
            Trip.id != trip.id,
            Trip.vehicle_id == trip.vehicle_id,
            Trip.status == "In Progress"
        ).first()

        if not other_vehicle_trip and vehicle.status == "Active":
            vehicle.status = "Available"

        other_driver_trip = db.query(Trip).filter(
            Trip.id != trip.id,
            Trip.driver_name.ilike(assigned_driver.full_name),
            Trip.status == "In Progress"
        ).first()

        if (
            not other_driver_trip
            and assigned_driver.status == "Assigned"
        ):
            assigned_driver.status = "Available"

    # Record driver activity.
    action = None

    if new_status == "In Progress":
        action = "Trip Started"
    elif new_status == "Completed":
        action = "Trip Completed"
    elif new_status == "Cancelled":
        action = "Trip Cancelled"

    if action:
        log_driver_activity(
            db=db,
            driver=assigned_driver,
            action=action,
            description=(
                f"Trip {trip.trip_code} status changed "
                f"from {old_status} to {new_status}"
            ),
            performed_by=user.username
        )

    # Release shipments when a scheduled trip is cancelled.
    if new_status == "Cancelled":
        for shipment in db.query(Shipment).filter(
            Shipment.trip_id == trip.id
        ).all():

            shipment.trip_id = None
            shipment.vehicle_id = None
            shipment.driver_name = None

            if shipment.status == "Assigned":
                shipment.status = "Created"

                db.add(ShipmentStatusHistory(
                    shipment_id=shipment.id,
                    status="Created",
                    remarks=f"Trip {trip.trip_code} was cancelled",
                    updated_by=user.username
                ))

    db.commit()
    db.refresh(trip)

    return trip
def calculate_trip_route_options(trip, db):
    """Calculate shortest, fastest and fuel-efficient routes for all unfinished trip stops."""

    stops = (
        db.query(TripStop)
        .filter(
            TripStop.trip_id == trip.id,
            ~TripStop.status.in_(["Completed", "Skipped"])
        )
        .order_by(TripStop.sequence_number.asc())
        .all()
    )

    if len(stops) < 2:
        raise HTTPException(
            status_code=400,
            detail="At least two unfinished stops are required."
        )

    coordinates = []

    for stop in stops:
        try:
            response = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params={"q": stop.location, "format": "json", "limit": 1},
                headers={"User-Agent": "FleetFlow/1.0"},
                timeout=15
            )
            response.raise_for_status()
            results = response.json()

            if not results:
                raise HTTPException(
                    status_code=400,
                    detail=f"Could not locate stop: {stop.location}"
                )

            coordinates.append(
                f"{results[0]['lon']},{results[0]['lat']}"
            )

        except requests.RequestException:
            raise HTTPException(
                status_code=503,
                detail="Location service is unavailable."
            )

    coordinate_string = ";".join(coordinates)

    try:
        response = requests.get(
            f"https://router.project-osrm.org/route/v1/driving/{coordinate_string}",
            params={
                "overview": "full",
                "geometries": "geojson",
                "steps": "true",
                "alternatives": "true"
            },
            timeout=30
        )
        response.raise_for_status()
        data = response.json()

    except requests.RequestException:
        raise HTTPException(
            status_code=503,
            detail="Routing service is unavailable."
        )

    routes = data.get("routes", [])

    if not routes:
        raise HTTPException(
            status_code=502,
            detail="No valid route was returned."
        )

    def format_route(route):
        legs = []

        for index, leg in enumerate(route.get("legs", [])):
            legs.append({
                "leg_number": index + 1,
                "distance_km": round(leg["distance"] / 1000, 2),
                "duration_minutes": round(leg["duration"] / 60, 1),
                "from_location": stops[index].location,
                "to_location": stops[index + 1].location
            })

        return {
            "geometry": route["geometry"],
            "legs": legs,
            "distance_km": round(route["distance"] / 1000, 2),
            "duration_minutes": round(route["duration"] / 60, 1)
        }

    formatted_routes = [format_route(route) for route in routes]

    shortest = min(formatted_routes, key=lambda r: r["distance_km"])
    fastest = min(formatted_routes, key=lambda r: r["duration_minutes"])

    # Fuel consumption is distance / vehicle mileage.
    # Therefore, with the same vehicle and mileage, fuel-efficient
    # is mathematically the shortest route.
    fuel_efficient = min(
        formatted_routes,
        key=lambda r: r["distance_km"]
    )

    return {
        "shortest": shortest,
        "fastest": fastest,
        "fuel_efficient": fuel_efficient,
        "alternatives_count": len(formatted_routes),
        "message": (
            "Fuel-efficient route is estimated using vehicle mileage. "
            "It may be identical to the shortest route."
        )
    }


def recalculate_trip_remaining_route(db, trip):
    """
    Recalculate the remaining trip route.
    Preserve completed/skipped stops and previous successful routes.
    Never erase a saved route when routing fails.
    """

    remaining_stops = (
        db.query(TripStop)
        .filter(
            TripStop.trip_id == trip.id,
            ~TripStop.status.in_(["Completed", "Skipped"])
        )
        .order_by(TripStop.sequence_number.asc())
        .all()
    )

    if len(remaining_stops) < 2:
        return "Not enough remaining stops to calculate a route."

    try:
        coordinates = []

        for index, route_stop in enumerate(remaining_stops):
            if index > 0:
                time.sleep(1)

            response = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "q": route_stop.location,
                    "format": "json",
                    "limit": 1
                },
                headers={
                    "User-Agent": "FleetFlow/1.0"
                },
                timeout=15
            )

            response.raise_for_status()
            geocode_data = response.json()

            if not geocode_data:
                raise ValueError(
                    f"Could not locate stop: {route_stop.location}"
                )

            longitude = float(geocode_data[0]["lon"])
            latitude = float(geocode_data[0]["lat"])

            coordinates.append(
                f"{longitude},{latitude}"
            )

        route_url = (
            "https://router.project-osrm.org/route/v1/driving/"
            + ";".join(coordinates)
        )

        response = requests.get(
            route_url,
            params={
                "overview": "full",
                "geometries": "geojson",
                "steps": "true"
            },
            timeout=30
        )

        response.raise_for_status()
        route_data = response.json()

        if (
            route_data.get("code") != "Ok"
            or not route_data.get("routes")
        ):
            raise ValueError(
                "Routing service could not calculate the remaining route."
            )

        recalculated_route = route_data["routes"][0]
        geometry = recalculated_route.get("geometry")

        if (
            not isinstance(geometry, dict)
            or geometry.get("type") != "LineString"
            or len(geometry.get("coordinates", [])) < 2
        ):
            raise ValueError("Routing service returned invalid geometry.")

        now = datetime.now()

        distance_km = round(
            recalculated_route["distance"] / 1000,
            2
        )

        duration_minutes = round(
            recalculated_route["duration"] / 60,
            2
        )

        # Format route legs for the existing Driver UI.
        route_legs = []

        for index, leg in enumerate(
            recalculated_route.get("legs", [])
        ):
            from_location = (
                remaining_stops[index].location
                if index < len(remaining_stops)
                else "Unknown"
            )

            to_location = (
                remaining_stops[index + 1].location
                if index + 1 < len(remaining_stops)
                else "Unknown"
            )

            route_legs.append({
                "leg_number": index + 1,
                "from_location": from_location,
                "to_location": to_location,
                "distance_km": round(
                    leg.get("distance", 0) / 1000, 2
                ),
                "duration_minutes": round(
                    leg.get("duration", 0) / 60, 2
                )
            })

        # Load existing history without discarding valid entries.
        route_history = []

        if trip.recalculated_route_history:
            try:
                parsed_history = json.loads(
                    trip.recalculated_route_history
                )

                if isinstance(parsed_history, list):
                    route_history = parsed_history

            except (ValueError, TypeError):
                route_history = []

        # Preserve the previously active recalculated route in history.
        if trip.recalculated_route_geometry:
            route_history.append({
                "change_type": "Previous route",
                "route_geometry": (
                    json.loads(trip.recalculated_route_geometry)
                    if isinstance(
                        trip.recalculated_route_geometry, str
                    )
                    else trip.recalculated_route_geometry
                ),
                "route_legs": (
                    json.loads(trip.recalculated_route_legs)
                    if trip.recalculated_route_legs
                    else []
                ),
                "distance_km": trip.recalculated_distance_km,
                "duration_minutes": trip.recalculated_duration_minutes,
                "recalculated_at": (
                    trip.route_recalculated_at.isoformat()
                    if trip.route_recalculated_at
                    else None
                )
            })

        # Record the newly calculated route.
        route_history.append({
            "change_type": "Disruption route recalculation",
            "route_geometry": geometry,
            "route_legs": route_legs,
            "distance_km": distance_km,
            "duration_minutes": duration_minutes,
            "recalculated_at": now.isoformat()
        })

        # Update the active route only after successful calculation.
        trip.recalculated_route_geometry = json.dumps(geometry)
        trip.recalculated_route_legs = json.dumps(route_legs)
        trip.recalculated_distance_km = distance_km
        trip.recalculated_duration_minutes = duration_minutes
        trip.route_recalculated_at = now
        trip.recalculated_route_history = json.dumps(route_history)

        return "Remaining trip route recalculated successfully."

    except (
        requests.RequestException,
        ValueError,
        KeyError,
        IndexError,
        TypeError
    ) as route_error:

        print(
            f"Route recalculation failed for "
            f"{trip.trip_code}: {route_error}"
        )

        return (
            "Route recalculation failed. "
            "The previously saved route has been preserved."
        )




# UPDATE A TRIP STOP
@app.patch(
    "/trips/{trip_id}/stops/{stop_id}",
    response_model=TripResponse
)
def update_trip_stop(
    trip_id: int,
    stop_id: int,
    stop_data: TripStopUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles(
        "Fleet Manager", "Dispatcher", "Driver"
    ))
):
    trip = db.query(Trip).filter(
        Trip.id == trip_id
    ).first()

    if not trip:
        raise HTTPException(
            status_code=404,
            detail="Trip not found"
        )

    stop = db.query(TripStop).filter(
        TripStop.id == stop_id,
        TripStop.trip_id == trip_id
    ).first()

    if not stop:
        raise HTTPException(
            status_code=404,
            detail="Stop not found in this trip"
        )

    updates = stop_data.model_dump(exclude_unset=True)
    route_affecting_change = bool(
        {"location", "sequence_number", "status"}
        .intersection(updates.keys())
    )

    # DRIVER WORKFLOW
    if user.role == "Driver":
        driver_profile = db.query(Driver).filter(
            Driver.user_id == user.id
        ).first()

        if not driver_profile:
            raise HTTPException(
                status_code=403,
                detail="Driver profile not found"
            )

        if (
            not trip.driver_name
            or trip.driver_name.strip().lower()
            != driver_profile.full_name.strip().lower()
        ):
            raise HTTPException(
                status_code=403,
                detail="You can update only your assigned trips"
            )

        if trip.status != "In Progress":
            raise HTTPException(
                status_code=400,
                detail="Start the trip before updating stops"
            )

                # DRIVER DISRUPTION REPORTING
        disruption_fields = {
            "disruption_reason",
            "disruption_notes"
        }

        if disruption_fields.intersection(updates.keys()):

            if not set(updates.keys()).issubset(disruption_fields):
                raise HTTPException(
                    status_code=400,
                    detail="Submit disruption details separately from stop status"
                )

            reason = updates.get("disruption_reason")

            allowed_reasons = [
                "Heavy Traffic",
                "Road Block",
                "Accident",
                "Vehicle Breakdown",
                "Bad Weather",
                "Other"
            ]

            if reason not in allowed_reasons:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid disruption reason"
                )

            stop.disruption_reason = reason
            stop.disruption_notes = (
                updates.get("disruption_notes") or ""
            ).strip() or None

            stop.disruption_reported_at = datetime.now()

                        # RECALCULATE REMAINING TRIP ROUTE
            # Use the existing stop sequence.
            remaining_stops = db.query(TripStop).filter(
                TripStop.trip_id == trip_id,
                TripStop.sequence_number >= stop.sequence_number,
                ~TripStop.status.in_(["Completed", "Skipped"])
            ).order_by(
                TripStop.sequence_number
            ).all()

            # Clear the previous route so stale route data
            # is not presented as the newly recalculated route.
            trip.recalculated_route_geometry = None
            trip.recalculated_route_legs = None
            trip.recalculated_distance_km = None
            trip.recalculated_duration_minutes = None
            trip.route_recalculated_at = None
            trip.route_disruption_stop_id = None

            route_recalculation_message = (
                "Route recalculation unavailable."
            )

            try:
                if len(remaining_stops) >= 2:
                    coordinates = []

                    for index, route_stop in enumerate(remaining_stops):
                        if index > 0:
                            time.sleep(1)

                        geocode_response = requests.get(
                            "https://nominatim.openstreetmap.org/search",
                            params={
                                "q": route_stop.location,
                                "format": "json",
                                "limit": 1
                            },
                            headers={
                                "User-Agent": "FleetFlow/1.0"
                            },
                            timeout=15
                        )

                        geocode_response.raise_for_status()
                        geocode_data = geocode_response.json()

                        if not geocode_data:
                            raise ValueError(
                                f"Could not locate stop: {route_stop.location}"
                            )

                        latitude = float(
                            geocode_data[0]["lat"]
                        )

                        longitude = float(
                            geocode_data[0]["lon"]
                        )

                        coordinates.append(
                            f"{longitude},{latitude}"
                        )

                    route_url = (
                        "https://router.project-osrm.org/route/v1/driving/"
                        + ";".join(coordinates)
                    )

                    route_response = requests.get(
                        route_url,
                        params={
                            "overview": "full",
                            "geometries": "geojson",
                            "steps": "true"
                        },
                        timeout=30
                    )

                    route_response.raise_for_status()
                    route_data = route_response.json()

                    if (
                        route_data.get("code") != "Ok"
                        or not route_data.get("routes")
                    ):
                        raise ValueError(
                        "Routing service could not calculate the remaining route"
                        )

                    recalculated_route = route_data["routes"][0]

                    recalculated_route = route_data["routes"][0]

                    # Preserve previous successful route recalculations.
                    route_history = []

                    if trip.recalculated_route_history:
                        try:
                            route_history = json.loads(
                            trip.recalculated_route_history
                        )
                        except (ValueError, TypeError):
                            route_history = []

                    route_entry = {
                    "disruption_reason": reason,
                    "disruption_notes": stop.disruption_notes,
                    "disruption_location": stop.location,
                    "disruption_reported_at": (
                        stop.disruption_reported_at.isoformat()
                        if stop.disruption_reported_at
                        else datetime.now().isoformat()
                    ),
                    "route_geometry": recalculated_route["geometry"],
                    "route_legs": recalculated_route.get("legs", []),
                    "distance_km": round(
                        recalculated_route["distance"] / 1000,
                        2
                    ),
                    "duration_minutes": round(
                        recalculated_route["duration"] / 60,
                        2
                    )
                    }

                    route_history.append(route_entry)

                    trip.recalculated_route_history = json.dumps(
                        route_history
                    )

                    trip.recalculated_route_geometry = json.dumps(
                        recalculated_route["geometry"]
                    )

                    trip.recalculated_route_legs = json.dumps(
                        recalculated_route.get("legs", [])
                    )

                    trip.recalculated_distance_km = route_entry["distance_km"]
                    trip.recalculated_duration_minutes = route_entry["duration_minutes"]
                    trip.route_recalculated_at = datetime.now()
                    trip.route_disruption_stop_id = stop.id

                    route_recalculation_message = (
                        "Remaining trip route recalculated successfully."
                    )
                else:
                    route_recalculation_message = (
                        "Not enough remaining stops to calculate a route."
                    )

            except (
                requests.RequestException,
                ValueError,
                KeyError,
                IndexError,
                TypeError
            ) as route_error:

                print(
                    f"Trip route recalculation failed for "
                    f"{trip.trip_code}: {route_error}"
                )

            # Notify Fleet Managers and Dispatchers
            recipients = db.query(User).filter(
                User.role.in_(["Fleet Manager", "Dispatcher"])
            ).all()

            for recipient in recipients:
                notification = Notification(
                    user_id=recipient.id,
                    trip_id=trip.id,
                    alert_type="Route Disruption",
                    title="Driver Reported Route Disruption",
                    message=(
                        f"Trip {trip.trip_code}: {reason} "
                        f"reported at {stop.location}. "
                        f"{route_recalculation_message}"
                    )[:255],
                    is_read=False
                )

                db.add(notification)

            db.commit()
            db.refresh(trip)

            return trip

        # DRIVERS CAN OTHERWISE UPDATE ONLY STOP STATUS
        if set(updates.keys()) != {"status"}:
            raise HTTPException(
                status_code=403,
                detail="Drivers can update only stop status or report disruptions"
            )

        next_stop = db.query(TripStop).filter(
            TripStop.trip_id == trip_id,
            ~TripStop.status.in_(["Completed", "Skipped"])
        ).order_by(
            TripStop.sequence_number
        ).first()

        if not next_stop or next_stop.id != stop.id:
            raise HTTPException(
                status_code=400,
                detail="Complete the stops in their assigned sequence"
            )

        new_status = updates["status"]

        driver_transitions = {
            "Pending": ["In Progress"],
            "In Progress": ["Completed"]
        }

        if new_status not in driver_transitions.get(
            stop.status, []
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid stop status transition"
            )

        shipment = None

        if stop.shipment_id:
            shipment = db.query(Shipment).filter(
                Shipment.id == stop.shipment_id
            ).first()

        if new_status == "Completed" and shipment:
            if stop.stop_type == "Pickup":
                if shipment.status != "Assigned":
                    raise HTTPException(
                        status_code=400,
                        detail="Shipment must be Assigned before pickup completion"
                    )

            elif stop.stop_type == "Delivery":
                if shipment.status != "In Transit":
                    raise HTTPException(
                        status_code=400,
                        detail="Shipment must be In Transit before delivery completion"
                    )

        old_status = stop.status
        stop.status = new_status

        if new_status == "Completed":
            stop.actual_time = datetime.now()
        else:
            stop.actual_time = None

        # Synchronize shipment progress after stop completion.
        if (
            new_status == "Completed"
            and shipment
            and stop.stop_type in ["Pickup", "Delivery"]
        ):
            shipment_new_status = (
                "In Transit"
                if stop.stop_type == "Pickup"
                else "Delivered"
            )

            history = ShipmentStatusHistory(
                shipment_id=shipment.id,
                status=shipment_new_status,
                remarks=(
                    f"{stop.stop_type} stop completed "
                    f"for trip {trip.trip_code}"
                ),
                updated_by=user.username
            )

            shipment.status = shipment_new_status
            db.add(history)

        if old_status != new_status:
            log_driver_activity(
                db=db,
                driver=driver_profile,
                action=f"{stop.stop_type} Stop {new_status}",
                description=(
                    f"{stop.stop_type} stop at {stop.location} "
                    f"updated to {new_status} for trip {trip.trip_code}"
                ),
                performed_by=user.username
            )

    # FLEET MANAGER / DISPATCHER WORKFLOW
    else:
        allowed_statuses = [
            "Pending",
            "In Progress",
            "Completed",
            "Skipped"
        ]

        if "status" in updates:
            if updates["status"] not in allowed_statuses:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid stop status"
                )

        # Update stop sequence safely.
        if "sequence_number" in updates:
            new_sequence = updates.pop("sequence_number")

            if new_sequence is None or new_sequence < 1:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid sequence number"
                )

            stops = db.query(TripStop).filter(
                TripStop.trip_id == trip_id
            ).order_by(
                TripStop.sequence_number
            ).all()

            stops.remove(stop)
            stops.insert(
                min(new_sequence - 1, len(stops)),
                stop
            )

            pickup_positions = {}
            delivery_positions = {}

            for index, item in enumerate(stops):
                if item.shipment_id is None:
                    continue

                if item.stop_type == "Pickup":
                    pickup_positions[item.shipment_id] = index

                elif item.stop_type == "Delivery":
                    delivery_positions[item.shipment_id] = index

            for shipment_id, delivery_position in delivery_positions.items():
                pickup_position = pickup_positions.get(shipment_id)

                if (
                    pickup_position is None
                    or pickup_position >= delivery_position
                ):
                    raise HTTPException(
                        status_code=400,
                        detail=(
                            "A shipment's pickup must occur "
                            "before its delivery"
                        )
                    )

            for index, item in enumerate(stops, start=1):
                item.sequence_number = -index

            db.flush()

            for index, item in enumerate(stops, start=1):
                item.sequence_number = index

        # Synchronize stop status with shipment status.
        if (
            "status" in updates
            and updates["status"] != stop.status
            and stop.shipment_id
            and stop.stop_type in ["Pickup", "Delivery"]
        ):
            shipment = db.query(Shipment).filter(
                Shipment.id == stop.shipment_id
            ).first()

            if not shipment:
                raise HTTPException(
                    status_code=404,
                    detail="Linked shipment not found"
                )

            old_status = stop.status
            new_status = updates["status"]

            shipment_new_status = None
            history_remark = None

            # Completing a stop.
            if new_status == "Completed":
                if stop.stop_type == "Pickup":
                    if shipment.status != "Assigned":
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                "Shipment must be Assigned "
                                "before pickup completion"
                            )
                        )

                    shipment_new_status = "In Transit"

                elif stop.stop_type == "Delivery":
                    if shipment.status != "In Transit":
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                "Shipment must be In Transit "
                                "before delivery completion"
                            )
                        )

                    shipment_new_status = "Delivered"

                history_remark = (
                    f"{stop.stop_type} stop completed "
                    f"for trip {trip.trip_code}"
                )

            # Correcting an accidentally completed stop.
            elif old_status == "Completed":
                if stop.stop_type == "Pickup":
                    # Do not reverse pickup after delivery has
                    # already been completed or skipped.
                    delivery_stop = db.query(TripStop).filter(
                        TripStop.trip_id == trip_id,
                        TripStop.shipment_id == shipment.id,
                        TripStop.stop_type == "Delivery"
                    ).first()

                    if delivery_stop and delivery_stop.status in [
                        "Completed",
                        "Skipped"
                    ]:
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                "Cannot reverse pickup because "
                                "the delivery stop has already "
                                "been completed or skipped"
                            )
                        )

                    if shipment.status != "In Transit":
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                "Cannot reverse pickup because "
                                "the shipment is no longer In Transit"
                            )
                        )

                    shipment_new_status = "Assigned"

                elif stop.stop_type == "Delivery":
                    if shipment.status != "Delivered":
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                "Cannot reverse delivery because "
                                "the shipment is not Delivered"
                            )
                        )

                    shipment_new_status = "In Transit"

                history_remark = (
                    f"{stop.stop_type} stop corrected from "
                    f"Completed to {new_status} "
                    f"for trip {trip.trip_code}"
                )

            if shipment_new_status:
                shipment.status = shipment_new_status

                history = ShipmentStatusHistory(
                    shipment_id=shipment.id,
                    status=shipment_new_status,
                    remarks=history_remark,
                    updated_by=user.username
                )

                db.add(history)

        # Update actual completion time.
        if "status" in updates:
            new_status = updates["status"]

            if new_status == "Completed":
                if stop.status != "Completed":
                    stop.actual_time = datetime.now()

            elif stop.status == "Completed":
                stop.actual_time = None

        # Apply remaining stop updates.
        for field, value in updates.items():
            setattr(stop, field, value)


    # Automatically recalculate route after stop changes.
    # Driver disruption reports are already handled separately above.
    if route_affecting_change:
        recalculate_trip_remaining_route(db, trip)

    db.commit()
    db.refresh(trip)

    return trip


# TRACK SHIPMENT BY TRACKING NUMBER
@app.get("/shipments/track/{tracking_number}", response_model=ShipmentResponse)
def track_shipment(
    tracking_number: str,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    shipment = db.query(Shipment).filter(
        Shipment.tracking_number == tracking_number.upper().strip()
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    return shipment


# UPDATE SHIPMENT STATUS AND RECORD HISTORY
@app.patch("/shipments/{shipment_id}/status")
def update_shipment_status(
    shipment_id: int,
    update: ShipmentStatusUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher", "Driver"))
):
    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    allowed_statuses = {
        "Pending",
        "Assigned",
        "In Transit",
        "Delivered",
        "Delayed",
        "Cancelled"
    }

    if update.status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid shipment status"
        )

    if shipment.status == update.status:
        raise HTTPException(
            status_code=400,
            detail="Shipment already has this status"
        )

    old_status = shipment.status

    # Validate the logged-in Driver's ownership.
    driver_profile = None
    assigned_driver = None
    linked_trip = None

    if user.role == "Driver":
        driver_profile = db.query(Driver).filter(
            Driver.user_id == user.id
        ).first()

        if not driver_profile:
            raise HTTPException(
                status_code=403,
                detail="Driver profile not found"
            )

        # If shipment belongs to a trip, verify trip assignment.
        if shipment.trip_id:
            linked_trip = db.query(Trip).filter(
                Trip.id == shipment.trip_id
            ).first()

            if (
                not linked_trip
                or not linked_trip.driver_name
                or linked_trip.driver_name.strip().lower()
                != driver_profile.full_name.strip().lower()
            ):
                raise HTTPException(
                    status_code=403,
                    detail="This shipment is not assigned to your trip"
                )

            if linked_trip.status != "In Progress":
                raise HTTPException(
                    status_code=400,
                    detail="You can update shipments only during an active trip"
                )

            # Trip-stop completion controls shipment progression.
            raise HTTPException(
                status_code=400,
                detail=(
                    "This shipment belongs to an active trip. "
                    "Update its trip stops to synchronize shipment status."
                )
            )

        # For shipments not linked to a trip, verify direct assignment.
        if (
            not shipment.driver_name
            or shipment.driver_name.strip().lower()
            != driver_profile.full_name.strip().lower()
        ):
            raise HTTPException(
                status_code=403,
                detail="You can update only your assigned shipments"
            )

    # Valid status transitions for shipments not controlled by an active trip.
    valid_transitions = {
        "Pending": ["Assigned", "Cancelled"],
        "Assigned": ["In Transit", "Cancelled"],
        "In Transit": ["Delivered", "Delayed", "Cancelled"],
        "Delayed": ["In Transit", "Cancelled"],
        "Delivered": [],
        "Cancelled": []
    }

    if update.status not in valid_transitions.get(old_status, []):
        raise HTTPException(
            status_code=400,
            detail=(
                f"Invalid shipment status transition: "
                f"{old_status} to {update.status}"
            )
        )

    # Prevent manual status changes from bypassing active trip stops.
    if shipment.trip_id:
        linked_trip = db.query(Trip).filter(
            Trip.id == shipment.trip_id
        ).first()

        if linked_trip and linked_trip.status in [
            "Scheduled",
            "In Progress"
        ]:
            raise HTTPException(
                status_code=400,
                detail=(
                    "This shipment belongs to an active or scheduled trip. "
                    "Manage its progress through Trip Management and trip stops."
                )
            )

    # Find the assigned driver for notification.
    if user.role != "Driver" and shipment.driver_name:
        assigned_driver = db.query(Driver).filter(
            Driver.full_name.ilike(
                shipment.driver_name.strip()
            )
        ).first()

    history = ShipmentStatusHistory(
        shipment_id=shipment.id,
        status=update.status,
        remarks=(
            f"Status changed from {old_status} "
            f"to {update.status}"
        ),
        updated_by=user.username
    )

    try:
        db.add(history)

        if (
            user.role != "Driver"
            and assigned_driver
            and assigned_driver.user_id
        ):
            db.add(Notification(
                user_id=assigned_driver.user_id,
                maintenance_id=None,
                vehicle_id=None,
                trip_id=shipment.trip_id,
                alert_type="Shipment Status Updated",
                title="Shipment Status Updated",
                message=(
                    f"Shipment {shipment.tracking_number} status "
                    f"changed from {old_status} to {update.status}."
                )
            ))

        shipment.status = update.status

        db.commit()
        db.refresh(shipment)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to update shipment status"
        )

    return {
        "message": "Shipment status updated successfully",
        "shipment_id": shipment.id,
        "tracking_number": shipment.tracking_number,
        "status": shipment.status
    }

# GET SHIPMENT STATUS HISTORY
@app.get("/shipments/{shipment_id}/history")
def get_shipment_history(
    shipment_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    history = db.query(ShipmentStatusHistory).filter(
        ShipmentStatusHistory.shipment_id == shipment_id
    ).order_by(
        ShipmentStatusHistory.created_at.asc()
    ).all()

    return {
        "tracking_number": shipment.tracking_number,
        "current_status": shipment.status,
        "history": [
            {
                "status": item.status,
                "remarks": item.remarks,
                "updated_by": item.updated_by,
                "created_at": item.created_at
            }
            for item in history
        ]
    }

# UPDATE SHIPMENT GPS LOCATION AND BROADCAST
@app.patch("/shipments/{shipment_id}/location")
async def update_shipment_location(
    shipment_id: int,
    location: ShipmentLocationUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    shipment.current_latitude = location.latitude
    shipment.current_longitude = location.longitude

    db.commit()
    db.refresh(shipment)

    # Broadcast updated coordinates to connected clients
    await manager.broadcast(shipment_id, {
        "type": "location_update",
        "shipment_id": shipment.id,
        "tracking_number": shipment.tracking_number,
        "latitude": shipment.current_latitude,
        "longitude": shipment.current_longitude,
        "status": shipment.status
    })

    return {
        "message": "Shipment location updated successfully",
        "tracking_number": shipment.tracking_number,
        "latitude": shipment.current_latitude,
        "longitude": shipment.current_longitude
    }


# GET SHIPMENT GPS LOCATION
@app.get("/shipments/{shipment_id}/location")
def get_shipment_location(
    shipment_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))

):
    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    if (
        shipment.current_latitude is None
        or shipment.current_longitude is None
    ):
        raise HTTPException(
            status_code=404,
            detail="GPS location not available for this shipment"
        )

    return {
        "tracking_number": shipment.tracking_number,
        "pickup_location": shipment.pickup_location,
        "delivery_location": shipment.delivery_location,
        "latitude": shipment.current_latitude,
        "longitude": shipment.current_longitude,
        "status": shipment.status
    }


# WEBSOCKET: REAL-TIME SHIPMENT TRACKING
@app.websocket("/ws/shipments/{shipment_id}")
async def shipment_tracking_websocket(
    websocket: WebSocket,
    shipment_id: int,
    token: str
):
    db = next(get_db())
    connected = False

    try:
        # Validate JWT
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if not user_id:
            await websocket.close(code=1008)
            return

        user = db.query(User).filter(
            User.id == int(user_id)
        ).first()

        if not user:
            await websocket.close(code=1008)
            return

        # Verify shipment exists
        shipment = db.query(Shipment).filter(
            Shipment.id == shipment_id
        ).first()

        if not shipment:
            await websocket.close(code=1008)
            return

        # Fleet Manager and Dispatcher can track all shipments
        if user.role in ["Fleet Manager", "Dispatcher"]:
            pass

        # Driver can track only their assigned shipments
        elif user.role == "Driver":
            driver = db.query(Driver).filter(
                Driver.user_id == user.id
            ).first()

            if (
                not driver
                or not shipment.driver_name
                or shipment.driver_name.strip().lower()
                != driver.full_name.strip().lower()
            ):
                await websocket.close(code=1008)
                return

        # Administrator and other roles are denied
        else:
            await websocket.close(code=1008)
            return

        await manager.connect(shipment_id, websocket)
        connected = True

        # Send current location immediately
        await websocket.send_json({
            "type": "location_update",
            "shipment_id": shipment.id,
            "tracking_number": shipment.tracking_number,
            "latitude": shipment.current_latitude,
            "longitude": shipment.current_longitude,
            "status": shipment.status
        })

        while True:
            await websocket.receive_text()

    except (jwt.InvalidTokenError, ValueError, TypeError):
        await websocket.close(code=1008)

    except WebSocketDisconnect:
        pass

    finally:
        if connected:
            manager.disconnect(shipment_id, websocket)

        db.close()

# TASK 4: ROUTE OPTIMIZATION
@app.get("/shipments/optimize-route")
def optimize_shipment_route(
    pickup: str,
    delivery: str,
    vehicle_id: Optional[int] = None,
    manual_mileage_kmpl: Optional[float] = None,
    manual_fuel_price: Optional[float] = None,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    # 1. Validate inputs
    pickup = pickup.strip() if pickup else ""
    delivery = delivery.strip() if delivery else ""

    if not pickup or not delivery:
        raise HTTPException(
            status_code=400,
            detail="Pickup and delivery locations are required."
        )

    if len(pickup) > 250 or len(delivery) > 250:
        raise HTTPException(
            status_code=400,
            detail="Location names must not exceed 250 characters."
        )

    if manual_mileage_kmpl is not None and manual_mileage_kmpl <= 0:
        raise HTTPException(
            status_code=400,
            detail="Manual mileage must be greater than zero."
        )

    if manual_fuel_price is not None and manual_fuel_price <= 0:
        raise HTTPException(
            status_code=400,
            detail="Manual fuel price must be greater than zero."
        )

    # 2. Geocoding configuration
    headers = {
        "User-Agent": "FleetFlow/1.0 (Fleet Management Project)"
    }

    def get_coordinates(place):
        response = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": place,
                "format": "json",
                "limit": 1
            },
            headers=headers,
            timeout=15
        )

        response.raise_for_status()
        results = response.json()

        if not results:
            raise HTTPException(
                status_code=404,
                detail=f"Location not found: {place}"
            )

        longitude = float(results[0]["lon"])
        latitude = float(results[0]["lat"])

        if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
            raise HTTPException(
                status_code=502,
                detail=f"Invalid coordinates returned for: {place}"
            )

        return [longitude, latitude]

    # 3. Resolve vehicle and fuel estimation inputs
    vehicle = None
    mileage_kmpl = None
    mileage_source = None
    fuel_price = None
    fuel_price_source = None

    if vehicle_id is not None:
        vehicle = db.query(Vehicle).filter(
            Vehicle.id == vehicle_id
        ).first()

        if not vehicle:
            raise HTTPException(
                status_code=404,
                detail="Selected vehicle was not found."
            )

        fuel_records = (
            db.query(FuelRecord)
            .filter(FuelRecord.vehicle_id == vehicle_id)
            .order_by(
                FuelRecord.filled_at.asc(),
                FuelRecord.id.asc()
            )
            .all()
        )

        # Calculate mileage between consecutive full-tank records.
        full_tank_indices = [
            index
            for index, record in enumerate(fuel_records)
            if record.is_full_tank
        ]

        total_distance = 0.0
        total_litres = 0.0

        for index in range(1, len(full_tank_indices)):
            previous_index = full_tank_indices[index - 1]
            current_index = full_tank_indices[index]

            previous_record = fuel_records[previous_index]
            current_record = fuel_records[current_index]

            distance = (
                current_record.odometer_reading
                - previous_record.odometer_reading
            )

            litres = sum(
                record.fuel_quantity or 0
                for record in fuel_records[
                    previous_index + 1:current_index + 1
                ]
            )

            if distance > 0 and litres > 0:
                total_distance += distance
                total_litres += litres

        if total_distance > 0 and total_litres > 0:
            mileage_kmpl = total_distance / total_litres
            mileage_source = "Fuel history (full-tank intervals)"

        elif vehicle.mileage_kmpl and vehicle.mileage_kmpl > 0:
            mileage_kmpl = vehicle.mileage_kmpl
            mileage_source = "Vehicle configuration"

        elif manual_mileage_kmpl is not None:
            mileage_kmpl = manual_mileage_kmpl
            mileage_source = "Manual fallback"

        # Use the latest valid fuel record for fuel price.
        latest_price_record = next(
            (
                record
                for record in reversed(fuel_records)
                if record.fuel_quantity
                and record.fuel_quantity > 0
                and record.fuel_cost
                and record.fuel_cost > 0
            ),
            None
        )

        if latest_price_record:
            fuel_price = (
                latest_price_record.fuel_cost
                / latest_price_record.fuel_quantity
            )
            fuel_price_source = "Latest fuel record"

    # Manual fallbacks
    if mileage_kmpl is None and manual_mileage_kmpl is not None:
        mileage_kmpl = manual_mileage_kmpl
        mileage_source = "Manual fallback"

    if fuel_price is None and manual_fuel_price is not None:
        fuel_price = manual_fuel_price
        fuel_price_source = "Manual fallback"

    # 4. Geocode and calculate routes
    try:
        pickup_coordinates = get_coordinates(pickup)

        # Respect the public Nominatim request rate.
        time.sleep(1)

        delivery_coordinates = get_coordinates(delivery)

        route_response = requests.get(
            (
                "https://router.project-osrm.org/route/v1/driving/"
                f"{pickup_coordinates[0]},{pickup_coordinates[1]};"
                f"{delivery_coordinates[0]},{delivery_coordinates[1]}"
            ),
            params={
                "overview": "full",
                "geometries": "geojson",
                "alternatives": "true"
            },
            timeout=30
        )

        route_response.raise_for_status()
        route_data = route_response.json()

        if (
            route_data.get("code") != "Ok"
            or not route_data.get("routes")
        ):
            raise HTTPException(
                status_code=404,
                detail="No driving route could be found between these locations."
            )

        # These are simulated traffic scenarios, not live traffic data.
        traffic_multipliers = {
            "Low": 1.0,
            "Moderate": 1.2,
            "Heavy": 1.5
        }

        routes = []

        for index, route in enumerate(route_data["routes"]):
            distance_km = float(route["distance"]) / 1000
            duration_minutes = float(route["duration"]) / 60

            if distance_km <= 0 or duration_minutes <= 0:
                continue

            estimated_litres = None
            estimated_cost = None

            if mileage_kmpl is not None and mileage_kmpl > 0:
                estimated_litres = distance_km / mileage_kmpl

                if fuel_price is not None and fuel_price > 0:
                    estimated_cost = estimated_litres * fuel_price

            fuel_estimate_available = estimated_litres is not None
            fuel_cost_available = estimated_cost is not None

            routes.append({
                "route_number": index + 1,
                "distance_km": round(distance_km, 2),
                "duration_minutes": round(duration_minutes, 2),

                "traffic_levels": {
                    level: round(
                        duration_minutes * multiplier, 2
                    )
                    for level, multiplier in traffic_multipliers.items()
                },

                "fuel_estimate": {
                    "available": fuel_estimate_available,
                    "cost_available": fuel_cost_available,
                    "mileage_kmpl": (
                        round(mileage_kmpl, 2)
                        if mileage_kmpl is not None else None
                    ),
                    "mileage_source": mileage_source,
                    "fuel_price_per_litre": (
                        round(fuel_price, 2)
                        if fuel_price is not None else None
                    ),
                    "fuel_price_source": fuel_price_source,
                    "estimated_fuel_litres": (
                        round(estimated_litres, 2)
                        if estimated_litres is not None else None
                    ),
                    "estimated_fuel_cost": (
                        round(estimated_cost, 2)
                        if estimated_cost is not None else None
                    ),
                    "currency": "INR"
                },

                "geometry": route["geometry"]
            })

        if not routes:
            raise HTTPException(
                status_code=404,
                detail="No valid driving routes were returned."
            )

        # 5. Select shortest, fastest and fuel-efficient routes
        shortest_route = min(
            routes,
            key=lambda item: item["distance_km"]
        )

        fastest_route = min(
                routes,
                key=lambda item: item["duration_minutes"]
        )
        # Select the route with the lowest estimated fuel consumption.
        fuel_efficient_route = None
        fuel_optimization_basis = None

        fuel_routes = [
            route
            for route in routes
            if route["fuel_estimate"]["estimated_fuel_litres"] is not None
        ]

        if fuel_routes:
            # Prefer estimated fuel cost when available for every route.
            if all(
                route["fuel_estimate"]["estimated_fuel_cost"] is not None
                for route in fuel_routes
            ):
                fuel_efficient_route = min(
                    fuel_routes,
                    key=lambda route: (
                        route["fuel_estimate"]["estimated_fuel_cost"]
                    )
                )

                fuel_optimization_basis = (
                    "Lowest estimated fuel cost using vehicle mileage "
                    "and fuel price"
                )

            else:
                fuel_efficient_route = min(
                    fuel_routes,
                    key=lambda route: (
                        route["fuel_estimate"]["estimated_fuel_litres"]
                    )
                )

                fuel_optimization_basis = (
                    "Lowest estimated fuel consumption using vehicle mileage"
                )

            fuel_efficient_route = {
    **fuel_efficient_route,
    "optimization_type": "Fuel Efficient",
    "estimated_savings": {
        "fuel_litres_vs_fastest": (
            round(
                fastest_route["fuel_estimate"]["estimated_fuel_litres"]
                - fuel_efficient_route["fuel_estimate"]["estimated_fuel_litres"],
                2
            )
            if (
                fastest_route["fuel_estimate"]["estimated_fuel_litres"] is not None
                and fuel_efficient_route["fuel_estimate"]["estimated_fuel_litres"] is not None
            )
            else None
        ),
        "comparison_note": (
            "Estimated using the same vehicle mileage for both routes. "
            "Actual savings depend on road and driving conditions."
        )
    }
}

        # 6. Return route optimization results
        return {
            "pickup": pickup,
            "delivery": delivery,
            "pickup_coordinates": pickup_coordinates,
            "delivery_coordinates": delivery_coordinates,

            "vehicle_id": vehicle_id,
            "vehicle_registration": (
                vehicle.registration_number if vehicle else None
            ),

            "routes": routes,
            "traffic_analysis": traffic_multipliers,
            "traffic_estimate_type": "Simulated scenarios (not live traffic)",

            "shortest_route": shortest_route,
            "fastest_route": fastest_route,
            "fuel_efficient_route": fuel_efficient_route,

            "fuel_optimization_available": fuel_efficient_route is not None,
            "fuel_optimization_basis": fuel_optimization_basis,

            "has_alternative": len(routes) > 1
        }

    except HTTPException:
        raise

    except requests.RequestException:
        raise HTTPException(
            status_code=503,
            detail="External route service is temporarily unavailable. Please try again."
        )

    except (ValueError, KeyError, TypeError):
        raise HTTPException(
            status_code=502,
            detail="The external route service returned invalid route data."
        )


@app.get("/trips/{trip_id}/route-options")
def get_trip_route_options(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()

    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    if current_user.role not in ["Driver", "Fleet Manager", "Dispatcher"]:
        raise HTTPException(status_code=403, detail="Access denied")

    if current_user.role == "Driver":
        driver = db.query(Driver).filter(
            Driver.user_id == current_user.id
        ).first()

        if not driver or trip.driver_name != driver.full_name:
            raise HTTPException(status_code=403, detail="Not your assigned trip")

    return calculate_trip_route_options(trip, db)


@app.post("/trips/{trip_id}/select-route")
def select_trip_route(
    trip_id: int,
    payload: TripRouteSelection,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()

    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    if current_user.role != "Driver":
        raise HTTPException(
            status_code=403,
            detail="Only the assigned driver can select the route"
        )

    driver = db.query(Driver).filter(
        Driver.user_id == current_user.id
    ).first()

    if not driver or trip.driver_name != driver.full_name:
        raise HTTPException(status_code=403, detail="Not your assigned trip")

    if trip.status != "In Progress":
        raise HTTPException(
            status_code=400,
            detail="Start the trip before selecting a route"
        )

    if payload.route_type not in [
        "shortest", "fastest", "fuel_efficient"
    ]:
        raise HTTPException(status_code=400, detail="Invalid route type")

    if payload.distance_km <= 0 or payload.duration_minutes <= 0:
        raise HTTPException(status_code=400, detail="Invalid route measurements")

    try:
        geometry = json.loads(payload.geometry)
        legs = json.loads(payload.legs) if payload.legs else []
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid route data")

    if not isinstance(geometry, dict) or geometry.get("type") != "LineString":
        raise HTTPException(status_code=400, detail="Invalid route geometry")

    trip.selected_route_type = payload.route_type
    trip.selected_route_geometry = json.dumps(geometry)
    trip.selected_route_legs = json.dumps(legs)
    trip.selected_route_distance_km = payload.distance_km
    trip.selected_route_duration_minutes = payload.duration_minutes
    trip.selected_route_at = datetime.utcnow()

    db.commit()
    db.refresh(trip)

    return {
        "message": "Route selection saved successfully",
        "trip_id": trip.id,
        "selected_route_type": trip.selected_route_type,
        "distance_km": trip.selected_route_distance_km,
        "duration_minutes": trip.selected_route_duration_minutes
    }


# DRIVER ROUTE RECALCULATION AFTER DISRUPTION
@app.post("/trips/{trip_id}/stops/{stop_id}/recalculate-route")
def recalculate_driver_route(
    trip_id: int,
    stop_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Driver"))
):
    driver_profile = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver_profile:
        raise HTTPException(status_code=403, detail="Driver profile not found.")

    trip = db.query(Trip).filter(Trip.id == trip_id).first()

    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found.")

    if (
        not trip.driver_name
        or trip.driver_name.strip().lower()
        != driver_profile.full_name.strip().lower()
    ):
        raise HTTPException(
            status_code=403,
            detail="You can recalculate routes only for your assigned trips."
        )

    if trip.status != "In Progress":
        raise HTTPException(status_code=400, detail="Trip must be In Progress.")

    disrupted_stop = db.query(TripStop).filter(
        TripStop.id == stop_id,
        TripStop.trip_id == trip_id
    ).first()

    if not disrupted_stop:
        raise HTTPException(status_code=404, detail="Stop not found in this trip.")

    if disrupted_stop.status in ["Completed", "Skipped"]:
        raise HTTPException(
            status_code=400,
            detail="A completed or skipped stop cannot be used for recalculation."
        )

    if not disrupted_stop.disruption_reason or not disrupted_stop.disruption_reason.strip():
        raise HTTPException(
            status_code=400,
            detail="Report a disruption before recalculating the route."
        )

    if not disrupted_stop.location or not disrupted_stop.location.strip():
        raise HTTPException(
            status_code=400,
            detail="The disrupted stop has no valid location."
        )

    remaining_stops = db.query(TripStop).filter(
        TripStop.trip_id == trip_id,
        TripStop.sequence_number > disrupted_stop.sequence_number,
        ~TripStop.status.in_(["Completed", "Skipped"])
    ).order_by(
        TripStop.sequence_number.asc(),
        TripStop.id.asc()
    ).all()

    if not remaining_stops:
        raise HTTPException(
            status_code=400,
            detail="No remaining stops available for route recalculation."
        )

    for stop in remaining_stops:
        if not stop.location or not stop.location.strip():
            raise HTTPException(
                status_code=400,
                detail=f"Stop {stop.id} has no valid location."
            )

    locations = [disrupted_stop.location.strip()]
    locations.extend(stop.location.strip() for stop in remaining_stops)

    headers = {
        "User-Agent": "FleetFlow/1.0 (Fleet Management Project)"
    }

    try:
        coordinates = []
        coordinate_cache = {}

        for location in locations:
            cache_key = location.casefold()

            if cache_key in coordinate_cache:
                coordinates.append(coordinate_cache[cache_key])
                continue

            if coordinates:
                time.sleep(1)

            response = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "q": location,
                    "format": "json",
                    "limit": 1
                },
                headers=headers,
                timeout=15
            )

            response.raise_for_status()
            results = response.json()

            if not results:
                raise HTTPException(
                    status_code=404,
                    detail=f"Location not found: {location}"
                )

            longitude = float(results[0]["lon"])
            latitude = float(results[0]["lat"])

            if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
                raise HTTPException(
                    status_code=502,
                    detail=f"Invalid coordinates returned for: {location}"
                )

            coordinate = f"{longitude},{latitude}"
            coordinate_cache[cache_key] = coordinate
            coordinates.append(coordinate)

        route_url = (
            "https://router.project-osrm.org/route/v1/driving/"
            + ";".join(coordinates)
        )

        route_response = requests.get(
            route_url,
            params={
                "overview": "full",
                "geometries": "geojson",
                "steps": "true"
            },
            timeout=30
        )

        route_response.raise_for_status()
        route_data = route_response.json()

        if route_data.get("code") != "Ok" or not route_data.get("routes"):
            raise HTTPException(
                status_code=404,
                detail="No alternative route could be calculated."
            )

        route = route_data["routes"][0]

        distance_km = float(route["distance"]) / 1000
        duration_minutes = float(route["duration"]) / 60

        if distance_km <= 0 or duration_minutes <= 0:
            raise HTTPException(
                status_code=502,
                detail="The route service returned invalid distance or duration."
            )

        route_legs = []

        for index, leg in enumerate(route.get("legs", [])):
            route_legs.append({
                "leg_number": index + 1,
                "from_location": locations[index],
                "to_location": locations[index + 1],
                "distance_km": round(float(leg.get("distance", 0)) / 1000, 2),
                "duration_minutes": round(float(leg.get("duration", 0)) / 60, 2)
            })

        # SAVE RECALCULATED ROUTE
        trip.recalculated_route_geometry = json.dumps(route["geometry"])
        trip.recalculated_route_legs = json.dumps(route_legs)
        trip.recalculated_distance_km = round(distance_km, 2)
        trip.recalculated_duration_minutes = round(duration_minutes, 2)
        trip.route_recalculated_at = datetime.utcnow()
        trip.route_disruption_stop_id = disrupted_stop.id

        db.commit()
        db.refresh(trip)

        return {
            "trip_id": trip.id,
            "trip_code": trip.trip_code,
            "disruption_stop_id": disrupted_stop.id,
            "disruption_reason": disrupted_stop.disruption_reason,
            "start_location": disrupted_stop.location,
            "start_type": "Disrupted stop location (not live GPS)",
            "remaining_stops": [
                stop.location for stop in remaining_stops
            ],
            "remaining_stop_details": [
                {
                    "stop_id": stop.id,
                    "location": stop.location,
                    "stop_type": stop.stop_type,
                    "sequence_number": stop.sequence_number,
                    "status": stop.status
                }
                for stop in remaining_stops
            ],
            "distance_km": trip.recalculated_distance_km,
            "duration_minutes": trip.recalculated_duration_minutes,
            "route_legs": route_legs,
            "geometry": route["geometry"],
            "route_saved": True,
            "recalculated_at": trip.route_recalculated_at.isoformat(),
            "message": "Alternative route calculated and saved successfully."
        }

    except HTTPException:
        raise

    except requests.RequestException:
        db.rollback()
        raise HTTPException(
            status_code=503,
            detail="External route service is temporarily unavailable."
        )

    except (ValueError, KeyError, TypeError):
        db.rollback()
        raise HTTPException(
            status_code=502,
            detail="The external route service returned invalid route data."
        )

    except Exception:
        db.rollback()
        raise

# GET SAVED RECALCULATED ROUTE - DRIVER
@app.get("/trips/{trip_id}/recalculated-route")
def get_saved_recalculated_route(
    trip_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Driver"))
):
    driver_profile = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver_profile:
        raise HTTPException(
            status_code=403,
            detail="Driver profile not found."
        )

    trip = db.query(Trip).filter(
        Trip.id == trip_id
    ).first()

    if not trip:
        raise HTTPException(
            status_code=404,
            detail="Trip not found."
        )

    if (
        not trip.driver_name
        or trip.driver_name.strip().lower()
        != driver_profile.full_name.strip().lower()
    ):
        raise HTTPException(
            status_code=403,
            detail="You can only view routes for your assigned trips."
        )

    if not trip.recalculated_route_geometry:
        raise HTTPException(
            status_code=404,
            detail="No recalculated route is saved for this trip."
        )

    return {
        "trip_id": trip.id,
        "trip_code": trip.trip_code,
        "disruption_stop_id": trip.route_disruption_stop_id,
        "distance_km": trip.recalculated_distance_km,
        "duration_minutes": trip.recalculated_duration_minutes,
        "geometry": json.loads(trip.recalculated_route_geometry),
        "route_legs": json.loads(trip.recalculated_route_legs or "[]"),
        "route_recalculated_at": (
            trip.route_recalculated_at.isoformat()
            if trip.route_recalculated_at else None
        ),
        "route_saved": True
    }


# TASK 8: ETA CALCULATION

@app.get("/shipments/{shipment_id}/eta")
def calculate_shipment_eta(
    shipment_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    if shipment.status == "Delivered":
        raise HTTPException(
            status_code=400,
            detail="Shipment has already been delivered"
        )

    if shipment.status == "Cancelled":
        raise HTTPException(
            status_code=400,
            detail="Shipment has been cancelled"
        )

    headers = {
        "User-Agent": "FleetFlow/1.0 (Fleet Management Project)"
    }

    def get_coordinates(location):
        response = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": location,
                "format": "json",
                "limit": 1
            },
            headers=headers,
            timeout=15
        )
        response.raise_for_status()

        results = response.json()

        if not results:
            raise HTTPException(
                status_code=404,
                detail=f"Location not found: {location}"
            )

        return float(results[0]["lon"]), float(results[0]["lat"])

    try:
                # Load trip stops once
        trip_stops = []

        if shipment.trip_id is not None:
            trip_stops = db.query(TripStop).filter(
                TripStop.trip_id == shipment.trip_id
            ).order_by(
                TripStop.sequence_number
            ).all()

        # Determine current journey origin
        if (
            shipment.current_latitude is not None
            and shipment.current_longitude is not None
        ):
            origin = (
                shipment.current_longitude,
                shipment.current_latitude
            )
            origin_source = "Current GPS location"

        elif (
            shipment.status in ["In Transit", "Delayed"]
            and trip_stops
        ):
            completed_stops = [
                stop for stop in trip_stops
                if stop.status == "Completed"
            ]

            if completed_stops:
                last_completed_stop = completed_stops[-1]

                time.sleep(1)
                origin = get_coordinates(
                    last_completed_stop.location
                )
                origin_source = "Last completed trip stop"
            else:
                time.sleep(1)
                origin = get_coordinates(
                    shipment.pickup_location
                )
                origin_source = "Pickup location (GPS unavailable)"

        else:
            time.sleep(1)
            origin = get_coordinates(
                shipment.pickup_location
            )
            origin_source = "Pickup location"

        # Collect remaining trip stops
        route_points = [origin]
        route_stop_count = 0
        reported_disruptions = []

        if trip_stops:
            target_index = next(
                (
                    index for index, stop in enumerate(trip_stops)
                    if stop.shipment_id == shipment.id
                    and stop.stop_type == "Delivery"
                ),
                None
            )

            if target_index is not None:
                remaining_stops = [
                    stop for stop in trip_stops[:target_index + 1]
                    if stop.status not in ["Completed", "Skipped"]
                ]

                for stop in remaining_stops:
                    time.sleep(1)
                    coordinates = get_coordinates(
                        stop.location
                    )
                    route_points.append(coordinates)

                route_stop_count = len(remaining_stops)

                reported_disruptions = [
                    {
                        "stop_id": stop.id,
                        "location": stop.location,
                        "reason": stop.disruption_reason,
                        "notes": stop.disruption_notes,
                        "reported_at": stop.disruption_reported_at
                    }
                    for stop in remaining_stops
                    if stop.disruption_reason
                ]
        # Fall back to direct delivery route if no trip stops exist
        if len(route_points) == 1:
            time.sleep(1)
            destination = get_coordinates(
                shipment.delivery_location
            )
            route_points.append(destination)

        # Build OSRM multi-stop route
        coordinates_string = ";".join(
            f"{longitude},{latitude}"
            for longitude, latitude in route_points
        )

        route_response = requests.get(
            f"https://router.project-osrm.org/route/v1/driving/{coordinates_string}",
            params={
                "overview": "false",
                "steps": "false"
            },
            timeout=30
        )
        route_response.raise_for_status()

        route_data = route_response.json()

        if (
            route_data.get("code") != "Ok"
            or not route_data.get("routes")
        ):
            raise HTTPException(
                status_code=400,
                detail="Unable to calculate ETA for this shipment"
            )

        route = route_data["routes"][0]

        distance_km = round(route["distance"] / 1000, 2)
        duration_minutes = round(route["duration"] / 60, 2)

        estimated_arrival = (
            datetime.now() + timedelta(seconds=route["duration"])
        )

        # Save updated ETA
        shipment.estimated_delivery = estimated_arrival

        db.commit()
        db.refresh(shipment)

        return {
            "tracking_number": shipment.tracking_number,
            "shipment_status": shipment.status,
            "origin_source": origin_source,
            "pickup_location": shipment.pickup_location,
            "delivery_location": shipment.delivery_location,
            "distance_km": distance_km,
            "estimated_travel_minutes": duration_minutes,
            "remaining_trip_stops": route_stop_count,
            "reported_disruption_count": len(reported_disruptions),
            "reported_disruptions": reported_disruptions,
            "eta_warning": (
                "Reported disruptions may affect the actual delivery time. "
                "Their additional delay is not included in this estimate."
                if reported_disruptions
                else "No reported disruptions found on the remaining route."
            ),
            "estimated_delivery": estimated_arrival,
            "message": "ETA calculated using the remaining trip route",
            "traffic_information": (
                "Live traffic data is not included in this estimate"
            )
        }

    except requests.RequestException:
        raise HTTPException(
            status_code=503,
            detail="Map or routing service is temporarily unavailable"
        )



# =====================================================
# DRIVER ACTIVITY LOG HELPER
# =====================================================

def log_driver_activity(
    db: Session,
    driver: Driver,
    action: str,
    description: str,
    performed_by: str = None
):
    activity = DriverActivityLog(
        driver_id=driver.id,
        driver_name=driver.full_name,
        action=action,
        description=description,
        performed_by=performed_by
    )
    db.add(activity)


# =====================================================
# MILESTONE 3 - DRIVER MANAGEMENT
# =====================================================

@app.post("/drivers", response_model=DriverResponse)
def create_driver(
    data: DriverCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    driver_data = data.model_dump()

    driver_data["full_name"] = driver_data["full_name"].strip()
    driver_data["license_number"] = (
        driver_data["license_number"].strip().upper()
    )

    if not driver_data["full_name"] or not driver_data["license_number"]:
        raise HTTPException(
            status_code=400,
            detail="Driver name and licence number are required"
        )

    existing = db.query(Driver).filter(
        Driver.license_number.ilike(driver_data["license_number"])
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="License number already exists"
        )

    driver = Driver(**driver_data)

    try:
        db.add(driver)
        db.flush()

        log_driver_activity(
            db=db,
            driver=driver,
            action="Driver Registered",
            description=f"New driver {driver.full_name} was registered",
            performed_by=user.username
        )

        db.commit()
        db.refresh(driver)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not register driver"
        )

    return driver


@app.get("/drivers", response_model=list[DriverResponse])
def get_drivers(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher", "Administrator"))
):
    return db.query(Driver).order_by(Driver.id.desc()).all()

@app.put("/drivers/{driver_id}", response_model=DriverResponse)
def update_driver(
    driver_id: int,
    data: DriverCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    driver = db.query(Driver).filter(
        Driver.id == driver_id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    driver_data = data.model_dump()
    driver_data["full_name"] = driver_data["full_name"].strip()
    driver_data["license_number"] = (
        driver_data["license_number"].strip().upper()
    )

    if not driver_data["full_name"] or not driver_data["license_number"]:
        raise HTTPException(
            status_code=400,
            detail="Driver name and licence number are required"
        )

    duplicate = db.query(Driver).filter(
        Driver.license_number.ilike(driver_data["license_number"]),
        Driver.id != driver_id
    ).first()

    if duplicate:
        raise HTTPException(
            status_code=400,
            detail="License number already exists"
        )

    old_name = driver.full_name

    if old_name.strip().lower() != driver_data["full_name"].lower():
        linked_trip = db.query(Trip).filter(
            Trip.driver_name.ilike(old_name.strip())
        ).first()

        if linked_trip:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Driver name cannot be changed because trip "
                    "history is linked to this name."
                )
            )

    try:
        for key, value in driver_data.items():
            setattr(driver, key, value)

        log_driver_activity(
            db=db,
            driver=driver,
            action="Driver Updated",
            description=f"Driver details updated for {old_name}",
            performed_by=user.username
        )

        db.commit()
        db.refresh(driver)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update driver"
        )

    return driver



@app.delete("/drivers/{driver_id}")
def delete_driver(
    driver_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    driver = db.query(Driver).filter(
        Driver.id == driver_id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    linked_trip = db.query(Trip).filter(
        Trip.driver_name.ilike(driver.full_name.strip())
    ).first()

    if linked_trip:
        raise HTTPException(
            status_code=400,
            detail=(
                "Cannot delete this driver because trip history "
                "is linked to this driver. Preserve the record."
            )
        )

    try:
        db.query(Vehicle).filter(
            Vehicle.assigned_driver.ilike(driver.full_name.strip())
        ).update(
            {"assigned_driver": None},
            synchronize_session=False
        )

        log_driver_activity(
            db=db,
            driver=driver,
            action="Driver Deleted",
            description=f"Driver {driver.full_name} was deleted",
            performed_by=user.username
        )

        db.delete(driver)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not delete driver"
        )

    return {"message": "Driver deleted successfully"}

@app.patch("/drivers/{driver_id}/status")
def update_driver_status(
    driver_id: int,
    data: DriverStatusUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    if data.status not in ["Available", "Assigned", "On Leave"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid driver status"
        )

    driver = db.query(Driver).filter(
        Driver.id == driver_id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    active_trip = db.query(Trip).filter(
        Trip.driver_name.ilike(driver.full_name.strip()),
        Trip.status.in_(["Scheduled", "In Progress"])
    ).first()

    if active_trip and data.status != "Assigned":
        raise HTTPException(
            status_code=400,
            detail=(
                f"Driver has active trip {active_trip.trip_code}. "
                "Complete or cancel the trip before changing status."
            )
        )

    old_status = driver.status
    driver.status = data.status

    try:
        log_driver_activity(
            db=db,
            driver=driver,
            action="Status Changed",
            description=(
                f"Driver status changed from {old_status} "
                f"to {data.status}"
            ),
            performed_by=user.username
        )

        db.commit()
        db.refresh(driver)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update driver status"
        )

    return {
        "message": "Driver status updated",
        "status": driver.status
    }

@app.post("/drivers/{driver_id}/assign/{vehicle_id}")
def assign_driver_to_vehicle(
    driver_id: int,
    vehicle_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    driver = db.query(Driver).filter(
        Driver.id == driver_id
    ).first()

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not driver or not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Driver or vehicle not found"
        )

    if driver.status != "Available":
        raise HTTPException(
            status_code=400,
            detail="Driver is not available"
        )

    if vehicle.status == "Maintenance":
        raise HTTPException(
            status_code=400,
            detail="Vehicle is under maintenance"
        )

    active_statuses = ["Scheduled", "In Progress"]

    # Prevent assigning a driver who already has an active trip
    driver_active_trip = db.query(Trip).filter(
        Trip.driver_name.ilike(driver.full_name.strip()),
        Trip.status.in_(active_statuses)
    ).first()

    if driver_active_trip:
        raise HTTPException(
            status_code=400,
            detail=f"Driver already has active trip {driver_active_trip.trip_code}"
        )

    # Prevent assigning a vehicle that already has an active trip
    vehicle_active_trip = db.query(Trip).filter(
        Trip.vehicle_id == vehicle.id,
        Trip.status.in_(active_statuses)
    ).first()

    if vehicle_active_trip:
        raise HTTPException(
            status_code=400,
            detail=f"Vehicle already has active trip {vehicle_active_trip.trip_code}"
        )

    # Prevent assigning a driver already assigned to another vehicle
    other_vehicle = db.query(Vehicle).filter(
        Vehicle.assigned_driver.ilike(driver.full_name.strip()),
        Vehicle.id != vehicle.id
    ).first()

    if other_vehicle:
        raise HTTPException(
            status_code=400,
            detail=f"Driver is already assigned to vehicle {other_vehicle.registration_number}"
        )

    # Prevent overwriting another driver's vehicle assignment
    if (
        vehicle.assigned_driver
        and vehicle.assigned_driver.strip().lower()
        != driver.full_name.strip().lower()
    ):
        raise HTTPException(
            status_code=400,
            detail="Vehicle is already assigned to another driver"
        )

    # Clear any previous vehicle assignment for this driver
    previous_vehicles = db.query(Vehicle).filter(
        Vehicle.assigned_driver == driver.full_name,
        Vehicle.id != vehicle.id
    ).all()

    for previous_vehicle in previous_vehicles:
        previous_vehicle.assigned_driver = None

    # Assign the selected vehicle
    driver.status = "Assigned"
    vehicle.assigned_driver = driver.full_name

    if driver.user_id:
        db.add(Notification(
            user_id=driver.user_id,
            maintenance_id=None,
            vehicle_id=vehicle.id,
            trip_id=None,
            alert_type="Vehicle Assigned",
            title="Vehicle Assigned",
            message=f"Vehicle {vehicle.registration_number} has been assigned to you."
        ))

    log_driver_activity(
        db=db,
        driver=driver,
        action="Vehicle Assigned",
        description=(
            f"Driver {driver.full_name} assigned to vehicle "
            f"{vehicle.registration_number}"
        ),
        performed_by=user.username
    )

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not assign driver to vehicle"
        )

    return {"message": "Driver assigned successfully"}
ATTENDANCE_TIMEZONE = ZoneInfo("Asia/Kolkata")


def attendance_now():
    # Store IST wall-clock time as a naive datetime,
    # consistent with the existing DateTime columns.
    return datetime.now(ATTENDANCE_TIMEZONE).replace(tzinfo=None)
# =====================================================
# MILESTONE 3 - DRIVER ATTENDANCE
# =====================================================

@app.get("/attendance")
def get_attendance(
    attendance_date: Optional[date] = None,
    driver_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    query = db.query(DriverAttendance)

    if attendance_date:
        query = query.filter(
            DriverAttendance.attendance_date == attendance_date
        )

    if driver_id:
        query = query.filter(
            DriverAttendance.driver_id == driver_id
        )

    records = query.order_by(
        DriverAttendance.attendance_date.desc(),
        DriverAttendance.id.desc()
    ).all()

    return [
        {
            "id": record.id,
            "driver_id": record.driver_id,
            "driver_name": record.driver.full_name,
            "attendance_date": record.attendance_date,
            "check_in": record.check_in,
            "check_out": record.check_out,
            "status": record.status,
            "remarks": record.remarks
        }
        for record in records
    ]


@app.post("/attendance")
def create_attendance(
    data: AttendanceCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    allowed = ["Present", "Absent", "Half Day", "Leave"]

    if data.status not in allowed:
        raise HTTPException(status_code=400, detail="Invalid attendance status")

    driver = db.query(Driver).filter(
        Driver.id == data.driver_id
    ).first()

    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")

    existing = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == data.driver_id,
        DriverAttendance.attendance_date == data.attendance_date
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Attendance already exists for this driver and date"
        )

    record = DriverAttendance(**data.model_dump())
    db.add(record)

    log_driver_activity(
        db=db,
        driver=driver,
        action="Attendance",
        description=f"Attendance marked as {data.status} for {data.attendance_date}",
        performed_by=user.username
    )
    try:
        db.commit()
        db.refresh(record)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Attendance already exists for this driver and date"
        )

    return {"message": "Attendance recorded", "id": record.id}


@app.patch("/attendance/{attendance_id}/check-in")
def check_in_driver(
    attendance_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    record = db.query(DriverAttendance).filter(
    DriverAttendance.id == attendance_id
).with_for_update().first()

    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    if record.status == "Absent" or record.status == "Leave":
        raise HTTPException(
            status_code=400,
            detail="Cannot check in an absent or on-leave driver"
        )

    if record.check_in:
        raise HTTPException(status_code=400, detail="Driver already checked in")

    record.check_in = datetime.now()

    log_driver_activity(
        db=db,
        driver=record.driver,
        action="Check In",
        description=f"{record.driver.full_name} checked in for {record.attendance_date}",
        performed_by=user.username
    )

    db.commit()

    return {"message": "Check-in recorded", "check_in": record.check_in}


@app.patch("/attendance/{attendance_id}/check-out")
def check_out_driver(
    attendance_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    record = db.query(DriverAttendance).filter(
    DriverAttendance.id == attendance_id
).with_for_update().first()

    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    if not record.check_in:
        raise HTTPException(status_code=400, detail="Driver has not checked in")

    if record.check_out:
        raise HTTPException(status_code=400, detail="Driver already checked out")

    record.check_out = datetime.now()

    log_driver_activity(
        db=db,
        driver=record.driver,
        action="Check Out",
        description=f"{record.driver.full_name} checked out for {record.attendance_date}",
        performed_by=user.username
    )

    db.commit()

    return {"message": "Check-out recorded", "check_out": record.check_out}

@app.patch("/attendance/{attendance_id}")
def update_attendance(
    attendance_id: int,
    data: AttendanceUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    record = db.query(DriverAttendance).filter(
        DriverAttendance.id == attendance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Attendance record not found"
        )

    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No attendance changes provided"
        )

    allowed = ["Present", "Absent", "Half Day", "Leave"]

    if "status" in updates:
        if updates["status"] not in allowed:
            raise HTTPException(
                status_code=400,
                detail="Invalid attendance status"
            )

        if updates["status"] in ["Absent", "Leave"]:
            if record.check_in or record.check_out:
                raise HTTPException(
                    status_code=400,
                    detail="Cannot mark a driver Absent or on Leave after check-in"
                )

    if "remarks" in updates and updates["remarks"] is not None:
        updates["remarks"] = updates["remarks"].strip() or None

    old_status = record.status
    old_remarks = record.remarks

    for field, value in updates.items():
        setattr(record, field, value)

    changes = []

    if record.status != old_status:
        changes.append(
            f"Status changed from {old_status} to {record.status}"
        )

    if record.remarks != old_remarks:
        changes.append("Remarks updated")

    if changes:
        log_driver_activity(
            db=db,
            driver=record.driver,
            action="Attendance Correction",
            description="; ".join(changes) +
            f" for {record.attendance_date}",
            performed_by=user.username
        )

    db.commit()
    db.refresh(record)

    return {
        "message": "Attendance updated successfully",
        "id": record.id,
        "status": record.status,
        "remarks": record.remarks
    }


# =====================================================
# DRIVER SELF-SERVICE ATTENDANCE
# =====================================================

@app.get("/driver/attendance")
def get_my_attendance(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Driver"))
):
    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver profile not found"
        )

    records = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == driver.id
    ).order_by(
        DriverAttendance.attendance_date.desc()
    ).limit(90).all()

    return [
        {
            "id": record.id,
            "attendance_date": record.attendance_date,
            "check_in": record.check_in,
            "check_out": record.check_out,
            "status": record.status,
            "remarks": record.remarks
        }
        for record in records
    ]

@app.post("/driver/attendance/check-in")
def driver_self_check_in(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Driver"))
):
    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver profile not found"
        )

    now = attendance_now()
    today = now.date()

    record = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == driver.id,
        DriverAttendance.attendance_date == today
    ).with_for_update().first()

    if record:
        if record.status in ["Absent", "Leave"]:
            raise HTTPException(
                status_code=400,
                detail="Attendance is marked as Absent or Leave"
            )

        if record.check_in:
            raise HTTPException(
                status_code=400,
                detail="You have already checked in today"
            )
    else:
        record = DriverAttendance(
            driver_id=driver.id,
            attendance_date=today,
            status="Present"
        )
        db.add(record)

    record.check_in = now

    log_driver_activity(
        db=db,
        driver=driver,
        action="Check In",
        description=f"{driver.full_name} checked in for {today}",
        performed_by=user.username
    )

    try:
        db.commit()
        db.refresh(record)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Attendance already exists for today. Please refresh."
        )

    return {
        "message": "Check-in recorded successfully",
        "check_in": record.check_in
    }

@app.post("/driver/attendance/check-out")
def driver_self_check_out(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Driver"))
):
    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver profile not found"
        )

    now = attendance_now()
    today = now.date()

    record = db.query(DriverAttendance).filter(
        DriverAttendance.driver_id == driver.id,
        DriverAttendance.attendance_date == today
    ).with_for_update().first()

    if not record or not record.check_in:
        raise HTTPException(
            status_code=400,
            detail="You must check in before checking out"
        )

    if record.check_out:
        raise HTTPException(
            status_code=400,
            detail="You have already checked out today"
        )

    record.check_out = now

    log_driver_activity(
        db=db,
        driver=driver,
        action="Check Out",
        description=f"{driver.full_name} checked out for {today}",
        performed_by=user.username
    )

    db.commit()
    db.refresh(record)

    return {
        "message": "Check-out recorded successfully",
        "check_out": record.check_out
    }

# =====================================================
# DRIVER ACTIVITY LOGS
# =====================================================

@app.get("/driver-activity-logs")
def get_driver_activity_logs(
    driver_id: Optional[int] = None,
    action: Optional[str] = None,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    query = db.query(DriverActivityLog)

    if driver_id:
        query = query.filter(
            DriverActivityLog.driver_id == driver_id
        )

    if action:
        query = query.filter(
            DriverActivityLog.action == action
        )

    logs = query.order_by(
        DriverActivityLog.created_at.desc()
    ).limit(200).all()

    return [
        {
            "id": log.id,
            "driver_id": log.driver_id,
            "driver_name": log.driver_name,
            "action": log.action,
            "description": log.description,
            "performed_by": log.performed_by,
            "created_at": log.created_at
        }
        for log in logs
    ]

@app.get("/driver/performance")
def get_my_driver_performance(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Driver"))
):
    driver = db.query(Driver).filter(
        Driver.user_id == user.id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver profile not linked to this account"
        )

    trips = db.query(Trip).options(
        joinedload(Trip.stops)
    ).filter(
        Trip.driver_name.ilike(driver.full_name.strip())
    ).order_by(
        Trip.scheduled_start.desc()
    ).all()

    total_trips = len(trips)
    completed_trips = sum(
        1 for trip in trips if trip.status == "Completed"
    )
    cancelled_trips = sum(
        1 for trip in trips if trip.status == "Cancelled"
    )

    delivery_stops = [
        stop
        for trip in trips
        for stop in trip.stops
        if stop.stop_type == "Delivery"
    ]

    completed_deliveries = sum(
        1 for stop in delivery_stops
        if stop.status == "Completed"
    )

    measured_deliveries = [
        stop for stop in delivery_stops
        if (
            stop.status == "Completed"
            and stop.actual_time is not None
            and stop.planned_time is not None
        )
    ]

    delayed_deliveries = sum(
        1 for stop in measured_deliveries
        if stop.actual_time > stop.planned_time
    )

    logs = db.query(DriverActivityLog).filter(
        DriverActivityLog.driver_id == driver.id
    ).order_by(
        DriverActivityLog.created_at.desc()
    ).limit(200).all()

    return {
        "driver": driver.full_name,
        "total_trips": total_trips,
        "completed_trips": completed_trips,
        "cancelled_trips": cancelled_trips,
        "completed_deliveries": completed_deliveries,
        "delayed_deliveries": delayed_deliveries,
        "measured_deliveries": len(measured_deliveries),
        "trip_completion_rate": round(
            completed_trips / total_trips * 100, 1
        ) if total_trips else 0,
        "activity_history": [
            {
                "id": log.id,
                "action": log.action,
                "description": log.description,
                "performed_by": log.performed_by,
                "created_at": log.created_at
            }
            for log in logs
        ]
    }
@app.post("/driver-activity-logs")
def create_driver_activity_log(
    data: DriverActivityCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    driver = db.query(Driver).filter(
        Driver.id == data.driver_id
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    log = DriverActivityLog(
        driver_id=driver.id,
        driver_name=driver.full_name,
        action=data.action,
        description=data.description,
        performed_by=user.username
    )

    db.add(log)
    db.commit()
    db.refresh(log)

    return {
        "message": "Activity logged successfully",
        "id": log.id
    }
# =====================================================
# MILESTONE 3 - MAINTENANCE MANAGEMENT
# =====================================================
@app.post("/maintenance", response_model=MaintenanceResponse)
def create_maintenance(
    data: MaintenanceCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    allowed = ["Scheduled", "In Progress", "Completed", "Cancelled"]

    if data.status not in allowed:
        raise HTTPException(
            status_code=400,
            detail="Invalid maintenance status"
        )

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == data.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    if data.status == "In Progress":
        active_trip = db.query(Trip).filter(
            Trip.vehicle_id == vehicle.id,
            Trip.status.in_(["Scheduled", "In Progress"])
        ).first()

        if active_trip:
            raise HTTPException(
                status_code=409,
                detail="Cannot start maintenance while the vehicle has an active or scheduled trip"
            )

        other_active = db.query(Maintenance).filter(
            Maintenance.vehicle_id == vehicle.id,
            Maintenance.status == "In Progress"
        ).first()

        if other_active:
            raise HTTPException(
                status_code=409,
                detail="Another maintenance record is already in progress"
            )

        vehicle.status = "Maintenance"

    record = Maintenance(**data.model_dump())

    db.add(record)
    db.commit()
    db.refresh(record)

    return record

@app.get("/maintenance", response_model=list[MaintenanceResponse])
def get_maintenance(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager","Administrator"))):
    return db.query(Maintenance).order_by(
        Maintenance.scheduled_date.desc()
    ).all()

# ---------------- VEHICLE INSPECTION API ----------------

@app.get(
    "/vehicle-inspections",
    response_model=list[VehicleInspectionResponse]
)
def get_vehicle_inspections(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Administrator"))
):
    return db.query(VehicleInspection).order_by(
        VehicleInspection.inspection_date.desc()
    ).all()


@app.post(
    "/vehicle-inspections",
    response_model=VehicleInspectionResponse
)
def create_vehicle_inspection(
    inspection: VehicleInspectionCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    if inspection.result not in ["Pending", "Passed", "Failed"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid inspection result"
        )

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == inspection.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    db_inspection = VehicleInspection(**inspection.model_dump())

    db.add(db_inspection)
    db.commit()
    db.refresh(db_inspection)

    return db_inspection


@app.put(
    "/vehicle-inspections/{inspection_id}",
    response_model=VehicleInspectionResponse
)
def update_vehicle_inspection(
    inspection_id: int,
    inspection: VehicleInspectionCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    db_inspection = db.query(VehicleInspection).filter(
        VehicleInspection.id == inspection_id
    ).first()

    if not db_inspection:
        raise HTTPException(
            status_code=404,
            detail="Inspection not found"
        )

    if inspection.result not in ["Pending", "Passed", "Failed"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid inspection result"
        )

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == inspection.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    for key, value in inspection.model_dump().items():
        setattr(db_inspection, key, value)

    db.commit()
    db.refresh(db_inspection)

    return db_inspection


@app.delete("/vehicle-inspections/{inspection_id}")
def delete_vehicle_inspection(
    inspection_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    db_inspection = db.query(VehicleInspection).filter(
        VehicleInspection.id == inspection_id
    ).first()

    if not db_inspection:
        raise HTTPException(
            status_code=404,
            detail="Inspection not found"
        )

    db.delete(db_inspection)
    db.commit()

    return {"message": "Inspection deleted successfully"}

@app.patch("/maintenance/{maintenance_id}/status")
def update_maintenance_status(
    maintenance_id: int,
    data: MaintenanceStatusUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    allowed = ["Scheduled", "In Progress", "Completed", "Cancelled"]

    if data.status not in allowed:
        raise HTTPException(
            status_code=400,
            detail="Invalid maintenance status"
        )

    record = db.query(Maintenance).filter(
        Maintenance.id == maintenance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Maintenance record not found"
        )

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == record.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    if data.status == "In Progress":
        active_trip = db.query(Trip).filter(
            Trip.vehicle_id == vehicle.id,
            Trip.status == "In Progress"
        ).first()

        if active_trip:
            raise HTTPException(
                status_code=409,
                detail="Cannot start maintenance while the vehicle has an active trip"
            )

        other_active_maintenance = db.query(Maintenance).filter(
            Maintenance.vehicle_id == vehicle.id,
            Maintenance.status == "In Progress",
            Maintenance.id != maintenance_id
        ).first()

        if other_active_maintenance:
            raise HTTPException(
                status_code=409,
                detail="Another maintenance record is already in progress for this vehicle"
            )

    old_status = record.status
    record.status = data.status

    if data.status == "Completed":
        if old_status != "Completed" or not record.completed_date:
            record.completed_date = datetime.utcnow()
    else:
        record.completed_date = None

    if data.status == "In Progress":
        vehicle.status = "Maintenance"

    elif old_status == "In Progress":
        remaining_active = db.query(Maintenance).filter(
            Maintenance.vehicle_id == vehicle.id,
            Maintenance.status == "In Progress",
            Maintenance.id != maintenance_id
        ).first()

        active_trip = db.query(Trip).filter(
            Trip.vehicle_id == vehicle.id,
            Trip.status == "In Progress"
        ).first()

        if (
            not remaining_active
            and not active_trip
            and vehicle.status == "Maintenance"
        ):
            vehicle.status = "Available"

    db.commit()

    return {
        "message": "Maintenance status updated",
        "status": data.status
    }

@app.put(
    "/maintenance/{maintenance_id}",
    response_model=MaintenanceResponse
)
def update_maintenance(
    maintenance_id: int,
    data: MaintenanceCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    record = db.query(Maintenance).filter(
        Maintenance.id == maintenance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Maintenance record not found"
        )

    allowed = ["Scheduled", "In Progress", "Completed", "Cancelled"]

    if data.status not in allowed:
        raise HTTPException(
            status_code=400,
            detail="Invalid maintenance status"
        )

    new_vehicle = db.query(Vehicle).filter(
        Vehicle.id == data.vehicle_id
    ).first()

    if not new_vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    old_vehicle_id = record.vehicle_id
    old_status = record.status

    if data.status == "In Progress":
        active_trip = db.query(Trip).filter(
            Trip.vehicle_id == new_vehicle.id,
            Trip.status.in_(["Scheduled", "In Progress"])
        ).first()

        if active_trip:
            raise HTTPException(
                status_code=409,
                detail="Cannot start maintenance while the vehicle has an active or scheduled trip"
            )

        other_active = db.query(Maintenance).filter(
            Maintenance.vehicle_id == new_vehicle.id,
            Maintenance.status == "In Progress",
            Maintenance.id != maintenance_id
        ).first()

        if other_active:
            raise HTTPException(
                status_code=409,
                detail="Another maintenance record is already in progress"
            )

    for key, value in data.model_dump().items():
        setattr(record, key, value)

    if data.status == "Completed":
        if old_status != "Completed" or not record.completed_date:
            record.completed_date = datetime.utcnow()
    else:
        record.completed_date = None

    if data.status == "In Progress":
        new_vehicle.status = "Maintenance"

    should_release_old_vehicle = (
        old_vehicle_id != data.vehicle_id
        or (
            old_status == "In Progress"
            and data.status != "In Progress"
        )
    )

    if should_release_old_vehicle:
        remaining_active = db.query(Maintenance).filter(
            Maintenance.vehicle_id == old_vehicle_id,
            Maintenance.status == "In Progress",
            Maintenance.id != maintenance_id
        ).first()

        active_trip = db.query(Trip).filter(
            Trip.vehicle_id == old_vehicle_id,
            Trip.status.in_(["Scheduled", "In Progress"])
        ).first()

        old_vehicle = db.query(Vehicle).filter(
            Vehicle.id == old_vehicle_id
        ).first()

        if (
            old_vehicle
            and not remaining_active
            and not active_trip
            and old_vehicle.status == "Maintenance"
        ):
            old_vehicle.status = "Available"

    db.commit()
    db.refresh(record)

    return record
@app.delete("/maintenance/{maintenance_id}")
def delete_maintenance(
    maintenance_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    record = db.query(Maintenance).filter(
        Maintenance.id == maintenance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Maintenance record not found"
        )

    vehicle_id = record.vehicle_id

    db.delete(record)
    db.flush()

    remaining_active = db.query(Maintenance).filter(
        Maintenance.vehicle_id == vehicle_id,
        Maintenance.status == "In Progress"
    ).first()

    active_trip = db.query(Trip).filter(
        Trip.vehicle_id == vehicle_id,
        Trip.status.in_(["Scheduled", "In Progress"])
    ).first()

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if (
        vehicle
        and not remaining_active
        and not active_trip
        and vehicle.status == "Maintenance"
    ):
        vehicle.status = "Available"

    db.commit()

    return {
        "message": "Maintenance record deleted successfully"
    }
@app.get("/maintenance/alerts")
def maintenance_alerts(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
    ):
    now = datetime.utcnow()
    upcoming_limit = now + timedelta(days=7)

    records = db.query(Maintenance).filter(
        Maintenance.status == "Scheduled",
        Maintenance.scheduled_date <= upcoming_limit
    ).order_by(Maintenance.scheduled_date).all()

    return [
        {
            "id": item.id,
            "vehicle_id": item.vehicle_id,
            "service_type": item.service_type,
            "scheduled_date": item.scheduled_date,
            "alert": (
                "Overdue" if item.scheduled_date < now
                else "Due Soon"
            )
        }
        for item in records
    ]


# =====================================================
# MILESTONE 3 - FUEL MONITORING
# =====================================================

@app.post("/fuel", response_model=FuelRecordResponse)
def create_fuel_record(
    data: FuelRecordCreate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == data.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    record_data = data.model_dump()
    if record_data["filled_at"] is None:
        record_data.pop("filled_at")

    record = FuelRecord(**record_data)
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


@app.get("/fuel", response_model=list[FuelRecordResponse])
def get_fuel_records(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager","Administrator"))
    ):
    return db.query(FuelRecord).order_by(
        FuelRecord.filled_at.desc()
    ).all()



@app.get("/analytics/fuel")
def fuel_analytics(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Administrator"))
):
    records = db.query(FuelRecord).all()
    vehicles = db.query(Vehicle).all()

    vehicle_map = {
        vehicle.id: {
            "registration_number": vehicle.registration_number,
            "expected_mileage_kmpl": vehicle.mileage_kmpl
        }
        for vehicle in vehicles
    }

    total_quantity = sum(
        record.fuel_quantity or 0 for record in records
    )
    total_cost = sum(
        record.fuel_cost or 0 for record in records
    )

    vehicle_data = {}
    monthly_data = {}
    records_by_vehicle = {}

    for record in records:
        vehicle_id = record.vehicle_id
        vehicle_info = vehicle_map.get(vehicle_id, {})

        if vehicle_id not in vehicle_data:
            vehicle_data[vehicle_id] = {
                "vehicle_id": vehicle_id,
                "registration_number": vehicle_info.get(
                    "registration_number", "Unknown"
                ),
                "expected_mileage_kmpl": (
                    vehicle_info.get("expected_mileage_kmpl") or 0
                ),
                "total_fuel_quantity": 0,
                "total_fuel_cost": 0,
                "records": 0,
                "measured_distance_km": 0,
                "measured_fuel_quantity": 0,
                "mileage_samples": 0
            }

        item = vehicle_data[vehicle_id]

        item["total_fuel_quantity"] += (
            record.fuel_quantity or 0
        )
        item["total_fuel_cost"] += (
            record.fuel_cost or 0
        )
        item["records"] += 1

        if record.filled_at:
            records_by_vehicle.setdefault(
                vehicle_id, []
            ).append(record)

            month = record.filled_at.strftime("%Y-%m")

            if month not in monthly_data:
                monthly_data[month] = {
                    "month": month,
                    "fuel_quantity": 0,
                    "fuel_cost": 0,
                    "records": 0
                }

            monthly_data[month]["fuel_quantity"] += (
                record.fuel_quantity or 0
            )
            monthly_data[month]["fuel_cost"] += (
                record.fuel_cost or 0
            )
            monthly_data[month]["records"] += 1

    # Full-tank-to-full-tank mileage calculation
    for vehicle_id, vehicle_records in records_by_vehicle.items():

        vehicle_records.sort(
            key=lambda record: (
                record.filled_at,
                record.id
            )
        )

        previous_full_tank_odometer = None
        fuel_since_previous_full_tank = 0

        item = vehicle_data[vehicle_id]

        for record in vehicle_records:
            quantity = float(record.fuel_quantity or 0)
            odometer = float(record.odometer_reading or 0)

            if previous_full_tank_odometer is not None:
                fuel_since_previous_full_tank += quantity

            if record.is_full_tank:

                # Ignore full-tank readings with missing or invalid odometers.
                # Do not reset the previous valid full-tank baseline.
                if odometer <= 0:
                    continue

                if previous_full_tank_odometer is not None:
                    distance = (
                        odometer - previous_full_tank_odometer
                    )

                    if (
                        distance > 0
                        and fuel_since_previous_full_tank > 0
                    ):
                        item["measured_distance_km"] += distance
                        item["measured_fuel_quantity"] += (
                            fuel_since_previous_full_tank
                        )
                        item["mileage_samples"] += 1

                previous_full_tank_odometer = odometer
                fuel_since_previous_full_tank = 0

    # Prepare vehicle-wise analytics
    vehicle_breakdown = []

    total_measured_distance = 0
    total_measured_fuel = 0
    vehicles_with_mileage_data = 0

    for item in vehicle_data.values():

        quantity = item["total_fuel_quantity"]
        cost = item["total_fuel_cost"]

        measured_distance = item["measured_distance_km"]
        measured_fuel = item["measured_fuel_quantity"]
        expected_mileage = item["expected_mileage_kmpl"]

        measured_mileage = (
            measured_distance / measured_fuel
            if measured_fuel > 0 else 0
        )

        efficiency_vs_expected = (
            measured_mileage / expected_mileage * 100
            if expected_mileage > 0 and measured_mileage > 0
            else 0
        )

        if measured_fuel > 0:
            vehicles_with_mileage_data += 1

        total_measured_distance += measured_distance
        total_measured_fuel += measured_fuel

        vehicle_breakdown.append({
            **item,
            "total_fuel_quantity": round(quantity, 2),
            "total_fuel_cost": round(cost, 2),
            "average_cost_per_litre": (
                round(cost / quantity, 2)
                if quantity > 0 else 0
            ),
            "measured_distance_km": round(
                measured_distance, 2
            ),
            "measured_fuel_quantity": round(
                measured_fuel, 2
            ),
            "measured_mileage_kmpl": round(
                measured_mileage, 2
            ),
            "efficiency_vs_expected_percent": round(
                efficiency_vs_expected, 1
            )
        })

    vehicle_breakdown.sort(
        key=lambda item: item["total_fuel_quantity"],
        reverse=True
    )

    monthly_trend = [
        {
            **item,
            "fuel_quantity": round(
                item["fuel_quantity"], 2
            ),
            "fuel_cost": round(
                item["fuel_cost"], 2
            )
        }
        for item in sorted(
            monthly_data.values(),
            key=lambda item: item["month"]
        )
    ]

    fleet_mileage = (
        total_measured_distance / total_measured_fuel
        if total_measured_fuel > 0 else 0
    )

    return {
        "total_records": len(records),
        "total_fuel_quantity": round(total_quantity, 2),
        "total_fuel_cost": round(total_cost, 2),
        "average_cost_per_litre": (
            round(total_cost / total_quantity, 2)
            if total_quantity > 0 else 0
        ),
        "measured_distance_km": round(
            total_measured_distance, 2
        ),
        "measured_fuel_quantity": round(
            total_measured_fuel, 2
        ),
        "fleet_mileage_kmpl": round(
            fleet_mileage, 2
        ),
        "vehicles_with_mileage_data": (
            vehicles_with_mileage_data
        ),
        "vehicle_breakdown": vehicle_breakdown,
        "monthly_trend": monthly_trend
    }



# =====================================================
# MILESTONE 3 - FLEET ANALYTICS
# =====================================================

@app.get("/analytics/fleet")
def fleet_analytics(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Administrator"))
    ):
    vehicles = db.query(Vehicle).all()
    drivers = db.query(Driver).all()
    trips = db.query(Trip).all()
    maintenance = db.query(Maintenance).all()
    fuel_records = db.query(FuelRecord).all()
    active_trips = [
        trip for trip in trips
        if trip.status == "In Progress"
    ]

    active_vehicle_ids = {
        trip.vehicle_id
        for trip in active_trips
        if trip.vehicle_id is not None
    }

    active_trip_counts = {}

    for trip in active_trips:
        if trip.vehicle_id is not None:
            active_trip_counts[trip.vehicle_id] = (
                active_trip_counts.get(trip.vehicle_id, 0) + 1
            )

    vehicles_on_active_trips = len(active_vehicle_ids)

    active_vehicle_utilization = round(
        vehicles_on_active_trips / len(vehicles) * 100, 1
    ) if vehicles else 0

    vehicles_with_multiple_active_trips = sum(
        1 for count in active_trip_counts.values()
        if count > 1
    )

    return {
        "total_vehicles": len(vehicles),
        "available_vehicles": sum(
            1 for v in vehicles if v.status == "Available"
        ),
        "vehicles_under_maintenance": sum(
            1 for v in vehicles if v.status == "Maintenance"
        ),
        "total_drivers": len(drivers),
        "available_drivers": sum(
            1 for d in drivers if d.status == "Available"
        ),
        "total_trips": len(trips),
        "completed_trips": sum(
            1 for t in trips if t.status == "Completed"
        ),
        "active_trips": len(active_trips),
        "vehicles_on_active_trips": vehicles_on_active_trips,
        "active_vehicle_utilization": active_vehicle_utilization,
        "vehicles_with_multiple_active_trips": vehicles_with_multiple_active_trips,
        "maintenance_records": len(maintenance),
        "total_maintenance_cost": round(
            sum(m.cost for m in maintenance), 2
        ),
        "total_fuel_cost": round(
            sum(f.fuel_cost for f in fuel_records), 2
        )
    }



@app.get("/analytics/maintenance")
def maintenance_analytics(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Administrator"))
    ):
    records = db.query(Maintenance).all()

    now = datetime.now()
    upcoming_limit = now + timedelta(days=7)

    scheduled = [r for r in records if r.status == "Scheduled"]
    in_progress = [r for r in records if r.status == "In Progress"]
    completed = [r for r in records if r.status == "Completed"]
    cancelled = [r for r in records if r.status == "Cancelled"]

    overdue = [
        r for r in scheduled
        if r.scheduled_date < now
    ]

    upcoming = [
        r for r in scheduled
        if now <= r.scheduled_date <= upcoming_limit
    ]

    return {
        "total_records": len(records),
        "scheduled": len(scheduled),
        "in_progress": len(in_progress),
        "completed": len(completed),
        "cancelled": len(cancelled),
        "overdue": len(overdue),
        "upcoming": len(upcoming),
        "total_maintenance_cost": round(
            sum(r.cost for r in records), 2
        ),
        "completed_maintenance_cost": round(
            sum(r.cost for r in completed), 2
        ),
        "status_breakdown": {
            "Scheduled": len(scheduled),
            "In Progress": len(in_progress),
            "Completed": len(completed),
            "Cancelled": len(cancelled)
        },
        "service_breakdown": [
            {
                "service_type": service,
                "records": sum(
                    1 for r in records if r.service_type == service
                ),
                "total_cost": round(
                    sum(
                        r.cost for r in records
                        if r.service_type == service
                    ), 2
                )
            }
            for service in sorted(set(r.service_type for r in records))
        ]
    }

@app.get("/analytics/operations")
def operations_analytics(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Administrator"))
):
    trips = db.query(Trip).all()
    stops = db.query(TripStop).all()

    trip_statuses = ["Scheduled", "In Progress", "Completed", "Cancelled"]
    trip_status_breakdown = {
        status: sum(1 for trip in trips if trip.status == status)
        for status in trip_statuses
    }

    stop_statuses = ["Pending", "In Progress", "Completed", "Skipped"]
    stop_status_breakdown = {
        status: sum(1 for stop in stops if stop.status == status)
        for status in stop_statuses
    }

    stop_type_breakdown = {
        "Pickup": sum(1 for stop in stops if stop.stop_type == "Pickup"),
        "Delivery": sum(1 for stop in stops if stop.stop_type == "Delivery")
    }

    delivery_stops = [
        stop for stop in stops if stop.stop_type == "Delivery"
    ]

    delivery_statuses = ["Pending", "In Progress", "Completed", "Skipped"]
    delivery_status_breakdown = {
        status: sum(
            1 for stop in delivery_stops if stop.status == status
        )
        for status in delivery_statuses
    }

    completed_delivery_stops = delivery_status_breakdown["Completed"]
    pending_delivery_stops = delivery_status_breakdown["Pending"]
    in_progress_delivery_stops = delivery_status_breakdown["In Progress"]
    skipped_delivery_stops = delivery_status_breakdown["Skipped"]

    # Fleet-wide delivery punctuality
    measured_delivery_stops = [
        stop for stop in delivery_stops
        if (
            stop.status == "Completed"
            and stop.actual_time is not None
            and stop.planned_time is not None
        )
    ]

    on_time_delivery_stops = sum(
        1 for stop in measured_delivery_stops
        if stop.actual_time <= stop.planned_time
    )

    late_delivery_stops = (
        len(measured_delivery_stops) - on_time_delivery_stops
    )

    total_delivery_delay_minutes = sum(
        max(
            0,
            (stop.actual_time - stop.planned_time).total_seconds() / 60
        )
        for stop in measured_delivery_stops
    )

    average_delivery_delay_minutes = round(
        total_delivery_delay_minutes / late_delivery_stops, 1
    ) if late_delivery_stops else 0

    total_delivery_delay_minutes = round(
        total_delivery_delay_minutes, 1
    )

    on_time_delivery_rate = round(
        on_time_delivery_stops / len(measured_delivery_stops) * 100, 1
    ) if measured_delivery_stops else 0

    total_shipments = db.query(Shipment).count()

    delayed_shipments = db.query(Shipment).filter(
        Shipment.status == "Delayed"
    ).count()

    driver_breakdown = {}

    for trip in trips:
        driver_name = trip.driver_name or "Unassigned"

        if driver_name not in driver_breakdown:
            driver_breakdown[driver_name] = {
                "total_trips": 0,
                "completed_trips": 0,
                "active_trips": 0,
                "cancelled_trips": 0,
                "total_delivery_stops": 0,
                "completed_delivery_stops": 0,
                "pending_delivery_stops": 0,
                "late_delivery_stops": 0,
                "on_time_delivery_stops": 0,
                "measured_delivery_stops": 0,
                "total_delay_minutes": 0
            }

        driver_breakdown[driver_name]["total_trips"] += 1

        if trip.status == "Completed":
            driver_breakdown[driver_name]["completed_trips"] += 1
        elif trip.status == "In Progress":
            driver_breakdown[driver_name]["active_trips"] += 1
        elif trip.status == "Cancelled":
            driver_breakdown[driver_name]["cancelled_trips"] += 1

        for stop in trip.stops:
            if stop.stop_type != "Delivery":
                continue

            stats = driver_breakdown[driver_name]
            stats["total_delivery_stops"] += 1

            if stop.status == "Completed":
                stats["completed_delivery_stops"] += 1
            elif stop.status == "Pending":
                stats["pending_delivery_stops"] += 1

            if (
                stop.status == "Completed"
                and stop.actual_time is not None
                and stop.planned_time is not None
            ):
                stats["measured_delivery_stops"] += 1

                if stop.actual_time <= stop.planned_time:
                    stats["on_time_delivery_stops"] += 1
                else:
                    stats["late_delivery_stops"] += 1
                    stats["total_delay_minutes"] += (
                        stop.actual_time - stop.planned_time
                    ).total_seconds() / 60

    vehicle_breakdown = {}

    for trip in trips:
        vehicle_id = trip.vehicle_id
        vehicle_breakdown[vehicle_id] = (
            vehicle_breakdown.get(vehicle_id, 0) + 1
        )

    return {
        "total_trips": len(trips),
        "scheduled_trips": trip_status_breakdown["Scheduled"],
        "active_trips": trip_status_breakdown["In Progress"],
        "completed_trips": trip_status_breakdown["Completed"],
        "cancelled_trips": trip_status_breakdown["Cancelled"],
        "trip_status_breakdown": trip_status_breakdown,

        "total_stops": len(stops),
        "completed_stops": stop_status_breakdown["Completed"],
        "pending_stops": stop_status_breakdown["Pending"],
        "stop_status_breakdown": stop_status_breakdown,
        "stop_type_breakdown": stop_type_breakdown,

        "total_delivery_stops": len(delivery_stops),
        "completed_delivery_stops": completed_delivery_stops,
        "pending_delivery_stops": pending_delivery_stops,
        "in_progress_delivery_stops": in_progress_delivery_stops,
        "skipped_delivery_stops": skipped_delivery_stops,
        "delivery_status_breakdown": delivery_status_breakdown,

        # Fleet-wide punctuality metrics
        "measured_delivery_stops": len(measured_delivery_stops),
        "on_time_delivery_stops": on_time_delivery_stops,
        "late_delivery_stops": late_delivery_stops,
        "on_time_delivery_rate": on_time_delivery_rate,
        "total_delivery_delay_minutes": total_delivery_delay_minutes,
        "average_delivery_delay_minutes": average_delivery_delay_minutes,

        "total_shipments": total_shipments,
        "delayed_shipments": delayed_shipments,

        "driver_trip_breakdown": ([] if user.role == "Administrator" else [
            {
                "driver_name": name,
                **stats,
                "completion_rate": round(
                    stats["completed_trips"] / stats["total_trips"] * 100, 1
                ) if stats["total_trips"] else 0,
                "delivery_completion_rate": round(
                    stats["completed_delivery_stops"]
                    / stats["total_delivery_stops"] * 100, 1
                ) if stats["total_delivery_stops"] else 0,
                                "on_time_delivery_rate": round(
                    stats["on_time_delivery_stops"]
                    / stats["measured_delivery_stops"] * 100, 1
                ) if stats["measured_delivery_stops"] else 0,
                "total_delay_minutes": round(
                    stats["total_delay_minutes"], 1
                ),
                "average_delay_minutes": round(
                    stats["total_delay_minutes"]
                    / stats["late_delivery_stops"], 1
                ) if stats["late_delivery_stops"] else 0
            }
            for name, stats in sorted(driver_breakdown.items())
]),

        "vehicle_trip_breakdown": [
            {
                "vehicle_id": vehicle_id,
                "vehicle_label": (
                    f"Vehicle {vehicle_id}"
                    if vehicle_id is not None
                    else "Unassigned"
                ),
                "total_trips": count
            }
            for vehicle_id, count in sorted(
                vehicle_breakdown.items(),
                key=lambda item: (
                    item[0] is None,
                    item[0] if item[0] is not None else 0
                )
            )
        ]
    }


# ---------------- BACKGROUND JOBS ----------------

@app.get("/background-jobs/status")
def get_background_jobs_status(
    db: Session = Depends(get_db),
    user=Depends(require_roles(
        "Administrator",
        "Fleet Manager",
        "Dispatcher",
        "Driver"
    ))
):
    # Check whether a Celery worker responds
    try:
        inspector = celery_app.control.inspect(timeout=1)
        ping_response = inspector.ping() or {}
        workers = list(ping_response.keys())
        worker_status = "ONLINE" if workers else "OFFLINE"
    except Exception:
        workers = []
        worker_status = "OFFLINE"

    # Verify all configured Celery Beat jobs
    schedule = celery_app.conf.beat_schedule or {}

    expected_jobs = {
        "maintenance_alerts": "check-maintenance-alerts-every-day",
        "vehicle_inspection_alerts": "check-vehicle-inspections-every-day",
        "shipment_alerts": "check-shipment-alerts-every-hour",
    }

    scheduled_jobs = {}
    for job_name, schedule_key in expected_jobs.items():
        job_config = schedule.get(schedule_key)

        if job_config:
            interval = job_config.get("schedule")
            scheduled_jobs[job_name] = {
                "configured": True,
                "schedule_seconds": (
                    interval
                    if isinstance(interval, (int, float))
                    else None
                ),
            }
        else:
            scheduled_jobs[job_name] = {
                "configured": False,
                "schedule_seconds": None,
            }

    configured_count = sum(
        1 for job in scheduled_jobs.values()
        if job["configured"]
    )

    beat_status = (
        "CONFIGURED"
        if configured_count == len(expected_jobs)
        else "PARTIALLY CONFIGURED"
        if configured_count > 0
        else "NOT CONFIGURED"
    )

    maintenance_seconds = scheduled_jobs[
        "maintenance_alerts"
    ]["schedule_seconds"]

    total_executions = db.query(
        BackgroundTaskExecution
    ).count()

    return {
        "worker_status": worker_status,
        "workers": workers,
        "beat_status": beat_status,
        "schedule_seconds": maintenance_seconds,
        "schedule_hours": (
            maintenance_seconds / 3600
            if maintenance_seconds is not None
            else None
        ),
        "scheduled_jobs": scheduled_jobs,
        "configured_jobs": configured_count,
        "total_scheduled_jobs": len(expected_jobs),
        "total_executions": total_executions
    }


@app.post("/background-jobs/run-maintenance-check")
def run_maintenance_background_task(
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    task_id = str(uuid4())

    execution = BackgroundTaskExecution(
        task_id=task_id,
        task_name="tasks.maintenance_tasks.check_maintenance_alerts",
        status="PENDING"
    )

    db.add(execution)
    db.commit()

    try:
        check_maintenance_alerts.apply_async(task_id=task_id)

        return {
            "message": "Maintenance alert task submitted successfully",
            "task_id": task_id,
            "status": "PENDING"
        }

    except Exception as exc:
        execution.status = "FAILURE"
        execution.completed_at = datetime.now()
        execution.result = str(exc)[:4000]
        db.commit()

        raise HTTPException(
            status_code=500,
            detail="Failed to submit background task"
        )



@app.get("/background-jobs/history")
def get_background_jobs_history(
    db: Session = Depends(get_db),
    user=Depends(require_roles(
        "Administrator",
        "Fleet Manager",
        "Dispatcher",
        "Driver"
    ))
):
    executions = (
        db.query(BackgroundTaskExecution)
        .order_by(
            BackgroundTaskExecution.started_at.desc()
        )
        .limit(100)
        .all()
    )

    return {
        "total": len(executions),
        "jobs": [
            {
                "id": item.id,
                "task_id": item.task_id,
                "task_name": item.task_name,
                "status": item.status,
                "started_at": item.started_at,
                "completed_at": item.completed_at,
                "result": item.result
            }
            for item in executions
        ]
    }


@app.patch("/shipments/{shipment_id}", response_model=ShipmentResponse)
def update_shipment(
    shipment_id: int,
    shipment_data: ShipmentUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager", "Dispatcher"))
):
    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    trip = None

    if shipment.trip_id is not None:
        trip = db.query(Trip).filter(
            Trip.id == shipment.trip_id
        ).first()

        if not trip or trip.status != "Scheduled":
            raise HTTPException(
                status_code=400,
                detail="Only shipments in Scheduled trips can be edited"
            )

    update_data = shipment_data.model_dump(exclude_unset=True)

    # Do not allow individual shipment assignment changes
    # while it belongs to a scheduled trip.
    if trip is not None:
        if "vehicle_id" in update_data:
            if update_data["vehicle_id"] != shipment.vehicle_id:
                raise HTTPException(
                    status_code=400,
                    detail="Change the vehicle through Trip Management"
                )

        if "driver_name" in update_data:
            requested_driver = update_data["driver_name"]
            current_driver = shipment.driver_name

            if requested_driver != current_driver:
                raise HTTPException(
                    status_code=400,
                    detail="Change the driver through Trip Management"
                )

    # Validate vehicle assignment when the shipment is not in a trip.
    if "vehicle_id" in update_data:
        vehicle_id = update_data["vehicle_id"]

        if vehicle_id is not None:
            validate_shipment_vehicle(db, vehicle_id)

        shipment.vehicle_id = vehicle_id

    # Validate driver assignment when the shipment is not in a trip.
    if "driver_name" in update_data:
        driver_name = update_data["driver_name"]

        if driver_name is not None:
            driver_name = driver_name.strip()

            if not driver_name:
                raise HTTPException(
                    status_code=400,
                    detail="Driver name cannot be empty"
                )

            driver = validate_shipment_driver(db, driver_name)
            shipment.driver_name = driver.full_name
        else:
            shipment.driver_name = None

    # Update shipment details.
    for field in [
        "description",
        "pickup_location",
        "delivery_location",
        "scheduled_pickup"
    ]:
        if field in update_data:
            value = update_data[field]

            if field in ["pickup_location", "delivery_location"]:
                if isinstance(value, str):
                    value = value.strip()

                if not value:
                    raise HTTPException(
                        status_code=400,
                        detail=f"{field} cannot be empty"
                    )

            setattr(shipment, field, value)

    # Synchronize stops belonging to a scheduled trip.
    if trip is not None:
        stops = db.query(TripStop).filter(
            TripStop.trip_id == trip.id,
            TripStop.shipment_id == shipment.id
        ).all()

        for stop in stops:
            if stop.stop_type == "Pickup":
                stop.location = shipment.pickup_location

                if "scheduled_pickup" in update_data:
                    stop.planned_time = shipment.scheduled_pickup

            elif stop.stop_type == "Delivery":
                stop.location = shipment.delivery_location

    try:
        db.commit()
        db.refresh(shipment)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to update shipment"
        )

    return shipment

# DELETE SHIPMENT

@app.delete("/shipments/{shipment_id}")
def delete_shipment(
    shipment_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_roles("Fleet Manager"))
):
    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    if shipment.status == "Delivered":
        raise HTTPException(
            status_code=400,
            detail="Cannot delete a delivered shipment"
        )

    trip = None

    if shipment.trip_id is not None:
        trip = db.query(Trip).filter(
            Trip.id == shipment.trip_id
        ).first()

        if not trip or trip.status != "Scheduled":
            raise HTTPException(
                status_code=400,
                detail="Only shipments in Scheduled trips can be deleted"
            )

    try:
        # Remove the shipment's stops from its scheduled trip.
        if trip is not None:
            db.query(TripStop).filter(
                TripStop.trip_id == trip.id,
                TripStop.shipment_id == shipment.id
            ).delete(synchronize_session=False)

        # Remove shipment status history.
        db.query(ShipmentStatusHistory).filter(
            ShipmentStatusHistory.shipment_id == shipment_id
        ).delete(synchronize_session=False)

        db.delete(shipment)
        db.flush()

        if trip is not None:
            remaining_shipments = db.query(Shipment).filter(
                Shipment.trip_id == trip.id
            ).count()

            if remaining_shipments == 0:
                # Preserve the trip record as cancelled history.
                trip.status = "Cancelled"

                db.query(TripStop).filter(
                    TripStop.trip_id == trip.id
                ).delete(synchronize_session=False)

            else:
                # Keep the remaining stop sequence continuous.
                remaining_stops = db.query(TripStop).filter(
                    TripStop.trip_id == trip.id
                ).order_by(
                    TripStop.sequence_number.asc(),
                    TripStop.id.asc()
                ).all()

                for index, stop in enumerate(remaining_stops, start=1):
                    stop.sequence_number = index

        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to delete shipment"
        )

    return {
        "message": "Shipment deleted successfully",
        "shipment_id": shipment_id
    }




# =====================================================
# PRODUCTION SAFETY - TEMPORARILY DISABLE DEMO PASSWORD RECOVERY
# =====================================================

DISABLED_PASSWORD_RECOVERY_ROUTES = {
    "/auth/forgot-password",
    "/auth/reset-password"
}

app.router.routes = [
    route
    for route in app.router.routes
    if getattr(route, "path", None) not in DISABLED_PASSWORD_RECOVERY_ROUTES
]