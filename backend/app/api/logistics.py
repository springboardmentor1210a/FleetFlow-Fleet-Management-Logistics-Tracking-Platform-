import json
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.dependencies import require_roles, READERS, DISPATCH
from app.api.operations import emit
from app.core.database import get_db
from app.models import User, Vehicle, Shipment, Trip, GPSLocation
from app.schemas.user import UserRole
from app.schemas.logistics import ShipmentCreate, ShipmentRead, AssignVehicle, StatusUpdate, TripSchedule, TripRead, GPSUpdate, RouteResult, RouteMode
from app.services.routing import calculate_route, haversine

router = APIRouter(prefix='/api', tags=['Logistics'])
VIEW = (*READERS, UserRole.DRIVER)
MANAGE = DISPATCH
ACTIVE = ('In Transit', 'Delayed', 'Stopped')


def check_driver(user, trip):
    if user.role == "driver" and (not trip or trip.assigned_driver_id != user.id):
        raise HTTPException(403, "This trip is assigned to another driver")


def find_shipment(db, code, lock=False):
    query = select(Shipment).where(Shipment.shipment_id == code)
    shipment = db.scalar(query.with_for_update() if lock else query)
    if not shipment:
        raise HTTPException(404, 'Shipment not found')
    return shipment


def find_trip(db, trip_id, lock=False):
    if lock:
        shipment_id = db.scalar(select(Trip.shipment_id).where(Trip.id == trip_id))
        if shipment_id:
            db.get(Shipment, shipment_id, with_for_update=True)
    trip = db.get(Trip, trip_id, with_for_update=lock)
    if not trip:
        raise HTTPException(404, 'Trip not found')
    return trip


def get_trip_for_shipment(db, shipment):
    return db.scalar(select(Trip).where(Trip.shipment_id == shipment.id))


def release_vehicle_if_unused(db, vehicle, trip):
    if vehicle and not db.scalar(select(Trip.id).join(Shipment, Trip.shipment_id == Shipment.id)
                                     .where(Shipment.vehicle_id == vehicle.id, Trip.status.in_(ACTIVE), Trip.id != trip.id)):
        vehicle.status = 'Available'


@router.get('/shipments', response_model=list[ShipmentRead])
def list_shipments(db: Session = Depends(get_db), user: User = Depends(require_roles(*VIEW))):
    query = select(Shipment).order_by(Shipment.created_at.desc())
    if user.role == "driver":
        query = query.join(Trip).where(Trip.assigned_driver_id == user.id)
    return db.scalars(query).all()


@router.post('/shipments', response_model=ShipmentRead, status_code=201)
def create_shipment(data: ShipmentCreate, db: Session = Depends(get_db), _: User = Depends(require_roles(*MANAGE))):
    shipment = Shipment(**data.model_dump())
    db.add(shipment)
    emit(db, "Shipment status", data.shipment_id, "Shipment created")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Shipment ID already exists')
    db.refresh(shipment)
    return shipment


@router.patch('/shipments/{code}/assign', response_model=ShipmentRead)
def assign_vehicle(code: str, data: AssignVehicle, db: Session = Depends(get_db), _: User = Depends(require_roles(*MANAGE))):
    shipment = find_shipment(db, code, lock=True)
    if shipment.status not in ('Created', 'Assigned'):
        raise HTTPException(409, 'Cannot change vehicle after trip starts or shipment closes')
    vehicle = db.scalar(select(Vehicle).where(Vehicle.vehicle_id == data.vehicle_id))
    if not vehicle:
        raise HTTPException(404, 'Vehicle not found')
    if vehicle.status != 'Available':
        raise HTTPException(409, 'Vehicle is not available')
    if shipment.weight_kg > vehicle.capacity:
        raise HTTPException(422, 'Shipment exceeds vehicle capacity')
    if get_trip_for_shipment(db, shipment):
        raise HTTPException(409, 'Trip already scheduled; cancel and recreate the shipment to reschedule')
    shipment.vehicle_id = vehicle.id
    shipment.status = 'Assigned'
    emit(db, 'Shipment status', code, 'Assigned to ' + vehicle.vehicle_id, vehicle.assigned_driver_id)
    db.commit()
    db.refresh(shipment)
    return shipment


@router.patch('/shipments/{code}/status', response_model=ShipmentRead)
def change_shipment_status(code: str, data: StatusUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, UserRole.DRIVER))):
    shipment = find_shipment(db, code, lock=True)
    trip = get_trip_for_shipment(db, shipment)
    check_driver(user, trip)
    if data.status == 'Cancelled':
        if user.role == 'driver':
            raise HTTPException(403, "Drivers cannot cancel shipments")
        if shipment.status in ('Delivered', 'Cancelled', *ACTIVE):
            raise HTTPException(409, 'Cannot cancel a started or closed shipment')
        shipment.status = 'Cancelled'
        if trip:
            trip.status = 'Cancelled'
    elif data.status == 'Delayed':
        if shipment.status not in ('In Transit', 'Stopped') or not trip:
            raise HTTPException(409, 'Only in-transit shipments can be delayed')
        shipment.status = 'Delayed'
        trip.status = 'Delayed'
    message = shipment.status + (f" â€” {data.reason.strip()}" if data.reason else "")
    emit(db, 'Shipment status', code, f"{user.full_name}: {message}", shipment.vehicle.assigned_driver_id if shipment.vehicle else None)
    db.commit()
    db.refresh(shipment)
    return shipment


@router.get('/routes/preview', response_model=RouteResult)
def preview_route(start_lat: float, start_lon: float, end_lat: float, end_lon: float, mode: RouteMode = 'fastest',
                  _: User = Depends(require_roles(*MANAGE))):
    for lat, lon in ((start_lat, start_lon), (end_lat, end_lon)):
        if not -90 <= lat <= 90 or not -180 <= lon <= 180:
            raise HTTPException(422, 'Invalid latitude/longitude')
    return calculate_route((start_lat, start_lon), (end_lat, end_lon), mode)


@router.post('/shipments/{code}/schedule', response_model=TripRead, status_code=201)
def schedule_trip(code: str, data: TripSchedule, db: Session = Depends(get_db), _: User = Depends(require_roles(*MANAGE))):
    shipment = find_shipment(db, code, lock=True)
    if shipment.status != 'Assigned' or not shipment.vehicle_id:
        raise HTTPException(409, 'Assign an available vehicle before scheduling')
    if get_trip_for_shipment(db, shipment):
        raise HTTPException(409, 'Shipment already has a scheduled trip')
    if data.scheduled_departure.tzinfo is None:
        raise HTTPException(422, 'Scheduled departure must include a timezone offset')
    if data.scheduled_departure < datetime.now(timezone.utc) - timedelta(minutes=5):
        raise HTTPException(422, 'Departure cannot be in the past')
    vehicle = db.get(Vehicle, shipment.vehicle_id, with_for_update=True)
    if not vehicle or vehicle.status != 'Available':
        raise HTTPException(409, 'Vehicle no longer available')
    conflicting = db.scalar(select(Trip.id).join(Shipment, Trip.shipment_id == Shipment.id).where(
        Shipment.vehicle_id == vehicle.id, Trip.status.in_(('Scheduled', *ACTIVE))))
    if conflicting:
        raise HTTPException(409, 'Vehicle already has a scheduled or active trip')
    endpoints = ((shipment.origin_lat, shipment.origin_lon), (shipment.destination_lat, shipment.destination_lon))
    route = calculate_route(*endpoints) if data.mode == 'fastest' else calculate_route(*endpoints, data.mode)
    departure = data.scheduled_departure
    trip = Trip(shipment_id=shipment.id, assigned_driver_id=vehicle.assigned_driver_id, scheduled_departure=departure,
                planned_arrival=departure + timedelta(minutes=route['duration_minutes']),
                estimated_arrival=departure + timedelta(minutes=route['duration_minutes']),
                route_geometry=json.dumps(route['geometry']), distance_km=route['distance_km'],
                duration_minutes=route['duration_minutes'], routing_source=route['routing_source'],
                traffic_source=route['traffic_source'], status='Scheduled', progress=0)
    db.add(trip)
    emit(db, 'Trip assignment', code, f'Trip scheduled for {departure.isoformat()}', vehicle.assigned_driver_id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Trip already exists')
    db.refresh(trip)
    return trip


@router.get('/trips', response_model=list[TripRead])
def list_trips(db: Session = Depends(get_db), user: User = Depends(require_roles(*VIEW))):
    query = select(Trip).order_by(Trip.scheduled_departure.desc())
    if user.role == "driver":
        query = query.where(Trip.assigned_driver_id == user.id)
    return db.scalars(query).all()


@router.get('/trips/{trip_id}/route', response_model=RouteResult)
def trip_route(trip_id: str, db: Session = Depends(get_db), _: User = Depends(require_roles(*READERS))):
    trip = find_trip(db, trip_id)
    return dict(geometry=json.loads(trip.route_geometry), distance_km=trip.distance_km,
                duration_minutes=trip.duration_minutes, routing_source=trip.routing_source,
                traffic_source=trip.traffic_source)


@router.get('/trips/{trip_id}/locations')
def trip_locations(trip_id: str, db: Session = Depends(get_db), _: User = Depends(require_roles(*READERS))):
    find_trip(db, trip_id)
    locations = db.scalars(select(GPSLocation).where(GPSLocation.trip_id == trip_id).order_by(GPSLocation.recorded_at.desc()).limit(100)).all()
    return [{'latitude': l.latitude, 'longitude': l.longitude, 'recorded_at': l.recorded_at, 'source': l.source} for l in reversed(locations)]


def _location(db, trip, lat, lon, source):
    now = datetime.now(timezone.utc)
    trip.current_lat, trip.current_lon, trip.last_location_at = lat, lon, now
    db.add(GPSLocation(trip_id=trip.id, latitude=lat, longitude=lon, source=source, recorded_at=now))
    shipment = db.get(Shipment, trip.shipment_id)
    remaining_km = haversine((lat, lon), (shipment.destination_lat, shipment.destination_lon))
    # This is a geometric remaining-distance estimate, not a live provider ETA.
    trip.estimated_arrival = now + timedelta(minutes=remaining_km / 40 * 60)
    return trip


def save_trip(db, trip):
    db.commit()
    db.refresh(trip)
    return trip


@router.post('/trips/{trip_id}/start', response_model=TripRead)
def start_trip(trip_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, UserRole.DRIVER))):
    trip = find_trip(db, trip_id, lock=True)
    check_driver(user, trip)
    if trip.status != 'Scheduled':
        raise HTTPException(409, 'Trip is not scheduled')
    shipment = db.get(Shipment, trip.shipment_id)
    vehicle = db.get(Vehicle, shipment.vehicle_id, with_for_update=True)
    if not vehicle or vehicle.status != 'Available':
        raise HTTPException(409, 'Assigned vehicle is not available')
    # Do not start another trip on this vehicle.
    other = db.scalar(select(Trip.id).join(Shipment).where(Shipment.vehicle_id == vehicle.id,
                   Trip.status.in_(ACTIVE)))
    if other:
        raise HTTPException(409, 'Vehicle already has an active trip')
    if vehicle.assigned_driver_id:
        assigned = db.get(User, vehicle.assigned_driver_id)
        if not assigned or not assigned.is_active or assigned.role != 'driver':
            raise HTTPException(409, "Assign an active driver first")
    if user.role == "driver" and vehicle.assigned_driver_id != user.id:
        raise HTTPException(403, "The vehicle is assigned to another driver")
    trip.assigned_driver_id = vehicle.assigned_driver_id
    vehicle.status, shipment.status, trip.status = 'In Transit', 'In Transit', 'In Transit'
    emit(db, 'Shipment status', shipment.shipment_id, f'{user.full_name} started the trip', vehicle.assigned_driver_id)
    return save_trip(db, trip)


@router.post('/trips/{trip_id}/stop', response_model=TripRead)
@router.post('/trips/{trip_id}/resume', response_model=TripRead)
def change_movement(trip_id: str, request: Request, db: Session = Depends(get_db),
                    user: User = Depends(require_roles(*MANAGE, UserRole.DRIVER))):
    trip = find_trip(db, trip_id, lock=True)
    check_driver(user, trip)
    stopping = request.url.path.endswith('/stop')
    allowed = ('In Transit', 'Delayed') if stopping else ('Stopped', 'Delayed')
    if trip.status not in allowed:
        raise HTTPException(409, "This action is unavailable for the current trip status")
    trip.status = trip.shipment.status = 'Stopped' if stopping else 'In Transit'
    emit(db, 'Shipment status', trip.shipment.shipment_id,
         f"{user.full_name} {'stopped' if stopping else 'resumed'} the trip", trip.assigned_driver_id)
    return save_trip(db, trip)


@router.post('/trips/{trip_id}/simulate-step', response_model=TripRead)
def simulate_step(trip_id: str, db: Session = Depends(get_db), _: User = Depends(require_roles(*MANAGE))):
    trip = find_trip(db, trip_id, lock=True)
    if trip.status not in ('In Transit', 'Delayed'):
        raise HTTPException(409, 'Start the trip first')
    path = json.loads(trip.route_geometry)
    # Sample the road polyline proportionally by distance rather than point count.
    segments = [haversine((a[1], a[0]), (b[1], b[0])) for a, b in zip(path, path[1:])]
    total = sum(segments)
    trip.progress = min(100, trip.progress + 5)
    target = total * trip.progress / 100
    cursor = 0
    point = path[-1]
    for i, length in enumerate(segments):
        if cursor + length >= target and length > 0:
            fraction = (target - cursor) / length
            point = [path[i][0] + fraction * (path[i+1][0] - path[i][0]), path[i][1] + fraction * (path[i+1][1] - path[i][1])]
            break
        cursor += length
    if trip.progress == 100:
        point = path[-1]
    trip = _location(db, trip, point[1], point[0], 'simulation')
    if trip.progress >= 100:
        shipment = db.get(Shipment, trip.shipment_id)
        vehicle = db.get(Vehicle, shipment.vehicle_id, with_for_update=True)
        finish_delivery(db, trip, shipment, vehicle)
    return save_trip(db, trip)


@router.post('/trips/{trip_id}/location', response_model=TripRead)
def ingest_location(trip_id: str, data: GPSUpdate, db: Session = Depends(get_db), _: User = Depends(require_roles(*MANAGE))):
    trip = find_trip(db, trip_id, lock=True)
    if trip.status not in ('In Transit', 'Delayed'):
        raise HTTPException(409, 'Trip must be active')
    _location(db, trip, data.latitude, data.longitude, 'device')
    shipment = trip.shipment
    remaining = haversine((data.latitude, data.longitude), (shipment.destination_lat, shipment.destination_lon))
    if trip.distance_km:
        trip.progress = max(0, min(99, round(100 * (1 - remaining / trip.distance_km))))
    return save_trip(db, trip)


def finish_delivery(db, trip, shipment, vehicle):
    trip.status = shipment.status = "Delivered"
    trip.progress = 100
    trip.actual_arrival = trip.estimated_arrival = datetime.now(timezone.utc)
    release_vehicle_if_unused(db, vehicle, trip)
    emit(db, "Delivery", shipment.shipment_id, "Shipment delivered", vehicle.assigned_driver_id)


@router.post('/trips/{trip_id}/deliver', response_model=TripRead)
def deliver(trip_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, UserRole.DRIVER))):
    trip = find_trip(db, trip_id, lock=True)
    check_driver(user, trip)
    if trip.status not in ACTIVE:
        raise HTTPException(409, 'Trip must be active')
    vehicle = db.get(Vehicle, trip.shipment.vehicle_id, with_for_update=True)
    finish_delivery(db, trip, trip.shipment, vehicle)
    return save_trip(db, trip)


@router.post('/trips/{trip_id}/recalculate', response_model=RouteResult)
def recalculate(trip_id: str, mode: RouteMode = 'fastest', db: Session = Depends(get_db),
                _: User = Depends(require_roles(*MANAGE))):
    trip = find_trip(db, trip_id, lock=True)
    if trip.status not in ('Scheduled', 'In Transit', 'Delayed'):
        raise HTTPException(409, 'Select an open trip')
    shipment = trip.shipment
    start = (trip.current_lat, trip.current_lon) if trip.current_lat is not None else (shipment.origin_lat, shipment.origin_lon)
    route = calculate_route(start, (shipment.destination_lat, shipment.destination_lon), mode)
    trip.route_geometry = json.dumps(route['geometry'])
    for field in ('distance_km', 'duration_minutes', 'routing_source', 'traffic_source'):
        setattr(trip, field, route[field])
    base = trip.scheduled_departure if trip.status == 'Scheduled' else datetime.now(timezone.utc)
    trip.estimated_arrival = base + timedelta(minutes=trip.duration_minutes)
    trip.progress = 0
    emit(db, 'Route change', shipment.shipment_id, f'Route recalculated ({mode})', shipment.vehicle.assigned_driver_id)
    db.commit()
    return route
