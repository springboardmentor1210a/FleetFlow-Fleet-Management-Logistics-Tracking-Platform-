from datetime import date, datetime, timedelta, timezone
from io import BytesIO
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import require_roles
from app.models import (
    DriverAttendance,
    FuelRecord,
    MaintenanceSchedule,
    Shipment,
    ShipmentStatus,
    User,
    UserRole,
    Vehicle,
    VehicleStatus,
)

router = APIRouter(prefix="/api/reports", tags=["Reports"])
REPORT_ROLES = (UserRole.administrator, UserRole.fleet_manager, UserRole.dispatcher)
MANAGEMENT_ROLES = (UserRole.administrator, UserRole.fleet_manager)
VEHICLE_STATUSES = (
    VehicleStatus.active,
    VehicleStatus.in_transit,
    VehicleStatus.maintenance,
    VehicleStatus.idle,
)
SHIPMENT_STATUSES = (
    ShipmentStatus.created,
    ShipmentStatus.assigned,
    ShipmentStatus.in_transit,
    ShipmentStatus.delayed,
    ShipmentStatus.delivered,
    ShipmentStatus.cancelled,
)


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def build_report_data(db: Session, days: int, user: User) -> dict:
    now = datetime.now(timezone.utc)
    cutoff = datetime.min.replace(tzinfo=timezone.utc) if days == 0 else now - timedelta(days=days)
    start_date = date.min if days == 0 else cutoff.date()
    vehicles = db.query(Vehicle).order_by(Vehicle.vehicle_id).all()
    shipments = db.query(Shipment).options(
        joinedload(Shipment.assigned_driver),
        joinedload(Shipment.assigned_vehicle),
    ).all()
    period_shipments = [shipment for shipment in shipments if shipment.created_at and _utc(shipment.created_at) >= cutoff]

    vehicle_status_counts = [
        {
            "status": vehicle_status.value,
            "count": sum(vehicle.status == vehicle_status for vehicle in vehicles),
        }
        for vehicle_status in VEHICLE_STATUSES
    ]
    active_and_transit = sum(vehicle.status in (VehicleStatus.active, VehicleStatus.in_transit) for vehicle in vehicles)
    fleet = {
        "total_vehicles": len(vehicles),
        "active_vehicles": sum(vehicle.status == VehicleStatus.active for vehicle in vehicles),
        "in_transit_vehicles": sum(vehicle.status == VehicleStatus.in_transit for vehicle in vehicles),
        "maintenance_vehicles": sum(vehicle.status == VehicleStatus.maintenance for vehicle in vehicles),
        "idle_vehicles": sum(vehicle.status == VehicleStatus.idle for vehicle in vehicles),
        "utilization_percent": round(active_and_transit / len(vehicles) * 100) if vehicles else 0,
        "by_status": vehicle_status_counts,
    }

    can_view_sensitive_reports = user.role in MANAGEMENT_ROLES
    fuel_records = []
    fuel = {"record_count": 0, "total_liters": 0.0, "total_cost": 0.0, "by_vehicle": []}
    driver_performance = []
    maintenance_records = []
    maintenance = {
        "total_records": 0,
        "scheduled_count": 0,
        "in_progress_count": 0,
        "completed_count": 0,
        "overdue_count": 0,
        "records": maintenance_records,
    }
    if can_view_sensitive_reports:
        fuel_records = (
            db.query(FuelRecord)
            .options(joinedload(FuelRecord.vehicle))
            .order_by(FuelRecord.recorded_at.asc())
            .all()
        )
        fuel_records = [record for record in fuel_records if _utc(record.recorded_at) >= cutoff]
        fuel_by_vehicle = {}
        for record in fuel_records:
            row = fuel_by_vehicle.setdefault(record.vehicle_id, {
                "vehicle_code": record.vehicle.vehicle_id,
                "registration_number": record.vehicle.registration_number,
                "fuel_type": record.vehicle.fuel_type,
                "fill_count": 0,
                "liters": 0.0,
                "cost": 0.0,
                "minimum_odometer_km": record.odometer_km,
                "maximum_odometer_km": record.odometer_km,
            })
            row["fill_count"] += 1
            row["liters"] += record.liters
            row["cost"] += record.cost
            row["minimum_odometer_km"] = min(row["minimum_odometer_km"], record.odometer_km)
            row["maximum_odometer_km"] = max(row["maximum_odometer_km"], record.odometer_km)
        fuel_rows = []
        for row in fuel_by_vehicle.values():
            distance = max(0.0, row["maximum_odometer_km"] - row["minimum_odometer_km"])
            fuel_rows.append({
                **row,
                "liters": round(row["liters"], 2),
                "cost": round(row["cost"], 2),
                "distance_km": round(distance, 1),
                "efficiency_km_per_liter": round(distance / row["liters"], 2) if distance and row["liters"] else None,
            })
        fuel = {
            "record_count": len(fuel_records),
            "total_liters": round(sum(record.liters for record in fuel_records), 2),
            "total_cost": round(sum(record.cost for record in fuel_records), 2),
            "by_vehicle": sorted(fuel_rows, key=lambda row: row["vehicle_code"]),
        }

        attendance_records = db.query(DriverAttendance).filter(
            DriverAttendance.attendance_date >= start_date
        ).all()
        attendance_by_driver = {}
        for record in attendance_records:
            entry = attendance_by_driver.setdefault(record.driver_id, {"days": 0, "present_or_late": 0})
            entry["days"] += 1
            entry["present_or_late"] += record.status.value in ("Present", "Late")

        drivers = db.query(User).filter(User.role == UserRole.driver).order_by(User.full_name).all()
        for driver in drivers:
            driver_shipments = [
                shipment for shipment in period_shipments
                if shipment.assigned_driver_id == driver.id
            ]
            delivered = [
                shipment for shipment in driver_shipments
                if shipment.status == ShipmentStatus.delivered
                and shipment.delivered_at is not None
                and _utc(shipment.delivered_at) >= cutoff
            ]
            eligible = [
                shipment for shipment in delivered
                if shipment.estimated_arrival is not None
            ]
            on_time = sum(_utc(shipment.delivered_at) <= _utc(shipment.estimated_arrival) for shipment in eligible)
            attendance = attendance_by_driver.get(driver.id, {"days": 0, "present_or_late": 0})
            driver_performance.append({
                "driver_id": f"DRV-{driver.id:04d}",
                "driver_name": driver.full_name,
                "active": driver.is_active,
                "assigned_shipments": len(driver_shipments),
                "delivered_shipments": len(delivered),
                "on_time_deliveries": on_time,
                "on_time_rate_percent": round(on_time / len(eligible) * 100) if eligible else None,
                "attendance_days": attendance["days"],
                "attendance_present_or_late": attendance["present_or_late"],
                "attendance_rate_percent": round(attendance["present_or_late"] / attendance["days"] * 100) if attendance["days"] else None,
            })

        maintenance_records = (
            db.query(MaintenanceSchedule)
            .options(joinedload(MaintenanceSchedule.vehicle))
            .order_by(MaintenanceSchedule.scheduled_at.desc())
            .all()
        )
        maintenance_records = [
            schedule for schedule in maintenance_records
            if _utc(schedule.scheduled_at) >= cutoff
            or (schedule.completed_at is not None and _utc(schedule.completed_at) >= cutoff)
        ]
        maintenance = {
            "total_records": len(maintenance_records),
            "scheduled_count": sum(schedule.status.value == "Scheduled" for schedule in maintenance_records),
            "in_progress_count": sum(schedule.status.value == "In Progress" for schedule in maintenance_records),
            "completed_count": sum(schedule.status.value == "Completed" for schedule in maintenance_records),
            "overdue_count": sum(
                schedule.status.value == "Scheduled" and _utc(schedule.scheduled_at) < now
                for schedule in maintenance_records
            ),
            "records": [{
                "vehicle_code": schedule.vehicle.vehicle_id,
                "registration_number": schedule.vehicle.registration_number,
                "service_type": schedule.service_type,
                "scheduled_at": _utc(schedule.scheduled_at).isoformat(),
                "status": schedule.status.value,
                "completed_at": _utc(schedule.completed_at).isoformat() if schedule.completed_at else None,
                "notes": schedule.notes or "",
            } for schedule in maintenance_records],
        }

    delivered_period = [
        shipment for shipment in period_shipments
        if shipment.status == ShipmentStatus.delivered
        and shipment.delivered_at is not None
        and _utc(shipment.delivered_at) >= cutoff
    ]
    eligible_deliveries = [
        shipment for shipment in delivered_period
        if shipment.estimated_arrival is not None
    ]
    on_time_deliveries = sum(
        _utc(shipment.delivered_at) <= _utc(shipment.estimated_arrival)
        for shipment in eligible_deliveries
    )
    durations = [
        (_utc(shipment.delivered_at) - _utc(shipment.created_at)).total_seconds() / 3600
        for shipment in delivered_period
        if shipment.created_at is not None
    ]
    delivery_records = []
    for shipment in period_shipments:
        completed_at = _utc(shipment.delivered_at) if shipment.delivered_at else None
        eta = _utc(shipment.estimated_arrival) if shipment.estimated_arrival else None
        delivery_records.append({
            "tracking_number": shipment.tracking_number,
            "origin": shipment.origin_name,
            "destination": shipment.destination_name,
            "driver": shipment.assigned_driver.full_name if shipment.assigned_driver else "",
            "vehicle": shipment.assigned_vehicle.vehicle_id if shipment.assigned_vehicle else "",
            "status": shipment.status.value,
            "estimated_arrival": eta.isoformat() if eta else None,
            "delivered_at": completed_at.isoformat() if completed_at else None,
            "on_time": completed_at <= eta if completed_at and eta else None,
        })
    delivery = {
        "total_shipments": len(period_shipments),
        "delivered_shipments": len(delivered_period),
        "delayed_shipments": sum(shipment.status == ShipmentStatus.delayed for shipment in period_shipments),
        "cancelled_shipments": sum(shipment.status == ShipmentStatus.cancelled for shipment in period_shipments),
        "on_time_deliveries": on_time_deliveries,
        "on_time_rate_percent": round(on_time_deliveries / len(eligible_deliveries) * 100) if eligible_deliveries else None,
        "average_delivery_hours": round(sum(durations) / len(durations), 1) if durations else None,
        "records": delivery_records,
        "status_distribution": [{
            "status": shipment_status.value,
            "count": sum(shipment.status == shipment_status for shipment in period_shipments),
        } for shipment_status in SHIPMENT_STATUSES],
    }
    return {
        "period_days": days,
        "period_start": cutoff.isoformat(),
        "period_end": now.isoformat(),
        "fleet_utilization": fleet,
        "fuel_consumption": fuel,
        "fuel_report_available": can_view_sensitive_reports,
        "driver_performance": driver_performance,
        "driver_report_available": can_view_sensitive_reports,
        "delivery_performance": delivery,
        "maintenance": maintenance,
        "maintenance_report_available": can_view_sensitive_reports,
    }


def _export_rows(data: dict) -> list[tuple[str, list[list[object]]]]:
    fleet = data["fleet_utilization"]
    fuel = data["fuel_consumption"]
    delivery = data["delivery_performance"]
    maintenance = data["maintenance"]
    sheets = [
        ("Fleet Utilization", [
            ["Metric", "Value"],
            ["Total vehicles", fleet["total_vehicles"]],
            ["Fleet utilization (%)", fleet["utilization_percent"]],
            *[[row["status"], row["count"]] for row in fleet["by_status"]],
        ]),
        ("Fuel Consumption", [
            ["Vehicle", "Registration", "Fuel type", "Fills", "Liters", "Cost", "Distance km", "Efficiency km/L"],
            *[[
                row["vehicle_code"], row["registration_number"], row["fuel_type"], row["fill_count"],
                row["liters"], row["cost"], row["distance_km"], row["efficiency_km_per_liter"],
            ] for row in fuel["by_vehicle"]],
            ["TOTAL", "", "", fuel["record_count"], fuel["total_liters"], fuel["total_cost"], "", ""],
        ] if data["fuel_report_available"] else [["Fuel report", "Not available for this role"]]),
        ("Driver Performance", [
            ["Driver ID", "Driver", "Assigned", "Delivered", "On-time (%)", "Attendance days", "Present/Late", "Attendance (%)"],
            *[[
                row["driver_id"], row["driver_name"], row["assigned_shipments"], row["delivered_shipments"],
                row["on_time_rate_percent"], row["attendance_days"], row["attendance_present_or_late"],
                row["attendance_rate_percent"],
            ] for row in data["driver_performance"]],
        ] if data["driver_report_available"] else [["Driver report", "Not available for this role"]]),
        ("Delivery Performance", [
            ["Metric", "Value"],
            ["Shipments created in period", delivery["total_shipments"]],
            ["Delivered in period", delivery["delivered_shipments"]],
            ["Delayed", delivery["delayed_shipments"]],
            ["Cancelled", delivery["cancelled_shipments"]],
            ["On-time rate (%)", delivery["on_time_rate_percent"]],
            ["Average delivery time (hours)", delivery["average_delivery_hours"]],
            *[[row["status"], row["count"]] for row in delivery["status_distribution"]],
        ]),
        ("Delivery Details", [
            ["Tracking", "Origin", "Destination", "Driver", "Vehicle", "Status", "ETA", "Delivered", "On time"],
            *[[
                row["tracking_number"], row["origin"], row["destination"], row["driver"], row["vehicle"],
                row["status"], row["estimated_arrival"], row["delivered_at"], row["on_time"],
            ] for row in delivery["records"]],
        ]),
        ("Maintenance", [
            ["Vehicle", "Registration", "Service", "Scheduled", "Status", "Completed", "Notes"],
            *[[
                row["vehicle_code"], row["registration_number"], row["service_type"], row["scheduled_at"],
                row["status"], row["completed_at"], row["notes"],
            ] for row in maintenance["records"]],
        ] if data["maintenance_report_available"] else [["Maintenance report", "Not available for this role"]]),
    ]
    return sheets


def _build_xlsx(data: dict) -> bytes:
    workbook = Workbook()
    workbook.remove(workbook.active)
    for sheet_name, rows in _export_rows(data):
        sheet = workbook.create_sheet(sheet_name)
        for row in rows:
            sheet.append([
                f"'{value}" if isinstance(value, str) and value.startswith(("=", "+", "-", "@", "\t", "\r")) else value
                for value in row
            ])
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="12366B")
            cell.alignment = Alignment(wrap_text=True)
        for column_cells in sheet.columns:
            width = min(max(max(len(str(cell.value or "")) for cell in column_cells) + 2, 12), 42)
            sheet.column_dimensions[column_cells[0].column_letter].width = width
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _build_pdf(data: dict) -> bytes:
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "FleetFlowTitle", parent=styles["Title"], textColor=colors.HexColor("#12366B"),
        alignment=TA_CENTER, fontSize=18, spaceAfter=5,
    )
    section_style = ParagraphStyle(
        "FleetFlowSection", parent=styles["Heading2"], textColor=colors.HexColor("#12366B"),
        fontSize=12, spaceBefore=10, spaceAfter=5,
    )
    story = [
        Paragraph("FleetFlow Reports", title_style),
        Paragraph(
            "Period: All available history" if data["period_days"] == 0 else
            f"Period: {data['period_start'][:10]} to {data['period_end'][:10]} "
            f"({data['period_days']} days)",
            styles["Normal"],
        ),
        Spacer(1, 5 * mm),
    ]
    body_style = ParagraphStyle(
        "FleetFlowCell", parent=styles["BodyText"], fontName="Helvetica",
        fontSize=6.5, leading=8, wordWrap="CJK",
    )
    header_style = ParagraphStyle(
        "FleetFlowHeader", parent=body_style, fontName="Helvetica-Bold",
        textColor=colors.white,
    )
    page_width = landscape(A4)[0] - 20 * mm
    for sheet_name, rows in _export_rows(data):
        story.append(Paragraph(sheet_name, section_style))
        safe_rows = [
            [
                Paragraph(escape(str(value) if value is not None else "—"), header_style if row_index == 0 else body_style)
                for value in row
            ]
            for row_index, row in enumerate(rows)
        ]
        table = Table(
            safe_rows,
            colWidths=[page_width / len(rows[0])] * len(rows[0]),
            repeatRows=1,
            hAlign="LEFT",
        )
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#12366B")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7),
            ("LEADING", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#A9C2E4")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#EEF4FC")]),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(table)
        story.append(Spacer(1, 3 * mm))
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=10 * mm,
        leftMargin=10 * mm,
        topMargin=10 * mm,
        bottomMargin=10 * mm,
        title="FleetFlow Reports",
    )
    document.build(story)
    return buffer.getvalue()


@router.get("/analytics")
def reports_analytics(
    days: int = Query(default=30, ge=0, le=3650),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*REPORT_ROLES)),
):
    return build_report_data(db, days, user)


@router.get("/export")
def export_reports(
    format: str = Query(pattern="^(xlsx|pdf)$"),
    days: int = Query(default=30, ge=0, le=3650),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*REPORT_ROLES)),
):
    data = build_report_data(db, days, user)
    date_stamp = date.today().isoformat()
    if format == "xlsx":
        return Response(
            content=_build_xlsx(data),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="fleetflow-reports-{date_stamp}.xlsx"'},
        )
    if format == "pdf":
        return Response(
            content=_build_pdf(data),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="fleetflow-reports-{date_stamp}.pdf"'},
        )
    raise HTTPException(status_code=422, detail="Export format must be xlsx or pdf")
