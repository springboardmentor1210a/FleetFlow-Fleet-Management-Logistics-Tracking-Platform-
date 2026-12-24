"""In-process WebSocket subscriptions for shipment updates."""

from fastapi import WebSocket


class ShipmentConnectionManager:
    def __init__(self):
        self._connections: dict[int, set[WebSocket]] = {}

    async def connect(self, shipment_id: int, websocket: WebSocket) -> None:
        self._connections.setdefault(shipment_id, set()).add(websocket)

    def disconnect(self, shipment_id: int, websocket: WebSocket) -> None:
        connections = self._connections.get(shipment_id)
        if connections is None:
            return
        connections.discard(websocket)
        if not connections:
            self._connections.pop(shipment_id, None)

    async def broadcast(self, shipment_id: int, message: dict) -> None:
        for websocket in tuple(self._connections.get(shipment_id, ())):
            try:
                await websocket.send_json(message)
            except Exception:
                self.disconnect(shipment_id, websocket)


shipment_connections = ShipmentConnectionManager()
