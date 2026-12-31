import asyncio

from fastapi import APIRouter, Depends, WebSocket
from sqlalchemy.orm import Session
from starlette.websockets import WebSocketDisconnect

from app.database import get_db
from app.models import User
from app.realtime import tracking_connections
from app.security import decode_access_token

router = APIRouter(prefix="/api", tags=["Tracking"])


@router.websocket("/ws/tracking")
async def tracking_updates(websocket: WebSocket, db: Session = Depends(get_db)):
    await websocket.accept()
    try:
        auth_message = await asyncio.wait_for(websocket.receive_json(), timeout=10)
    except (asyncio.TimeoutError, ValueError, WebSocketDisconnect):
        await websocket.close(code=4401, reason="Authentication required")
        return

    if not isinstance(auth_message, dict) or auth_message.get("type") != "authenticate":
        await websocket.close(code=4401, reason="Authentication required")
        return

    token = auth_message.get("token")
    username = decode_access_token(token) if isinstance(token, str) else None
    user = db.query(User).filter(User.username == username, User.is_active.is_(True)).first() if username else None
    if not user:
        db.close()
        await websocket.close(code=4401, reason="Invalid or expired token")
        return

    user_id = user.id
    user_role = user.role.value
    db.close()
    await tracking_connections.connect(websocket, user_id, user_role)
    try:
        await websocket.send_json({"type": "connected"})
        while True:
            message = await websocket.receive_json()
            if isinstance(message, dict) and message.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except (WebSocketDisconnect, ValueError, OSError, RuntimeError):
        pass
    finally:
        await tracking_connections.disconnect(websocket)
