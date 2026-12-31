import asyncio

from fastapi import APIRouter, Depends, WebSocket
from sqlalchemy.orm import Session
from starlette.websockets import WebSocketDisconnect

from app.database import get_db
from app.realtime import tracking_connections
from app.security import token_user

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
    user = token_user(db, token) if isinstance(token, str) else None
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
            if user_role == "Dispatcher":
                try:
                    message = await asyncio.wait_for(websocket.receive_json(), timeout=30)
                except asyncio.TimeoutError:
                    message = None
                valid = token_user(db, token) is not None
                db.close()
                if not valid:
                    await websocket.close(code=4401, reason="Session ended")
                    return
            else:
                message = await websocket.receive_json()
            if isinstance(message, dict) and message.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except (WebSocketDisconnect, ValueError, OSError, RuntimeError):
        pass
    finally:
        await tracking_connections.disconnect(websocket)
