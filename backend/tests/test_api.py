import os
import tempfile
from pathlib import Path

# Config is loaded at import time; use a test-only secret.
os.environ['JWT_SECRET_KEY'] = 'test_only_secret_' + 'x' * 48
os.environ['DATABASE_URL'] = 'sqlite+pysqlite:///:memory:'

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.core.database import Base, get_db
from app.main import app
from app.models import User
from app.core.security import hash_password

engine = create_engine('sqlite+pysqlite:///:memory:', connect_args={'check_same_thread': False}, poolclass=StaticPool)
TestingSession = sessionmaker(bind=engine, expire_on_commit=False)

@pytest.fixture
def client():
    Base.metadata.create_all(engine)
    def override():
        with TestingSession() as db:
            yield db
    app.dependency_overrides[get_db] = override
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)

def login(client, email, password):
    response = client.post('/api/auth/login', data={'username': email, 'password': password})
    assert response.status_code == 200, response.text
    return {'Authorization': 'Bearer ' + response.json()['access_token']}

def test_driver_auth_and_rbac(client):
    with TestingSession.begin() as db:
        db.add(User(full_name='Admin', email='admin@example.com', hashed_password=hash_password('longpassword12345'), role='admin'))
    admin = login(client, 'admin@example.com', 'longpassword12345')
    registration = client.post('/api/auth/register', headers=admin, json={'full_name': 'Test Driver', 'email': 'driver@example.com', 'password': 'longpassword12345'})
    assert registration.status_code == 201
    assert registration.json()['role'] == 'driver'
    assert 'hashed_password' not in registration.json()
    assert client.post('/api/auth/register', headers=admin, json={'full_name': 'Test Driver', 'email': 'driver@example.com', 'password': 'longpassword12345'}).status_code == 409
    assert client.post('/api/auth/login', data={'username': 'driver@example.com', 'password': 'wrong'}).status_code == 401
    assert client.get('/api/vehicles').status_code == 401
    headers = login(client, 'driver@example.com', 'longpassword12345')
    assert client.get('/api/auth/me', headers=headers).json()['role'] == 'driver'
    assert client.get('/api/vehicles', headers=headers).status_code == 403
    vehicle = {'vehicle_id': 'VH004', 'registration_number': 'TS11GH3456', 'vehicle_type': 'Truck', 'capacity': 3500}
    assert client.post('/api/vehicles', headers=headers, json=vehicle).status_code == 403
    assert client.get('/api/auth/me', headers={'Authorization': 'Bearer invalid'}).status_code == 401

def test_manager_vehicle_registration(client):
    with TestingSession() as db:
        db.add(User(full_name='Admin', email='admin@example.com', hashed_password=hash_password('longpassword12345'), role='fleet_manager', is_active=True))
        db.commit()
    headers = login(client, 'admin@example.com', 'longpassword12345')
    vehicle = {'vehicle_id': 'VH004', 'registration_number': 'TS11GH3456', 'vehicle_type': 'Truck', 'capacity': 3500}
    response = client.post('/api/vehicles', headers=headers, json=vehicle)
    assert response.status_code == 201, response.text
    assert client.post('/api/vehicles', headers=headers, json=vehicle).status_code == 409
    assert client.post('/api/vehicles', headers=headers, json={**vehicle, 'vehicle_id': 'VH005', 'registration_number': 'DIFFERENT', 'capacity': -1}).status_code == 422
    assert client.get('/api/vehicles', headers=headers).json()['total_vehicles'] == 1
    assert client.patch('/api/vehicles/VH004/status?status_value=Maintenance', headers=headers).json()['status'] == 'Maintenance'
