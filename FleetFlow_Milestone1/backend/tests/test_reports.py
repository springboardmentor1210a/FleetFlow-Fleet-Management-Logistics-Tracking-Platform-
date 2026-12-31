import unittest
from datetime import date, datetime, timedelta, timezone
from io import BytesIO

from openpyxl import load_workbook
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models import (
    DriverAttendance,
    DriverAttendanceStatus,
    FuelRecord,
    MaintenanceSchedule,
    MaintenanceStatus,
    Shipment,
    ShipmentStatus,
    User,
    UserRole,
    Vehicle,
    VehicleStatus,
)
from app.routers.reports import _build_pdf, _build_xlsx, build_report_data


class ReportExportTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()
        now = datetime.now(timezone.utc)
        self.manager = User(
            username="report-manager",
            full_name="Report Manager",
            email="report-manager@example.com",
            hashed_password="not-a-real-password-hash",
            role=UserRole.fleet_manager,
            is_active=True,
            created_at=now,
        )
        self.driver = User(
            username="report-driver",
            full_name="Report Driver",
            email="report-driver@example.com",
            hashed_password="not-a-real-password-hash",
            role=UserRole.driver,
            is_active=True,
            created_at=now,
        )
        self.db.add_all([self.manager, self.driver])
        self.db.flush()
        self.vehicle = Vehicle(
            vehicle_id="RPT-001",
            registration_number="RPT-001",
            vehicle_type="Truck",
            capacity=10,
            fuel_type="Diesel",
            status=VehicleStatus.active,
            assigned_driver_id=self.driver.id,
            created_at=now,
        )
        self.db.add(self.vehicle)
        self.db.flush()
        self.db.add_all([
            Shipment(
                tracking_number="RPT-SHIP-001",
                package_description="Test shipment",
                origin_name="Origin",
                origin_latitude=10,
                origin_longitude=10,
                destination_name="Destination",
                destination_latitude=11,
                destination_longitude=11,
                assigned_driver_id=self.driver.id,
                assigned_vehicle_id=self.vehicle.id,
                status=ShipmentStatus.delivered,
                created_at=now - timedelta(hours=5),
                updated_at=now,
                estimated_arrival=now - timedelta(hours=1),
                delivered_at=now - timedelta(hours=2),
            ),
            FuelRecord(
                vehicle_id=self.vehicle.id,
                liters=25,
                odometer_km=100,
                cost=2500,
                recorded_at=now - timedelta(days=1),
                created_at=now,
            ),
            MaintenanceSchedule(
                vehicle_id=self.vehicle.id,
                service_type="Oil Change",
                scheduled_at=now + timedelta(days=2),
                status=MaintenanceStatus.scheduled,
                created_by_user_id=self.manager.id,
                created_at=now,
                updated_at=now,
            ),
            DriverAttendance(
                driver_id=self.driver.id,
                attendance_date=date.today(),
                status=DriverAttendanceStatus.present,
                created_at=now,
                updated_at=now,
            ),
        ])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_report_metrics_and_excel_pdf_exports(self):
        data = build_report_data(self.db, 30, self.manager)

        self.assertEqual(data["fleet_utilization"]["total_vehicles"], 1)
        self.assertEqual(data["fuel_consumption"]["total_liters"], 25)
        self.assertEqual(data["driver_performance"][0]["delivered_shipments"], 1)
        self.assertEqual(data["delivery_performance"]["delivered_shipments"], 1)
        self.assertEqual(data["maintenance"]["total_records"], 1)

        workbook = load_workbook(BytesIO(_build_xlsx(data)), read_only=True)
        self.assertEqual(
            workbook.sheetnames,
            [
                "Fleet Utilization",
                "Fuel Consumption",
                "Driver Performance",
                "Delivery Performance",
                "Delivery Details",
                "Maintenance",
            ],
        )
        self.assertTrue(_build_pdf(data).startswith(b"%PDF-"))

    def test_dispatcher_report_excludes_sensitive_fuel_driver_and_maintenance_data(self):
        dispatcher = User(
            username="report-dispatcher",
            full_name="Report Dispatcher",
            email="report-dispatcher@example.com",
            hashed_password="not-a-real-password-hash",
            role=UserRole.dispatcher,
            is_active=True,
            created_at=datetime.now(timezone.utc),
        )

        data = build_report_data(self.db, 30, dispatcher)

        self.assertFalse(data["fuel_report_available"])
        self.assertFalse(data["driver_report_available"])
        self.assertFalse(data["maintenance_report_available"])
        self.assertEqual(data["delivery_performance"]["delivered_shipments"], 1)


if __name__ == "__main__":
    unittest.main()
