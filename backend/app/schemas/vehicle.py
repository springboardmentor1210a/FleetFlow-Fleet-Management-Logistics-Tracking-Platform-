from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

VehicleStatus = Literal['Available', 'In Transit', 'Maintenance']

class VehicleCreate(BaseModel):
    vehicle_id: str = Field(min_length=1, max_length=40)
    registration_number: str = Field(min_length=1, max_length=50)
    vehicle_type: str = Field(min_length=1, max_length=50)
    capacity: int = Field(gt=0)
    fuel_type: str = Field(default='Diesel', max_length=30)
    status: VehicleStatus = 'Available'
    assigned_driver_id: str | None = None

class VehicleResponse(VehicleCreate):
    model_config = ConfigDict(from_attributes=True)
    id: str

class VehicleList(BaseModel):
    total_vehicles: int
    vehicles: list[VehicleResponse]
