"""Pydantic schemas for Fleet, Drivers, Shipments, Routes, Maintenance, Fuel, Telemetry, and Notifications."""

from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, Field


# --- Drivers ---
class DriverCreate(BaseModel):
    driver_code: Optional[str] = None
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=6, max_length=30)
    email: str = ""
    license_number: str = Field(..., min_length=4, max_length=64)
    license_type: str = "HMV"
    license_expiry: date
    home_city: str = "Chennai"
    home_state: str = "Tamil Nadu"


class DriverUpdate(BaseModel):
    phone: Optional[str] = None
    status: Optional[str] = None
    attendance_status: Optional[str] = None
    home_city: Optional[str] = None
    home_state: Optional[str] = None
    license_expiry: Optional[date] = None


class AttendanceAction(BaseModel):
    action: str = Field(..., pattern="^(CHECK_IN|CHECK_OUT|BREAK_START|BREAK_END)$")
    city: str = "Chennai"
    notes: str = ""


# --- Vehicles ---
class VehicleCreate(BaseModel):
    vehicle_code: Optional[str] = None
    registration_number: str = Field(..., min_length=4, max_length=32)
    make_model: str = "Tata Prima 5530.S"
    vehicle_type: str
    capacity_kg: float = Field(..., gt=0)
    fuel_type: str
    fuel_efficiency_kmpl: float = Field(default=5.5, gt=0)
    current_fuel_level_pct: float = Field(default=85.0, ge=0, le=100)
    odometer_km: float = Field(default=0.0, ge=0)
    current_city: str = "Chennai"
    current_state: str = "Tamil Nadu"
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None


class VehicleUpdate(BaseModel):
    current_status: Optional[str] = None
    assigned_driver_id: Optional[int] = None
    current_city: Optional[str] = None
    current_state: Optional[str] = None
    current_fuel_level_pct: Optional[float] = Field(None, ge=0, le=100)
    odometer_km: Optional[float] = Field(None, ge=0)
    health_score: Optional[float] = Field(None, ge=0, le=100)


class AssignDriverRequest(BaseModel):
    driver_id: Optional[int] = None


class FuelLogCreate(BaseModel):
    vehicle_id: int
    driver_id: Optional[int] = None
    liters: float = Field(..., gt=0)
    cost_inr: float = Field(..., gt=0)
    odometer_km: float = Field(..., ge=0)
    efficiency_kmpl: float = Field(default=5.5, gt=0)
    station_city: str = "Chennai"


# --- Trips ---
class TripCreate(BaseModel):
    vehicle_id: int
    driver_id: int
    origin_city: str
    destination_city: str
    route_strategy: str = "Fastest Route"
    scheduled_start: Optional[datetime] = None


# --- Shipments ---
class ShipmentCreate(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=140)
    customer_phone: str = ""
    customer_email: str = ""
    cargo_description: str = Field(..., min_length=2, max_length=255)
    weight_kg: float = Field(..., gt=0)
    priority: str = "Standard"
    pickup_address: str = ""
    pickup_city: str
    pickup_state: Optional[str] = None
    pickup_lat: Optional[float] = None
    pickup_lng: Optional[float] = None
    delivery_address: str = ""
    delivery_city: str
    delivery_state: Optional[str] = None
    delivery_lat: Optional[float] = None
    delivery_lng: Optional[float] = None
    route_strategy: str = "Fastest Route"
    vehicle_id: Optional[int] = None
    driver_id: Optional[int] = None


class ShipmentStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(Created|Assigned|In Transit|Delayed|Delivered|Cancelled)$")
    location_city: Optional[str] = None
    progress_pct: Optional[float] = Field(None, ge=0, le=100)
    notes: str = ""
    delay_reason: Optional[str] = None


class ShipmentAssignRequest(BaseModel):
    vehicle_id: int
    driver_id: int


# --- Route Optimization ---
class RouteOptimizeRequest(BaseModel):
    origin_city: Optional[str] = None
    destination_city: Optional[str] = None
    origin_lat: Optional[float] = None
    origin_lng: Optional[float] = None
    dest_lat: Optional[float] = None
    dest_lng: Optional[float] = None
    preferred_strategy: str = "Fastest Route"
    fuel_efficiency_kmpl: float = Field(default=5.5, gt=0)
    traffic_multiplier: float = Field(default=1.0, ge=0.5, le=2.0)
    save_plan: bool = False


# --- Maintenance ---
class MaintenanceCreate(BaseModel):
    vehicle_id: int
    category: str
    severity: str = "Routine"
    scheduled_date: date
    cost_inr: float = Field(default=0.0, ge=0)
    service_center: str = "FleetFlow Hub Service Bay, Chennai"
    technician_notes: str = ""


class MaintenanceUpdate(BaseModel):
    status: Optional[str] = None
    severity: Optional[str] = None
    scheduled_date: Optional[date] = None
    completed_date: Optional[date] = None
    cost_inr: Optional[float] = Field(None, ge=0)
    technician_notes: Optional[str] = None
    inspection_passed: Optional[bool] = None


# --- GPS Telemetry ---
class GPSIngestPayload(BaseModel):
    vehicle_id: int
    lat: float
    lng: float
    speed_kmph: float = Field(default=0.0, ge=0, le=180)
    heading_deg: float = Field(default=0.0, ge=0, le=360)
    fuel_level_pct: Optional[float] = Field(None, ge=0, le=100)
    source: str = Field(default="HARDWARE_GPS_API")


# --- Notifications ---
class NotificationCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    message: str = Field(..., min_length=2)
    category: str = "System Alert"
    channel: str = "Push"
    severity: str = "info"
    target_role: Optional[str] = None
    recipient_email: str = ""
