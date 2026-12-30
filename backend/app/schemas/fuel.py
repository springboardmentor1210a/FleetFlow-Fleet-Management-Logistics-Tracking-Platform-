from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class FuelRecordCreate(BaseModel):

    vehicle_id: int
    assignment_id: Optional[int] = None

    fuel_date: date
    fuel_type: str = Field(min_length=2, max_length=50)

    quantity: float = Field(gt=0)
    cost: float = Field(ge=0)

    odometer_reading: float = Field(ge=0)

    fuel_station: Optional[str] = None
    notes: Optional[str] = None


class FuelRecordResponse(BaseModel):

    id: int
    vehicle_id: int
    assignment_id: Optional[int]

    fuel_date: date
    fuel_type: str

    quantity: float
    cost: float

    odometer_reading: float

    fuel_station: Optional[str]
    notes: Optional[str]

    created_at: Optional[datetime]

    model_config = ConfigDict(from_attributes=True)