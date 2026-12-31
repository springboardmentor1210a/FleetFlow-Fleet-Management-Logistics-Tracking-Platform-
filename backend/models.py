from sqlalchemy import (
    Column,
    Integer,
    Date,
    String,
    Float,
    ForeignKey,
    DateTime,
    Boolean,
    Text,
    UniqueConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    email = Column(String(100), unique=True, nullable=False)
    password = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False)
    is_approved = Column(Boolean, default=True, nullable=False)
    token_version = Column(Integer, default=0, nullable=False)


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, index=True)
    registration_number = Column(String(30), unique=True, nullable=False)
    vehicle_type = Column(String(50), nullable=False)
    capacity = Column(Float, nullable=False)
    fuel_type = Column(String(30), nullable=False)
    mileage_kmpl = Column(Float, nullable=True)
    assigned_driver = Column(String(100), nullable=True)
    status = Column(String(30), default="Available")

class Shipment(Base):
    __tablename__ = "shipments"

    id = Column(Integer, primary_key=True, index=True)

    tracking_number = Column(
        String(50),
        unique=True,
        nullable=False,
        index=True
    )

    description = Column(String(255), nullable=True)

    pickup_location = Column(String(255), nullable=False)
    delivery_location = Column(String(255), nullable=False)

    status = Column(String(30), default="Pending", nullable=False)

    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=True
    )

    driver_name = Column(String(100), nullable=True)

    current_latitude = Column(Float, nullable=True)
    current_longitude = Column(Float, nullable=True)

    estimated_delivery = Column(DateTime, nullable=True)
    scheduled_pickup = Column(DateTime, nullable=True)
    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False
    )
    trip_id = Column(
        Integer,
        ForeignKey("trips.id"),
        nullable=True
    )

    trip = relationship("Trip", back_populates="shipments")
    vehicle = relationship("Vehicle")

# ---------------- NOTIFICATIONS ----------------

class Notification(Base):
    __tablename__ = "notifications"

    __table_args__ = (
        UniqueConstraint(
            "maintenance_id",
            "alert_type",
            name="uq_maintenance_alert_type"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    # Maintenance notification reference
    maintenance_id = Column(
        Integer,
        ForeignKey("maintenance.id"),
        nullable=True
    )

    # Notification recipient
    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
        index=True
    )

    # Related vehicle and trip
    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=True
    )

    trip_id = Column(
        Integer,
        ForeignKey("trips.id"),
        nullable=True
    )

    alert_type = Column(String(30), nullable=False)
    title = Column(String(150), nullable=False)
    message = Column(String(255), nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False
    )

    maintenance = relationship("Maintenance")
    vehicle = relationship("Vehicle")
    user = relationship("User")
    trip = relationship("Trip")


# ---------------- SHIPMENT STATUS HISTORY ----------------

class ShipmentStatusHistory(Base):
    __tablename__ = "shipment_status_history"

    id = Column(Integer, primary_key=True, index=True)

    shipment_id = Column(
        Integer,
        ForeignKey("shipments.id"),
        nullable=False,
        index=True
    )

    status = Column(String(30), nullable=False)
    remarks = Column(String(255), nullable=True)
    updated_by = Column(String(50), nullable=True)

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False
    )

    shipment = relationship("Shipment")


# ---------------- TRIP MANAGEMENT ----------------

class Trip(Base):
    __tablename__ = "trips"

    id = Column(Integer, primary_key=True, index=True)

    trip_code = Column(
        String(50),
        unique=True,
        nullable=False,
        index=True
    )

    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=False
    )

    driver_name = Column(String(100), nullable=True)

    status = Column(
        String(30),
        default="Scheduled",
        nullable=False
    )

    scheduled_start = Column(DateTime, nullable=False)
    expected_delivery = Column(DateTime, nullable=True)

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False
    )

    # LATEST RECALCULATED ROUTE
    recalculated_route_geometry = Column(Text, nullable=True)
    recalculated_route_legs = Column(Text, nullable=True)
    recalculated_distance_km = Column(Float, nullable=True)
    recalculated_duration_minutes = Column(Float, nullable=True)
    route_recalculated_at = Column(DateTime, nullable=True)
    route_disruption_stop_id = Column(Integer, nullable=True)
    recalculated_route_history = Column(Text, nullable=True)
        # Driver-selected trip route
    selected_route_type = Column(String(30), nullable=True)
    selected_route_geometry = Column(Text, nullable=True)
    selected_route_legs = Column(Text, nullable=True)
    selected_route_distance_km = Column(Float, nullable=True)
    selected_route_duration_minutes = Column(Float, nullable=True)
    selected_route_at = Column(DateTime, nullable=True)
    vehicle = relationship("Vehicle")

    shipments = relationship(
        "Shipment",
        back_populates="trip"
    )

    stops = relationship(
        "TripStop",
        back_populates="trip",
        cascade="all, delete-orphan",
        order_by="TripStop.sequence_number"
    )

class TripStop(Base):
    __tablename__ = "trip_stops"

    id = Column(Integer, primary_key=True, index=True)

    trip_id = Column(
        Integer,
        ForeignKey("trips.id"),
        nullable=False,
        index=True
    )

    shipment_id = Column(
        Integer,
        ForeignKey("shipments.id"),
        nullable=True
    )

    location = Column(String(255), nullable=False)
    stop_type = Column(String(30), nullable=False)
    sequence_number = Column(Integer, nullable=False)

    planned_time = Column(DateTime, nullable=True)
    actual_time = Column(DateTime, nullable=True)

    status = Column(
        String(30),
        default="Pending",
        nullable=False
    )

    # DRIVER DISRUPTION REPORTING
    disruption_reason = Column(String(100), nullable=True)
    disruption_notes = Column(String(500), nullable=True)
    disruption_reported_at = Column(DateTime, nullable=True)

    trip = relationship("Trip", back_populates="stops")
    shipment = relationship("Shipment")

# ---------------- DRIVER MANAGEMENT ----------------

class Driver(Base):
    __tablename__ = "drivers"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        unique=True,
        nullable=True
    )
    full_name = Column(String(100), nullable=False)
    license_number = Column(String(50), unique=True, nullable=False)
    phone = Column(String(20), nullable=False)
    status = Column(String(30), default="Available", nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    license_expiry = Column(Date, nullable=True)
    license_document = Column(String(255), nullable=True)


    user = relationship("User")

# ---------------- DRIVER ATTENDANCE ----------------

class DriverAttendance(Base):
    __tablename__ = "driver_attendance"

    __table_args__ = (
        UniqueConstraint(
            "driver_id",
            "attendance_date",
            name="uq_driver_attendance_date"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    driver_id = Column(
        Integer,
        ForeignKey("drivers.id"),
        nullable=False,
        index=True
    )

    attendance_date = Column(Date, nullable=False, index=True)
    check_in = Column(DateTime, nullable=True)
    check_out = Column(DateTime, nullable=True)

    status = Column(
        String(20),
        default="Present",
        nullable=False
    )

    remarks = Column(String(255), nullable=True)

    driver = relationship("Driver")
# ---------------- DRIVER ACTIVITY LOGS ----------------

class DriverActivityLog(Base):
    __tablename__ = "driver_activity_logs"

    id = Column(Integer, primary_key=True, index=True)

    driver_id = Column(
        Integer,
        ForeignKey("drivers.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )

    driver_name = Column(String(100), nullable=False)
    action = Column(String(50), nullable=False)
    description = Column(String(255), nullable=False)
    performed_by = Column(String(100), nullable=True)

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False,
        index=True
    )

    driver = relationship("Driver")


# ---------------- MAINTENANCE MANAGEMENT ----------------

class Maintenance(Base):
    __tablename__ = "maintenance"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), nullable=False)
    service_type = Column(String(100), nullable=False)
    description = Column(String(255), nullable=True)
    scheduled_date = Column(DateTime, nullable=False)
    completed_date = Column(DateTime, nullable=True)
    cost = Column(Float, default=0, nullable=False)
    status = Column(String(30), default="Scheduled", nullable=False)

    vehicle = relationship("Vehicle")

# ---------------- VEHICLE INSPECTION MANAGEMENT ----------------

class VehicleInspection(Base):
    __tablename__ = "vehicle_inspections"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), nullable=False)

    inspection_type = Column(String(100), nullable=False)
    inspection_date = Column(DateTime, nullable=False)
    next_due_date = Column(DateTime, nullable=True)

    result = Column(String(30), default="Pending", nullable=False)
    remarks = Column(String(500), nullable=True)

    vehicle = relationship("Vehicle")
# ---------------- FUEL MONITORING ----------------

class FuelRecord(Base):
    __tablename__ = "fuel_records"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), nullable=False)
    fuel_quantity = Column(Float, nullable=False)
    fuel_cost = Column(Float, nullable=False)
    odometer_reading = Column(Float, nullable=False)
    is_full_tank = Column(Boolean, default=False, nullable=False)
    filled_at = Column(DateTime, server_default=func.now(), nullable=False)

    vehicle = relationship("Vehicle")



class BackgroundTaskExecution(Base):
    __tablename__ = "background_task_executions"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(String(100), unique=True, nullable=False, index=True)
    task_name = Column(String(150), nullable=False)
    status = Column(String(30), default="PENDING", nullable=False)
    started_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False
    )
    completed_at = Column(DateTime, nullable=True)
    result = Column(Text, nullable=True)



class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    token_hash = Column(
        String(255),
        unique=True,
        nullable=False,
        index=True
    )

    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False
    )

    user = relationship("User")
