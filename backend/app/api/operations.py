from datetime import date, timedelta
from io import BytesIO
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from openpyxl import Workbook
from pydantic import BaseModel, Field
from reportlab.pdfgen import canvas
from sqlalchemy import select, text, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles, SUPERVISORS, DISPATCH
from app.core.database import get_db
from app.core.security import hash_password, verify_password
from app.models import User, Vehicle, Trip, Shipment
from app.models.operations import Attendance, DriverProfile, Event, Fuel, Maintenance
from app.schemas.user import UserRole

router = APIRouter(prefix="/api/operations", tags=["Operations"])
staff = require_roles(*SUPERVISORS)
fleet_admin = require_roles(UserRole.FLEET_MANAGER)


def emit(db, kind, subject, message, driver_id=None, dedupe_key=None):
    db.add(Event(kind=kind, subject=subject, message=message, driver_id=driver_id, dedupe_key=dedupe_key))


def record(db, row):
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Record conflicts with existing data")
    db.refresh(row)
    return row


def lookup(db, model, key):
    row = db.get(model, key)
    if row is None:
        raise HTTPException(404, "Record not found")
    return row


class AccountUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    current_password: str | None = Field(default=None, max_length=128)
    new_password: str | None = Field(default=None, min_length=12, max_length=128)


@router.patch("/account")
def account(data: AccountUpdate, user: User = Depends(fleet_admin), db: Session = Depends(get_db)):
    if data.new_password:
        if not data.current_password or not verify_password(data.current_password, user.hashed_password):
            raise HTTPException(400, "Current password is incorrect")
        user.hashed_password = hash_password(data.new_password)
    user.full_name = data.full_name
    emit(db, "Account", user.email[:80], "Profile updated")
    db.commit()
    return {"full_name": user.full_name}


class UserAccess(BaseModel):
    model_config = {"extra": "forbid"}
    role: UserRole
    is_active: bool = True


@router.get("/users")
def users(_: User = Depends(staff), db: Session = Depends(get_db)):
    return [{"id": u.id, "email": u.email, "name": u.full_name, "role": u.role, "active": u.is_active}
            for u in db.scalars(select(User).order_by(User.email))]


@router.patch("/users/{user_id}")
def user_access(user_id: str, data: UserAccess, actor: User = Depends(staff),
                db: Session = Depends(get_db)):
    if user_id == actor.id:
        raise HTTPException(409, "You cannot change your own access")
    user = lookup(db, User, user_id)
    if actor.role == "admin":
        raise HTTPException(403, "Use the add or remove user controls")
    if not data.is_active:
        check_removal(db, user)
    if data.role != UserRole.DRIVER and db.scalar(select(Vehicle.id).where(Vehicle.assigned_driver_id == user_id).limit(1)):
        raise HTTPException(409, "Remove vehicle assignment before changing the driver role")
    user.role, user.is_active = data.role.value, data.is_active
    emit(db, "User management", user.email[:80], f"{actor.full_name} updated access")
    db.commit()
    return {"role": user.role, "active": user.is_active}


def check_removal(db, user):
    if db.scalar(select(Vehicle.id).where(Vehicle.assigned_driver_id == user.id).limit(1)):
        raise HTTPException(409, "Unassign the driver from their vehicles before removal")


@router.delete("/users/{user_id}", status_code=204)
def remove_user(user_id: str, actor: User = Depends(staff), db: Session = Depends(get_db)):
    if actor.id == user_id:
        raise HTTPException(409, "You cannot remove your own account")
    user = lookup(db, User, user_id)
    if user.is_active:
        check_removal(db, user)
        user.is_active = False
        emit(db, "User management", user.email[:80], f"{actor.full_name} removed access")
        db.commit()
    return Response(status_code=204)


@router.get("/assignable-drivers")
def assignable_drivers(_: User = Depends(require_roles(*DISPATCH)), db: Session = Depends(get_db)):
    return [{"id": u.id, "name": u.full_name} for u in db.scalars(
        select(User).where(User.role == "driver", User.is_active).order_by(User.full_name))]


class License(BaseModel):
    license_number: str = Field(min_length=2, max_length=80)
    license_expires: date | None = None


class AttendanceInput(BaseModel):
    day: date
    status: Literal["Present", "Absent", "On Leave"]


@router.get("/attendance/me")
def own_attendance(user: User = Depends(require_roles(UserRole.DRIVER)), db: Session = Depends(get_db)):
    return db.scalar(select(Attendance).where(Attendance.driver_id == user.id, Attendance.day == date.today()))


@router.post("/attendance/me")
def check_in(user: User = Depends(require_roles(UserRole.DRIVER)), db: Session = Depends(get_db)):
    day = date.today()
    existing = db.scalar(select(Attendance).where(Attendance.driver_id == user.id, Attendance.day == day))
    if existing:
        if existing.status != "Present":
            raise HTTPException(409, "Contact your manager to correct today’s attendance")
        return existing
    emit(db, "Attendance", user.full_name, f"{day}: Present", user.id)
    return record(db, Attendance(driver_id=user.id, day=day, status="Present"))


class Assignment(BaseModel):
    driver_id: str | None = None


@router.get("/drivers")
def drivers(_: User = Depends(staff), db: Session = Depends(get_db)):
    result = []
    completed = dict(db.execute(select(Trip.assigned_driver_id, func.count()).where(
        Trip.status == "Delivered", Trip.assigned_driver_id.is_not(None)).group_by(Trip.assigned_driver_id)).all())
    assignments = {}
    for vehicle in db.scalars(select(Vehicle).where(Vehicle.assigned_driver_id.is_not(None))):
        assignments.setdefault(vehicle.assigned_driver_id, []).append(vehicle.vehicle_id)
    for user, profile in db.execute(select(User, DriverProfile).outerjoin(DriverProfile).where(User.role == "driver")):
        result.append({"id": user.id, "name": user.full_name, "email": user.email,
                       "license": profile.license_number if profile else None,
                       "expires": profile.license_expires if profile else None,
                       "vehicles": assignments.get(user.id, []), "completed_trips": completed.get(user.id, 0)})
    return result


@router.post("/drivers/{driver_id}/license")
def license_details(driver_id: str, data: License, _: User = Depends(fleet_admin), db: Session = Depends(get_db)):
    if lookup(db, User, driver_id).role != "driver":
        raise HTTPException(422, "Select a driver account")
    row = db.get(DriverProfile, driver_id) or DriverProfile(user_id=driver_id)
    row.license_number, row.license_expires = data.license_number, data.license_expires
    emit(db, "Driver profile", driver_id, "License details updated", driver_id)
    return record(db, row)


@router.get("/attendance")
def attendance(_: User = Depends(staff), db: Session = Depends(get_db)):
    return db.scalars(select(Attendance).order_by(Attendance.day.desc()).limit(200)).all()


@router.post("/drivers/{driver_id}/attendance")
def mark_attendance(driver_id: str, data: AttendanceInput, _: User = Depends(fleet_admin), db: Session = Depends(get_db)):
    if lookup(db, User, driver_id).role != "driver":
        raise HTTPException(422, "Select a driver account")
    row = db.scalar(select(Attendance).where(Attendance.driver_id == driver_id, Attendance.day == data.day))
    if row is None:
        row = Attendance(driver_id=driver_id, day=data.day)
    row.status = data.status
    emit(db, "Attendance", driver_id, f"{data.day}: {data.status}", driver_id)
    return record(db, row)


@router.post("/vehicles/{vehicle_id}/driver")
def assign_driver(vehicle_id: str, data: Assignment, _: User = Depends(require_roles(*DISPATCH)), db: Session = Depends(get_db)):
    vehicle = db.get(Vehicle, vehicle_id, with_for_update=True)
    if vehicle is None:
        raise HTTPException(404, 'Vehicle not found')
    if vehicle.status == "In Transit" or db.scalar(select(Trip.id).join(Shipment).where(
            Shipment.vehicle_id == vehicle.id, Trip.status.in_(("In Transit", "Delayed", "Stopped"))).limit(1)):
        raise HTTPException(409, "Driver cannot change during a trip")
    if data.driver_id:
        user = lookup(db, User, data.driver_id)
        profile = db.get(DriverProfile, user.id)
        if user.role != "driver" or not user.is_active or (profile and profile.license_expires and profile.license_expires < date.today()):
            raise HTTPException(422, "Select an active driver with a valid license")
    previous_driver = vehicle.assigned_driver_id
    vehicle.assigned_driver_id = data.driver_id
    for trip in db.scalars(select(Trip).join(Shipment).where(
            Shipment.vehicle_id == vehicle.id, Trip.status == "Scheduled")):
        trip.assigned_driver_id = data.driver_id
    emit(db, "Driver assignment", vehicle.vehicle_id,
         f"Assigned vehicle {vehicle.vehicle_id}" if data.driver_id else f"Released from vehicle {vehicle.vehicle_id}",
         data.driver_id or previous_driver)
    db.commit()
    return {"assigned_driver_id": vehicle.assigned_driver_id}


class ServiceInput(BaseModel):
    vehicle_id: str
    category: Literal["Oil Change", "Tire Replacement", "Engine Service", "Brake Service", "General Inspection"]
    due_on: date
    notes: str = Field(default="", max_length=2000)


class ServiceResult(BaseModel):
    result: Literal["Serviced", "Passed", "Needs repair"]


class FuelInput(BaseModel):
    vehicle_id: str
    recorded_on: date
    liters: float = Field(gt=0, le=100000)
    distance_km: float = Field(gt=0, le=1000000)
    cost: float = Field(ge=0, le=100000000)


@router.get("/maintenance")
def maintenance(_: User = Depends(staff), db: Session = Depends(get_db)):
    return db.scalars(select(Maintenance).order_by(Maintenance.due_on)).all()


@router.post("/maintenance", status_code=201)
def schedule_service(data: ServiceInput, _: User = Depends(fleet_admin), db: Session = Depends(get_db)):
    vehicle = lookup(db, Vehicle, data.vehicle_id)
    emit(db, "Maintenance", vehicle.vehicle_id, f"{data.category} scheduled for {data.due_on}", vehicle.assigned_driver_id)
    return record(db, Maintenance(**data.model_dump()))


@router.post("/maintenance/{service_id}/complete")
def complete_service(service_id: int, data: ServiceResult, _: User = Depends(fleet_admin), db: Session = Depends(get_db)):
    row = db.get(Maintenance, service_id, with_for_update=True)
    if not row:
        raise HTTPException(404, "Service not found")
    if row.completed_on:
        raise HTTPException(409, "Service already closed")
    row.completed_on, row.result = date.today(), data.result
    vehicle = lookup(db, Vehicle, row.vehicle_id)
    emit(db, "Maintenance", vehicle.vehicle_id, f"{row.category} completed: {data.result}", vehicle.assigned_driver_id)
    return record(db, row)


@router.get("/fuel")
def fuel(_: User = Depends(staff), db: Session = Depends(get_db)):
    return db.scalars(select(Fuel).order_by(Fuel.recorded_on.desc())).all()


@router.post("/fuel", status_code=201)
def log_fuel(data: FuelInput, _: User = Depends(fleet_admin), db: Session = Depends(get_db)):
    vehicle = lookup(db, Vehicle, data.vehicle_id)
    emit(db, "Fuel", vehicle.vehicle_id, f"{data.liters:g} L over {data.distance_km:g} km")
    return record(db, Fuel(**data.model_dump()))


@router.get("/events")
def events(subject: str | None = None, before: int | None = None,
           user: User = Depends(staff), db: Session = Depends(get_db)):
    query = select(Event).order_by(Event.id.desc()).limit(100)
    if before is not None:
        query = query.where(Event.id < before)
    if subject:
        query = query.where(Event.subject == subject)
    return db.scalars(query).all()


def report_data(db, report):
    vehicles = {v.id: v for v in db.scalars(select(Vehicle))}
    if report == "fleet":
        total = len(vehicles)
        active = sum(v.status == "In Transit" for v in vehicles.values())
        utilization = round(100 * active / max(total, 1), 1)
        return ("Vehicle", "Type", "Status", "Capacity kg", "Fleet utilization %"), [
            (v.vehicle_id, v.vehicle_type, v.status, v.capacity, utilization)
            for v in vehicles.values()]
    if report == "fuel":
        return ("Vehicle", "Date", "Liters", "Distance km", "L/100 km", "Cost"), [
            (vehicles[f.vehicle_id].vehicle_id, f.recorded_on, f.liters, f.distance_km, round(100*f.liters/f.distance_km, 2), f.cost)
            for f in db.scalars(select(Fuel))]
    if report == "maintenance":
        return ("Vehicle", "Category", "Due", "Completed", "Result"), [
            (vehicles[m.vehicle_id].vehicle_id, m.category, m.due_on, m.completed_on or "", m.result or ("Overdue" if m.due_on < date.today() else "Scheduled"))
            for m in db.scalars(select(Maintenance))]
    if report == "delivery":
        return ("Shipment", "Status", "Kilometers", "Planned arrival", "ETA", "Actual"), [
            (s.shipment_id, s.status, t.distance_km if t else "", t.planned_arrival.isoformat() if t else "",
             t.estimated_arrival.isoformat() if t and t.estimated_arrival else "",
             t.actual_arrival.isoformat() if t and t.actual_arrival else "")
            for s, t in db.execute(select(Shipment, Trip).outerjoin(Trip))]
    present = attendance_counts(db)
    completed = dict(db.execute(select(Trip.assigned_driver_id, func.count()).where(
        Trip.status == "Delivered", Trip.assigned_driver_id.is_not(None)).group_by(Trip.assigned_driver_id)).all())
    return ("Driver", "Email", "Present days", "Assigned vehicles", "Completed trips"), [
        (u.full_name, u.email, present.get(u.id, 0),
         sum(v.assigned_driver_id == u.id for v in vehicles.values()), completed.get(u.id, 0))
        for u in db.scalars(select(User).where(User.role == "driver"))]


def attendance_counts(db):
    return dict(db.execute(select(Attendance.driver_id, func.count()).where(Attendance.status == "Present").group_by(Attendance.driver_id)).all())


@router.get("/analytics")
def analytics(_: User = Depends(staff), db: Session = Depends(get_db)):
    from collections import Counter
    vehicle_status = Counter(db.scalars(select(Vehicle.status)))
    shipment_status = Counter(db.scalars(select(Shipment.status)))
    total = sum(vehicle_status.values())
    liters, distance = 0, 0
    for entry in db.scalars(select(Fuel)):
        liters += entry.liters
        distance += entry.distance_km
    finished = list(db.scalars(select(Trip).where(Trip.actual_arrival.is_not(None))))
    deviations = [abs((t.actual_arrival - t.planned_arrival).total_seconds()) / 60 for t in finished]
    route_performance = db.execute(select(Trip.routing_source, func.count(Trip.id), func.sum(Trip.distance_km))
                                   .group_by(Trip.routing_source)).all()
    next_due = dict(db.execute(select(Maintenance.vehicle_id, func.min(Maintenance.due_on))
        .where(Maintenance.completed_on.is_(None)).group_by(Maintenance.vehicle_id)).all())
    inspections = db.execute(select(Maintenance.vehicle_id, Maintenance.result)
        .where(Maintenance.category == "General Inspection", Maintenance.completed_on.is_not(None))
        .order_by(Maintenance.completed_on, Maintenance.id)).all()
    last_result = dict(inspections)
    health = [{"vehicle": v.vehicle_id, "status": v.status,
               "next_service": next_due.get(v.id), "last_inspection": last_result.get(v.id)}
              for v in db.scalars(select(Vehicle).order_by(Vehicle.vehicle_id))]
    return {"health": health, "routes": [{"source": source, "trips": count, "distance_km": round(km, 1)} for source, count, km in route_performance], "fleet": dict(vehicle_status), "shipments": dict(shipment_status),
            "utilization_pct": round(100 * vehicle_status["In Transit"] / max(total, 1), 1),
            "completed_trips": len(finished), "planned_eta_error_minutes": round(sum(deviations)/len(deviations), 1) if deviations else None,
            "delivered_pct": round(100*shipment_status["Delivered"]/max(sum(shipment_status.values())-shipment_status["Cancelled"], 1), 1),
            "fuel_liters": round(liters, 2), "fuel_l_per_100km": round(100*liters/distance, 2) if distance else None,
            "upcoming_maintenance": sum(1 for _ in db.scalars(select(Maintenance.id).where(
                Maintenance.completed_on.is_(None), Maintenance.due_on <= date.today() + timedelta(days=7)))),
            "database": "online" if db.scalar(text("SELECT 1")) == 1 else "unknown"}


@router.get("/reports/{report}")
def export(report: Literal["fleet", "delivery", "maintenance", "fuel", "drivers"], format: Literal["pdf", "xlsx"],
           _: User = Depends(fleet_admin), db: Session = Depends(get_db)):
    headers, rows = report_data(db, report)
    stream = BytesIO()
    if format == "xlsx":
        book = Workbook()
        sheet = book.active
        sheet.title = report.title()
        for row in [headers, *rows]:
            sheet.append(row)
            for cell in sheet[sheet.max_row]:
                if isinstance(cell.value, str):
                    cell.data_type = "s"
        for column in sheet.columns:
            sheet.column_dimensions[column[0].column_letter].width = min(44, max(16, max(len(str(cell.value or "")) for cell in column) + 3))
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        book.save(stream)
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        pdf = canvas.Canvas(stream)
        pdf.setTitle(f"FleetFlow {report} report")
        y = 0
        for row in rows or [()]:
            if y < 100:
                pdf.setFont("Helvetica-Bold", 18)
                pdf.drawString(42, 790, f"FleetFlow / {report.title()}")
                y = 750
            pdf.setFont("Helvetica", 10)
            for name, value in zip(headers, row):
                pdf.drawString(42, y, f"{name}: {str(value)[:100]}")
                y -= 14
            y -= 12
            if y < 100:
                pdf.showPage()
        pdf.save()
        media = "application/pdf"
    return Response(stream.getvalue(), media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="fleetflow-{report}.{format}"'})
