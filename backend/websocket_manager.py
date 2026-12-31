
from fastapi import WebSocket


class ConnectionManager:
    def __init__(self):
        self.active_connections = {}

    async def connect(self, shipment_id: int, websocket: WebSocket):
        await websocket.accept()

        if shipment_id not in self.active_connections:
            self.active_connections[shipment_id] = []

        self.active_connections[shipment_id].append(websocket)

    def disconnect(self, shipment_id: int, websocket: WebSocket):
        connections = self.active_connections.get(shipment_id, [])

        if websocket in connections:
            connections.remove(websocket)

        if not connections and shipment_id in self.active_connections:
            del self.active_connections[shipment_id]

    async def broadcast(self, shipment_id: int, message: dict):
        connections = self.active_connections.get(shipment_id, [])

        for connection in connections.copy():
            try:
                await connection.send_json(message)
            except Exception:
                self.disconnect(shipment_id, connection)


manager = ConnectionManager()
