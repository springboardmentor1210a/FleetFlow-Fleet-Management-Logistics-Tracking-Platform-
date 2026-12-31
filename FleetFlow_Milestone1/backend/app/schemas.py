from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from typing import Literal
from app.models import DriverAttendanceStatus, MaintenanceStatus, ShipmentStatus, UserRole, VehicleStatus

class LoginRequest(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    password: str = Field(min_length=1, max_length=128)
    expected_role: UserRole | None = None
    new_password: str | None = None

class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=72)

class FleetManagerCreate(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone_number: str = Field(min_length=8, max_length=30)
    password: str = Field(min_length=8, max_length=72)

class FleetManagerRegistrationCreate(FleetManagerCreate):
    pass

class DriverRegistrationCreate(FleetManagerRegistrationCreate):
    license_number: str = Field(min_length=1, max_length=50)
    license_category: str = Field(min_length=1, max_length=50)
    license_expiry: date

class RegistrationDecision(BaseModel):
    review_note: str | None = Field(default=None, max_length=300)

class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    email: EmailStr
    role: UserRole
    is_active: bool
    model_config = ConfigDict(from_attributes=True)

class DriverCreate(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    license_number: str | None = Field(default=None, max_length=50)
    license_category: str | None = Field(default=None, max_length=50)
    license_expiry: date | None = None
    phone_number: str = Field(min_length=8, max_length=30)
    assigned_vehicle_id: int | None = None

class DriverUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=2, max_length=50)
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=8, max_length=72)
    is_active: bool | None = None
    license_number: str | None = Field(default=None, max_length=50)
    license_category: str | None = Field(default=None, max_length=50)
    license_expiry: date | None = None
    phone_number: str | None = Field(default=None, max_length=30)
    assigned_vehicle_id: int | None = None

class DriverAttendanceUpdate(BaseModel):
    attendance_date: date
    status: DriverAttendanceStatus
    note: str | None = Field(default=None, max_length=500)

class DriverCheckInRequest(BaseModel):
    attendance_date: date
    status: Literal["Present", "Late"] = "Present"

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut

class VehicleBase(BaseModel):
    vehicle_id: str = Field(min_length=2, max_length=30)
    registration_number: str = Field(min_length=4, max_length=30)
    vehicle_type: str = Field(min_length=2, max_length=50)
    capacity: float = Field(ge=0, le=100000)
    fuel_type: str = Field(min_length=2, max_length=30)
    status: VehicleStatus = VehicleStatus.active
    assigned_driver_id: int | None = None

class VehicleCreate(VehicleBase):
    pass

class VehicleUpdate(BaseModel):
    registration_number: str | None = Field(default=None, min_length=4, max_length=30)
    vehicle_type: str | None = Field(default=None, min_length=2, max_length=50)
    capacity: float | None = Field(default=None, ge=0, le=100000)
    fuel_type: str | None = None
    status: VehicleStatus | None = None
    assigned_driver_id: int | None = None

class VehicleOut(VehicleBase):
    id: int
    assigned_driver_name: str | None = None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

class DashboardSummary(BaseModel):
    total_vehicles: int
    active_vehicles: int
    in_transit_vehicles: int
    maintenance_vehicles: int
    idle_vehicles: int
    total_drivers: int
    fleet_utilization: int
    fuel_type_distribution: dict[str, int]

class MaintenanceCreate(BaseModel):
    vehicle_id: int = Field(gt=0)
    service_type: str = Field(min_length=2, max_length=100)
    scheduled_at: datetime
    notes: str | None = Field(default=None, max_length=1000)

class MaintenanceUpdate(BaseModel):
    service_type: str | None = Field(default=None, min_length=2, max_length=100)
    scheduled_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=1000)
    status: MaintenanceStatus | None = None

class MaintenanceOut(BaseModel):
    id: int
    vehicle_id: int
    vehicle_code: str
    registration_number: str
    vehicle_type: str
    service_type: str
    scheduled_at: datetime
    notes: str | None
    status: MaintenanceStatus
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime

class FuelRecordCreate(BaseModel):
    vehicle_id: int = Field(gt=0)
    liters: float = Field(gt=0, le=100000)
    odometer_km: float = Field(ge=0, le=10000000)
    cost: float = Field(gt=0, le=10000000)
    recorded_at: datetime
    notes: str | None = Field(default=None, max_length=500)

class FuelRecordOut(BaseModel):
    id: int
    vehicle_id: int
    vehicle_code: str
    registration_number: str
    fuel_type: str
    liters: float
    odometer_km: float
    cost: float
    recorded_at: datetime
    notes: str | None
    created_at: datetime

class ShipmentStopInput(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

class ShipmentCreate(BaseModel):
    tracking_number: str | None = Field(default=None, min_length=3, max_length=40)
    package_description: str = Field(min_length=2, max_length=240)
    weight_kg: float | None = Field(default=None, ge=0, le=100000)
    origin_name: str = Field(min_length=2, max_length=160)
    origin_latitude: float = Field(ge=-90, le=90)
    origin_longitude: float = Field(ge=-180, le=180)
    destination_name: str = Field(min_length=2, max_length=160)
    destination_latitude: float = Field(ge=-90, le=90)
    destination_longitude: float = Field(ge=-180, le=180)
    stops: list[ShipmentStopInput] = Field(default_factory=list, max_length=20)
    assigned_driver_id: int | None = None
    assigned_vehicle_id: int | None = None
    scheduled_departure_at: datetime | None = None
    estimated_arrival: datetime | None = None

class ShipmentUpdate(BaseModel):
    assigned_driver_id: int | None = None
    assigned_vehicle_id: int | None = None
    scheduled_departure_at: datetime | None = None
    estimated_arrival: datetime | None = None

class ShipmentStatusUpdate(BaseModel):
    status: ShipmentStatus
    note: str | None = Field(default=None, max_length=240)

class ShipmentLocationCreate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_meters: float | None = Field(default=None, ge=0, le=100000)
    speed_kph: float | None = Field(default=None, ge=0, le=1000)
    heading_degrees: float | None = Field(default=None, ge=0, lt=360)

class ShipmentOut(BaseModel):
    id: int
    tracking_number: str
    package_description: str
    weight_kg: float | None
    origin_name: str
    origin_latitude: float
    origin_longitude: float
    destination_name: str
    destination_latitude: float
    destination_longitude: float
    stops: list[ShipmentStopInput]
    status: ShipmentStatus
    assigned_driver_id: int | None
    assigned_driver_name: str | None
    assigned_vehicle_id: int | None
    assigned_vehicle_name: str | None
    scheduled_departure_at: datetime | None
    estimated_arrival: datetime | None
    delivered_at: datetime | None
    current_latitude: float | None
    current_longitude: float | None
    location_updated_at: datetime | None
    route_distance_meters: int | None
    route_duration_seconds: int | None
    route_polyline: str | None
    optimized_stop_order: list[int] | None
    route_preference: str | None
    route_updated_at: datetime | None
    created_at: datetime
    updated_at: datetime

class ShipmentInsights(BaseModel):
    total_shipments: int
    active_deliveries: int
    delivered_today: int
    delayed_deliveries: int
    due_next_hour: int
    on_time_rate: int | None
    locations_reporting: int
