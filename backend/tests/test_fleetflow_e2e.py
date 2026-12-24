"""Comprehensive End-to-End API & Workflow Test Suite for FleetFlow."""

import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Use an isolated temporary SQLite database for pytest
_tmp_db = os.path.join(tempfile.gettempdir(), "fleetflow_test_suite.db")
if os.path.exists(_tmp_db):
    os.remove(_tmp_db)
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db}"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _login(client, email, password):
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_root_and_system_health(client):
    r = client.get("/")
    assert r.status_code == 200
    assert r.json()["region_scope"] == "India Only"

    h = client.get("/api/v1/system/health")
    assert h.status_code == 200
    assert h.json()["status"] == "healthy"
    assert h.json()["database"]["status"] == "connected"


def test_auth_registration_login_and_rbac(client):
    # Register a new dispatcher
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Test Dispatcher",
            "email": "pytest.dispatcher@fleetflow.in",
            "password": "TestPass@123",
            "role": "Dispatcher",
        },
    )
    assert reg.status_code == 201
    disp_token = reg.json()["access_token"]

    # Dispatcher should NOT access Admin-only /users endpoint
    forbidden = client.get("/api/v1/users", headers={"Authorization": f"Bearer {disp_token}"})
    assert forbidden.status_code == 403

    # Admin login & access /users
    admin_token = _login(client, "admin@fleetflow.in", "Admin@123")
    allowed = client.get("/api/v1/users", headers={"Authorization": f"Bearer {admin_token}"})
    assert allowed.status_code == 200
    assert allowed.json()["total"] >= 4


def test_india_geofence_enforcement(client):
    token = _login(client, "manager@fleetflow.in", "Manager@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Reject outside-India coordinates (London: 51.5074, -0.1278)
    bad = client.post(
        "/api/v1/routes/optimize",
        headers=headers,
        json={
            "origin_lat": 51.5074,
            "origin_lng": -0.1278,
            "dest_lat": 13.0827,
            "dest_lng": 80.2707,
        },
    )
    assert bad.status_code == 422

    # Accept India corridor (Chennai -> Coimbatore)
    good = client.post(
        "/api/v1/routes/optimize",
        headers=headers,
        json={
            "origin_city": "Chennai",
            "destination_city": "Coimbatore",
            "preferred_strategy": "Fuel-Efficient Route",
            "save_plan": True,
        },
    )
    assert good.status_code == 200
    body = good.json()
    assert body["india_geofence_verified"] is True
    assert len(body["alternatives"]) == 4
    assert body["saved_plan_id"] >= 1


def test_fleet_vehicle_and_driver_workflow(client):
    token = _login(client, "manager@fleetflow.in", "Manager@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Register Driver
    d_res = client.post(
        "/api/v1/drivers",
        headers=headers,
        json={
            "full_name": "Prakash Raj",
            "phone": "+91 98400 99887",
            "license_number": "TN-07-20230091827",
            "license_type": "HMV",
            "license_expiry": "2029-05-20",
            "home_city": "Madurai",
            "home_state": "Tamil Nadu",
        },
    )
    assert d_res.status_code == 201
    driver_id = d_res.json()["id"]

    # Register Vehicle
    v_res = client.post(
        "/api/v1/fleet/vehicles",
        headers=headers,
        json={
            "registration_number": "TN-58-ZZ-9090",
            "make_model": "Tata Signa 4825",
            "vehicle_type": "Container Truck",
            "capacity_kg": 26000,
            "fuel_type": "Diesel",
            "current_city": "Madurai",
        },
    )
    assert v_res.status_code == 201
    vehicle_id = v_res.json()["id"]

    # Assign driver to vehicle
    a_res = client.post(
        f"/api/v1/fleet/vehicles/{vehicle_id}/assign-driver",
        headers=headers,
        json={"driver_id": driver_id},
    )
    assert a_res.status_code == 200
    assert a_res.json()["assigned_driver_id"] == driver_id

    # Driver Attendance action
    att = client.post(
        f"/api/v1/drivers/{driver_id}/attendance",
        headers=headers,
        json={"action": "CHECK_OUT", "city": "Madurai"},
    )
    assert att.status_code == 200
    assert att.json()["driver"]["attendance_status"] == "Checked Out"


def test_shipment_lifecycle_and_tracking(client):
    token = _login(client, "dispatcher@fleetflow.in", "Dispatch@123")
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/shipments",
        headers=headers,
        json={
            "customer_name": "BHEL Tiruchy Logistics",
            "cargo_description": "Boiler Control Valves",
            "weight_kg": 5200,
            "priority": "Express",
            "pickup_city": "Erode",
            "delivery_city": "Hyderabad",
            "route_strategy": "Traffic Avoidance",
        },
    )
    assert create_res.status_code == 201
    shipment_id = create_res.json()["id"]

    # Update status to Delivered
    upd = client.patch(
        f"/api/v1/shipments/{shipment_id}/status",
        headers=headers,
        json={"status": "Delivered", "location_city": "Hyderabad", "notes": "POD signed"},
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "Delivered"
    assert upd.json()["progress_pct"] == 100.0

    # Step Telemetry Simulation
    sim = client.post("/api/v1/tracking/simulate-step", headers=headers)
    assert sim.status_code == 200
    assert sim.json()["mode"] == "SIMULATED_DEMO"


def test_maintenance_analytics_intelligence_and_exports(client):
    token = _login(client, "admin@fleetflow.in", "Admin@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Schedule Maintenance
    m_res = client.post(
        "/api/v1/maintenance",
        headers=headers,
        json={
            "vehicle_id": 1,
            "category": "General Inspection",
            "severity": "Routine",
            "scheduled_date": "2026-12-20",
            "cost_inr": 3500,
            "service_center": "Chennai Hub",
        },
    )
    assert m_res.status_code == 201

    # Dashboards
    for ep in ("fleet-dashboard", "logistics-dashboard", "admin-dashboard"):
        d_res = client.get(f"/api/v1/analytics/{ep}", headers=headers)
        assert d_res.status_code == 200

    # AI Intelligence
    ai = client.get("/api/v1/intelligence/overview", headers=headers)
    assert ai.status_code == 200
    assert "predictive_maintenance" in ai.json()
    assert "delay_predictions" in ai.json()

    # PDF & Excel Exports
    pdf = client.get("/api/v1/reports/export/fleet_utilization/pdf", headers=headers)
    assert pdf.status_code == 200
    assert pdf.content[:4] == b"%PDF"

    xlsx = client.get("/api/v1/reports/export/delivery_performance/excel", headers=headers)
    assert xlsx.status_code == 200
    assert xlsx.content[:2] == b"PK"  # ZIP-based .xlsx signature

    # Notification dispatch
    notif = client.post(
        "/api/v1/notifications/dispatch",
        headers=headers,
        json={"title": "Test Alert", "message": "Pytest verification alert", "channel": "Push"},
    )
    assert notif.status_code == 201
