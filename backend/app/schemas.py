"""Request and response schemas for FleetFlow API resources."""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


VehicleStatus = Literal["available", "assigned", "maintenance", "inactive"]
UserRole = Literal["administrator", "fleet_manager", "dispatcher", "driver"]
DriverStatus = Literal["active", "inactive"]
ShipmentStatus = Literal[
    "pending", "picked_up", "in_transit", "out_for_delivery", "delivered", "delayed", "cancelled"
]
LocationSource = Literal["browser_gps", "manual", "simulated"]


class VehicleCreate(BaseModel):
    registration_no: str = Field(min_length=1, max_length=20)
    vehicle_type: str = Field(min_length=1, max_length=50)
    capacity_kg: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    fuel_type: str = Field(min_length=1, max_length=30)
    current_status: VehicleStatus = "available"

    @field_validator("registration_no", "vehicle_type", "fuel_type")
    @classmethod
    def trim_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value


class VehicleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    vehicle_id: int
    registration_no: str
    vehicle_type: str
    capacity_kg: Decimal
    fuel_type: str
    current_status: VehicleStatus
    created_at: datetime


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    full_name: str
    email: str
    role: UserRole
    is_active: bool
    created_at: datetime


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)

    @field_validator("full_name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter your full name.")
        return value


class NotificationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    notification_id: int
    shipment_id: int
    driver_id: int | None
    audience: Literal["dispatcher", "driver"]
    title: str
    description: str
    created_at: datetime


class DriverCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)
    email: str | None = Field(default=None, max_length=254)
    phone: str = Field(min_length=7, max_length=20)
    license_number: str = Field(min_length=1, max_length=40)
    license_expiry: date
    current_status: DriverStatus = "active"

    @field_validator("full_name", "license_number")
    @classmethod
    def trim_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value

    @field_validator("email")
    @classmethod
    def normalize_optional_email(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        email = value.strip().lower()
        if "@" not in email or "." not in email.rsplit("@", 1)[-1]:
            raise ValueError("Enter a valid email address")
        return email

    @field_validator("phone")
    @classmethod
    def normalize_phone(cls, value: str) -> str:
        phone = value.strip()
        if not any(character.isdigit() for character in phone):
            raise ValueError("Enter a valid phone number")
        return phone


class DriverRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    driver_id: int
    full_name: str
    email: str | None
    phone: str
    license_number: str
    license_expiry: date
    current_status: DriverStatus
    created_at: datetime


class AttendanceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    attendance_id: int
    driver_id: int
    attendance_date: date
    check_in_at: datetime
    check_out_at: datetime | None
    status: Literal["checked_in", "checked_out"]


class AssignedVehicleRead(BaseModel):
    vehicle_id: int
    registration_no: str
    vehicle_type: str


class DriverPerformance(BaseModel):
    total_trips: int
    completed_trips: int
    active_trips: int
    measured_completions: int
    on_time_percentage: float | None


class DriverActivityRead(BaseModel):
    kind: Literal["check_in", "check_out", "assignment", "shipment"]
    description: str
    at: datetime


class DriverOverview(BaseModel):
    driver: DriverRead
    assigned_vehicle: AssignedVehicleRead | None
    today: AttendanceRead | None
    open_attendance: AttendanceRead | None
    attendance_records: list[AttendanceRead]
    performance: DriverPerformance
    activity_logs: list[DriverActivityRead]


class ShipmentCreate(BaseModel):
    tracking_number: str = Field(min_length=1, max_length=40)
    description: str = Field(min_length=1, max_length=200)
    origin: str = Field(min_length=1, max_length=200)
    destination: str = Field(min_length=1, max_length=200)
    estimated_delivery: date | None = None

    @field_validator("tracking_number", "description", "origin", "destination")
    @classmethod
    def trim_shipment_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value


class ShipmentUpdate(BaseModel):
    description: str = Field(min_length=1, max_length=200)
    origin: str = Field(min_length=1, max_length=200)
    destination: str = Field(min_length=1, max_length=200)
    estimated_delivery: date | None = None

    @field_validator("description", "origin", "destination")
    @classmethod
    def trim_shipment_update_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value


class ShipmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    shipment_id: int
    tracking_number: str
    description: str
    origin: str
    destination: str
    estimated_delivery: date | None
    current_status: ShipmentStatus
    created_by: int
    created_at: datetime


class ShipmentStatusUpdate(BaseModel):
    status: ShipmentStatus
    note: str | None = Field(default=None, max_length=300)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class ShipmentStatusEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    event_id: int
    shipment_id: int
    status: ShipmentStatus
    note: str | None
    changed_by: int
    created_at: datetime


class ShipmentLocationCreate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0)
    source: LocationSource = "browser_gps"


class ShipmentLocationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    location_id: int
    shipment_id: int
    latitude: float
    longitude: float
    accuracy_m: float | None
    source: LocationSource
    recorded_by: int
    recorded_at: datetime


class ShipmentTrackingRead(BaseModel):
    shipment: ShipmentRead
    status_history: list[ShipmentStatusEventRead]
    locations: list[ShipmentLocationRead]


class RouteOptimizeRequest(BaseModel):
    origin: str
    destination: str
    waypoint: str | None = None
    traffic_mode: Literal["normal", "peak"] = "normal"
    departure_at: datetime

    @field_validator("departure_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Departure time must include a timezone.")
        return value


class TripCreate(BaseModel):
    shipment_id: int = Field(gt=0)
    vehicle_id: int = Field(gt=0)
    driver_id: int = Field(gt=0)
    planned_departure: datetime
    planned_arrival: datetime

    @model_validator(mode="after")
    def validate_schedule(self):
        for field_name in ("planned_departure", "planned_arrival"):
            value = getattr(self, field_name)
            if value.tzinfo is None or value.utcoffset() is None:
                raise ValueError("Schedule times must include a timezone.")
        if self.planned_arrival <= self.planned_departure:
            raise ValueError("Planned arrival must be after planned departure.")
        return self


class TripRead(BaseModel):
    trip_id: int
    shipment_id: int
    tracking_number: str
    origin: str
    destination: str
    shipment_status: ShipmentStatus
    vehicle_id: int
    registration_no: str
    driver_id: int
    driver_name: str
    planned_departure: datetime
    planned_arrival: datetime
    status: Literal["scheduled", "in_progress", "completed", "cancelled"]
    created_at: datetime


class MaintenanceCreate(BaseModel):
    vehicle_id: int = Field(gt=0)
    service_type: str = Field(min_length=2, max_length=100)
    scheduled_date: date
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("service_type")
    @classmethod
    def trim_service_type(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter a maintenance type.")
        return value

    @field_validator("notes")
    @classmethod
    def clean_maintenance_notes(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class MaintenanceStatusUpdate(BaseModel):
    status: Literal["in_progress", "completed", "cancelled"]


class MaintenanceRead(BaseModel):
    maintenance_id: int
    vehicle_id: int
    registration_no: str
    service_type: str
    scheduled_date: date
    notes: str | None
    status: Literal["scheduled", "in_progress", "completed", "cancelled"]
    created_at: datetime


class FuelRecordCreate(BaseModel):
    vehicle_id: int = Field(gt=0)
    recorded_on: date
    litres: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    total_cost: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    odometer_km: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    notes: str | None = Field(default=None, max_length=300)

    @field_validator("notes")
    @classmethod
    def clean_fuel_notes(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class FuelRecordRead(BaseModel):
    fuel_record_id: int
    vehicle_id: int
    registration_no: str
    fuel_type: str
    recorded_on: date
    litres: Decimal
    total_cost: Decimal
    odometer_km: Decimal | None
    notes: str | None
    created_at: datetime


class OperationalAlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    alert_id: int
    alert_key: str
    severity: Literal["info", "warning", "critical"]
    title: str
    description: str
    updated_at: datetime
