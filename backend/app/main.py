import os
import asyncio
from datetime import date
from decimal import Decimal

from fastapi import Depends, FastAPI, HTTPException, WebSocket, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, or_, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, selectinload
from starlette.websockets import WebSocketDisconnect

from .auth import create_access_token, password_hasher, require_roles, user_from_access_token
from .database import engine, get_db
from .driver_workspace import attendance_action, driver_summaries
from .models import BackgroundJobRun, DeliveryNotification, Driver, FuelRecord, MaintenanceRecord, OperationalAlert, Shipment, ShipmentLocation, ShipmentStatusEvent, Trip, User, Vehicle
from .route_optimizer import optimize_demo_routes
from .realtime import shipment_connections
from .tasks import refresh_delivery_notifications, refresh_maintenance_alerts
from .schemas import (
    AttendanceRead,
    DriverCreate,
    DriverOverview,
    DriverRead,
    FuelRecordCreate,
    FuelRecordRead,
    MaintenanceCreate,
    MaintenanceRead,
    MaintenanceStatusUpdate,
    NotificationRead,
    ProfileUpdate,
    OperationalAlertRead,
    LoginRequest,
    RouteOptimizeRequest,
    ShipmentCreate,
    ShipmentLocationCreate,
    ShipmentLocationRead,
    ShipmentRead,
    ShipmentStatusUpdate,
    ShipmentUpdate,
    ShipmentTrackingRead,
    TripCreate,
    TripRead,
    TokenResponse,
    UserRead,
    VehicleCreate,
    VehicleRead,
)

app = FastAPI(
    title="FleetFlow API",
    description="Fleet management and logistics operations API.",
    version="0.1.0",
)


def _fuel_record_read(record: FuelRecord, registration_no: str, fuel_type: str) -> dict:
    return {
        "fuel_record_id": record.fuel_record_id,
        "vehicle_id": record.vehicle_id,
        "registration_no": registration_no,
        "fuel_type": fuel_type,
        "recorded_on": record.recorded_on,
        "litres": record.litres,
        "total_cost": record.total_cost,
        "odometer_km": record.odometer_km,
        "notes": record.notes,
        "created_at": record.created_at,
    }


@app.get("/api/analytics/overview", tags=["analytics"])
def analytics_overview(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher", "driver")),
):
    """Aggregate operational counts and fuel efficiency from saved records."""
    vehicles = db.scalars(select(Vehicle)).all()
    shipments = db.scalars(select(Shipment)).all()
    trips = db.scalars(select(Trip)).all()
    maintenance = db.scalars(select(MaintenanceRecord)).all()
    job_runs = db.scalars(select(BackgroundJobRun).order_by(BackgroundJobRun.run_id.desc()).limit(10)).all()
    notification_counts = dict(db.execute(
        select(DeliveryNotification.audience, func.count()).group_by(DeliveryNotification.audience)
    ).all())
    fuel_rows = db.execute(
        select(FuelRecord, Vehicle.registration_no, Vehicle.fuel_type)
        .join(Vehicle, Vehicle.vehicle_id == FuelRecord.vehicle_id)
        .order_by(FuelRecord.vehicle_id, FuelRecord.recorded_on, FuelRecord.fuel_record_id)
    ).all()
    litres = sum((Decimal(record.litres) for record, _, _ in fuel_rows), Decimal("0"))
    spend = sum((Decimal(record.total_cost) for record, _, _ in fuel_rows), Decimal("0"))
    previous_odometer: dict[int, Decimal] = {}
    km_by_vehicle: dict[int, Decimal] = {}
    registrations: dict[int, str] = {}
    fuel_types: dict[int, str] = {}
    for record, registration, fuel_type in fuel_rows:
        registrations[record.vehicle_id] = registration
        fuel_types[record.vehicle_id] = fuel_type
        if record.odometer_km is not None:
            current = Decimal(record.odometer_km)
            previous = previous_odometer.get(record.vehicle_id)
            if previous is not None and current > previous:
                km_by_vehicle[record.vehicle_id] = km_by_vehicle.get(record.vehicle_id, Decimal("0")) + current - previous
            previous_odometer[record.vehicle_id] = current
    efficiency = [
        {"registration_no": registrations[vehicle_id], "fuel_type": fuel_types[vehicle_id],
         "distance_km": float(distance), "km_per_litre": round(float(distance / sum(
             (Decimal(record.litres) for record, _, _ in fuel_rows if record.vehicle_id == vehicle_id), Decimal("0")
         )), 2) if sum((Decimal(record.litres) for record, _, _ in fuel_rows if record.vehicle_id == vehicle_id), Decimal("0")) else None}
        for vehicle_id, distance in km_by_vehicle.items()
    ]
    return {
        "generated_at": date.today().isoformat(),
        "fleet": {"total": len(vehicles), **{key: sum(v.current_status == key for v in vehicles) for key in ("available", "assigned", "maintenance", "inactive")}},
        "shipments": {key: sum(s.current_status == key for s in shipments) for key in ("pending", "picked_up", "in_transit", "out_for_delivery", "delivered", "delayed", "cancelled")},
        "trips": {key: sum(t.status == key for t in trips) for key in ("scheduled", "in_progress", "completed", "cancelled")},
        "maintenance": {key: sum(m.status == key for m in maintenance) for key in ("scheduled", "in_progress", "completed", "cancelled")},
        "background_jobs": [
            {"run_id": run.run_id, "job_name": run.job_name, "status": run.status,
             "started_at": run.started_at, "finished_at": run.finished_at, "summary": run.summary}
            for run in job_runs
        ],
        "notification_counts": {"dispatcher": notification_counts.get("dispatcher", 0), "driver": notification_counts.get("driver", 0)},
        "fuel": {"entries": len(fuel_rows), "litres": round(float(litres), 2), "spend": round(float(spend), 2), "average_cost_per_litre": round(float(spend / litres), 2) if litres else 0, "efficiency": efficiency},
    }


@app.get("/api/fuel-records", response_model=list[FuelRecordRead], tags=["analytics"])
def list_fuel_records(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher", "driver")),
):
    rows = db.execute(select(FuelRecord, Vehicle.registration_no, Vehicle.fuel_type).join(Vehicle).order_by(FuelRecord.recorded_on.desc(), FuelRecord.fuel_record_id.desc())).all()
    return [_fuel_record_read(record, registration, fuel_type) for record, registration, fuel_type in rows]


@app.post("/api/fuel-records", response_model=FuelRecordRead, status_code=status.HTTP_201_CREATED, tags=["analytics"])
def create_fuel_record(
    payload: FuelRecordCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher")),
):
    vehicle = db.get(Vehicle, payload.vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    if payload.odometer_km is not None:
        latest = db.scalar(select(FuelRecord.odometer_km).where(FuelRecord.vehicle_id == vehicle.vehicle_id, FuelRecord.odometer_km.is_not(None)).order_by(FuelRecord.recorded_on.desc(), FuelRecord.fuel_record_id.desc()).limit(1))
        if latest is not None and payload.odometer_km < latest:
            raise HTTPException(status_code=409, detail="Odometer reading must not be lower than the latest saved reading.")
    record = FuelRecord(**payload.model_dump(), recorded_by=user.user_id)
    db.add(record)
    try:
        db.commit()
        db.refresh(record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(status_code=503, detail="Could not save the fuel record.") from exc
    return _fuel_record_read(record, vehicle.registration_no, vehicle.fuel_type)


@app.get("/api/analytics/alerts", response_model=list[OperationalAlertRead], tags=["analytics"])
def list_operational_alerts(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher", "driver")),
):
    return db.scalars(select(OperationalAlert).where(OperationalAlert.is_active.is_(True)).order_by(OperationalAlert.updated_at.desc())).all()


@app.post("/api/analytics/alerts/refresh", status_code=status.HTTP_202_ACCEPTED, tags=["analytics"])
def queue_alert_refresh(
    _user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher")),
):
    try:
        task = refresh_maintenance_alerts.delay()
        notification_task = refresh_delivery_notifications.delay()
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Could not queue the alert refresh. Start Redis and the Celery worker first.") from exc
    return {"status": "queued", "task_id": task.id, "notification_task_id": notification_task.id}


@app.post("/api/jobs/{job_name}/queue", status_code=status.HTTP_202_ACCEPTED, tags=["jobs"])
def queue_operational_job(
    job_name: str,
    _user: User = Depends(require_roles("fleet_manager")),
):
    tasks = {
        "maintenance": refresh_maintenance_alerts,
        "delivery": refresh_delivery_notifications,
    }
    if job_name not in tasks:
        raise HTTPException(status_code=404, detail="Unknown operational job.")
    try:
        task = tasks[job_name].delay()
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Could not queue the job. Start Redis and the Celery worker first.") from exc
    return {"status": "queued", "task_id": task.id}

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_origin],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/api/health", tags=["system"])
def health_check():
    """Report that the API process is responding."""
    return {"status": "ok", "service": "fleetflow-api"}


@app.get("/api/health/database", tags=["system"])
def database_health_check():
    """Check that the API can open a connection to PostgreSQL."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=503, detail="Database connection failed"
        ) from exc
    return {"status": "ok", "database": "connected"}


@app.post("/api/routes/optimize", tags=["route planning"])
def optimize_route(
    payload: RouteOptimizeRequest,
    _user: User = Depends(require_roles(
        "administrator", "fleet_manager", "dispatcher", "driver"
    )),
):
    """Compare shortest and traffic-weighted routes on an illustrative demo network."""
    try:
        return optimize_demo_routes(
            payload.origin, payload.destination, payload.traffic_mode, payload.departure_at,
            payload.waypoint,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


@app.post("/api/auth/login", response_model=TokenResponse, tags=["authentication"])
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate an active user and issue a short-lived access token."""
    user = db.query(User).filter(User.email == payload.email).first()
    if user is None or not user.is_active or not password_hasher.verify(
        payload.password, user.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return TokenResponse(access_token=create_access_token(user))


@app.get("/api/auth/me", response_model=UserRead, tags=["authentication"])
def current_user(user: User = Depends(require_roles(
    "administrator", "fleet_manager", "dispatcher", "driver"
))):
    """Return the signed-in user's public profile and role."""
    return user


@app.patch("/api/profile", response_model=UserRead, tags=["profile"])
def update_profile(
    payload: ProfileUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Update the signed-in user's display name."""
    user.full_name = payload.full_name
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _driver_for_user(db: Session, user: User) -> Driver | None:
    """Match a driver account to its profile using the shared email address."""
    return db.scalar(select(Driver).where(func.lower(Driver.email) == user.email.lower()))


def _signed_in_driver(db: Session, user: User) -> Driver:
    driver = _driver_for_user(db, user)
    if driver is None:
        raise HTTPException(status_code=404, detail="No driver profile matches this account email.")
    return driver


@app.post("/api/drivers/me/check-in", response_model=AttendanceRead, tags=["driver workspace"])
def driver_check_in(
    db: Session = Depends(get_db), user: User = Depends(require_roles("driver")),
):
    driver = _signed_in_driver(db, user)
    return attendance_action(db, driver.driver_id, "check_in")


@app.post("/api/drivers/me/check-out", response_model=AttendanceRead, tags=["driver workspace"])
def driver_check_out(
    db: Session = Depends(get_db), user: User = Depends(require_roles("driver")),
):
    driver = _signed_in_driver(db, user)
    return attendance_action(db, driver.driver_id, "check_out")


@app.get("/api/drivers/me/overview", response_model=DriverOverview, tags=["driver workspace"])
def driver_overview(
    db: Session = Depends(get_db), user: User = Depends(require_roles("driver")),
):
    return driver_summaries(db, [_signed_in_driver(db, user)])[0]


@app.get("/api/drivers/attendance", response_model=list[DriverOverview], tags=["driver workspace"])
def fleet_driver_attendance(
    db: Session = Depends(get_db), _user: User = Depends(require_roles("fleet_manager", "administrator")),
):
    drivers = db.scalars(select(Driver).order_by(Driver.full_name, Driver.driver_id)).all()
    return driver_summaries(db, drivers)


@app.get("/api/users", response_model=list[UserRead], tags=["users"])
def list_users(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles("administrator")),
):
    return db.scalars(select(User).order_by(User.full_name, User.user_id)).all()


@app.get("/api/notifications/list", response_model=list[NotificationRead], tags=["notifications"])
def list_notifications(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher", "driver")),
):
    query = select(DeliveryNotification).order_by(
        DeliveryNotification.created_at.desc(), DeliveryNotification.notification_id.desc()
    )
    if user.role == "driver":
        driver = _driver_for_user(db, user)
        if driver is None:
            return []
        query = query.where(DeliveryNotification.audience == "driver", DeliveryNotification.driver_id == driver.driver_id)
    return db.scalars(query).all()


@app.get("/api/vehicles", response_model=list[VehicleRead], tags=["vehicles"])
def list_vehicles(db: Session = Depends(get_db)):
    """Return registered vehicles, newest first."""
    return db.scalars(select(Vehicle).order_by(Vehicle.created_at.desc())).all()


@app.post(
    "/api/vehicles",
    response_model=VehicleRead,
    status_code=status.HTTP_201_CREATED,
    tags=["vehicles"],
)
def create_vehicle(
    payload: VehicleCreate,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles("administrator", "fleet_manager")),
):
    """Register a vehicle in the fleet."""
    vehicle = Vehicle(**payload.model_dump())
    db.add(vehicle)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A vehicle with this registration number already exists.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save the vehicle. Check the database connection.",
        ) from exc
    db.refresh(vehicle)
    return vehicle


@app.get("/api/drivers", response_model=list[DriverRead], tags=["drivers"])
def list_drivers(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(
        "administrator", "fleet_manager", "dispatcher", "driver"
    )),
):
    """List driver profiles for authenticated FleetFlow users."""
    return db.scalars(select(Driver).order_by(Driver.created_at.desc())).all()


@app.post(
    "/api/drivers",
    response_model=DriverRead,
    status_code=status.HTTP_201_CREATED,
    tags=["drivers"],
)
def create_driver(
    payload: DriverCreate,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles("administrator", "fleet_manager")),
):
    """Register a driver profile for future trip assignment."""
    driver = Driver(**payload.model_dump())
    db.add(driver)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A driver with this email, phone number, or license number already exists.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save the driver. Check the database connection.",
        ) from exc
    db.refresh(driver)
    return driver


def _maintenance_read(record: MaintenanceRecord, registration_no: str) -> dict:
    return {
        "maintenance_id": record.maintenance_id,
        "vehicle_id": record.vehicle_id,
        "registration_no": registration_no,
        "service_type": record.service_type,
        "scheduled_date": record.scheduled_date,
        "notes": record.notes,
        "status": record.status,
        "created_at": record.created_at,
    }


@app.get("/api/maintenance", response_model=list[MaintenanceRead], tags=["maintenance"])
def list_maintenance_records(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(
        "administrator", "fleet_manager", "dispatcher", "driver"
    )),
):
    """List vehicle maintenance schedules with registration numbers."""
    rows = db.execute(
        select(MaintenanceRecord, Vehicle.registration_no)
        .join(Vehicle, Vehicle.vehicle_id == MaintenanceRecord.vehicle_id)
        .order_by(MaintenanceRecord.scheduled_date.desc(), MaintenanceRecord.created_at.desc())
    ).all()
    return [_maintenance_read(record, registration_no) for record, registration_no in rows]


@app.post(
    "/api/maintenance",
    response_model=MaintenanceRead,
    status_code=status.HTTP_201_CREATED,
    tags=["maintenance"],
)
def create_maintenance_record(
    payload: MaintenanceCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager")),
):
    """Schedule maintenance for a registered vehicle."""
    vehicle = db.get(Vehicle, payload.vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")
    if vehicle.current_status != "available":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only an available vehicle can be scheduled for maintenance.")
    open_record = select(MaintenanceRecord.maintenance_id).where(
        MaintenanceRecord.vehicle_id == payload.vehicle_id,
        MaintenanceRecord.status.in_({"scheduled", "in_progress"}),
    )
    if db.scalar(open_record):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This vehicle already has an open maintenance schedule.")

    record = MaintenanceRecord(**payload.model_dump(), created_by=user.user_id)
    db.add(record)
    try:
        db.commit()
        db.refresh(record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Could not save the maintenance schedule. Check the database connection.") from exc
    return _maintenance_read(record, vehicle.registration_no)


@app.patch(
    "/api/maintenance/{maintenance_id}/status",
    response_model=MaintenanceRead,
    tags=["maintenance"],
)
def update_maintenance_status(
    maintenance_id: int,
    payload: MaintenanceStatusUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles("administrator", "fleet_manager")),
):
    """Start, complete, or cancel a scheduled maintenance job."""
    record = db.get(MaintenanceRecord, maintenance_id)
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance schedule not found.")
    allowed = {
        "scheduled": {"in_progress", "cancelled"},
        "in_progress": {"completed", "cancelled"},
    }
    if payload.status not in allowed.get(record.status, set()):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That maintenance status change is not allowed.")

    vehicle = db.get(Vehicle, record.vehicle_id)
    if payload.status == "in_progress" and vehicle.current_status == "assigned":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An assigned vehicle cannot enter maintenance.")
    if payload.status == "in_progress":
        vehicle.current_status = "maintenance"
    elif record.status == "in_progress" and payload.status in {"completed", "cancelled"}:
        if vehicle.current_status == "maintenance":
            vehicle.current_status = "available"
    record.status = payload.status
    try:
        db.commit()
        db.refresh(record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Could not update the maintenance schedule.") from exc
    return _maintenance_read(record, vehicle.registration_no)


@app.get("/api/shipments", response_model=list[ShipmentRead], tags=["shipments"])
def list_shipments(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(
        "administrator", "fleet_manager", "dispatcher", "driver"
    )),
):
    """List shipments for delivery-status monitoring."""
    return db.scalars(select(Shipment).order_by(Shipment.created_at.desc())).all()


@app.post(
    "/api/shipments",
    response_model=ShipmentRead,
    status_code=status.HTTP_201_CREATED,
    tags=["shipments"],
)
def create_shipment(
    payload: ShipmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher")),
):
    """Create a shipment and its initial pending event."""
    shipment = Shipment(**payload.model_dump(), created_by=user.user_id)
    db.add(shipment)
    try:
        db.flush()
        db.add(ShipmentStatusEvent(
            shipment_id=shipment.shipment_id,
            status="pending",
            note="Shipment created",
            changed_by=user.user_id,
        ))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A shipment with this tracking number already exists.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save the shipment. Check the database connection.",
        ) from exc
    db.refresh(shipment)
    return shipment


@app.put("/api/shipments/{shipment_id}", response_model=ShipmentRead, tags=["shipments"])
async def edit_shipment(
    shipment_id: int,
    payload: ShipmentUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher")),
):
    """Update editable shipment details without changing its tracking identity or history."""
    shipment = db.get(Shipment, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found.")
    for field, value in payload.model_dump().items():
        setattr(shipment, field, value)
    try:
        db.commit()
        db.refresh(shipment)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save the shipment changes.",
        ) from exc
    await shipment_connections.broadcast(shipment_id, {
        "type": "shipment_updated", "shipment_id": shipment_id,
        "updated_by": user.user_id,
    })
    return shipment


@app.delete("/api/shipments/{shipment_id}", tags=["shipments"])
async def delete_shipment(
    shipment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher")),
):
    """Delete a shipment and its scheduled trip, if present."""
    shipment = db.scalar(
        select(Shipment)
        .where(Shipment.shipment_id == shipment_id)
        .options(selectinload(Shipment.status_events), selectinload(Shipment.location_updates))
    )
    if shipment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found.")
    trip = db.scalar(select(Trip).where(Trip.shipment_id == shipment_id))
    try:
        if trip is not None:
            vehicle = db.get(Vehicle, trip.vehicle_id)
            another_active_trip = db.scalar(
                select(Trip.trip_id)
                .where(
                    Trip.vehicle_id == trip.vehicle_id,
                    Trip.trip_id != trip.trip_id,
                    Trip.status.in_(["scheduled", "in_progress"]),
                )
                .limit(1)
            )
            if vehicle is not None and vehicle.current_status == "assigned" and another_active_trip is None:
                vehicle.current_status = "available"
            db.delete(trip)
        db.delete(shipment)
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not delete the shipment.",
        ) from exc
    await shipment_connections.broadcast(shipment_id, {
        "type": "shipment_deleted", "shipment_id": shipment_id,
        "deleted_by": user.user_id,
    })
    return {"status": "deleted", "shipment_id": shipment_id}


@app.get(
    "/api/shipments/{shipment_id}/tracking",
    response_model=ShipmentTrackingRead,
    tags=["shipments"],
)
def shipment_tracking(
    shipment_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(
        "administrator", "fleet_manager", "dispatcher", "driver"
    )),
):
    """Return the shipment, status history, and recorded map locations."""
    shipment = db.scalar(
        select(Shipment)
        .where(Shipment.shipment_id == shipment_id)
        .options(
            selectinload(Shipment.status_events),
            selectinload(Shipment.location_updates),
        )
    )
    if shipment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found.")
    return ShipmentTrackingRead(
        shipment=shipment,
        status_history=shipment.status_events,
        locations=shipment.location_updates,
    )


@app.websocket("/ws/shipments/{shipment_id}")
async def shipment_websocket(websocket: WebSocket, shipment_id: int, db: Session = Depends(get_db)):
    """Authenticate a WebSocket subscription and stream shipment changes."""
    await websocket.accept()
    try:
        credentials = await asyncio.wait_for(websocket.receive_json(), timeout=10)
    except (asyncio.TimeoutError, WebSocketDisconnect, ValueError):
        await websocket.close(code=4401, reason="Authentication required")
        return

    token = credentials.get("token") if isinstance(credentials, dict) else None
    if not isinstance(token, str) or user_from_access_token(token, db) is None:
        await websocket.close(code=4401, reason="Invalid or expired access token")
        return
    if db.get(Shipment, shipment_id) is None:
        await websocket.close(code=4404, reason="Shipment not found")
        return

    await shipment_connections.connect(shipment_id, websocket)
    await websocket.send_json({"type": "connected", "shipment_id": shipment_id})
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        shipment_connections.disconnect(shipment_id, websocket)


SHIPMENT_TRANSITIONS = {
    "pending": {"picked_up", "cancelled"},
    "picked_up": {"in_transit", "delayed", "cancelled"},
    "in_transit": {"out_for_delivery", "delayed"},
    "out_for_delivery": {"delivered", "delayed"},
    "delayed": {"in_transit", "out_for_delivery"},
    "delivered": set(),
    "cancelled": set(),
}


@app.post(
    "/api/shipments/{shipment_id}/status",
    response_model=ShipmentRead,
    tags=["shipments"],
)
async def update_shipment_status(
    shipment_id: int,
    payload: ShipmentStatusUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher", "driver")),
):
    """Change shipment status only through an allowed delivery transition."""
    shipment = db.get(Shipment, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found.")
    if user.role == "driver":
        driver = _driver_for_user(db, user)
        assignment = driver and db.scalar(select(Trip.trip_id).where(
            Trip.shipment_id == shipment_id, Trip.driver_id == driver.driver_id,
            Trip.status.in_(["scheduled", "in_progress"]),
        ))
        if not assignment or payload.status == "cancelled":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This status update is not available to this driver.")
    if payload.status not in SHIPMENT_TRANSITIONS[shipment.current_status]:
        allowed = ", ".join(sorted(SHIPMENT_TRANSITIONS[shipment.current_status])) or "none (terminal status)"
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot move from {shipment.current_status} to {payload.status}. Allowed next statuses: {allowed}.",
        )
    shipment.current_status = payload.status
    db.add(ShipmentStatusEvent(
        shipment_id=shipment_id,
        status=payload.status,
        note=payload.note,
        changed_by=user.user_id,
    ))
    try:
        db.commit()
        db.refresh(shipment)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not update the shipment status.",
        ) from exc
    await shipment_connections.broadcast(shipment_id, {
        "type": "status_updated",
        "shipment_id": shipment_id,
        "status": shipment.current_status,
        "note": payload.note,
    })
    return shipment


@app.post(
    "/api/shipments/{shipment_id}/status/undo",
    response_model=ShipmentRead,
    tags=["shipments"],
)
async def undo_shipment_status(
    shipment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher")),
):
    """Restore the status before the most recent change and retain an audit event."""
    shipment = db.get(Shipment, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found.")
    recent_events = db.scalars(
        select(ShipmentStatusEvent)
        .where(ShipmentStatusEvent.shipment_id == shipment_id)
        .order_by(ShipmentStatusEvent.event_id.desc())
        .limit(2)
    ).all()
    if len(recent_events) < 2:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="There is no previous status to restore.",
        )
    undone_event, previous_event = recent_events
    if undone_event.status != shipment.current_status:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The shipment status history changed. Refresh and try again.",
        )
    shipment.current_status = previous_event.status
    db.add(ShipmentStatusEvent(
        shipment_id=shipment_id,
        status=previous_event.status,
        note=f"Undo of {undone_event.status.replace('_', ' ')} status; restored {previous_event.status.replace('_', ' ')}.",
        changed_by=user.user_id,
    ))
    try:
        db.commit()
        db.refresh(shipment)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not undo the shipment status.",
        ) from exc
    await shipment_connections.broadcast(shipment_id, {
        "type": "status_undone", "shipment_id": shipment_id,
        "status": shipment.current_status,
    })
    return shipment


@app.post(
    "/api/shipments/{shipment_id}/locations",
    response_model=ShipmentLocationRead,
    status_code=status.HTTP_201_CREATED,
    tags=["shipments"],
)
async def record_shipment_location(
    shipment_id: int,
    payload: ShipmentLocationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(
        "administrator", "fleet_manager", "dispatcher", "driver"
    )),
):
    """Store a user-authorized GPS or demo coordinate for map display."""
    if db.get(Shipment, shipment_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found.")
    location = ShipmentLocation(
        shipment_id=shipment_id,
        recorded_by=user.user_id,
        **payload.model_dump(),
    )
    db.add(location)
    try:
        db.commit()
        db.refresh(location)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save the location update.",
        ) from exc
    await shipment_connections.broadcast(shipment_id, {
        "type": "location_recorded",
        "shipment_id": shipment_id,
        "location_id": location.location_id,
        "source": location.source,
        "recorded_at": location.recorded_at.isoformat(),
    })
    return location


def _trip_read_rows(db: Session, query):
    rows = db.execute(query).all()
    return [
        TripRead(
            trip_id=trip.trip_id,
            shipment_id=trip.shipment_id,
            tracking_number=tracking_number,
            origin=origin,
            destination=destination,
            shipment_status=shipment_status,
            vehicle_id=trip.vehicle_id,
            registration_no=registration_no,
            driver_id=trip.driver_id,
            driver_name=driver_name,
            planned_departure=trip.planned_departure,
            planned_arrival=trip.planned_arrival,
            status=trip.status,
            created_at=trip.created_at,
        )
        for trip, tracking_number, registration_no, driver_name, origin, destination, shipment_status in rows
    ]


def _trip_query():
    return (
        select(Trip, Shipment.tracking_number, Vehicle.registration_no, Driver.full_name,
               Shipment.origin, Shipment.destination, Shipment.current_status)
        .join(Shipment, Shipment.shipment_id == Trip.shipment_id)
        .join(Vehicle, Vehicle.vehicle_id == Trip.vehicle_id)
        .join(Driver, Driver.driver_id == Trip.driver_id)
    )


@app.get("/api/trips", response_model=list[TripRead], tags=["trip scheduling"])
def list_trips(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(
        "administrator", "fleet_manager", "dispatcher", "driver"
    )),
):
    """List scheduled shipment, vehicle, and driver assignments."""
    query = _trip_query().order_by(Trip.planned_departure.asc())
    if user.role == "driver":
        driver = _driver_for_user(db, user)
        if driver is None:
            return []
        query = query.where(Trip.driver_id == driver.driver_id)
    return _trip_read_rows(db, query)


@app.post(
    "/api/trips",
    response_model=TripRead,
    status_code=status.HTTP_201_CREATED,
    tags=["trip scheduling"],
)
def create_trip(
    payload: TripCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("administrator", "fleet_manager", "dispatcher")),
):
    """Schedule a shipment with an available vehicle and licensed active driver."""
    shipment = db.get(Shipment, payload.shipment_id)
    if shipment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found.")
    if shipment.current_status in {"delivered", "cancelled"}:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A delivered or cancelled shipment cannot be scheduled.")
    if db.scalar(select(Trip.trip_id).where(Trip.shipment_id == payload.shipment_id)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This shipment already has a scheduled trip.")

    vehicle = db.get(Vehicle, payload.vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")
    if vehicle.current_status != "available":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Choose a vehicle with Available status.")

    driver = db.get(Driver, payload.driver_id)
    if driver is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found.")
    if driver.current_status != "active" or driver.license_expiry < date.today():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Choose an active driver with a valid license.")

    overlap = select(Trip.trip_id).where(
        Trip.status.in_({"scheduled", "in_progress"}),
        Trip.planned_departure < payload.planned_arrival,
        Trip.planned_arrival > payload.planned_departure,
        or_(Trip.vehicle_id == payload.vehicle_id, Trip.driver_id == payload.driver_id),
    )
    if db.scalar(overlap):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="The selected vehicle or driver is already scheduled during that time.")

    trip = Trip(**payload.model_dump(), created_by=user.user_id)
    db.add(trip)
    try:
        db.commit()
        db.refresh(trip)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This shipment already has a scheduled trip.") from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Could not save the trip schedule. Check the database connection.") from exc

    return _trip_read_rows(
        db,
        _trip_query().where(Trip.trip_id == trip.trip_id),
    )[0]
