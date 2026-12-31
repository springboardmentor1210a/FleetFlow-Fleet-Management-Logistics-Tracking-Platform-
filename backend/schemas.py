import json

from pydantic import BaseModel, ConfigDict, EmailStr, Field
from typing import Optional
from datetime import datetime, date
from pydantic import BaseModel, Field, model_validator
class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str = Field(min_length=8)
    role: str


class UserLogin(BaseModel):
    username: str
    password: str
class ProfileUpdate(BaseModel):
    username: Optional[str] = Field(default=None, min_length=3, max_length=50)
    email: Optional[EmailStr] = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class DriverProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=20)
    license_expiry: Optional[date] = None

class VehicleCreate(BaseModel):
    registration_number: str
    vehicle_type: str
    capacity: float = Field(gt=0)
    fuel_type: str
    mileage_kmpl: Optional[float] = Field(default=None, gt=0)
    assigned_driver: Optional[str] = None
    status: str = "Available"


class VehicleResponse(VehicleCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)


class ShipmentCreate(BaseModel):
    description: Optional[str] = None
    pickup_location: str
    delivery_location: str
    vehicle_id: Optional[int] = Field(default=None, gt=0)
    driver_name: Optional[str] = None
    scheduled_pickup: Optional[datetime] = None

class ShipmentUpdate(BaseModel):
    description: Optional[str] = None
    pickup_location: Optional[str] = None
    delivery_location: Optional[str] = None
    scheduled_pickup: Optional[datetime] = None
    vehicle_id: Optional[int] = Field(default=None, gt=0)
    driver_name: Optional[str] = None
class TripScheduleUpdate(BaseModel):
    scheduled_pickup: datetime
    
class ShipmentResponse(BaseModel):
    id: int
    tracking_number: str
    description: Optional[str]
    pickup_location: str
    delivery_location: str
    status: str
    vehicle_id: Optional[int]
    driver_name: Optional[str]
    current_latitude: Optional[float]
    current_longitude: Optional[float]
    estimated_delivery: Optional[datetime]
    scheduled_pickup: Optional[datetime]
    created_at: datetime
    trip_id: Optional[int]

    model_config = ConfigDict(from_attributes=True)

class ShipmentStatusUpdate(BaseModel):
    status: str


class ShipmentLocationUpdate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

class TripCreate(BaseModel):
    shipment_ids: list[int] = Field(min_length=1)
    vehicle_id: int = Field(gt=0)
    driver_name: Optional[str] = None
    scheduled_start: datetime
    expected_delivery: Optional[datetime] = None

    @model_validator(mode="after")
    def validate_trip_dates(self):
        if (
            self.expected_delivery is not None
            and self.expected_delivery <= self.scheduled_start
        ):
            raise ValueError(
                "Expected delivery must be after scheduled start."
            )
        return self

class TripStatusUpdate(BaseModel):
    status: str

class TripStopResponse(BaseModel):
    id: int
    shipment_id: Optional[int]
    location: str
    stop_type: str
    sequence_number: int
    planned_time: Optional[datetime]
    actual_time: Optional[datetime]
    status: str

    disruption_reason: Optional[str] = None
    disruption_notes: Optional[str] = None
    disruption_reported_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)

class TripResponse(BaseModel):
    id: int
    trip_code: str
    vehicle_id: int
    driver_name: Optional[str]
    status: str
    scheduled_start: datetime
    expected_delivery: Optional[datetime]
    created_at: datetime

    shipments: list[ShipmentResponse]
    stops: list[TripStopResponse]

    # Saved recalculated route
    recalculated_route_geometry: Optional[str] = None
    recalculated_route_legs: Optional[str] = None
    recalculated_distance_km: Optional[float] = None
    recalculated_duration_minutes: Optional[float] = None
    route_recalculated_at: Optional[datetime] = None
    route_disruption_stop_id: Optional[int] = None
    recalculated_route_history: Optional[str] = None
    recalculated_route_history: Optional[str] = None

    selected_route_type: Optional[str] = None
    selected_route_geometry: Optional[str] = None
    selected_route_legs: Optional[str] = None
    selected_route_distance_km: Optional[float] = None
    selected_route_duration_minutes: Optional[float] = None
    selected_route_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)
class TripStopUpdate(BaseModel):
    sequence_number: Optional[int] = Field(default=None, gt=0)
    planned_time: Optional[datetime] = None
    actual_time: Optional[datetime] = None
    status: Optional[str] = None

    disruption_reason: Optional[str] = Field(
        default=None,
        max_length=100
    )
    disruption_notes: Optional[str] = Field(
        default=None,
        max_length=500
    )

# ---------------- DRIVER MANAGEMENT ----------------

class DriverCreate(BaseModel):
    full_name: str
    license_number: str
    phone: str
    status: str = "Available"
class DriverSignup(BaseModel):
    username: str
    email: str
    password: str = Field(min_length=8)
    full_name: str
    license_number: str
    phone: str

class DriverResponse(DriverCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)


# ---------------- MAINTENANCE MANAGEMENT ----------------

class MaintenanceCreate(BaseModel):
    vehicle_id: int
    service_type: str
    description: Optional[str] = None
    scheduled_date: datetime
    cost: float = Field(default=0, ge=0)
    status: str = "Scheduled"


class MaintenanceResponse(MaintenanceCreate):
    id: int
    completed_date: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)

# ---------------- VEHICLE INSPECTION SCHEMAS ----------------

class VehicleInspectionCreate(BaseModel):
    vehicle_id: int
    inspection_type: str
    inspection_date: datetime
    next_due_date: datetime | None = None
    result: str = "Pending"
    remarks: str | None = None


class VehicleInspectionResponse(VehicleInspectionCreate):
    id: int

    class Config:
        from_attributes = True
# ---------------- FUEL MONITORING ----------------

class FuelRecordCreate(BaseModel):
    vehicle_id: int
    fuel_quantity: float = Field(gt=0)
    fuel_cost: float = Field(ge=0)
    odometer_reading: float = Field(ge=0)
    is_full_tank: bool = False
    filled_at: Optional[datetime] = None


class FuelRecordResponse(FuelRecordCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)




class TripRouteSelection(BaseModel):
    route_type: str
    geometry: str
    legs: Optional[str] = None
    distance_km: float
    duration_minutes: float