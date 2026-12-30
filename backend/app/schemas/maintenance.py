from datetime import date, datetime, time
from typing import Optional

from pydantic import BaseModel, Field


class MaintenanceCreate(BaseModel):
    vehicle_id: int
    maintenance_type: str
    description: str
    service_date: date
    scheduled_start_time: time
    expected_completion: datetime
    cost: float = Field(default=0, ge=0)
    notes: Optional[str] = None


class MaintenanceUpdate(BaseModel):
    maintenance_type: Optional[str] = None
    description: Optional[str] = None
    service_date: Optional[date] = None
    scheduled_start_time: Optional[time] = None
    expected_completion: Optional[datetime] = None
    cost: Optional[float] = Field(default=None, ge=0)
    notes: Optional[str] = None