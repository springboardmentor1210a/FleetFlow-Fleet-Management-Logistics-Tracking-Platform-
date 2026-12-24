"""Server-side PDF (ReportLab) and Excel (OpenPyXL) report generator for FleetFlow."""

import io
from datetime import datetime, timezone
from typing import Dict, List, Tuple
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.models import Driver, FuelLog, MaintenanceRecord, Shipment, Vehicle


def build_report_dataset(db: Session, report_type: str) -> Tuple[str, List[str], List[List], Dict[str, str]]:
    """Collect tabular data and KPI summary for the requested report type."""
    if report_type == "fleet_utilization":
        vehicles = db.query(Vehicle).order_by(Vehicle.vehicle_code).all()
        headers = ["Vehicle ID", "Reg Number", "Type", "Fuel", "Capacity (kg)", "Odometer (km)", "Status", "City", "Health"]
        rows = [
            [
                v.vehicle_code,
                v.registration_number,
                v.vehicle_type,
                v.fuel_type,
                round(v.capacity_kg, 0),
                round(v.odometer_km, 1),
                v.current_status,
                f"{v.current_city}, {v.current_state}",
                f"{round(v.health_score or 0, 1)}%",
            ]
            for v in vehicles
        ]
        active = sum(1 for v in vehicles if v.current_status == "In Transit")
        summary = {
            "Total Vehicles": str(len(vehicles)),
            "Active In Transit": str(active),
            "Utilization Rate": f"{round((active / max(len(vehicles), 1)) * 100, 1)}%",
        }
        return "Fleet Utilization Report", headers, rows, summary

    if report_type == "fuel_consumption":
        logs = db.query(FuelLog).order_by(FuelLog.recorded_at.desc()).all()
        vehicles = {v.id: v for v in db.query(Vehicle).all()}
        headers = ["Log ID", "Vehicle", "Station City", "Liters", "Cost (INR)", "Odometer (km)", "Efficiency (km/L)", "Date"]
        rows = [
            [
                f"FL-{l.id:04d}",
                vehicles[l.vehicle_id].vehicle_code if l.vehicle_id in vehicles else str(l.vehicle_id),
                l.station_city,
                round(l.liters, 2),
                round(l.cost_inr, 2),
                round(l.odometer_km, 1),
                round(l.efficiency_kmpl, 2),
                l.recorded_at.strftime("%Y-%m-%d") if l.recorded_at else "",
            ]
            for l in logs
        ]
        total_liters = round(sum(l.liters for l in logs), 1)
        total_cost = round(sum(l.cost_inr for l in logs), 0)
        avg_eff = round(sum(l.efficiency_kmpl for l in logs) / max(len(logs), 1), 2)
        summary = {
            "Total Fuel Consumed": f"{total_liters} L",
            "Total Fuel Spend": f"INR {int(total_cost):,}",
            "Fleet Avg Efficiency": f"{avg_eff} km/L",
        }
        return "Fuel Consumption Report", headers, rows, summary

    if report_type == "driver_performance":
        drivers = db.query(Driver).order_by(Driver.driver_code).all()
        headers = ["Driver ID", "Name", "License", "Home Hub", "Status", "Attendance", "Trips", "Distance (km)", "On-Time %", "Safety"]
        rows = [
            [
                d.driver_code,
                d.full_name,
                f"{d.license_number} ({d.license_type})",
                f"{d.home_city}, {d.home_state}",
                d.status,
                d.attendance_status,
                d.total_trips,
                round(d.total_distance_km, 0),
                f"{round(d.on_time_rate, 1)}%",
                f"{round(d.safety_score, 1)}/100",
            ]
            for d in drivers
        ]
        avg_ot = round(sum(d.on_time_rate for d in drivers) / max(len(drivers), 1), 1)
        summary = {
            "Total Drivers": str(len(drivers)),
            "Average On-Time Rate": f"{avg_ot}%",
            "Total Completed Trips": str(sum(d.total_trips for d in drivers)),
        }
        return "Driver Performance Report", headers, rows, summary

    if report_type == "delivery_performance":
        shipments = db.query(Shipment).order_by(Shipment.created_at.desc()).all()
        headers = ["Tracking #", "Customer", "Origin", "Destination", "Priority", "Distance (km)", "Progress", "Status", "Est Cost (INR)"]
        rows = [
            [
                s.tracking_number,
                s.customer_name,
                s.pickup_city,
                s.delivery_city,
                s.priority,
                round(s.distance_km, 1),
                f"{round(s.progress_pct, 0)}%",
                s.status,
                round(s.estimated_cost_inr, 0),
            ]
            for s in shipments
        ]
        delivered = sum(1 for s in shipments if s.status == "Delivered")
        delayed = sum(1 for s in shipments if s.status == "Delayed")
        summary = {
            "Total Shipments": str(len(shipments)),
            "Delivered": str(delivered),
            "Delayed": str(delayed),
        }
        return "Delivery Performance Report", headers, rows, summary

    # Default: maintenance
    records = db.query(MaintenanceRecord).order_by(MaintenanceRecord.scheduled_date.desc()).all()
    vehicles = {v.id: v for v in db.query(Vehicle).all()}
    headers = ["Ticket ID", "Vehicle", "Category", "Severity", "Status", "Scheduled Date", "Cost (INR)", "Service Center"]
    rows = [
        [
            m.maintenance_code,
            vehicles[m.vehicle_id].vehicle_code if m.vehicle_id in vehicles else str(m.vehicle_id),
            m.category,
            m.severity,
            m.status,
            str(m.scheduled_date),
            round(m.cost_inr, 0),
            m.service_center,
        ]
        for m in records
    ]
    total_cost = round(sum(m.cost_inr for m in records), 0)
    summary = {
        "Total Maintenance Tickets": str(len(records)),
        "Completed": str(sum(1 for m in records if m.status == "Completed")),
        "Total Service Spend": f"INR {int(total_cost):,}",
    }
    return "Vehicle Maintenance Report", headers, rows, summary


def export_report_pdf(db: Session, report_type: str) -> bytes:
    title, headers, rows, summary = build_report_dataset(db, report_type)
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=landscape(A4), topMargin=28, bottomMargin=28, leftMargin=24, rightMargin=24)
    styles = getSampleStyleSheet()
    elements = []

    header_style = styles["Title"]
    header_style.textColor = colors.HexColor("#4C1D95")
    elements.append(Paragraph(f"FleetFlow — {title}", header_style))
    elements.append(
        Paragraph(
            f"Generated UTC: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')} | Scope: India Logistics Operations",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 12))

    # Summary bar
    summary_text = "  |  ".join(f"<b>{k}:</b> {v}" for k, v in summary.items())
    elements.append(Paragraph(summary_text, styles["Normal"]))
    elements.append(Spacer(1, 14))

    table_data = [headers] + (rows if rows else [["No records found"] + [""] * (len(headers) - 1)])
    table = Table(table_data, repeatRows=1)
    table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#6D28D9")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 9),
            ("FONTSIZE", (0, 1), (-1, -1), 8),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F5F3FF")]),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#DDD6FE")),
            ("ALIGN", (0, 0), (-1, -1), "LEFT"),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ])
    )
    elements.append(table)
    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()


def export_report_excel(db: Session, report_type: str) -> bytes:
    title, headers, rows, summary = build_report_dataset(db, report_type)
    wb = Workbook()
    ws = wb.active
    ws.title = title[:31]

    # Title Banner
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
    ws["A1"] = f"FleetFlow — {title}"
    ws["A1"].font = Font(name="Calibri", size=14, bold=True, color="4C1D95")

    ws["A2"] = f"Generated UTC: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}"
    ws["A2"].font = Font(size=10, italic=True, color="6B7280")

    # Summary row
    col_idx = 1
    for k, v in summary.items():
        ws.cell(row=3, column=col_idx, value=f"{k}: {v}").font = Font(bold=True, color="5B21B6")
        col_idx += 2

    # Headers
    header_fill = PatternFill(start_color="6D28D9", end_color="6D28D9", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    for c, h in enumerate(headers, start=1):
        cell = ws.cell(row=5, column=c, value=h)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")

    # Data rows
    alt_fill = PatternFill(start_color="F5F3FF", end_color="F5F3FF", fill_type="solid")
    for r_idx, row in enumerate(rows, start=6):
        for c_idx, val in enumerate(row, start=1):
            cell = ws.cell(row=r_idx, column=c_idx, value=val)
            if r_idx % 2 == 1:
                cell.fill = alt_fill

    # Auto-fit columns
    for col in ws.columns:
        max_len = 0
        col_letter = col[0].column_letter if hasattr(col[0], "column_letter") else None
        if not col_letter:
            continue
        for cell in col:
            val_str = str(cell.value or "")
            if len(val_str) > max_len and cell.row >= 5:
                max_len = len(val_str)
        ws.column_dimensions[col_letter].width = min(max(max_len + 4, 14), 38)

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output.getvalue()
