import json
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models import (
    Shipment,
    ShipmentEvent,
    ShipmentLocation,
    ShipmentStatus,
    User,
    UserRole,
    Vehicle,
    VehicleStatus,
)
from app.notification_delivery import create_notifications, operations_recipient_ids
from app.realtime import tracking_connections
from app.schemas import (
    ShipmentCreate,
    ShipmentInsights,
    ShipmentLocationCreate,
    ShipmentOut,
    ShipmentStatusUpdate,
    ShipmentUpdate,
)

router = APIRouter(prefix="/api/shipments", tags=["Shipments"])
OPERATIONS_ROLES = (UserRole.administrator, UserRole.fleet_manager, UserRole.dispatcher)
ACTIVE_STATUSES = (
    ShipmentStatus.assigned,
    ShipmentStatus.in_transit,
    ShipmentStatus.delayed,
)
STATUS_TRANSITIONS = {
    ShipmentStatus.created: {ShipmentStatus.assigned, ShipmentStatus.cancelled},
    ShipmentStatus.assigned: {ShipmentStatus.in_transit, ShipmentStatus.cancelled},
    ShipmentStatus.in_transit: {ShipmentStatus.delivered, ShipmentStatus.delayed},
    ShipmentStatus.delayed: {ShipmentStatus.in_transit, ShipmentStatus.delivered, ShipmentStatus.cancelled},
    ShipmentStatus.delivered: set(),
    ShipmentStatus.cancelled: set(),
}
GOOGLE_ROUTES_FIELD_MASK = (
    "routes.duration,routes.distanceMeters,routes.optimizedIntermediateWaypointIndex,"
    "routes.polyline.encodedPolyline,routes.travelAdvisory.fuelConsumptionMicroliters"
)
RoutePreference = Literal["Shortest", "Fastest", "Traffic Avoidance", "Fuel Efficient"]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _route_eta(shipment: Shipment, duration_seconds: int, now: datetime) -> datetime:
    departure = shipment.scheduled_departure_at
    eta_base = _as_utc(departure) if departure and _as_utc(departure) > now else now
    return eta_base + timedelta(seconds=duration_seconds)


def _serialize(shipment: Shipment) -> dict:
    return {
        "id": shipment.id,
        "tracking_number": shipment.tracking_number,
        "package_description": shipment.package_description,
        "weight_kg": shipment.weight_kg,
        "origin_name": shipment.origin_name,
        "origin_latitude": shipment.origin_latitude,
        "origin_longitude": shipment.origin_longitude,
        "destination_name": shipment.destination_name,
        "destination_latitude": shipment.destination_latitude,
        "destination_longitude": shipment.destination_longitude,
        "stops": shipment.stops or [],
        "status": shipment.status,
        "assigned_driver_id": shipment.assigned_driver_id,
        "assigned_driver_name": shipment.assigned_driver.full_name if shipment.assigned_driver else None,
        "assigned_vehicle_id": shipment.assigned_vehicle_id,
        "assigned_vehicle_name": shipment.assigned_vehicle.vehicle_id if shipment.assigned_vehicle else None,
        "scheduled_departure_at": shipment.scheduled_departure_at,
        "estimated_arrival": shipment.estimated_arrival,
        "delivered_at": shipment.delivered_at,
        "current_latitude": shipment.current_latitude,
        "current_longitude": shipment.current_longitude,
        "location_updated_at": shipment.location_updated_at,
        "route_distance_meters": shipment.route_distance_meters,
        "route_duration_seconds": shipment.route_duration_seconds,
        "route_polyline": shipment.route_polyline,
        "optimized_stop_order": shipment.optimized_stop_order,
        "route_preference": shipment.route_preference,
        "route_updated_at": shipment.route_updated_at,
        "created_at": shipment.created_at,
        "updated_at": shipment.updated_at,
    }


def _shipment_or_404(db: Session, shipment_id: int) -> Shipment:
    shipment = (
        db.query(Shipment)
        .options(joinedload(Shipment.assigned_driver), joinedload(Shipment.assigned_vehicle))
        .filter(Shipment.id == shipment_id)
        .first()
    )
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return shipment


def _require_shipment_access(shipment: Shipment, user: User) -> None:
    if user.role == UserRole.driver and shipment.assigned_driver_id != user.id:
        raise HTTPException(status_code=403, detail="You can only access shipments assigned to you")


def _validate_assignments(db: Session, driver_id: int | None, vehicle_id: int | None) -> None:
    if driver_id is not None:
        driver = db.query(User).filter(
            User.id == driver_id,
            User.role == UserRole.driver,
            User.is_active.is_(True),
        ).first()
        if not driver:
            raise HTTPException(status_code=400, detail="Assigned user must be an active driver")
    if vehicle_id is not None:
        vehicle = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
        if not vehicle:
            raise HTTPException(status_code=400, detail="Assigned vehicle was not found")
        if vehicle.status == VehicleStatus.maintenance:
            raise HTTPException(status_code=400, detail="A vehicle in maintenance cannot be assigned")


def _google_routes(shipment: Shipment, route_preference: RoutePreference) -> tuple[dict, list[int], str]:
    if not settings.google_maps_api_key:
        raise HTTPException(
            status_code=503,
            detail="Route optimization is not configured. Set GOOGLE_MAPS_API_KEY on the backend.",
        )

    def waypoint(latitude: float, longitude: float) -> dict:
        return {"location": {"latLng": {"latitude": latitude, "longitude": longitude}}}

    stops = shipment.stops or []
    body = {
        "origin": waypoint(shipment.origin_latitude, shipment.origin_longitude),
        "destination": waypoint(shipment.destination_latitude, shipment.destination_longitude),
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE_OPTIMAL",
        "computeAlternativeRoutes": route_preference in ("Shortest", "Fastest", "Fuel Efficient"),
    }
    if route_preference == "Traffic Avoidance":
        body["routingPreference"] = "TRAFFIC_AWARE"
        body["routeModifiers"] = {
            "avoidTolls": True,
            "avoidHighways": True,
        }
    if route_preference == "Fuel Efficient":
        body["extraComputations"] = ["FUEL_CONSUMPTION"]
    if shipment.scheduled_departure_at and _as_utc(shipment.scheduled_departure_at) > _now():
        body["departureTime"] = _as_utc(shipment.scheduled_departure_at).isoformat().replace("+00:00", "Z")
    if stops:
        body["intermediates"] = [
            waypoint(stop["latitude"], stop["longitude"])
            for stop in stops
        ]
    if len(stops) > 1:
        body["optimizeWaypointOrder"] = True

    request = Request(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-Goog-Api-Key": settings.google_maps_api_key,
            "X-Goog-FieldMask": GOOGLE_ROUTES_FIELD_MASK,
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=20) as response:
            result = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Google Routes returned HTTP {exc.code}") from exc
    except URLError as exc:
        raise HTTPException(status_code=502, detail="Google Routes could not be reached") from exc
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=502, detail="Google Routes returned an invalid response") from exc

    routes = result.get("routes") or []
    if not routes:
        raise HTTPException(status_code=502, detail="Google Routes did not return a route")
    if route_preference == "Shortest":
        route = min(routes, key=lambda candidate: candidate.get("distanceMeters", float("inf")))
    elif route_preference == "Fastest":
        def route_duration(candidate: dict) -> float:
            match = re.fullmatch(r"([0-9]+(?:\.[0-9]+)?)s", candidate.get("duration", ""))
            return float(match.group(1)) if match else float("inf")
        route = min(routes, key=route_duration)
    elif route_preference == "Fuel Efficient":
        def route_fuel(candidate: dict) -> float:
            fuel = (candidate.get("travelAdvisory") or {}).get("fuelConsumptionMicroliters")
            return float(fuel) if fuel is not None else float("inf")
        route = min(routes, key=route_fuel)
    else:
        route = routes[0]
    duration_match = re.fullmatch(r"([0-9]+(?:\.[0-9]+)?)s", route.get("duration", ""))
    if not duration_match:
        raise HTTPException(status_code=502, detail="Google Routes did not return a valid travel duration")
    duration_seconds = round(float(duration_match.group(1)))
    stop_order = route.get("optimizedIntermediateWaypointIndex", list(range(len(stops))))
    if sorted(stop_order) != list(range(len(stops))):
        raise HTTPException(status_code=502, detail="Google Routes returned an invalid stop order")

    return {
        "route_distance_meters": route.get("distanceMeters"),
        "route_duration_seconds": duration_seconds,
        "route_polyline": (route.get("polyline") or {}).get("encodedPolyline"),
    }, stop_order, route_preference


@router.get("/insights", response_model=ShipmentInsights)
def delivery_insights(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Shipment)
    if user.role == UserRole.driver:
        query = query.filter(Shipment.assigned_driver_id == user.id)
    shipments = query.all()
    now = _now()
    active = [shipment for shipment in shipments if shipment.status in ACTIVE_STATUSES]
    delivered = [shipment for shipment in shipments if shipment.status == ShipmentStatus.delivered]
    late = [
        shipment for shipment in active
        if shipment.status == ShipmentStatus.delayed
        or (shipment.estimated_arrival is not None and _as_utc(shipment.estimated_arrival) < now)
    ]
    due_next_hour = [
        shipment for shipment in active
        if shipment.estimated_arrival is not None
        and now <= _as_utc(shipment.estimated_arrival) <= now + timedelta(hours=1)
    ]
    delivered_today = [
        shipment for shipment in delivered
        if shipment.delivered_at is not None
        and _as_utc(shipment.delivered_at).date() == now.date()
    ]
    shipments_with_eta = [shipment for shipment in delivered if shipment.estimated_arrival is not None and shipment.delivered_at is not None]
    on_time_rate = None
    if shipments_with_eta:
        on_time_rate = round(
            sum(_as_utc(shipment.delivered_at) <= _as_utc(shipment.estimated_arrival) for shipment in shipments_with_eta)
            / len(shipments_with_eta)
            * 100
        )
    return {
        "total_shipments": len(shipments),
        "active_deliveries": len(active),
        "delivered_today": len(delivered_today),
        "delayed_deliveries": len(late),
        "due_next_hour": len(due_next_hour),
        "on_time_rate": on_time_rate,
        "locations_reporting": sum(
            shipment.location_updated_at is not None
            and _as_utc(shipment.location_updated_at) >= now - timedelta(minutes=15)
            for shipment in active
        ),
    }


@router.get("", response_model=list[ShipmentOut])
def list_shipments(
    status_filter: ShipmentStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Shipment).options(
        joinedload(Shipment.assigned_driver),
        joinedload(Shipment.assigned_vehicle),
    )
    if user.role == UserRole.driver:
        query = query.filter(Shipment.assigned_driver_id == user.id)
    if status_filter is not None:
        query = query.filter(Shipment.status == status_filter)
    shipments = query.order_by(Shipment.created_at.desc()).all()
    return [_serialize(shipment) for shipment in shipments]


@router.post("", response_model=ShipmentOut, status_code=status.HTTP_201_CREATED)
async def create_shipment(
    payload: ShipmentCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*OPERATIONS_ROLES)),
):
    tracking_number = payload.tracking_number or f"FF-{uuid.uuid4().hex[:10].upper()}"
    if db.query(Shipment).filter(Shipment.tracking_number == tracking_number).first():
        raise HTTPException(status_code=409, detail="Tracking number already exists")
    _validate_assignments(db, payload.assigned_driver_id, payload.assigned_vehicle_id)
    shipment = Shipment(
        **payload.model_dump(exclude={"tracking_number", "stops"}),
        tracking_number=tracking_number,
        stops=[stop.model_dump() for stop in payload.stops],
        status=ShipmentStatus.assigned if payload.assigned_driver_id or payload.assigned_vehicle_id else ShipmentStatus.created,
    )
    db.add(shipment)
    db.flush()
    db.add(ShipmentEvent(
        shipment_id=shipment.id,
        actor_user_id=user.id,
        previous_status=None,
        new_status=shipment.status.value,
        note="Shipment created",
    ))
    db.commit()
    result = _serialize(_shipment_or_404(db, shipment.id))
    recipients = operations_recipient_ids(db)
    if result["assigned_driver_id"]:
        recipients.add(result["assigned_driver_id"])
    if result["assigned_driver_id"] or result["assigned_vehicle_id"]:
        create_notifications(
            db, recipients, "driver_assignment", "Driver assignment",
            f"Shipment {result['tracking_number']} is assigned to {result['assigned_driver_name'] or 'a driver'}"
            f"{' with vehicle ' + result['assigned_vehicle_name'] if result['assigned_vehicle_name'] else ''}.",
            "/shipments", background_tasks=background_tasks,
        )
    if result["status"] == ShipmentStatus.assigned:
        create_notifications(
            db, recipients, "shipment_status", "Shipment status updated",
            f"Shipment {result['tracking_number']} status is now Assigned.",
            "/shipments", background_tasks=background_tasks,
        )
    await tracking_connections.publish("created", result)
    return result


@router.get("/{shipment_id}", response_model=ShipmentOut)
def get_shipment(
    shipment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    shipment = _shipment_or_404(db, shipment_id)
    _require_shipment_access(shipment, user)
    return _serialize(shipment)


@router.patch("/{shipment_id}", response_model=ShipmentOut)
async def update_shipment(
    shipment_id: int,
    payload: ShipmentUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*OPERATIONS_ROLES)),
):
    shipment = _shipment_or_404(db, shipment_id)
    previous_driver_id = shipment.assigned_driver_id
    previous_vehicle_id = shipment.assigned_vehicle_id
    changes = payload.model_dump(exclude_unset=True)
    driver_id = changes.get("assigned_driver_id", shipment.assigned_driver_id)
    vehicle_id = changes.get("assigned_vehicle_id", shipment.assigned_vehicle_id)
    _validate_assignments(db, driver_id, vehicle_id)
    for key, value in changes.items():
        setattr(shipment, key, value)
    previous_status = shipment.status
    if shipment.status == ShipmentStatus.created and (driver_id is not None or vehicle_id is not None):
        shipment.status = ShipmentStatus.assigned
    elif shipment.status == ShipmentStatus.assigned and driver_id is None and vehicle_id is None:
        shipment.status = ShipmentStatus.created
    if shipment.status != previous_status:
        db.add(ShipmentEvent(
            shipment_id=shipment.id,
            actor_user_id=user.id,
            previous_status=previous_status.value,
            new_status=shipment.status.value,
            note="Shipment assigned" if shipment.status == ShipmentStatus.assigned else "Shipment unassigned",
        ))
    db.commit()
    result = _serialize(_shipment_or_404(db, shipment.id))
    recipients = operations_recipient_ids(db)
    assignment_changed = (
        previous_driver_id != result["assigned_driver_id"]
        or previous_vehicle_id != result["assigned_vehicle_id"]
    )
    if assignment_changed:
        if result["assigned_driver_id"]:
            recipients.add(result["assigned_driver_id"])
        if previous_driver_id:
            recipients.add(previous_driver_id)
        create_notifications(
            db, recipients, "driver_assignment", "Driver assignment changed",
            f"Assignment for shipment {result['tracking_number']} was updated. "
            f"Driver: {result['assigned_driver_name'] or 'Unassigned'}; "
            f"vehicle: {result['assigned_vehicle_name'] or 'Unassigned'}.",
            "/shipments", background_tasks=background_tasks,
        )
    if result["status"] != previous_status:
        if result["assigned_driver_id"]:
            recipients.add(result["assigned_driver_id"])
        create_notifications(
            db, recipients, "shipment_status", "Shipment status updated",
            f"Shipment {result['tracking_number']} status is now {result['status']}.",
            "/shipments", background_tasks=background_tasks,
        )
    await tracking_connections.publish("updated", result)
    return result


@router.post("/{shipment_id}/status", response_model=ShipmentOut)
async def update_shipment_status(
    shipment_id: int,
    payload: ShipmentStatusUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    shipment = _shipment_or_404(db, shipment_id)
    _require_shipment_access(shipment, user)
    if user.role not in OPERATIONS_ROLES and user.role != UserRole.driver:
        raise HTTPException(status_code=403, detail="You do not have permission to update shipment status")
    if user.role == UserRole.driver and not shipment.assigned_driver_id:
        raise HTTPException(status_code=403, detail="A driver must be assigned before updating shipment status")
    if payload.status not in STATUS_TRANSITIONS[shipment.status]:
        raise HTTPException(
            status_code=409,
            detail=f"Shipment cannot move from {shipment.status.value} to {payload.status.value}",
        )
    previous_status = shipment.status
    shipment.status = payload.status
    if payload.status == ShipmentStatus.delivered:
        shipment.delivered_at = _now()
    db.add(ShipmentEvent(
        shipment_id=shipment.id,
        actor_user_id=user.id,
        previous_status=previous_status.value,
        new_status=payload.status.value,
        note=payload.note,
    ))
    db.commit()
    result = _serialize(_shipment_or_404(db, shipment.id))
    recipients = operations_recipient_ids(db)
    if result["assigned_driver_id"]:
        recipients.add(result["assigned_driver_id"])
    create_notifications(
        db, recipients, "shipment_status", "Shipment status updated",
        f"Shipment {result['tracking_number']} status changed from {previous_status.value} to {payload.status.value}.",
        "/shipments", background_tasks=background_tasks,
    )
    if payload.status == ShipmentStatus.delivered:
        create_notifications(
            db, recipients, "delivery", "Delivery completed",
            f"Shipment {result['tracking_number']} has been delivered.",
            "/shipments", background_tasks=background_tasks,
        )
    await tracking_connections.publish("status", result)
    return result


@router.post("/{shipment_id}/location", response_model=ShipmentOut)
async def report_location(
    shipment_id: int,
    payload: ShipmentLocationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    shipment = _shipment_or_404(db, shipment_id)
    _require_shipment_access(shipment, user)
    if user.role not in OPERATIONS_ROLES and user.role != UserRole.driver:
        raise HTTPException(status_code=403, detail="You do not have permission to report shipment location")
    if user.role == UserRole.driver and not shipment.assigned_driver_id:
        raise HTTPException(status_code=403, detail="A driver must be assigned before reporting location")
    recorded_at = _now()
    shipment.current_latitude = payload.latitude
    shipment.current_longitude = payload.longitude
    shipment.location_updated_at = recorded_at
    db.add(ShipmentLocation(
        shipment_id=shipment.id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        accuracy_meters=payload.accuracy_meters,
        speed_kph=payload.speed_kph,
        heading_degrees=payload.heading_degrees,
        reported_by_user_id=user.id,
        recorded_at=recorded_at,
    ))
    db.commit()
    result = _serialize(_shipment_or_404(db, shipment.id))
    await tracking_connections.publish("location", result)
    return result


@router.get("/{shipment_id}/locations")
def shipment_location_history(
    shipment_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    shipment = _shipment_or_404(db, shipment_id)
    _require_shipment_access(shipment, user)
    locations = (
        db.query(ShipmentLocation)
        .filter(ShipmentLocation.shipment_id == shipment_id)
        .order_by(ShipmentLocation.recorded_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "latitude": point.latitude,
            "longitude": point.longitude,
            "accuracy_meters": point.accuracy_meters,
            "speed_kph": point.speed_kph,
            "heading_degrees": point.heading_degrees,
            "recorded_at": point.recorded_at,
        }
        for point in locations
    ]


@router.post("/{shipment_id}/optimize-route", response_model=ShipmentOut)
async def optimize_route(
    shipment_id: int,
    background_tasks: BackgroundTasks,
    route_preference: RoutePreference = Query(default="Fastest", alias="route_preference"),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*OPERATIONS_ROLES)),
):
    shipment = _shipment_or_404(db, shipment_id)
    route, stop_order, selected_preference = _google_routes(shipment, route_preference)
    stops = shipment.stops or []
    shipment.stops = [stops[index] for index in stop_order]
    shipment.optimized_stop_order = stop_order
    shipment.route_distance_meters = route["route_distance_meters"]
    shipment.route_duration_seconds = route["route_duration_seconds"]
    shipment.route_polyline = route["route_polyline"]
    shipment.route_preference = selected_preference
    calculated_at = _now()
    shipment.estimated_arrival = _route_eta(
        shipment,
        route["route_duration_seconds"],
        calculated_at,
    )
    shipment.route_updated_at = calculated_at
    db.commit()
    result = _serialize(_shipment_or_404(db, shipment.id))
    recipients = operations_recipient_ids(db)
    if result["assigned_driver_id"]:
        recipients.add(result["assigned_driver_id"])
    create_notifications(
        db, recipients, "route_change", "Shipment route updated",
        f"The {result['route_preference'] or 'optimized'} route for shipment {result['tracking_number']} changed. "
        f"Distance: {(result['route_distance_meters'] or 0) / 1000:.1f} km.",
        "/tracking", background_tasks=background_tasks,
    )
    await tracking_connections.publish("route", result)
    return result
