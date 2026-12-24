"""WebSocket connection manager for real-time India fleet telemetry and notification alerts."""

import asyncio
from typing import Dict, Set
from fastapi import WebSocket


class ConnectionManager:
    def __init__(self):
        self.tracking_connections: Set[WebSocket] = set()
        self.alert_connections: Set[WebSocket] = set()

    async def connect_tracking(self, websocket: WebSocket):
        await websocket.accept()
        self.tracking_connections.add(websocket)

    def disconnect_tracking(self, websocket: WebSocket):
        self.tracking_connections.discard(websocket)

    async def connect_alerts(self, websocket: WebSocket):
        await websocket.accept()
        self.alert_connections.add(websocket)

    def disconnect_alerts(self, websocket: WebSocket):
        self.alert_connections.discard(websocket)

    async def broadcast_tracking(self, payload: dict):
        dead = []
        for ws in list(self.tracking_connections):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.tracking_connections.discard(ws)

    async def broadcast_alert(self, payload: dict):
        dead = []
        for ws in list(self.alert_connections):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.alert_connections.discard(ws)

    def stats(self) -> dict:
        return {
            "tracking_subscribers": len(self.tracking_connections),
            "alert_subscribers": len(self.alert_connections),
        }


ws_manager = ConnectionManager()
