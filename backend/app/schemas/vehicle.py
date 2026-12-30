from pydantic import BaseModel, ConfigDict, Field
from typing import Optional
from datetime import datetime


class VehicleCreate(BaseModel):
    registration_number: str = Field(min_length=1)
    vehicle_type: str = Field(min_length=1)

    make: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = Field(default=None, ge=1900, le=2100)

    capacity: Optional[float] = Field(default=None, gt=0)
    fuel_type: Optional[str] = None

    status: str = "Available"
    current_location: Optional[str] = None
    assigned_driver_id: Optional[int] = None

    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class VehicleUpdate(BaseModel):
    registration_number: Optional[str] = None
    vehicle_type: Optional[str] = None

    make: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = Field(default=None, ge=1900, le=2100)

    capacity: Optional[float] = Field(default=None, gt=0)
    fuel_type: Optional[str] = None

    status: Optional[str] = None
    current_location: Optional[str] = None
    assigned_driver_id: Optional[int] = None

    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class VehicleResponse(BaseModel):
    id: int
    registration_number: str
    vehicle_type: str

    make: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = None

    capacity: Optional[float] = None
    fuel_type: Optional[str] = None

    status: str
    current_location: Optional[str] = None
    assigned_driver_id: Optional[int] = None

    latitude: Optional[float] = None
    longitude: Optional[float] = None
    gps_updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)