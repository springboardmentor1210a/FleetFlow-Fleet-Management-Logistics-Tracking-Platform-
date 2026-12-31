"""Attendance and reporting for driver workspaces."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import Driver, DriverAttendance, Shipment, ShipmentStatusEvent, Trip, Vehicle

# FleetFlow's existing scheduled jobs use India time.
FLEET_TIMEZONE = timezone(timedelta(hours=5, minutes=30))


def as_utc(value: datetime) -> datetime:
    """Normalize timestamps, including naive values returned by SQLite tests."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def attendance_action(db: Session, driver_id: int, action: str, now: datetime | None = None):
    now = as_utc(now or datetime.now(timezone.utc))
    today = now.astimezone(FLEET_TIMEZONE).date()
    records = db.scalars(select(DriverAttendance).where(
        DriverAttendance.driver_id == driver_id,
    ).order_by(DriverAttendance.attendance_date.desc()).with_for_update()).all()
    open_record = next((record for record in records if record.status == "checked_in"), None)
    today_record = next((record for record in records if record.attendance_date == today), None)
    if action == "check_in":
        if open_record or today_record:
            raise HTTPException(status_code=409, detail="An attendance session already exists. Check out of any open session first.")
        record = DriverAttendance(driver_id=driver_id, attendance_date=today,
                                  check_in_at=now, status="checked_in")
        db.add(record)
    elif action == "check_out":
        if not open_record:
            raise HTTPException(status_code=409, detail="There is no open attendance session to check out of.")
        record = open_record
        record.check_out_at = now
        record.status = "checked_out"
    else:
        raise ValueError("Unknown attendance action")
    try:
        db.commit()
        db.refresh(record)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Attendance was already recorded for this date.") from exc
    return record


def driver_summaries(db: Session, drivers: list[Driver], now: datetime | None = None) -> list[dict]:
    """Build recent attendance, trip metrics and activity for the supplied drivers."""
    if not drivers:
        return []
    now = as_utc(now or datetime.now(timezone.utc))
    today = now.astimezone(FLEET_TIMEZONE).date()
    ids = [driver.driver_id for driver in drivers]
    attendance = db.scalars(select(DriverAttendance).where(DriverAttendance.driver_id.in_(ids))
                            .order_by(DriverAttendance.attendance_date.desc())).all()
    trip_rows = db.execute(select(Trip, Shipment, Vehicle).join(
        Shipment, Shipment.shipment_id == Trip.shipment_id
    ).join(Vehicle, Vehicle.vehicle_id == Trip.vehicle_id).where(Trip.driver_id.in_(ids))).all()
    shipment_ids = [trip.shipment_id for trip, _, _ in trip_rows]
    events = db.scalars(select(ShipmentStatusEvent).where(
        ShipmentStatusEvent.shipment_id.in_(shipment_ids)
    ).order_by(ShipmentStatusEvent.created_at.desc(), ShipmentStatusEvent.event_id.desc())).all() if shipment_ids else []
    events_by_shipment = {}
    for event in events:
        events_by_shipment.setdefault(event.shipment_id, []).append(event)

    summaries = []
    for driver in drivers:
        records = [record for record in attendance if record.driver_id == driver.driver_id]
        rows = [(trip, shipment, vehicle) for trip, shipment, vehicle in trip_rows if trip.driver_id == driver.driver_id]
        completed = active = measured = on_time = 0
        activity = []
        for record in records:
            activity.append({"kind": "check_in", "description": "Checked in", "at": record.check_in_at})
            if record.check_out_at:
                activity.append({"kind": "check_out", "description": "Checked out", "at": record.check_out_at})
        eligible = []
        for trip, shipment, vehicle in rows:
            is_completed = trip.status == "completed" or shipment.current_status == "delivered"
            is_cancelled = trip.status == "cancelled" or shipment.current_status == "cancelled"
            completed += int(is_completed and not is_cancelled)
            active += int(not is_completed and not is_cancelled)
            if not is_completed and not is_cancelled:
                eligible.append((trip, vehicle))
            history = events_by_shipment.get(trip.shipment_id, [])
            delivered = next((event for event in history if event.status == "delivered"), None)
            if is_completed and not is_cancelled and delivered:
                measured += 1
                on_time += int(as_utc(delivered.created_at) <= as_utc(trip.planned_arrival))
            activity.append({"kind": "assignment", "description": f"Trip {trip.trip_id} assigned · {shipment.tracking_number}", "at": trip.created_at})
            for event in history:
                activity.append({"kind": "shipment", "description": f"{shipment.tracking_number} · {event.status.replace('_', ' ')}", "at": event.created_at})
        eligible.sort(key=lambda item: (item[0].status != "in_progress", as_utc(item[0].planned_departure)))
        activity.sort(key=lambda item: as_utc(item["at"]), reverse=True)
        summaries.append({
            "driver": driver,
            "assigned_vehicle": ({"vehicle_id": eligible[0][1].vehicle_id,
                                  "registration_no": eligible[0][1].registration_no,
                                  "vehicle_type": eligible[0][1].vehicle_type} if eligible else None),
            "today": next((record for record in records if record.attendance_date == today), None),
            "open_attendance": next((record for record in records if record.status == "checked_in"), None),
            "attendance_records": records[:30],
            "performance": {"total_trips": len(rows), "completed_trips": completed,
                            "active_trips": active, "measured_completions": measured,
                            "on_time_percentage": round(100 * on_time / measured, 1) if measured else None},
            "activity_logs": activity[:50],
        })
    return summaries
