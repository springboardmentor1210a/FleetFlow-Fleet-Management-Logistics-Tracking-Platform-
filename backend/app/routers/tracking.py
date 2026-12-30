
from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    WebSocket,
    WebSocketDisconnect,
    Depends,
    HTTPException
)
from jose import JWTError
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import decode_access_token
from app.core.roles import UserRole

from app.models.user import User
from app.models.assignment import Assignment
from app.models.vehicle import Vehicle

from app.services.tracking import (
    tracking_manager,
    simulation_manager
)

from app.services.routing import get_road_route
from app.services.geocoding import get_coordinates
from app.services.eta import calculate_eta

from app.dependencies.auth import get_current_user


router = APIRouter(tags=["Real-Time Tracking"])


# =========================================
# ROLE HELPERS
# =========================================

def normalize_role(role):
    if hasattr(role, "value"):
        role = role.value

    return str(role).strip().casefold()


def get_websocket_user(token: str, db: Session):
    """Validate JWT and return the active user."""

    try:
        payload = decode_access_token(token)
        email = payload.get("sub")

        if not email:
            return None

    except JWTError:
        return None

    user = db.query(User).filter(
        User.email == email
    ).first()

    if not user or not user.is_active:
        return None

    return user


# =========================================
# ASSIGNMENT ACCESS PERMISSIONS
# =========================================

def can_access_assignment(user: User, assignment: Assignment):
    """
    Assignment viewing permissions:

    Administrator: All assignments
    Fleet Manager: All assignments
    Dispatcher: All assignments
    Driver: Only own assigned trips
    """

    role = normalize_role(user.role)

    if role in [
        normalize_role(UserRole.ADMINISTRATOR),
        normalize_role(UserRole.FLEET_MANAGER),
        normalize_role(UserRole.DISPATCHER)
    ]:
        return True

    if role == normalize_role(UserRole.DRIVER):
        return assignment.driver_id == user.id

    return False


# =========================================
# SIMULATION PERMISSIONS
# =========================================

def can_control_simulation(user: User, assignment: Assignment):
    """
    Simulation permissions:

    Administrator: All assignments
    Fleet Manager: All assignments
    Dispatcher: All assignments
    Driver: Only own assigned trips
    """

    role = normalize_role(user.role)

    if role in [
        normalize_role(UserRole.ADMINISTRATOR),
        normalize_role(UserRole.FLEET_MANAGER),
        normalize_role(UserRole.DISPATCHER)
    ]:
        return True

    if role == normalize_role(UserRole.DRIVER):
        return assignment.driver_id == user.id

    return False


# =========================================
# WEBSOCKET LIVE TRACKING
# =========================================

@router.websocket("/ws/tracking/{assignment_id}")
async def live_tracking(
    websocket: WebSocket,
    assignment_id: int
):
    token = websocket.query_params.get("token")

    if not token:
        await websocket.close(
            code=1008,
            reason="Authentication required"
        )
        return

    db = SessionLocal()
    connected = False

    try:
        user = get_websocket_user(token, db)

        if not user:
            print("TRACKING ERROR: Invalid or expired token")
            await websocket.close(code=1008)
            return

        assignment = db.query(Assignment).filter(
            Assignment.id == assignment_id
        ).first()

        if not assignment:
            await websocket.close(
                code=1008,
                reason="Assignment not found"
            )
            return

        if not can_access_assignment(user, assignment):
            print(
                "TRACKING ERROR: Access denied",
                "User ID:", user.id,
                "Role:", user.role,
                "Assignment driver ID:", assignment.driver_id
            )

            await websocket.close(
                code=1008,
                reason="You are not authorized to access this assignment"
            )
            return

        if assignment.status not in ["Active", "In Progress"]:
            await websocket.close(
                code=1008,
                reason="Assignment is not active"
            )
            return

        vehicle = db.query(Vehicle).filter(
            Vehicle.id == assignment.vehicle_id
        ).first()

        if not vehicle:
            await websocket.close(
                code=1008,
                reason="Vehicle not found"
            )
            return

        await tracking_manager.connect(
            websocket,
            assignment_id
        )

        connected = True

        await websocket.send_json({
            "type": "connected",
            "message": "Real-time tracking connected",
            "assignment_id": assignment_id,
            "vehicle_id": vehicle.id,
            "registration_number": vehicle.registration_number
        })

        # Send the last known vehicle location.
        if (
            vehicle.latitude is not None
            and vehicle.longitude is not None
        ):
            await websocket.send_json({
                "type": "location_update",
                "assignment_id": assignment_id,
                "vehicle_id": vehicle.id,
                "registration_number": vehicle.registration_number,
                "latitude": float(vehicle.latitude),
                "longitude": float(vehicle.longitude),
                "updated_at": (
                    vehicle.gps_updated_at.isoformat()
                    if vehicle.gps_updated_at
                    else None
                ),
                "source": "last_known_location"
            })

        while True:
            data = await websocket.receive_json()

            # Only the assigned Driver can submit actual GPS updates.
            if normalize_role(user.role) != normalize_role(
                UserRole.DRIVER
            ):
                await websocket.send_json({
                    "type": "error",
                    "message": (
                        "Only the assigned driver can update "
                        "vehicle location"
                    )
                })
                continue

            if assignment.driver_id != user.id:
                await websocket.send_json({
                    "type": "error",
                    "message": "You are not the assigned driver"
                })
                continue

            db.refresh(assignment)

            if assignment.status not in ["Active", "In Progress"]:
                await websocket.send_json({
                    "type": "error",
                    "message": "Trip is no longer active"
                })
                break

            try:
                latitude = float(data["latitude"])
                longitude = float(data["longitude"])

                if not (-90 <= latitude <= 90):
                    raise ValueError("Invalid latitude")

                if not (-180 <= longitude <= 180):
                    raise ValueError("Invalid longitude")

            except (KeyError, TypeError, ValueError):
                await websocket.send_json({
                    "type": "error",
                    "message": (
                        "Valid latitude and longitude are required"
                    )
                })
                continue

            vehicle.latitude = latitude
            vehicle.longitude = longitude
            vehicle.gps_updated_at = datetime.now(timezone.utc)

            db.commit()
            db.refresh(vehicle)

            location_message = {
                "type": "location_update",
                "assignment_id": assignment_id,
                "vehicle_id": vehicle.id,
                "registration_number": vehicle.registration_number,
                "latitude": float(vehicle.latitude),
                "longitude": float(vehicle.longitude),
                "updated_at": (
                    vehicle.gps_updated_at.isoformat()
                    if vehicle.gps_updated_at
                    else None
                ),
                "source": "actual_gps"
            }

            await tracking_manager.broadcast(
                assignment_id,
                location_message
            )

    except WebSocketDisconnect:
        pass

    finally:
        if connected:
            tracking_manager.disconnect(
                websocket,
                assignment_id
            )

        db.close()


# =========================================
# START VEHICLE SIMULATION
# =========================================

@router.post("/tracking/simulation/{assignment_id}/start")
async def start_vehicle_simulation(
    assignment_id: int,
    current_user: User = Depends(get_current_user)
):
    """Start simulated movement for an authorized assignment."""

    db = SessionLocal()

    try:
        assignment = db.query(Assignment).filter(
            Assignment.id == assignment_id
        ).first()

        if not assignment:
            raise HTTPException(
                status_code=404,
                detail="Assignment not found"
            )

        if not can_control_simulation(current_user, assignment):
            raise HTTPException(
                status_code=403,
                detail=(
                    "You are not authorized to simulate "
                    "this assignment's vehicle"
                )
            )

        if assignment.status not in ["Active", "In Progress"]:
            raise HTTPException(
                status_code=400,
                detail="Assignment is not active"
            )

        vehicle = db.query(Vehicle).filter(
            Vehicle.id == assignment.vehicle_id
        ).first()

        if not vehicle:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found"
            )

        start = await get_coordinates(
            assignment.starting_location
        )

        end = await get_coordinates(
            assignment.destination
        )

        route = await get_road_route(start, end)

        geometry = route.get("geometry", {})
        coordinates = geometry.get("coordinates", [])

        if (
            geometry.get("type") != "LineString"
            or len(coordinates) < 2
        ):
            raise HTTPException(
                status_code=400,
                detail="A valid road route could not be generated"
            )

        started = simulation_manager.start_simulation(
            assignment_id=assignment.id,
            vehicle_id=vehicle.id,
            coordinates=coordinates,
            interval=1.5
        )

        if not started:
            raise HTTPException(
                status_code=409,
                detail="Simulation is already running"
            )

        return {
            "message": "Vehicle simulation started successfully",
            "assignment_id": assignment.id,
            "vehicle_id": vehicle.id,
            "registration_number": vehicle.registration_number,
            "source": "simulation",
            "update_interval_seconds": 1.5
        }

    finally:
        db.close()


# =========================================
# STOP VEHICLE SIMULATION
# =========================================

@router.post("/tracking/simulation/{assignment_id}/stop")
async def stop_vehicle_simulation(
    assignment_id: int,
    current_user: User = Depends(get_current_user)
):
    """Stop simulation for an authorized assignment."""

    db = SessionLocal()

    try:
        assignment = db.query(Assignment).filter(
            Assignment.id == assignment_id
        ).first()

        if not assignment:
            raise HTTPException(
                status_code=404,
                detail="Assignment not found"
            )

        if not can_control_simulation(current_user, assignment):
            raise HTTPException(
                status_code=403,
                detail=(
                    "You are not authorized to stop simulation "
                    "for this assignment's vehicle"
                )
            )

        await simulation_manager.stop_simulation(
            assignment_id
        )

        return {
            "message": "Vehicle simulation stopped successfully",
            "assignment_id": assignment_id
        }

    finally:
        db.close()


# =========================================
# ESTIMATED TIME OF ARRIVAL
# =========================================

@router.get("/tracking/eta/{assignment_id}")
async def get_assignment_eta(
    assignment_id: int,
    current_user: User = Depends(get_current_user)
):
    """Calculate remaining distance, duration and arrival time."""

    db = SessionLocal()

    try:
        assignment = db.query(Assignment).filter(
            Assignment.id == assignment_id
        ).first()

        if not assignment:
            raise HTTPException(
                status_code=404,
                detail="Assignment not found"
            )

        if not can_access_assignment(current_user, assignment):
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to access this assignment"
            )

        if assignment.status not in ["Active", "In Progress"]:
            raise HTTPException(
                status_code=400,
                detail="Assignment is not active"
            )

        vehicle = db.query(Vehicle).filter(
            Vehicle.id == assignment.vehicle_id
        ).first()

        if not vehicle:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found"
            )

        if (
            vehicle.latitude is None
            or vehicle.longitude is None
        ):
            raise HTTPException(
                status_code=400,
                detail="Vehicle's current location is not available"
            )

        destination = await get_coordinates(
            assignment.destination
        )

        result = await calculate_eta(
            current_location={
                "latitude": float(vehicle.latitude),
                "longitude": float(vehicle.longitude)
            },
            destination=destination
        )

        return {
            "assignment_id": assignment.id,
            "vehicle_id": vehicle.id,
            "registration_number": vehicle.registration_number,
            **result
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except RuntimeError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error)
        )

    finally:
        db.close()
