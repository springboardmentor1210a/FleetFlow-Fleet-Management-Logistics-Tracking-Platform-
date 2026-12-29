
import asyncio
import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import (
    FastAPI,
    HTTPException,
    Depends,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import (
    OAuth2PasswordBearer,
    OAuth2PasswordRequestForm,
)
from pydantic import BaseModel, Field
from pwdlib import PasswordHash
from sqlalchemy import text
from sqlalchemy.orm import Session

from database import SessionLocal
from models import Vehicle


# --------------------------------------------------
# APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="FleetFlow API",
    description="Intelligent Fleet Management and Logistics Platform",
    version="4.1",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# SECURITY AND ROLES
# --------------------------------------------------

SECRET_KEY = os.getenv(
    "FLEETFLOW_SECRET_KEY",
    "development-only-change-this-secret",
)

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

ROLE_ADMIN = "Administrator"
ROLE_MANAGER = "Fleet Manager"
ROLE_DRIVER = "Driver"
ROLE_DISPATCHER = "Dispatcher"

password_hash = PasswordHash.recommended()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")


# Demo accounts.
# For production, store users in the database.

users = {
    "admin": {
        "username": "admin",
        "password": password_hash.hash("admin123"),
        "role": ROLE_ADMIN,
        "display_name": "System Administrator",
        "email": "",
    },
    "manager": {
        "username": "manager",
        "password": password_hash.hash("manager123"),
        "role": ROLE_MANAGER,
        "display_name": "Fleet Manager",
        "email": "",
    },
    "driver": {
        "username": "driver",
        "password": password_hash.hash("driver123"),
        "role": ROLE_DRIVER,
        "display_name": "Fleet Driver",
        "email": "",
    },
    "dispatcher": {
        "username": "dispatcher",
        "password": password_hash.hash("dispatcher123"),
        "role": ROLE_DISPATCHER,
        "display_name": "Dispatcher",
        "email": "",
    },
}


# --------------------------------------------------
# DATABASE
# --------------------------------------------------

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# --------------------------------------------------
# JWT AUTHENTICATION
# --------------------------------------------------

def create_token(username, role):
    payload = {
        "sub": username,
        "role": role,
        "exp": datetime.now(timezone.utc)
        + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    }

    return jwt.encode(
        payload,
        SECRET_KEY,
        algorithm=ALGORITHM,
    )


def get_current_user(
    token: str = Depends(oauth2_scheme),
):
    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )

        username = payload.get("sub")

        user = users.get(username)

        if not user:
            raise HTTPException(
                status_code=401,
                detail="User not found",
            )

        if payload.get("role") != user["role"]:
            raise HTTPException(
                status_code=401,
                detail="Invalid user role",
            )

        return {
            "sub": username,
            "role": user["role"],
        }

    except jwt.PyJWTError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token",
        )


# --------------------------------------------------
# ROLE-BASED ACCESS CONTROL
# --------------------------------------------------

def require_roles(*allowed_roles):
    def role_checker(
        user: dict = Depends(get_current_user),
    ):
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="Access denied for this role",
            )

        return user

    return role_checker


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class ProfileUpdate(BaseModel):
    display_name: str | None = Field(
        default=None,
        min_length=2,
        max_length=80,
    )
    email: str | None = Field(
        default=None,
        max_length=120,
    )


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


# --------------------------------------------------
# HOME AND HEALTH CHECKS
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "FleetFlow Backend is running successfully!"
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "FleetFlow API",
    }


@app.get("/health/database")
def database_health(
    db: Session = Depends(get_db),
):
    try:
        db.execute(text("SELECT 1"))
        return {
            "status": "ok",
            "database": "connected",
        }
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=503,
            detail="Database connection failed",
        )


# --------------------------------------------------
# LOGIN
# --------------------------------------------------

@app.post("/login")
def login(
    form: OAuth2PasswordRequestForm = Depends(),
):
    user = users.get(form.username)

    if (
        not user
        or not password_hash.verify(
            form.password,
            user["password"],
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password",
        )

    token = create_token(
        user["username"],
        user["role"],
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "role": user["role"],
    }


# --------------------------------------------------
# AVAILABLE ROLES
# --------------------------------------------------

@app.get("/roles")
def available_roles():
    return {
        "roles": [
            ROLE_ADMIN,
            ROLE_MANAGER,
            ROLE_DRIVER,
            ROLE_DISPATCHER,
        ]
    }


# --------------------------------------------------
# PROFILE MANAGEMENT
# --------------------------------------------------

@app.get("/profile")
def get_profile(
    user: dict = Depends(get_current_user),
):
    account = users[user["sub"]]

    return {
        "username": account["username"],
        "display_name": account["display_name"],
        "email": account["email"],
        "role": account["role"],
    }


@app.patch("/profile")
def update_profile(
    data: ProfileUpdate,
    user: dict = Depends(get_current_user),
):
    account = users[user["sub"]]

    if data.display_name is not None:
        account["display_name"] = data.display_name.strip()

    if data.email is not None:
        account["email"] = data.email.strip()

    return {
        "message": "Profile updated successfully",
        "profile": {
            "username": account["username"],
            "display_name": account["display_name"],
            "email": account["email"],
            "role": account["role"],
        },
    }


# --------------------------------------------------
# PASSWORD MANAGEMENT
# --------------------------------------------------

@app.post("/account/password")
def change_password(
    data: PasswordChange,
    user: dict = Depends(get_current_user),
):
    account = users[user["sub"]]

    if not password_hash.verify(
        data.current_password,
        account["password"],
    ):
        raise HTTPException(
            status_code=400,
            detail="Current password is incorrect",
        )

    account["password"] = password_hash.hash(
        data.new_password
    )

    return {
        "message": "Password changed successfully"
    }


# --------------------------------------------------
# ADMIN ACCESS
# --------------------------------------------------

@app.get("/admin-only")
def admin_only(
    user: dict = Depends(
        require_roles(ROLE_ADMIN)
    ),
):
    return {
        "message": "Welcome Administrator!",
        "role": user["role"],
    }


# --------------------------------------------------
# ADMIN DASHBOARD
# --------------------------------------------------

@app.get("/admin/dashboard")
def admin_dashboard(
    user: dict = Depends(
        require_roles(ROLE_ADMIN)
    ),
    db: Session = Depends(get_db),
):
    try:
        vehicles = db.query(Vehicle).all()

        status_counts = {}

        vehicle_list = []

        for vehicle in vehicles:
            status = vehicle.status or "Unknown"

            status_counts[status] = (
                status_counts.get(status, 0) + 1
            )

            vehicle_list.append({
                "id": vehicle.id,
                "vehicle_number": vehicle.vehicle_number,
                "vehicle_type": vehicle.vehicle_type,
                "model": vehicle.model,
                "status": vehicle.status,
            })

        db_status = "connected"

    except Exception:
        db.rollback()
        vehicles = []
        vehicle_list = []
        status_counts = {}
        db_status = "disconnected"

    return {
        "administrator": user["sub"],
        "fleet_monitoring": {
            "total_vehicles": len(vehicle_list),
            "vehicle_status": status_counts,
            "vehicles": vehicle_list,
        },
        "driver_performance_reports": {
            "status": "pending_integration",
            "message": "Driver performance database integration required",
        },
        "operational_analytics": {
            "total_vehicles": len(vehicle_list),
        },
        "shipment_monitoring": {
            "status": "pending_integration",
            "message": "Shipment database integration required",
        },
        "maintenance_analytics": {
            "status": "pending_integration",
            "message": "Maintenance database integration required",
        },
        "system_monitoring": {
            "api": "running",
            "database": db_status,
        },
    }


# --------------------------------------------------
# FLEET MANAGER ACCESS
# --------------------------------------------------

@app.get("/manager-only")
def manager_only(
    user: dict = Depends(
        require_roles(ROLE_MANAGER)
    ),
):
    return {
        "message": "Welcome Fleet Manager!",
        "role": user["role"],
    }


# --------------------------------------------------
# DRIVER ACCESS
# --------------------------------------------------

@app.get("/driver-only")
def driver_only(
    user: dict = Depends(
        require_roles(ROLE_DRIVER)
    ),
):
    return {
        "message": "Welcome Driver!",
        "role": user["role"],
    }


# --------------------------------------------------
# DISPATCHER ACCESS
# --------------------------------------------------

@app.get("/dispatcher-only")
def dispatcher_only(
    user: dict = Depends(
        require_roles(ROLE_DISPATCHER)
    ),
):
    return {
        "message": "Welcome Dispatcher!",
        "role": user["role"],
    }


# --------------------------------------------------
# ADD VEHICLE
# --------------------------------------------------

@app.post("/vehicles")
def add_vehicle(
    vehicle_number: str,
    vehicle_type: str,
    model: str,
    status: str = "Available",
    user: dict = Depends(
        require_roles(ROLE_ADMIN, ROLE_MANAGER)
    ),
    db: Session = Depends(get_db),
):
    existing = db.query(Vehicle).filter(
        Vehicle.vehicle_number == vehicle_number
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Vehicle number already exists",
        )

    vehicle = Vehicle(
        vehicle_number=vehicle_number,
        vehicle_type=vehicle_type,
        model=model,
        status=status,
    )

    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)

    return {
        "message": "Vehicle added successfully",
        "vehicle": {
            "id": vehicle.id,
            "vehicle_number": vehicle.vehicle_number,
            "vehicle_type": vehicle.vehicle_type,
            "model": vehicle.model,
            "status": vehicle.status,
        },
    }


# --------------------------------------------------
# GET VEHICLES
# --------------------------------------------------

@app.get("/vehicles")
def get_vehicles(
    user: dict = Depends(
        require_roles(
            ROLE_ADMIN,
            ROLE_MANAGER,
            ROLE_DRIVER,
            ROLE_DISPATCHER,
        )
    ),
    db: Session = Depends(get_db),
):
    vehicles = db.query(Vehicle).all()

    return [
        {
            "id": vehicle.id,
            "vehicle_number": vehicle.vehicle_number,
            "vehicle_type": vehicle.vehicle_type,
            "model": vehicle.model,
            "status": vehicle.status,
        }
        for vehicle in vehicles
    ]


# --------------------------------------------------
# REAL-TIME VEHICLE TRACKING
# --------------------------------------------------

@app.websocket("/ws/tracking")
async def live_tracking(
    websocket: WebSocket,
):
    await websocket.accept()

    latitude = 17.3850
    longitude = 78.4867

    try:
        while True:
            latitude += 0.001
            longitude += 0.001

            await websocket.send_json({
                "vehicle_id": "VH-101",
                "latitude": round(latitude, 6),
                "longitude": round(longitude, 6),
                "status": "Moving",
            })

            await asyncio.sleep(2)

    except WebSocketDisconnect:
        print("Tracking client disconnected")
