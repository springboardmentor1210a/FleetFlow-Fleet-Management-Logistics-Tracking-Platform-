"""Authenticated dashboard stream. Development single-process implementation.

The WebSocket polls the database and pushes trip snapshots, so updates are visible
across browser sessions and from location ingestion endpoints.
"""
import asyncio
import time
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from app.core.database import SessionLocal
from app.core.security import verify_access_token
from app.models import User, Trip

router = APIRouter(tags=['Live tracking'])


@router.websocket('/ws/trips')
async def trip_stream(websocket: WebSocket):
    await websocket.accept()
    try:
        # No token in URL, and the app never sends the session token via HTTP logs.
        initial = await asyncio.wait_for(websocket.receive_json(), timeout=10)
        claims = verify_access_token(initial.get('token', ''))
        if not claims:
            await websocket.close(code=1008)
            return
        while True:
            with SessionLocal() as db:
                user = db.get(User, claims['sub'])
                if not user or not user.is_active or claims['exp'] <= time.time():
                    await websocket.close(code=1008)
                    return
                query = select(Trip).order_by(Trip.scheduled_departure.desc())
                if user.role == "driver":
                    query = query.where(Trip.assigned_driver_id == user.id)
                rows = db.scalars(query).all()
                payload = [{'id': row.id, 'shipment_id': row.shipment_id, 'status': row.status, 'progress': row.progress,
                            'current_lat': row.current_lat, 'current_lon': row.current_lon,
                            'estimated_arrival': row.estimated_arrival.isoformat() if row.estimated_arrival else None}
                           for row in rows]
            await websocket.send_json({'type': 'trip_snapshot', 'trips': payload})
            await asyncio.sleep(2)
    except (WebSocketDisconnect, asyncio.TimeoutError):
        pass
