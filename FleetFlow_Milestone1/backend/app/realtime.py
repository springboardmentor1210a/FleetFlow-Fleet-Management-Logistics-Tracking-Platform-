import asyncio
from typing import Any

from fastapi.encoders import jsonable_encoder
from fastapi import WebSocket
from starlette.websockets import WebSocketDisconnect


class TrackingConnectionManager:
    def __init__(self):
        self._connections: dict[WebSocket, tuple[int, str]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, user_id: int, role: str) -> None:
        async with self._lock:
            self._connections[websocket] = (user_id, role)

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._connections.pop(websocket, None)

    async def publish(self, event: str, shipment: dict[str, Any]) -> None:
        message = jsonable_encoder({"type": "shipment_updated", "event": event, "shipment": shipment})
        assigned_driver_id = shipment.get("assigned_driver_id")
        async with self._lock:
            connections = list(self._connections.items())

        disconnected = []
        for websocket, (user_id, role) in connections:
            if role == "Driver" and user_id != assigned_driver_id:
                continue
            try:
                await asyncio.wait_for(websocket.send_json(message), timeout=2)
            except (asyncio.TimeoutError, OSError, RuntimeError, WebSocketDisconnect):
                disconnected.append(websocket)

        if disconnected:
            async with self._lock:
                for websocket in disconnected:
                    self._connections.pop(websocket, None)


tracking_connections = TrackingConnectionManager()
