"""End-to-end API smoke tests with an isolated SQLite database and offline routing."""
from datetime import datetime, timedelta, timezone
import pytest
from app.models import User
from app.core.security import hash_password
from app.api import logistics as logistics_api
from test_api import TestingSession, login, client


@pytest.fixture
def manager_headers(client):
    with TestingSession() as db:
        db.add(User(full_name='Operations admin', email='ops@example.com',
                    hashed_password=hash_password('longpassword12345'), role='fleet_manager', is_active=True))
        db.commit()
    return login(client, 'ops@example.com', 'longpassword12345')


@pytest.fixture(autouse=True)
def offline_routing(monkeypatch):
    monkeypatch.setattr(logistics_api, 'calculate_route', lambda start, end: {
        'geometry': [[start[1], start[0]], [end[1], end[0]]],
        'distance_km': 250.0, 'duration_minutes': 360.0,
        'routing_source': 'test offline route', 'traffic_source': 'none',
        'warning': 'Unit-test route',
    })


def shipment_payload(**changes):
    return dict(shipment_id='SH001', origin='Hyderabad', destination='Vijayawada',
                origin_lat=17.385, origin_lon=78.4867,
                destination_lat=16.5062, destination_lon=80.648,
                weight_kg=1200, priority='High', **changes)


def test_shipment_to_delivery_flow(client, manager_headers):
    vehicle = dict(vehicle_id='VH100', registration_number='TS1234567',
                   vehicle_type='Truck', capacity=3000)
    assert client.post('/api/vehicles', headers=manager_headers, json=vehicle).status_code == 201
    response = client.post('/api/shipments', headers=manager_headers, json=shipment_payload())
    assert response.status_code == 201, response.text
    assert response.json()['status'] == 'Created'
    assert client.post('/api/shipments', headers=manager_headers, json=shipment_payload()).status_code == 409
    assert len(client.get('/api/shipments', headers=manager_headers).json()) == 1
    response = client.patch('/api/shipments/SH001/assign', headers=manager_headers, json={'vehicle_id': 'VH100'})
    assert response.status_code == 200, response.text
    departure = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    response = client.post('/api/shipments/SH001/schedule', headers=manager_headers, json={'scheduled_departure': departure})
    assert response.status_code == 201, response.text
    trip = response.json()
    assert trip['routing_source'] == 'test offline route'
    assert client.post('/api/shipments/SH001/schedule', headers=manager_headers, json={'scheduled_departure': departure}).status_code == 409
    assert client.get(f"/api/trips/{trip['id']}/route", headers=manager_headers).json()['distance_km'] == 250.0
    started = client.post(f"/api/trips/{trip['id']}/start", headers=manager_headers)
    assert started.status_code == 200, started.text
    assert started.json()['status'] == 'In Transit'
    assert client.get('/api/vehicles', headers=manager_headers).json()['vehicles'][0]['status'] == 'In Transit'
    assert client.patch('/api/vehicles/VH100/status?status_value=Available', headers=manager_headers).status_code == 409
    delayed = client.patch('/api/shipments/SH001/status', headers=manager_headers, json={'status': 'Delayed'})
    assert delayed.status_code == 200, delayed.text
    assert delayed.json()['status'] == 'Delayed'
    assert client.post(f"/api/trips/{trip['id']}/location", headers=manager_headers,
                       json={'latitude': 17.0, 'longitude': 79.0}).status_code == 200
    assert client.get(f"/api/trips/{trip['id']}/locations", headers=manager_headers).status_code == 200
    for i in range(20):
        result = client.post(f"/api/trips/{trip['id']}/simulate-step", headers=manager_headers)
        assert result.status_code == 200, (i, result.text)
        if result.json()['status'] == 'Delivered':
            break
    assert result.json()['status'] == 'Delivered'
    assert result.json()['progress'] == 100
    assert client.get('/api/vehicles', headers=manager_headers).json()['vehicles'][0]['status'] == 'Available'
    assert client.post(f"/api/trips/{trip['id']}/simulate-step", headers=manager_headers).status_code == 409


def test_unassigned_driver_and_capacity_validation(client, manager_headers):
    assert client.post('/api/vehicles', headers=manager_headers, json={
        'vehicle_id': 'VH101', 'registration_number': 'TS1234568', 'vehicle_type': 'Van', 'capacity': 200,
    }).status_code == 201
    assert client.post('/api/shipments', headers=manager_headers, json=shipment_payload()).status_code == 201
    assert client.patch('/api/shipments/SH001/assign', headers=manager_headers,
                        json={'vehicle_id': 'VH101'}).status_code == 422
    assert client.post('/api/auth/register', headers=manager_headers, json={
        'full_name': 'Driver Person', 'email': 'driver2@example.com', 'password': 'longpassword12345',
    }).status_code == 201
    driver = login(client, 'driver2@example.com', 'longpassword12345')
    assert client.get('/api/shipments', headers=driver).status_code == 200
    assert client.post('/api/shipments', headers=driver, json=shipment_payload()).status_code == 403
    assert client.get('/api/trips', headers=driver).status_code == 200
    assert client.get('/api/routes/preview?start_lat=100&start_lon=20&end_lat=17&end_lon=78', headers=driver).status_code == 403
