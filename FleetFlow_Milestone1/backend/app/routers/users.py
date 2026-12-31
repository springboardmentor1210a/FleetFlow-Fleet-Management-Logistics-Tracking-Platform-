from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.identities import check_identity
from app.dependencies import require_roles
from app.models import DriverAttendance, NotificationPreference, Shipment, ShipmentStatus, User, UserRole, Vehicle
from app.schemas import DriverCreate, DriverUpdate, FleetManagerCreate
from app.security import hash_password

router = APIRouter(prefix="/api/users", tags=["Users"])
DRIVER_MANAGEMENT_ROLES = (UserRole.administrator, UserRole.fleet_manager)
OPERATIONS_ROLES = (*DRIVER_MANAGEMENT_ROLES, UserRole.dispatcher)

def _driver_data(driver: User) -> dict:
    from app.database import SessionLocal
    db = SessionLocal()
    try:
        assigned_vehicle = next((vehicle for vehicle in driver.vehicles if vehicle.assigned_driver_id == driver.id), None)
        shipments = db.query(Shipment).filter(Shipment.assigned_driver_id == driver.id).all()
        delivered = [shipment for shipment in shipments if shipment.status == ShipmentStatus.delivered]
        on_time_deliveries = sum(
            1 for shipment in delivered
            if shipment.delivered_at is not None
            and shipment.estimated_arrival is not None
            and shipment.delivered_at <= shipment.estimated_arrival
        )
        attendance_records = db.query(DriverAttendance).filter(
            DriverAttendance.driver_id == driver.id
        ).order_by(DriverAttendance.attendance_date.desc()).limit(30).all()
        present_records = sum(record.status.value in ("Present", "Late") for record in attendance_records)
    finally:
        db.close()
    return {
        "id": driver.id,
        "username": driver.username,
        "full_name": driver.full_name,
        "email": driver.email,
        "role": driver.role,
        "is_active": driver.is_active,
        "phone_number": driver.phone_number,
        "driver_id": f"DRV-{driver.id:04d}",
        "license_number": driver.license_number,
        "license_category": driver.license_category,
        "license_expiry": driver.license_expiry,
        "assigned_vehicle_id": assigned_vehicle.id if assigned_vehicle else None,
        "assigned_vehicle_name": assigned_vehicle.vehicle_id if assigned_vehicle else None,
        "assigned_vehicle_registration": assigned_vehicle.registration_number if assigned_vehicle else None,
        "performance": {
            "assigned_shipments": len(shipments),
            "delivered_shipments": len(delivered),
            "on_time_deliveries": on_time_deliveries,
            "on_time_rate": round(on_time_deliveries / len(delivered) * 100) if delivered else None,
            "attendance_present_last_30": present_records,
            "attendance_records_last_30": len(attendance_records),
        },
    }

@router.get("/drivers")
def list_drivers(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*OPERATIONS_ROLES)),
):
    drivers = db.query(User).filter(User.role == UserRole.driver, User.is_active.is_(True)).order_by(User.full_name).all()
    return [{"id": d.id, "full_name": d.full_name, "username": d.username} for d in drivers]

@router.get("/drivers/manage")
def list_managed_drivers(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*DRIVER_MANAGEMENT_ROLES)),
):
    drivers = db.query(User).filter(User.role == UserRole.driver).order_by(User.full_name).all()
    return [_driver_data(driver) for driver in drivers]


@router.get("/fleet-managers")
def list_fleet_managers(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.administrator)),
):
    managers = db.query(User).filter(
        User.role == UserRole.fleet_manager
    ).order_by(User.full_name).all()
    return [
        {
            "id": manager.id,
            "username": manager.username,
            "full_name": manager.full_name,
            "email": manager.email,
            "is_active": manager.is_active,
        }
        for manager in managers
    ]


@router.post("/fleet-managers", status_code=status.HTTP_201_CREATED)
def create_fleet_manager(
    payload: FleetManagerCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.administrator)),
):
    username = payload.username.strip()
    full_name = payload.full_name.strip()
    email = str(payload.email).strip().lower()
    if db.query(User).filter(
        (User.username == username) | (User.email.ilike(email))
    ).first():
        raise HTTPException(status_code=409, detail="Username or email already exists")
    check_identity(db, username, email, legacy=True)
    manager = User(
        username=username,
        full_name=full_name,
        email=email,
        phone_number=payload.phone_number.strip(),
        hashed_password=hash_password(payload.password),
        role=UserRole.fleet_manager,
        is_active=True,
    )
    db.add(manager)
    try:
        db.flush()
        db.add(NotificationPreference(user_id=manager.id))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username or email already exists") from exc
    db.refresh(manager)
    return {
        "id": manager.id,
        "username": manager.username,
        "full_name": manager.full_name,
        "email": manager.email,
        "phone_number": manager.phone_number,
        "is_active": manager.is_active,
    }


@router.post("/drivers", status_code=status.HTTP_201_CREATED)
def create_driver(
    payload: DriverCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*DRIVER_MANAGEMENT_ROLES)),
):
    if db.query(User).filter(
        (User.username == payload.username) | (User.email == payload.email)
    ).first():
        raise HTTPException(status_code=409, detail="Username or email already exists")

    check_identity(db, payload.username, str(payload.email), legacy=True)
    driver = User(
        username=payload.username,
        full_name=payload.full_name,
        email=payload.email,
        hashed_password=hash_password(payload.password),
        role=UserRole.driver,
        is_active=True,
        license_number=payload.license_number.strip() if payload.license_number else None,
        license_category=payload.license_category.strip() if payload.license_category else None,
        license_expiry=payload.license_expiry,
        phone_number=payload.phone_number.strip(),
    )
    db.add(driver)
    try:
        db.flush()
        db.add(NotificationPreference(user_id=driver.id))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username or email already exists") from exc
    db.refresh(driver)
    if payload.assigned_vehicle_id is not None:
        vehicle = db.query(Vehicle).filter(Vehicle.id == payload.assigned_vehicle_id).first()
        if not vehicle:
            raise HTTPException(status_code=404, detail="Assigned vehicle not found")
        vehicle.assigned_driver_id = driver.id
        db.commit()
        db.refresh(driver)
    return _driver_data(driver)

@router.patch("/drivers/{driver_id}")
def update_driver(
    driver_id: int,
    payload: DriverUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*DRIVER_MANAGEMENT_ROLES)),
):
    driver = db.query(User).filter(User.id == driver_id, User.role == UserRole.driver).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")

    changes = payload.model_dump(exclude_unset=True)
    for field in ("username", "email"):
        if field in changes and changes[field] is None:
            raise HTTPException(status_code=422, detail=f"{field.replace('_', ' ').capitalize()} cannot be empty")
        value = changes.get(field)
        if value is not None and db.query(User).filter(
            getattr(User, field) == value,
            User.id != driver_id,
        ).first():
            raise HTTPException(status_code=409, detail=f"{field.replace('_', ' ').capitalize()} already exists")
    if "full_name" in changes and changes["full_name"] is None:
        raise HTTPException(status_code=422, detail="Full name cannot be empty")

    if "username" in changes or "email" in changes:
        check_identity(db, changes.get("username", driver.username), str(changes.get("email", driver.email)), legacy=True)
    password = changes.pop("password", None)
    assigned_vehicle_id = changes.pop("assigned_vehicle_id", None)
    assigned_vehicle_was_requested = "assigned_vehicle_id" in payload.model_fields_set
    if password is not None:
        driver.hashed_password = hash_password(password)
    for field, value in changes.items():
        setattr(driver, field, value.strip() if field in ("license_number", "license_category", "phone_number") and value else value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username or email already exists") from exc
    db.refresh(driver)
    if assigned_vehicle_was_requested:
        db.query(Vehicle).filter(Vehicle.assigned_driver_id == driver.id).update(
            {Vehicle.assigned_driver_id: None},
            synchronize_session=False,
        )
        if assigned_vehicle_id:
            vehicle = db.query(Vehicle).filter(Vehicle.id == assigned_vehicle_id).first()
            if not vehicle:
                raise HTTPException(status_code=404, detail="Assigned vehicle not found")
            vehicle.assigned_driver_id = driver.id
        db.commit()
        db.refresh(driver)
    return _driver_data(driver)
