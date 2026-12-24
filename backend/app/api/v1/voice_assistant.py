"""AI Voice Assistant REST Endpoint (Authenticated, Grounded in Live FleetFlow DB)."""

from typing import List, Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import User
from app.services.voice_ai_service import process_voice_query

router = APIRouter(prefix="/voice-assistant", tags=["AI Voice Assistant"])


class VoiceHistoryTurn(BaseModel):
    role: str
    text: str


class VoiceQueryRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=600)
    history: Optional[List[VoiceHistoryTurn]] = None


@router.post("/query")
def query_voice_assistant(
    payload: VoiceQueryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Process a spoken or typed natural-language query using live FleetFlow database records."""
    return process_voice_query(
        db=db,
        message=payload.message,
        user_role=current_user.role,
        user_name=current_user.full_name,
    )
