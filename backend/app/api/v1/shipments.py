"""Shipment Tracking Module: Creation, Assignment, Real-time Status Updates, ETA, History & Alerts."""

from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models import Driver, Shipment, ShipmentEvent, User, Vehicle
from app.schemas.domain import ShipmentAssignRequest, ShipmentCreate, ShipmentStatusUpdate
from app.services.india_geo import get_city_info, validate_india_coordinates
from app.services.notification_service import create_notification
from app.services.route_optimizer import optimize_india_route

router = APIRouter(prefix="/shipments", tags=["Shipment Tracking"])


def _serialize_shipment(s: Shipment, include_events: bool = False) -> dict:
    data = {
        "id": s.id,
        "tracking_number": s.tracking_number,
        "customer_name": s.customer_name,
        "customer_phone": s.customer_phone,
        "customer_email": s.customer_email,
        "cargo_description": s.cargo_description,
        "weight_kg": s.weight_kg,
        "priority": s.priority,
        "pickup_address": s.pickup_address,
        "pickup_city": s.pickup_city,
        "pickup_state": s.pickup_state,
        "pickup_lat": s.pickup_lat,
        "pickup_lng": s.pickup_lng,
        "delivery_address": s.delivery_address,
        "delivery_city": s.delivery_city,
        "delivery_state": s.delivery_state,
        "delivery_lat": s.delivery_lat,
        "delivery_lng": s.delivery_lng,
        "status": s.status,
        "progress_pct": s.progress_pct,
        "route_strategy": s.route_strategy,
        "distance_km": s.distance_km,
        "estimated_cost_inr": s.estimated_cost_inr,
        "eta": s.eta.isoformat() if s.eta else None,
        "delivered_at": s.delivered_at.isoformat() if s.delivered_at else None,
        "vehicle_id": s.vehicle_id,
        "vehicle_code": s.vehicle.vehicle_code if s.vehicle else None,
        "vehicle_reg": s.vehicle.registration_number if s.vehicle else None,
        "driver_id": s.driver_id,
        "driver_name": s.driver.full_name if s.driver else None,
        "delay_reason": s.delay_reason,
        "created_at": s.created_at.isoformat() if s.created_at else None,
    }
    if include_events:
        data["events"] = [
            {
                "id": e.id,
                "status": e.status,
                "location_city": e.location_city,
                "location_state": e.location_state,
                "lat": e.lat,
                "lng": e.lng,
                "notes": e.notes,
                "recorded_at": e.recorded_at.isoformat() if e.recorded_at else None,
            }
            for e in s.events
        ]
    return data


@router.get("")
def list_shipments(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Shipment)
    if status:
        query = query.filter(Shipment.status == status)
    if priority:
        query = query.filter(Shipment.priority == priority)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            (Shipment.tracking_number.ilike(like))
            | (Shipment.customer_name.ilike(like))
            | (Shipment.pickup_city.ilike(like))
            | (Shipment.delivery_city.ilike(like))
            | (Shipment.cargo_description.ilike(like))
        )

    total = query.count()
    items = query.order_by(Shipment.id.desc()).offset((page - 1) * page_size).limit(page_size).all()

    all_shipments = db.query(Shipment).all()
    counts = {st: sum(1 for s in all_shipments if s.status == st) for st in ("Created", "Assigned", "In Transit", "Delayed", "Delivered", "Cancelled")}
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "summary": counts,
        "items": [_serialize_shipment(s, include_events=True) for s in items],
    }


@router.get("/{shipment_id}")
def get_shipment_detail(
    shipment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Shipment not found.")
    return _serialize_shipment(s, include_events=True)


@router.post("", status_code=201)
def create_shipment(
    payload: ShipmentCreate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Dispatcher")),
    db: Session = Depends(get_db),
):
    p_info = get_city_info(payload.pickup_city)
    d_info = get_city_info(payload.delivery_city)

    p_lat = payload.pickup_lat if payload.pickup_lat is not None else (p_info["lat"] if p_info else 13.0827)
    p_lng = payload.pickup_lng if payload.pickup_lng is not None else (p_info["lng"] if p_info else 80.2707)
    d_lat = payload.delivery_lat if payload.delivery_lat is not None else (d_info["lat"] if d_info else 12.9716)
    d_lng = payload.delivery_lng if payload.delivery_lng is not None else (d_info["lng"] if d_info else 77.5946)

    validate_india_coordinates(p_lat, p_lng, "Pickup location")
    validate_india_coordinates(d_lat, d_lng, "Delivery destination")

    opt = optimize_india_route(
        origin_city=payload.pickup_city,
        destination_city=payload.delivery_city,
        origin_lat=p_lat,
        origin_lng=p_lng,
        dest_lat=d_lat,
        dest_lng=d_lng,
        preferred_strategy=payload.route_strategy,
    )
    rec = opt["recommended"]
    count = db.query(Shipment).count() + 1
    tracking = f"FF-IN-{88400 + count}"

    initial_status = "Assigned" if payload.vehicle_id and payload.driver_id else "Created"
    eta = datetime.now(timezone.utc) + timedelta(minutes=rec["duration_min"])
    cost_inr = round(rec["fuel_cost_inr_est"] + rec["distance_km"] * 18.0 + (1500 if payload.priority == "Express" else 0), 0)

    shipment = Shipment(
        tracking_number=tracking,
        customer_name=payload.customer_name.strip(),
        customer_phone=payload.customer_phone,
        customer_email=payload.customer_email,
        cargo_description=payload.cargo_description.strip(),
        weight_kg=payload.weight_kg,
        priority=payload.priority,
        pickup_address=payload.pickup_address or f"{opt['origin']['city']} Logistics Hub",
        pickup_city=opt["origin"]["city"],
        pickup_state=payload.pickup_state or opt["origin"]["state"],
        pickup_lat=p_lat,
        pickup_lng=p_lng,
        delivery_address=payload.delivery_address or f"{opt['destination']['city']} Fulfillment Hub",
        delivery_city=opt["destination"]["city"],
        delivery_state=payload.delivery_state or opt["destination"]["state"],
        delivery_lat=d_lat,
        delivery_lng=d_lng,
        status=initial_status,
        progress_pct=8.0 if initial_status == "Assigned" else 0.0,
        route_strategy=rec["strategy"],
        distance_km=rec["distance_km"],
        estimated_cost_inr=cost_inr,
        eta=eta,
        vehicle_id=payload.vehicle_id,
        driver_id=payload.driver_id,
    )
    db.add(shipment)
    db.flush()

    event = ShipmentEvent(
        shipment_id=shipment.id,
        status=initial_status,
        location_city=shipment.pickup_city,
        location_state=shipment.pickup_state,
        lat=shipment.pickup_lat,
        lng=shipment.pickup_lng,
        notes=f"Shipment booked on {rec['strategy']} corridor ({rec['distance_km']} km).",
    )
    db.add(event)
    db.commit()
    db.refresh(shipment)

    create_notification(
        db,
        category="Delivery Notification",
        title=f"Shipment Created: {shipment.tracking_number}",
        message=f"{shipment.pickup_city} -> {shipment.delivery_city} for {shipment.customer_name}.",
        severity="info",
        channel="Push",
        related_entity_type="shipment",
        related_entity_id=shipment.id,
    )
    return _serialize_shipment(shipment, include_events=True)


@router.post("/{shipment_id}/assign")
def assign_shipment(
    shipment_id: int,
    payload: ShipmentAssignRequest,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Dispatcher")),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    vehicle = db.query(Vehicle).filter(Vehicle.id == payload.vehicle_id).first()
    driver = db.query(Driver).filter(Driver.id == payload.driver_id).first()
    if not shipment or not vehicle or not driver:
        raise HTTPException(status_code=404, detail="Shipment, Vehicle, or Driver not found.")

    shipment.vehicle_id = vehicle.id
    shipment.driver_id = driver.id
    if shipment.status == "Created":
        shipment.status = "Assigned"
        shipment.progress_pct = 10.0

    vehicle.assigned_driver_id = driver.id
    db.add(
        ShipmentEvent(
            shipment_id=shipment.id,
            status=shipment.status,
            location_city=vehicle.current_city,
            location_state=vehicle.current_state,
            lat=vehicle.current_lat,
            lng=vehicle.current_lng,
            notes=f"Assigned vehicle {vehicle.vehicle_code} & driver {driver.full_name}.",
        )
    )
    db.commit()
    db.refresh(shipment)

    create_notification(
        db,
        category="Driver Assignment",
        title=f"Dispatch Assigned: {shipment.tracking_number}",
        message=f"Vehicle {vehicle.vehicle_code} & driver {driver.full_name} assigned ({shipment.pickup_city} -> {shipment.delivery_city}).",
        severity="info",
        channel="Push",
        target_role="Driver",
        related_entity_type="shipment",
        related_entity_id=shipment.id,
    )
    return _serialize_shipment(shipment, include_events=True)


@router.patch("/{shipment_id}/status")
def update_shipment_status(
    shipment_id: int,
    payload: ShipmentStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found.")

    shipment.status = payload.status
    if payload.delay_reason:
        shipment.delay_reason = payload.delay_reason

    city_info = get_city_info(payload.location_city) if payload.location_city else None
    loc_city = city_info["city"] if city_info else (payload.location_city or shipment.pickup_city)
    loc_state = city_info["state"] if city_info else shipment.pickup_state

    if payload.status == "Delivered":
        shipment.progress_pct = 100.0
        shipment.delivered_at = datetime.now(timezone.utc)
        loc_city = shipment.delivery_city
        loc_state = shipment.delivery_state
        if shipment.vehicle:
            shipment.vehicle.current_status = "Available"
            shipment.vehicle.current_city = shipment.delivery_city
            shipment.vehicle.current_state = shipment.delivery_state
            shipment.vehicle.current_lat = shipment.delivery_lat
            shipment.vehicle.current_lng = shipment.delivery_lng
            shipment.vehicle.current_speed_kmph = 0.0
        if shipment.driver:
            shipment.driver.status = "Available"
            shipment.driver.total_trips += 1
            shipment.driver.total_distance_km += shipment.distance_km or 0
    elif payload.status == "In Transit":
        shipment.progress_pct = payload.progress_pct if payload.progress_pct is not None else max(shipment.progress_pct, 35.0)
        if shipment.vehicle:
            shipment.vehicle.current_status = "In Transit"
            shipment.vehicle.current_speed_kmph = 58.0
        if shipment.driver:
            shipment.driver.status = "On Trip"
    elif payload.status == "Delayed":
        if payload.progress_pct is not None:
            shipment.progress_pct = payload.progress_pct
        if shipment.eta:
            shipment.eta = shipment.eta + timedelta(minutes=65)
    elif payload.status == "Cancelled":
        if shipment.vehicle and shipment.vehicle.current_status == "In Transit":
            shipment.vehicle.current_status = "Available"
        if shipment.driver and shipment.driver.status == "On Trip":
            shipment.driver.status = "Available"
    elif payload.progress_pct is not None:
        shipment.progress_pct = payload.progress_pct

    db.add(
        ShipmentEvent(
            shipment_id=shipment.id,
            status=payload.status,
            location_city=loc_city,
            location_state=loc_state,
            lat=city_info["lat"] if city_info else shipment.pickup_lat,
            lng=city_info["lng"] if city_info else shipment.pickup_lng,
            notes=payload.notes or f"Status updated to {payload.status}.",
        )
    )
    db.commit()
    db.refresh(shipment)

    sev = "critical" if payload.status == "Delayed" else ("success" if payload.status == "Delivered" else "info")
    create_notification(
        db,
        category="Shipment Update",
        title=f"{shipment.tracking_number}: {payload.status}",
        message=f"Updated at {loc_city} ({shipment.pickup_city} -> {shipment.delivery_city}). {payload.delay_reason or ''}".strip(),
        severity=sev,
        channel="Push",
        related_entity_type="shipment",
        related_entity_id=shipment.id,
    )
    return _serialize_shipment(shipment, include_events=True)
