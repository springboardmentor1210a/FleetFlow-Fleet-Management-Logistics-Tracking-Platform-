"""Integration Tests for FleetFlow AI Voice Assistant (Live Database Grounding & Auth)."""

import os
import tempfile
import pytest
from fastapi.testclient import TestClient

_tmp_db = os.path.join(tempfile.gettempdir(), "fleetflow_voice_test.db")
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


def test_voice_assistant_requires_auth(client):
    res = client.post("/api/v1/voice-assistant/query", json={"message": "How many vehicles are currently active?"})
    assert res.status_code == 401


def test_voice_assistant_grounded_queries(client):
    token = _login(client, "admin@fleetflow.in", "Admin@123")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Active vehicles count (matches live /fleet/vehicles summary)
    fleet_summary = client.get("/api/v1/fleet/vehicles", headers=headers).json()["summary"]
    q1 = client.post(
        "/api/v1/voice-assistant/query",
        headers=headers,
        json={"message": "How many vehicles are currently active?"},
    )
    assert q1.status_code == 200
    b1 = q1.json()
    assert b1["intent"] == "active_vehicles"
    assert b1["data_source"] == "live_database"
    assert str(fleet_summary["in_transit"]) in b1["reply_text"]
    assert str(fleet_summary["total_fleet"]) in b1["reply_text"]

    # 2. Delayed deliveries
    q2 = client.post(
        "/api/v1/voice-assistant/query",
        headers=headers,
        json={"message": "Show me delayed deliveries."},
    )
    assert q2.status_code == 200
    b2 = q2.json()
    assert b2["intent"] == "delayed_deliveries"
    assert b2["data_source"] == "live_database"
    assert "FF-IN-88403" in b2["reply_text"]

    # 3. Unregistered vehicle plate -> must NOT fabricate fake status
    q3 = client.post(
        "/api/v1/voice-assistant/query",
        headers=headers,
        json={"message": "What is the status of vehicle TN 38 AB 1234?"},
    )
    assert q3.status_code == 200
    b3 = q3.json()
    assert b3["intent"] == "vehicle_not_found"
    assert b3["data_source"] == "live_database_not_found"

    # 4. Registered vehicle plate with spaces -> matches TN-09-CR-4821
    q4 = client.post(
        "/api/v1/voice-assistant/query",
        headers=headers,
        json={"message": "What is the status of vehicle TN 09 CR 4821?"},
    )
    assert q4.status_code == 200
    b4 = q4.json()
    assert b4["intent"] == "vehicle_status"
    assert b4["data_source"] == "live_database"
    assert "VH-TN-01" in b4["reply_text"]
    assert "TN-09-CR-4821" in b4["reply_text"]

    # 5. Available vehicles
    q5 = client.post(
        "/api/v1/voice-assistant/query",
        headers=headers,
        json={"message": "Which vehicles are available?"},
    )
    assert q5.status_code == 200
    b5 = q5.json()
    assert b5["intent"] == "available_vehicles"
    assert "VH-KL-05" in b5["reply_text"]

    # 6. Tracking lookup, maintenance, drivers, fuel & city
    for msg, expected_intent in [
        ("Track FF-IN-88401", "shipment_status"),
        ("Any overdue maintenance alerts?", "maintenance_overview"),
        ("How are our drivers performing?", "driver_overview"),
        ("Show fuel efficiency insights", "fuel_and_ai_insights"),
        ("Any vehicles in Chennai?", "city_operations"),
    ]:
        r = client.post("/api/v1/voice-assistant/query", headers=headers, json={"message": msg})
        assert r.status_code == 200
        assert r.json()["intent"] == expected_intent
