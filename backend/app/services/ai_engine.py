"""Explainable AI Intelligence Engine for Predictive Maintenance, Delay Risk, Fuel Insights & Ops Recommendations."""

from datetime import date
from typing import List


def predict_vehicle_maintenance(vehicle, fuel_logs: list, maintenance_records: list) -> dict:
    """Compute explainable maintenance risk score and service recommendation."""
    today = date.today()
    days_since_service = (today - (vehicle.last_service_date or today)).days
    km_since_service = max(0.0, (vehicle.odometer_km or 0.0) - (vehicle.last_service_odometer_km or 0.0))

    risk_score = 12.0
    reasons = []

    if km_since_service > 12000:
        risk_score += 38.0
        reasons.append(f"Logged {int(km_since_service):,} km since last service (threshold: 12,000 km).")
    elif km_since_service > 8000:
        risk_score += 22.0
        reasons.append(f"Approaching service interval at {int(km_since_service):,} km since last overhaul.")
    else:
        reasons.append(f"Odometer delta since service is within normal range ({int(km_since_service):,} km).")

    if days_since_service > 150:
        risk_score += 24.0
        reasons.append(f"Last service was {days_since_service} days ago (>150 days).")
    elif days_since_service > 90:
        risk_score += 12.0
        reasons.append(f"{days_since_service} days elapsed since previous inspection.")

    health = vehicle.health_score if vehicle.health_score is not None else 90.0
    if health < 75:
        risk_score += 24.0
        reasons.append(f"Composite vehicle health score dropped to {health:.0f}/100.")
    elif health < 86:
        risk_score += 10.0
        reasons.append(f"Moderate health score wear detected ({health:.0f}/100).")

    # Fuel efficiency drift check
    if len(fuel_logs) >= 2:
        avg_eff = sum(f.efficiency_kmpl for f in fuel_logs) / len(fuel_logs)
        baseline = vehicle.fuel_efficiency_kmpl or 5.5
        if avg_eff < baseline * 0.88:
            risk_score += 14.0
            reasons.append(
                f"Recent fuel efficiency ({avg_eff:.1f} km/L) is >12% below baseline ({baseline:.1f} km/L), indicating engine/tire drag."
            )

    overdue_count = sum(1 for m in maintenance_records if m.status == "Overdue")
    if overdue_count > 0:
        risk_score += 18.0
        reasons.append(f"{overdue_count} overdue maintenance ticket(s) currently open.")

    risk_score = round(min(98.0, max(5.0, risk_score)), 1)

    if risk_score >= 70:
        priority = "Critical"
        recommended_category = "Engine Service" if km_since_service > 12000 else "Brake Service"
        days_until_due = 3
    elif risk_score >= 45:
        priority = "Recommended"
        recommended_category = "Oil Change"
        days_until_due = 12
    else:
        priority = "Healthy"
        recommended_category = "General Inspection"
        days_until_due = 35

    return {
        "vehicle_id": vehicle.id,
        "vehicle_code": vehicle.vehicle_code,
        "registration_number": vehicle.registration_number,
        "vehicle_type": vehicle.vehicle_type,
        "risk_score": risk_score,
        "priority": priority,
        "recommended_category": recommended_category,
        "estimated_days_until_service": days_until_due,
        "km_since_last_service": round(km_since_service, 1),
        "days_since_last_service": days_since_service,
        "health_score": round(health, 1),
        "explanation": " ".join(reasons),
        "factors": reasons,
        "advisory_label": "AI Predictive Heuristic (Telemetry & Service History)",
    }


def predict_shipment_delay(shipment, vehicle=None) -> dict:
    """Explainable delivery delay risk estimator for active shipments."""
    risk = 10.0
    factors = []

    if shipment.status == "Delayed":
        risk = 92.0
        factors.append(f"Shipment is currently flagged Delayed: {shipment.delay_reason or 'Corridor congestion'}.")
    elif shipment.status == "Delivered":
        return {
            "shipment_id": shipment.id,
            "tracking_number": shipment.tracking_number,
            "delay_probability_pct": 0.0,
            "risk_level": "Completed",
            "estimated_delay_min": 0,
            "factors": ["Shipment already delivered."],
            "explanation": "Delivered successfully.",
            "advisory_label": "AI Delay Risk Advisory",
        }
    else:
        dist = shipment.distance_km or 350.0
        progress = shipment.progress_pct or 0.0
        remaining_km = dist * (1.0 - progress / 100.0)

        if remaining_km > 700:
            risk += 22.0
            factors.append(f"Long remaining haul ({remaining_km:.0f} km) increases corridor weather/traffic exposure.")
        elif remaining_km > 350:
            risk += 12.0
            factors.append(f"Medium remaining distance ({remaining_km:.0f} km).")

        high_congestion_cities = {"Mumbai", "Bengaluru", "Delhi", "Kolkata", "Chennai"}
        if shipment.delivery_city in high_congestion_cities:
            risk += 18.0
            factors.append(f"Destination metro ({shipment.delivery_city}) experiences peak urban freight congestion.")

        if shipment.route_strategy == "Traffic Avoidance":
            risk -= 8.0
            factors.append("Traffic Avoidance routing reduces urban bottleneck exposure (-8% risk).")

        if vehicle:
            if (vehicle.current_speed_kmph or 0) < 25 and shipment.status == "In Transit":
                risk += 20.0
                factors.append(f"Current speed ({vehicle.current_speed_kmph:.0f} km/h) is below highway target (55 km/h).")
            if (vehicle.health_score or 100) < 78:
                risk += 15.0
                factors.append(f"Assigned vehicle health ({vehicle.health_score:.0f}/100) poses minor mechanical slowdown risk.")
        else:
            risk += 15.0
            factors.append("No vehicle assigned yet; dispatch lead time adds uncertainty.")

    risk = round(min(96.0, max(4.0, risk)), 1)
    risk_level = "High" if risk >= 60 else ("Moderate" if risk >= 32 else "Low")
    est_delay_min = int(round((risk / 100.0) * 95))

    return {
        "shipment_id": shipment.id,
        "tracking_number": shipment.tracking_number,
        "route": f"{shipment.pickup_city} -> {shipment.delivery_city}",
        "status": shipment.status,
        "delay_probability_pct": risk,
        "risk_level": risk_level,
        "estimated_delay_min": est_delay_min,
        "factors": factors,
        "explanation": " ".join(factors),
        "advisory_label": "AI Delay Risk Advisory (Corridor & Telemetry Model)",
    }


def generate_fuel_insights(vehicles: list, fuel_logs: list) -> dict:
    """Compute fuel efficiency benchmarks and potential INR savings across the fleet."""
    if not vehicles:
        return {"fleet_avg_kmpl": 0.0, "estimated_monthly_savings_inr": 0.0, "vehicle_insights": []}

    vehicle_insights = []
    total_eff = 0.0
    total_savings = 0.0

    for v in vehicles:
        v_logs = [f for f in fuel_logs if f.vehicle_id == v.id]
        actual_kmpl = (
            round(sum(f.efficiency_kmpl for f in v_logs) / len(v_logs), 2)
            if v_logs
            else round(v.fuel_efficiency_kmpl or 5.5, 2)
        )
        baseline = round(v.fuel_efficiency_kmpl or 5.5, 2)
        total_eff += actual_kmpl

        delta_pct = round(((actual_kmpl - baseline) / max(baseline, 0.1)) * 100.0, 1)
        if v.fuel_type == "Electric":
            tip = "Zero-tailpipe EV fleet unit; schedule off-peak depot charging."
            savings = 0.0
        elif delta_pct < -5.0:
            savings = round(abs(delta_pct) * 280.0, 0)
            tip = (
                f"Running {abs(delta_pct):.1f}% below baseline ({baseline} km/L). "
                "Recommend tire pressure check, speed governor calibration (65 km/h), and Fuel-Efficient corridor routing."
            )
        else:
            savings = 1200.0
            tip = "Performing within optimal highway cruising range. Maintain current route discipline."

        total_savings += savings
        vehicle_insights.append({
            "vehicle_code": v.vehicle_code,
            "registration_number": v.registration_number,
            "fuel_type": v.fuel_type,
            "baseline_kmpl": baseline,
            "actual_kmpl": actual_kmpl,
            "variance_pct": delta_pct,
            "potential_monthly_savings_inr": savings,
            "recommendation": tip,
        })

    return {
        "fleet_avg_kmpl": round(total_eff / len(vehicles), 2),
        "estimated_monthly_savings_inr": round(total_savings, 0),
        "vehicle_insights": vehicle_insights,
        "advisory_label": "AI Fuel Efficiency Analysis (Simulated & Logged Fuel Telemetry)",
    }


def generate_operational_recommendations(
    vehicles: list, shipments: list, drivers: list, maintenance_predictions: list
) -> List[dict]:
    """Synthesize actionable smart operational recommendations."""
    recommendations = []

    unassigned_shipments = [s for s in shipments if s.status == "Created" or not s.vehicle_id]
    available_vehicles = [v for v in vehicles if v.current_status == "Available"]
    if unassigned_shipments and available_vehicles:
        s = unassigned_shipments[0]
        v = available_vehicles[0]
        recommendations.append({
            "id": "REC-DISPATCH-01",
            "category": "Dispatch Optimization",
            "impact": "High",
            "title": f"Assign {v.vehicle_code} ({v.current_city}) to shipment {s.tracking_number}",
            "rationale": (
                f"Shipment {s.tracking_number} ({s.pickup_city} -> {s.delivery_city}, {s.weight_kg:.0f} kg) "
                f"is awaiting dispatch, and {v.vehicle_code} ({v.capacity_kg:.0f} kg capacity) is idle nearby."
            ),
            "suggested_action": "Open Shipments -> Assign Vehicle & Driver",
        })

    high_risk_maint = [m for m in maintenance_predictions if m["risk_score"] >= 65]
    for m in high_risk_maint[:2]:
        recommendations.append({
            "id": f"REC-MAINT-{m['vehicle_id']}",
            "category": "Preventive Maintenance",
            "impact": "Critical",
            "title": f"Schedule {m['recommended_category']} for {m['vehicle_code']}",
            "rationale": m["explanation"],
            "suggested_action": "Open Maintenance -> Schedule Service",
        })

    available_drivers = [d for d in drivers if d.status == "Available" and d.attendance_status == "Checked In"]
    if len(available_drivers) > 0 and len(available_vehicles) > 0:
        util_pct = round((sum(1 for v in vehicles if v.current_status == "In Transit") / max(len(vehicles), 1)) * 100, 1)
        if util_pct < 65:
            recommendations.append({
                "id": "REC-UTIL-01",
                "category": "Fleet Utilization",
                "impact": "Medium",
                "title": f"Boost active fleet utilization from {util_pct}% toward 75%+",
                "rationale": (
                    f"{len(available_vehicles)} vehicles and {len(available_drivers)} checked-in drivers are ready for "
                    "South/West corridor backhaul consolidation."
                ),
                "suggested_action": "Review Route Optimization & Trip Scheduler",
            })

    if not recommendations:
        recommendations.append({
            "id": "REC-OPT-00",
            "category": "Fleet Health",
            "impact": "Low",
            "title": "All corridors operating within target SLAs",
            "rationale": "Active shipments, maintenance intervals, and driver attendance are balanced.",
            "suggested_action": "Monitor Live India Tracking Map",
        })

    return recommendations
