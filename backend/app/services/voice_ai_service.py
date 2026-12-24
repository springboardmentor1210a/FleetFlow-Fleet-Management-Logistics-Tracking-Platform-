"""Grounded AI Voice Assistant NLU & Live FleetFlow Database Query Service.

Every statistic, vehicle status, shipment update, maintenance alert, and driver metric
is queried directly from the FleetFlow SQLAlchemy database and analytical services.
Never fabricates fake vehicle registrations, delivery stats, or tracking data.
"""

from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.models import (
    Driver,
    FuelLog,
    MaintenanceRecord,
    Notification,
    Shipment,
    Trip,
    Vehicle,
)
from app.services.ai_engine import (
    generate_fuel_insights,
    generate_operational_recommendations,
    predict_shipment_delay,
    predict_vehicle_maintenance,
)
from app.services.india_geo import INDIA_CITIES
from app.tasks.celery_app import get_celery_health


def _norm_alnum(text: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (text or "").upper())


def _extract_vehicle_match(query: str, vehicles: List[Vehicle]) -> Optional[Vehicle]:
    """Match a vehicle by registration number or vehicle code (handles spaces/hyphens flexibly)."""
    q_norm = _norm_alnum(query)
    if not q_norm:
        return None

    # Exact or substring match against existing vehicles in DB
    for v in vehicles:
        reg_norm = _norm_alnum(v.registration_number)
        code_norm = _norm_alnum(v.vehicle_code)
        if reg_norm and reg_norm in q_norm:
            return v
        if code_norm and code_norm in q_norm:
            return v

    # Partial plate tail match (e.g. "4821" or "9014") if user says "vehicle 4821"
    digits_match = re.findall(r"\b\d{4}\b", query)
    for d in digits_match:
        for v in vehicles:
            if v.registration_number.endswith(d):
                return v
    return None


def _extract_plate_candidate(query: str) -> Optional[str]:
    """Detect if user asked about an Indian registration plate or vehicle code not in DB."""
    plate_pattern = re.search(
        r"\b([A-Z]{2}[\s-]?\d{1,2}[\s-]?[A-Z]{1,3}[\s-]?\d{3,4}|VH[\s-]?[A-Z]{2}[\s-]?\d{1,4})\b",
        query.upper(),
    )
    if plate_pattern:
        return plate_pattern.group(1).strip()
    return None


def _extract_tracking_candidate(query: str) -> Optional[str]:
    m = re.search(r"\b(FF[\s-]?IN[\s-]?\d{3,6})\b", query.upper())
    return m.group(1).replace(" ", "-") if m else None


def _extract_city_match(query: str) -> Optional[str]:
    q_lower = query.lower()
    for city_key, city_info in INDIA_CITIES.items():
        if city_key in q_lower or city_info["city"].lower() in q_lower:
            return city_info["city"]
    return None


def _build_response(
    *,
    intent: str,
    reply_text: str,
    speech_text: str,
    data_source: str = "live_database",
    cards: Optional[List[Dict[str, Any]]] = None,
    suggestions: Optional[List[str]] = None,
    action_link: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    return {
        "intent": intent,
        "reply_text": reply_text,
        "speech_text": speech_text,
        "data_source": data_source,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "cards": cards or [],
        "suggestions": suggestions or [
            "How many vehicles are currently active?",
            "Show me delayed deliveries",
            "Which vehicles are available?",
            "Any maintenance alerts?",
        ],
        "action_link": action_link,
    }


def process_voice_query(db: Session, message: str, user_role: str = "Administrator", user_name: str = "Operator") -> Dict[str, Any]:
    """Resolve a natural-language voice/text question strictly against live FleetFlow DB records."""
    query = (message or "").strip()
    q = query.lower()

    if not query:
        return _build_response(
            intent="empty_query",
            reply_text="I did not catch a question. Try asking about active vehicles, delayed deliveries, maintenance alerts, or a specific vehicle number.",
            speech_text="I did not catch a question. Please ask about your fleet, shipments, drivers, or maintenance.",
            data_source="live_database",
        )

    vehicles = db.query(Vehicle).order_by(Vehicle.id.asc()).all()
    shipments = db.query(Shipment).order_by(Shipment.id.desc()).all()
    drivers = db.query(Driver).order_by(Driver.id.asc()).all()
    maint_records = db.query(MaintenanceRecord).order_by(MaintenanceRecord.scheduled_date.asc()).all()
    fuel_logs = db.query(FuelLog).order_by(FuelLog.id.desc()).all()
    trips = db.query(Trip).order_by(Trip.id.desc()).all()
    unread_notifs = db.query(Notification).filter(Notification.is_read == False).order_by(Notification.created_at.desc()).all()  # noqa: E712

    # 1. Specific Shipment Tracking Number Lookup
    tracking_candidate = _extract_tracking_candidate(query)
    if tracking_candidate:
        target_norm = _norm_alnum(tracking_candidate)
        shipment = next((s for s in shipments if _norm_alnum(s.tracking_number) == target_norm), None)
        if not shipment:
            sample_codes = ", ".join(s.tracking_number for s in shipments[:4]) or "none registered"
            return _build_response(
                intent="shipment_not_found",
                reply_text=f"No shipment with tracking number **{tracking_candidate}** exists in FleetFlow right now. Current tracking IDs include: {sample_codes}.",
                speech_text=f"I could not find shipment {tracking_candidate} in the FleetFlow database.",
                data_source="live_database_not_found",
                action_link={"label": "View Shipments", "to": "/shipments"},
            )

        veh_txt = f" on vehicle {shipment.vehicle.vehicle_code} ({shipment.vehicle.registration_number})" if shipment.vehicle else ""
        drv_txt = f" driven by {shipment.driver.full_name}" if shipment.driver else ""
        delay_txt = f" Delay reason: {shipment.delay_reason}." if shipment.delay_reason else ""
        reply = (
            f"Shipment **{shipment.tracking_number}** for **{shipment.customer_name}** "
            f"({shipment.pickup_city} → {shipment.delivery_city}) is currently **{shipment.status}** "
            f"at **{shipment.progress_pct:.0f}%** progress{veh_txt}{drv_txt}.{delay_txt}"
        )
        speech = (
            f"Shipment {shipment.tracking_number} from {shipment.pickup_city} to {shipment.delivery_city} "
            f"is currently {shipment.status} at {shipment.progress_pct:.0f} percent progress.{delay_txt}"
        )
        return _build_response(
            intent="shipment_status",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "Tracking ID", "value": shipment.tracking_number},
                {"label": "Status", "value": shipment.status},
                {"label": "Corridor", "value": f"{shipment.pickup_city} → {shipment.delivery_city}"},
                {"label": "Progress", "value": f"{shipment.progress_pct:.0f}%"},
            ],
            action_link={"label": "Track in Shipments", "to": "/shipments"},
        )

    # 2. Specific Vehicle Registration / Vehicle Code Lookup
    matched_vehicle = _extract_vehicle_match(query, vehicles)
    plate_candidate = _extract_plate_candidate(query)

    if matched_vehicle:
        drv = matched_vehicle.assigned_driver.full_name if matched_vehicle.assigned_driver else "Unassigned"
        active_ship = next(
            (s for s in shipments if s.vehicle_id == matched_vehicle.id and s.status in ("Assigned", "In Transit", "Delayed")),
            None,
        )
        ship_info = (
            f" Carrying shipment {active_ship.tracking_number} ({active_ship.pickup_city} → {active_ship.delivery_city}, {active_ship.status})."
            if active_ship
            else ""
        )
        reply = (
            f"Vehicle **{matched_vehicle.vehicle_code}** (**{matched_vehicle.registration_number}**, {matched_vehicle.make_model}) "
            f"is currently **{matched_vehicle.current_status}** in **{matched_vehicle.current_city}, {matched_vehicle.current_state}** "
            f"at **{matched_vehicle.current_speed_kmph:.0f} km/h**. Fuel: **{matched_vehicle.current_fuel_level_pct:.0f}%**, "
            f"Health score: **{matched_vehicle.health_score:.0f}/100**, Driver: **{drv}**.{ship_info}"
        )
        speech = (
            f"Vehicle {matched_vehicle.registration_number} is currently {matched_vehicle.current_status} "
            f"in {matched_vehicle.current_city}, {matched_vehicle.current_state}, moving at {matched_vehicle.current_speed_kmph:.0f} kilometers per hour, "
            f"with {matched_vehicle.current_fuel_level_pct:.0f} percent fuel and a health score of {matched_vehicle.health_score:.0f} out of 100."
        )
        return _build_response(
            intent="vehicle_status",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "Vehicle", "value": f"{matched_vehicle.vehicle_code} ({matched_vehicle.registration_number})"},
                {"label": "Status", "value": matched_vehicle.current_status},
                {"label": "Location", "value": f"{matched_vehicle.current_city}, {matched_vehicle.current_state}"},
                {"label": "Health / Fuel", "value": f"{matched_vehicle.health_score:.0f}/100 • {matched_vehicle.current_fuel_level_pct:.0f}%"},
            ],
            action_link={"label": "View Live Map", "to": "/tracking"},
        )

    if plate_candidate or (
        any(w in q for w in ("status of vehicle", "vehicle status", "find vehicle", "locate vehicle"))
        and not any(w in q for w in ("available", "active", "all vehicles", "how many"))
    ):
        sample_plates = ", ".join(f"{v.registration_number} ({v.vehicle_code})" for v in vehicles[:4]) or "none registered"
        asked = plate_candidate or "that vehicle"
        return _build_response(
            intent="vehicle_not_found",
            reply_text=(
                f"I checked your live FleetFlow database, and **{asked}** is not registered in the fleet. "
                f"Currently registered vehicles include: {sample_plates}."
            ),
            speech_text=(
                f"I checked the FleetFlow database, and {asked} is not registered in your fleet. "
                f"Would you like to check one of your registered vehicles such as {vehicles[0].registration_number if vehicles else 'a listed vehicle'}?"
            ),
            data_source="live_database_not_found",
            cards=[{"label": v.vehicle_code, "value": f"{v.registration_number} • {v.current_status}"} for v in vehicles[:4]],
            action_link={"label": "Open Fleet Registry", "to": "/fleet"},
        )

    # 3. Greeting / Help
    if re.search(r"^(hi|hello|hey|good morning|good afternoon|good evening)\b", q) or any(
        phrase in q for phrase in ("what can you do", "help me", "how do you work")
    ):
        first = (user_name or "Operator").split(" ")[0]
        return _build_response(
            intent="greeting",
            reply_text=(
                f"Hello {first}! I am your **FleetFlow AI Voice Assistant**, connected directly to your live fleet, shipment, driver, and maintenance data. "
                "Ask me about active vehicles, delayed deliveries, available trucks, driver metrics, fuel efficiency, or maintenance alerts."
            ),
            speech_text=(
                f"Hello {first}. I am the FleetFlow AI Voice Assistant, connected to your live database. "
                "Ask me about active vehicles, delayed deliveries, available trucks, or maintenance alerts."
            ),
            cards=[
                {"label": "Fleet Size", "value": f"{len(vehicles)} Vehicles"},
                {"label": "Shipments", "value": f"{len(shipments)} Tracked"},
                {"label": "Drivers", "value": f"{len(drivers)} Registered"},
                {"label": "Unread Alerts", "value": f"{len(unread_notifs)} Open"},
            ],
        )

    # 4. Delayed Deliveries / Shipments
    if any(w in q for w in ("delay", "delayed", "late", "overdue delivery", "bottleneck")):
        delayed = [s for s in shipments if s.status == "Delayed"]
        if not delayed:
            return _build_response(
                intent="delayed_deliveries",
                reply_text="Good news — there are **0 delayed deliveries** in the FleetFlow database right now.",
                speech_text="Good news. There are currently zero delayed deliveries in your fleet.",
                cards=[{"label": "Delayed Shipments", "value": "0"}],
                action_link={"label": "Open Shipments", "to": "/shipments"},
            )

        summary_lines = [
            f"• **{s.tracking_number}** ({s.pickup_city} → {s.delivery_city}) — {s.customer_name} ({s.progress_pct:.0f}%): {s.delay_reason or 'Delay flagged'}"
            for s in delayed[:5]
        ]
        spoken_items = ", ".join(
            f"{s.tracking_number} from {s.pickup_city} to {s.delivery_city}" for s in delayed[:3]
        )
        return _build_response(
            intent="delayed_deliveries",
            reply_text=f"I found **{len(delayed)} delayed delivery** record(s) in your database:\n" + "\n".join(summary_lines),
            speech_text=f"I found {len(delayed)} delayed {'delivery' if len(delayed) == 1 else 'deliveries'}: {spoken_items}. {delayed[0].delay_reason or ''}".strip(),
            cards=[
                {
                    "label": s.tracking_number,
                    "value": f"{s.pickup_city} → {s.delivery_city} • {s.progress_pct:.0f}%",
                    "sub": s.delay_reason or "Delayed",
                }
                for s in delayed[:4]
            ],
            action_link={"label": "Inspect Delayed Shipments", "to": "/shipments"},
        )

    # 5. Available Vehicles
    if any(w in q for w in ("available vehicle", "available truck", "which vehicles are available", "idle vehicle", "free vehicle", "ready vehicle")):
        avail = [v for v in vehicles if v.current_status == "Available"]
        if not avail:
            return _build_response(
                intent="available_vehicles",
                reply_text="There are currently **0 available vehicles** — all registered fleet units are either in transit or under maintenance.",
                speech_text="There are currently zero available vehicles in your fleet.",
                cards=[{"label": "Available Vehicles", "value": "0"}],
                action_link={"label": "Open Fleet", "to": "/fleet"},
            )

        lines = [
            f"• **{v.vehicle_code}** ({v.registration_number}) — {v.vehicle_type} in **{v.current_city}** ({v.capacity_kg:,.0f} kg, {v.fuel_type})"
            for v in avail[:6]
        ]
        spoken = ", ".join(f"{v.vehicle_code} in {v.current_city}" for v in avail[:4])
        return _build_response(
            intent="available_vehicles",
            reply_text=f"There are **{len(avail)} available vehicle(s)** ready for dispatch:\n" + "\n".join(lines),
            speech_text=f"There are {len(avail)} available vehicles ready for dispatch: {spoken}.",
            cards=[
                {"label": v.vehicle_code, "value": f"{v.registration_number} • {v.current_city}", "sub": f"{v.vehicle_type} ({v.fuel_type})"}
                for v in avail[:4]
            ],
            action_link={"label": "Assign in Fleet", "to": "/fleet"},
        )

    # 6. Active / In-Transit Vehicles & Fleet Count
    if any(w in q for w in ("active vehicle", "vehicles are active", "vehicles in transit", "how many vehicle", "fleet status", "fleet summary", "utilization")):
        total = len(vehicles)
        in_transit = [v for v in vehicles if v.current_status == "In Transit"]
        available = [v for v in vehicles if v.current_status == "Available"]
        maint = [v for v in vehicles if v.current_status == "Maintenance"]
        util_pct = round((len(in_transit) / max(total, 1)) * 100, 1)

        corridor_preview = ", ".join(f"{v.vehicle_code} near {v.current_city}" for v in in_transit[:4]) or "none in transit"
        reply = (
            f"Currently **{len(in_transit)} vehicle(s) are active (In Transit)** out of **{total}** total vehicles "
            f"(**{util_pct}%** fleet utilization). Additionally, **{len(available)}** are Available and **{len(maint)}** are in Maintenance.\n"
            f"Active units: {corridor_preview}."
        )
        speech = (
            f"Here is your live fleet status. Currently {len(in_transit)} vehicles are active in transit out of {total} total vehicles, "
            f"which is {util_pct} percent fleet utilization. {len(available)} vehicles are available, and {len(maint)} are in maintenance."
        )
        return _build_response(
            intent="active_vehicles",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "Active (In Transit)", "value": str(len(in_transit))},
                {"label": "Available", "value": str(len(available))},
                {"label": "Maintenance", "value": str(len(maint))},
                {"label": "Utilization", "value": f"{util_pct}%"},
            ],
            action_link={"label": "Open Live Tracking", "to": "/tracking"},
        )

    # 7. City-specific Vehicles or Shipments
    matched_city = _extract_city_match(query)
    if matched_city:
        city_vehicles = [v for v in vehicles if v.current_city.lower() == matched_city.lower()]
        city_shipments = [
            s for s in shipments
            if s.pickup_city.lower() == matched_city.lower() or s.delivery_city.lower() == matched_city.lower()
        ]
        reply = (
            f"In **{matched_city}**, FleetFlow currently shows **{len(city_vehicles)} vehicle(s)** positioned there and "
            f"**{len(city_shipments)} shipment(s)** linked to this hub."
        )
        if city_vehicles:
            reply += "\nVehicles: " + ", ".join(f"{v.vehicle_code} ({v.registration_number}, {v.current_status})" for v in city_vehicles[:4])
        if city_shipments:
            reply += "\nShipments: " + ", ".join(f"{s.tracking_number} ({s.pickup_city} → {s.delivery_city}, {s.status})" for s in city_shipments[:4])
        speech = (
            f"In {matched_city}, there are {len(city_vehicles)} vehicles currently located there and "
            f"{len(city_shipments)} shipments connected to that hub."
        )
        return _build_response(
            intent="city_operations",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": f"{matched_city} Vehicles", "value": str(len(city_vehicles))},
                {"label": f"{matched_city} Shipments", "value": str(len(city_shipments))},
            ],
            action_link={"label": "Open Route Optimizer", "to": "/routes"},
        )

    # 8. Maintenance & Vehicle Health
    if any(w in q for w in ("maintenance", "service", "health", "repair", "inspection", "brake", "oil", "tire", "engine")):
        overdue = [m for m in maint_records if m.status == "Overdue"]
        scheduled = [m for m in maint_records if m.status == "Scheduled"]
        in_prog = [m for m in maint_records if m.status == "In Progress"]
        low_health = [v for v in vehicles if (v.health_score or 100) < 75]

        reply = (
            f"Maintenance overview from the live database: **{len(overdue)} Overdue**, **{len(in_prog)} In Progress**, "
            f"and **{len(scheduled)} Scheduled** service ticket(s). "
            f"**{len(low_health)}** vehicle(s) currently have a health score below 75."
        )
        if low_health:
            reply += "\nAttention needed: " + ", ".join(f"{v.vehicle_code} ({v.health_score:.0f}/100)" for v in low_health[:4]) + "."
        speech = (
            f"You have {len(overdue)} overdue, {len(in_prog)} in progress, and {len(scheduled)} scheduled maintenance tickets. "
            f"{len(low_health)} vehicles currently have a health score below 75."
        )
        return _build_response(
            intent="maintenance_overview",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "Overdue", "value": str(len(overdue))},
                {"label": "In Progress", "value": str(len(in_prog))},
                {"label": "Scheduled", "value": str(len(scheduled))},
                {"label": "Low Health (<75)", "value": str(len(low_health))},
            ],
            action_link={"label": "Open Maintenance", "to": "/maintenance"},
        )

    # 9. Drivers & Attendance
    if any(w in q for w in ("driver", "drivers", "attendance", "license", "checked in", "safety score")):
        avail_drv = [d for d in drivers if d.status == "Available"]
        on_trip = [d for d in drivers if d.status == "On Trip"]
        checked_in = [d for d in drivers if d.attendance_status == "Checked In"]
        avg_safety = round(sum(d.safety_score for d in drivers) / max(len(drivers), 1), 1)

        reply = (
            f"Out of **{len(drivers)} registered drivers**, **{len(on_trip)}** are On Trip, **{len(avail_drv)}** are Available, "
            f"and **{len(checked_in)}** are Checked In. Average fleet safety score is **{avg_safety}/100**."
        )
        speech = (
            f"There are {len(drivers)} registered drivers: {len(on_trip)} are currently on a trip, "
            f"{len(avail_drv)} are available, and {len(checked_in)} are checked in, with an average safety score of {avg_safety} out of 100."
        )
        return _build_response(
            intent="driver_overview",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "Total Drivers", "value": str(len(drivers))},
                {"label": "On Trip", "value": str(len(on_trip))},
                {"label": "Available", "value": str(len(avail_drv))},
                {"label": "Avg Safety", "value": f"{avg_safety}/100"},
            ],
            action_link={"label": "Open Drivers", "to": "/drivers"},
        )

    # 10. Shipments / Deliveries General Status
    if any(w in q for w in ("shipment", "deliveries", "delivery", "cargo", "parcel", "trip", "trips")):
        in_transit = sum(1 for s in shipments if s.status == "In Transit")
        delivered = sum(1 for s in shipments if s.status == "Delivered")
        delayed_cnt = sum(1 for s in shipments if s.status == "Delayed")
        pending = sum(1 for s in shipments if s.status in ("Created", "Assigned"))
        active_trips = sum(1 for t in trips if t.status == "Active")

        reply = (
            f"You have **{len(shipments)} total shipments**: **{in_transit} In Transit**, **{pending} Created/Assigned**, "
            f"**{delayed_cnt} Delayed**, and **{delivered} Delivered** ({active_trips} active trips)."
        )
        speech = (
            f"You have {len(shipments)} total shipments: {in_transit} in transit, {pending} awaiting transit, "
            f"{delayed_cnt} delayed, and {delivered} delivered."
        )
        return _build_response(
            intent="shipments_overview",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "In Transit", "value": str(in_transit)},
                {"label": "Delivered", "value": str(delivered)},
                {"label": "Delayed", "value": str(delayed_cnt)},
                {"label": "Active Trips", "value": str(active_trips)},
            ],
            action_link={"label": "Open Shipments", "to": "/shipments"},
        )

    # 11. Fuel Efficiency & AI Insights / Recommendations
    if any(w in q for w in ("fuel", "diesel", "efficiency", "mileage", "cost", "ai", "insight", "recommend", "predict")):
        fuel_insights = generate_fuel_insights(vehicles, fuel_logs)
        maint_preds = [
            predict_vehicle_maintenance(v, [f for f in fuel_logs if f.vehicle_id == v.id], [m for m in maint_records if m.vehicle_id == v.id])
            for v in vehicles
        ]
        recs = generate_operational_recommendations(vehicles, shipments, drivers, maint_preds)
        total_fuel_spend = round(sum(f.cost_inr for f in fuel_logs), 0)
        top_rec = recs[0] if recs else None

        reply = (
            f"Fleet average fuel efficiency is **{fuel_insights['fleet_avg_kmpl']} km/L** across **{len(fuel_logs)}** logged refills "
            f"(total spend **₹{total_fuel_spend:,.0f}**). "
            + (f"Top AI recommendation: **{top_rec['title']}** — {top_rec['rationale']}" if top_rec else "")
        )
        speech = (
            f"Your fleet averages {fuel_insights['fleet_avg_kmpl']} kilometers per liter across {len(fuel_logs)} fuel logs, "
            f"with total logged spend of {int(total_fuel_spend)} rupees. "
            + (f"Top recommendation: {top_rec['title']}." if top_rec else "")
        )
        return _build_response(
            intent="fuel_and_ai_insights",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "Avg Efficiency", "value": f"{fuel_insights['fleet_avg_kmpl']} km/L"},
                {"label": "Fuel Spend", "value": f"₹{total_fuel_spend:,.0f}"},
                {"label": "Est. Monthly Savings", "value": f"₹{fuel_insights['estimated_monthly_savings_inr']:,.0f}"},
            ],
            action_link={"label": "Open AI Insights", "to": "/intelligence"},
        )

    # 12. Alerts, Notifications & Background Celery Workers
    if any(w in q for w in ("alert", "notification", "celery", "worker", "background", "redis", "system")):
        celery = get_celery_health()
        reply = (
            f"There are **{len(unread_notifs)} unread alert(s)**. "
            f"Celery Redis broker is **{celery['broker_status']}** with **{celery['worker_count']} active worker(s)** "
            f"and **{len(celery['scheduled_jobs'])} scheduled Beat jobs**."
        )
        speech = (
            f"You have {len(unread_notifs)} unread notifications. "
            f"The Celery broker is currently {celery['broker_status']} with {celery['worker_count']} active workers."
        )
        return _build_response(
            intent="alerts_and_system",
            reply_text=reply,
            speech_text=speech,
            cards=[
                {"label": "Unread Alerts", "value": str(len(unread_notifs))},
                {"label": "Celery Broker", "value": celery["broker_status"]},
                {"label": "Active Workers", "value": str(celery["worker_count"])},
            ],
            action_link={"label": "Open Notifications", "to": "/notifications"},
        )

    # 13. Fallback: Honest live overview without guessing unrequested metrics
    in_transit_v = sum(1 for v in vehicles if v.current_status == "In Transit")
    delayed_s = sum(1 for s in shipments if s.status == "Delayed")
    return _build_response(
        intent="general_fleet_summary",
        reply_text=(
            f"I could not map *\"{query}\"* to a specific command, so here is your live FleetFlow snapshot: "
            f"**{in_transit_v}/{len(vehicles)}** vehicles active in transit, **{len(shipments)}** tracked shipments "
            f"(**{delayed_s}** delayed), and **{len(drivers)}** drivers. Try asking about a vehicle plate, delayed deliveries, or maintenance."
        ),
        speech_text=(
            f"I am not sure which specific metric you meant, but right now {in_transit_v} of {len(vehicles)} vehicles are active in transit, "
            f"with {delayed_s} delayed shipments. Try asking for delayed deliveries, available vehicles, or a vehicle registration number."
        ),
        cards=[
            {"label": "Vehicles Active", "value": f"{in_transit_v}/{len(vehicles)}"},
            {"label": "Delayed Deliveries", "value": str(delayed_s)},
            {"label": "Drivers", "value": str(len(drivers))},
        ],
    )
