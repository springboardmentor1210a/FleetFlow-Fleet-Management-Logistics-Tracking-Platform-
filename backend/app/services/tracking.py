import asyncio
from datetime import datetime, timezone
from typing import Dict, Set

from fastapi import WebSocket

from app.core.database import SessionLocal
from app.models.assignment import Assignment
from app.models.vehicle import Vehicle


class TrackingConnectionManager:

    def __init__(self):
        self.active_connections: Dict[int, Set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, assignment_id: int):
        await websocket.accept()
        self.active_connections.setdefault(assignment_id, set()).add(websocket)

    def disconnect(self, websocket: WebSocket, assignment_id: int):
        if assignment_id in self.active_connections:
            self.active_connections[assignment_id].discard(websocket)

            if not self.active_connections[assignment_id]:
                del self.active_connections[assignment_id]

    async def broadcast(self, assignment_id: int, message: dict):
        connections = self.active_connections.get(assignment_id, set())
        disconnected = []

        for connection in connections:
            try:
                await connection.send_json(message)
            except Exception:
                disconnected.append(connection)

        for connection in disconnected:
            self.disconnect(connection, assignment_id)


class VehicleSimulationManager:

    def __init__(self):
        self.active_simulations: Dict[int, asyncio.Task] = {}

    def is_running(self, assignment_id: int) -> bool:
        task = self.active_simulations.get(assignment_id)
        return task is not None and not task.done()

    def start_simulation(
        self,
        assignment_id: int,
        vehicle_id: int,
        coordinates: list,
        interval: float = 1.5
    ):
        if self.is_running(assignment_id):
            return False

        task = asyncio.create_task(
            self._run_simulation(
                assignment_id,
                vehicle_id,
                coordinates,
                interval
            )
        )

        self.active_simulations[assignment_id] = task
        return True

    async def stop_simulation(self, assignment_id: int):
        task = self.active_simulations.get(assignment_id)

        if task and not task.done():
            task.cancel()

            try:
                await task
            except asyncio.CancelledError:
                pass

        self.active_simulations.pop(assignment_id, None)

    async def _run_simulation(
        self,
        assignment_id: int,
        vehicle_id: int,
        coordinates: list,
        interval: float
    ):
        db = SessionLocal()

        try:
            for coordinate in coordinates:

                if not isinstance(coordinate, (list, tuple)) or len(coordinate) < 2:
                    continue

                longitude = float(coordinate[0])
                latitude = float(coordinate[1])

                if not (-180 <= longitude <= 180):
                    continue

                if not (-90 <= latitude <= 90):
                    continue

                assignment = db.query(Assignment).filter(
                    Assignment.id == assignment_id
                ).first()

                vehicle = db.query(Vehicle).filter(
                    Vehicle.id == vehicle_id
                ).first()

                if (
                    not assignment
                    or not vehicle
                    or assignment.vehicle_id != vehicle_id
                    or assignment.status not in ["Active", "In Progress"]
                ):
                    break

                vehicle.latitude = latitude
                vehicle.longitude = longitude
                vehicle.gps_updated_at = datetime.now(timezone.utc)

                db.commit()
                db.refresh(vehicle)

                await tracking_manager.broadcast(
                    assignment_id,
                    {
                        "type": "location_update",
                        "assignment_id": assignment_id,
                        "vehicle_id": vehicle.id,
                        "registration_number": vehicle.registration_number,
                        "latitude": latitude,
                        "longitude": longitude,
                        "updated_at": vehicle.gps_updated_at.isoformat(),
                        "source": "simulation"
                    }
                )

                await asyncio.sleep(interval)

        except asyncio.CancelledError:
            raise

        except Exception:
            db.rollback()
            raise

        finally:
            db.close()

            current_task = self.active_simulations.get(assignment_id)

            if current_task is asyncio.current_task():
                self.active_simulations.pop(assignment_id, None)


# Shared managers
tracking_manager = TrackingConnectionManager()
simulation_manager = VehicleSimulationManager()