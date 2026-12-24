"""Periodic Vehicle Health Checks & Telemetry Simulation Celery Tasks."""

from datetime import datetime, timedelta, timezone

from app.core.logging_config import celery_logger
from app.core.redis_cache import cache_manager
from app.tasks.base import FleetFlowBaseTask
from app.tasks.celery_app import celery_app, is_broker_reachable


def execute_vehicle_health_checks(db, dispatch_async_email: bool = True) -> dict:
    """Recalculate vehicle health scores from telemetry, fuel drift, and maintenance history."""
    from app.models import FuelLog, MaintenanceRecord, Notification, User, Vehicle
    from app.services.ai_engine import predict_vehicle_maintenance
    from app.services.notification_service import create_notification

    vehicles = db.query(Vehicle).all()
    fuel_logs = db.query(FuelLog).all()
    maint_records = db.query(MaintenanceRecord).all()

    twelve_hours_ago = datetime.now(timezone.utc) - timedelta(hours=12)
    manager_emails = [
        u.email
        for u in db.query(User)
        .filter(User.role.in_(["Fleet Manager", "Administrator"]), User.is_active == True)  # noqa: E712
        .all()
        if u.email
    ]

    critical_vehicles = []
    watch_vehicles = []
    alerts_generated = 0
    emails_queued = 0

    for v in vehicles:
        v_fuel = [f for f in fuel_logs if f.vehicle_id == v.id]
        v_maint = [m for m in maint_records if m.vehicle_id == v.id]
        prediction = predict_vehicle_maintenance(v, v_fuel, v_maint)

        # Compute deterministic composite health score (100 - weighted risk)
        computed_health = round(max(35.0, min(99.0, 106.0 - prediction["risk_score"] * 0.65)), 1)
        if v.health_score is not None:
            # Blend current score smoothly with model score so manual resets stay respected
            v.health_score = round((v.health_score * 0.6) + (computed_health * 0.4), 1)
        else:
            v.health_score = computed_health

        if v.health_score < 75.0:
            critical_vehicles.append({
                "vehicle_id": v.id,
                "vehicle_code": v.vehicle_code,
                "registration_number": v.registration_number,
                "health_score": v.health_score,
                "risk_score": prediction["risk_score"],
                "recommended_category": prediction["recommended_category"],
            })

            existing = (
                db.query(Notification)
                .filter(
                    Notification.related_entity_type == "vehicle_health",
                    Notification.related_entity_id == v.id,
                    Notification.created_at >= twelve_hours_ago,
                )
                .first()
            )
            if not existing:
                title = f"Vehicle Health Critical: {v.vehicle_code} ({v.health_score:.0f}/100)"
                message = (
                    f"{v.vehicle_code} ({v.registration_number}) health check scored {v.health_score:.1f}/100. "
                    f"Recommended: {prediction['recommended_category']}. {prediction['explanation']}"
                )
                create_notification(
                    db,
                    category="Vehicle Health",
                    title=title,
                    message=message,
                    severity="critical",
                    channel="Push",
                    target_role="Fleet Manager",
                    related_entity_type="vehicle_health",
                    related_entity_id=v.id,
                )
                alerts_generated += 1

                if dispatch_async_email and manager_emails and is_broker_reachable(0.5):
                    from app.tasks.notification_tasks import send_email_notification_task

                    send_email_notification_task.delay(
                        recipient_email=manager_emails[0],
                        subject=title,
                        body=message,
                        category="Vehicle Health",
                        severity="critical",
                        target_role="Fleet Manager",
                    )
                    emails_queued += 1
        elif v.health_score < 86.0:
            watch_vehicles.append(v.vehicle_code)

    db.commit()

    summary = {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "vehicles_checked": len(vehicles),
        "critical_count": len(critical_vehicles),
        "watch_count": len(watch_vehicles),
        "critical_vehicles": critical_vehicles,
        "alerts_generated": alerts_generated,
        "emails_queued": emails_queued,
    }
    cache_manager.set("vehicle_health_summary", summary, ttl_seconds=3600)
    return summary


@celery_app.task(
    name="fleetflow.run_vehicle_health_checks",
    base=FleetFlowBaseTask,
    bind=True,
)
def run_vehicle_health_checks_task(self) -> dict:
    """Periodic Celery Beat task auditing composite vehicle health across the fleet."""
    with self.db_session() as db:
        result = execute_vehicle_health_checks(db, dispatch_async_email=True)
        celery_logger.info("Vehicle health check completed: %s", result)
        return result


@celery_app.task(
    name="fleetflow.step_simulated_telemetry",
    base=FleetFlowBaseTask,
    bind=True,
)
def step_simulated_telemetry_task(self) -> dict:
    """Periodic Celery Beat task advancing simulated India corridor vehicle telemetry."""
    from app.services.telemetry_sim import step_simulated_telemetry

    with self.db_session() as db:
        updates = step_simulated_telemetry(db)
        return {
            "updated_vehicles": len(updates),
            "mode": "SIMULATED_DEMO",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
