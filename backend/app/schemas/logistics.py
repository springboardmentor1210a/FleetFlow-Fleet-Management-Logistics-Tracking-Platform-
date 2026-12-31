from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

Priority = Literal['Low', 'Normal', 'High']
ShipmentStatus = Literal['Created', 'Assigned', 'In Transit', 'Delayed', 'Stopped', 'Delivered', 'Cancelled']

class ShipmentCreate(BaseModel):
    shipment_id: str = Field(min_length=1, max_length=40)
    origin: str = Field(min_length=2, max_length=160)
    destination: str = Field(min_length=2, max_length=160)
    origin_lat: float = Field(ge=-90, le=90)
    origin_lon: float = Field(ge=-180, le=180)
    destination_lat: float = Field(ge=-90, le=90)
    destination_lon: float = Field(ge=-180, le=180)
    weight_kg: int = Field(gt=0)
    priority: Priority = 'Normal'

class ShipmentRead(ShipmentCreate):
    model_config = ConfigDict(from_attributes=True)
    id: str
    vehicle_id: str | None
    status: ShipmentStatus
    created_at: datetime

class AssignVehicle(BaseModel):
    vehicle_id: str

class StatusUpdate(BaseModel):
    status: Literal['Delayed', 'Cancelled']
    reason: str | None = Field(default=None, max_length=300)

RouteMode = Literal['fastest', 'shortest', 'traffic', 'eco']

class TripSchedule(BaseModel):
    scheduled_departure: datetime
    mode: RouteMode = 'fastest'

class TripRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    shipment_id: str
    assigned_driver_id: str | None = None
    scheduled_departure: datetime
    planned_arrival: datetime
    estimated_arrival: datetime | None
    actual_arrival: datetime | None
    status: str
    distance_km: float
    duration_minutes: float
    routing_source: str
    traffic_source: str
    progress: int
    current_lat: float | None
    current_lon: float | None
    last_location_at: datetime | None

class GPSUpdate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

class RouteResult(BaseModel):
    geometry: list[list[float]]
    distance_km: float
    duration_minutes: float
    routing_source: str
    traffic_source: str
    warning: str | None = None
