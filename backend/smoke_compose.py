"""Exercise the running Compose stack with disposable, uniquely identified records."""
import json
import os
from datetime import datetime, timezone, date
from io import BytesIO
from uuid import uuid4

import httpx
from openpyxl import load_workbook
from websockets.sync.client import connect

base = os.getenv("FLEETFLOW_TEST_URL", "http://web").rstrip("/")
client = httpx.Client(base_url=base, timeout=20)
suffix = uuid4().hex[:9]
password = "FleetFlowDemo2026!"

def request(method, path, token=None, expected=200, **kwargs):
    response = client.request(method, path, headers={"Authorization": f"Bearer {token}"} if token else {}, **kwargs)
    assert response.status_code == expected, (method, path, response.status_code, response.text[:350])
    return response

def login(name):
    return request("POST", "/api/auth/login", data={
        "username": f"{name}@fleetflow.example.com", "password": password
    }).json()["access_token"]

assert "FleetFlow" in request("GET", "/").text
assert request("GET", "/api/health").json()["status"] == "healthy"
admin, manager, dispatcher, driver = map(login, ("admin", "manager", "dispatch", "driver"))
for token, role in [(admin, "admin"), (manager, "fleet_manager"), (dispatcher, "dispatcher"), (driver, "driver")]:
    assert request("GET", "/api/auth/me", token).json()["role"] == role
assert request("GET", "/api/auth/me", driver).json()["role"] == "driver"
ops = "/api/operations"
request("GET", ops + "/analytics", driver, expected=403)
request("GET", ops + "/analytics", expected=401)
request("GET", ops + "/drivers", dispatcher, 403)
request("GET", ops + "/users", dispatcher, 403)
request("GET", ops + "/maintenance", dispatcher, 403)
request("GET", ops + "/fuel", dispatcher, 403)
request("GET", ops + "/reports/fuel?format=xlsx", admin, 403)
request("GET", "/api/vehicles", driver, 403)
request("GET", ops + "/events", driver, 403)
for route in ("analytics", "maintenance", "fuel", "attendance", "drivers", "events", "users"):
    request("GET", ops + "/" + route, admin)
    request("GET", ops + "/" + route, manager)
    request("GET", ops + "/" + route, dispatcher, 403)
    request("GET", ops + "/" + route, driver, 403)
for token in (admin, driver, dispatcher):
    request("POST", ops + "/fuel", token, 403, json={})
    request("POST", ops + "/maintenance", token, 403, json={})
    request("POST", ops + "/drivers/unknown/attendance", token, 403, json={})
    request("POST", ops + "/drivers/unknown/license", token, 403, json={})
    request("GET", ops + "/reports/fleet?format=pdf", token, 403)
for token in (driver, dispatcher):
    request("POST", "/api/auth/register", token, 403, json={})
    request("DELETE", ops + "/users/unknown", token, 403)
for token in (admin, driver):
    request("POST", "/api/shipments", token, 403, json={})
    request("POST", ops + "/vehicles/unknown/driver", token, 403, json={"driver_id":None})
request("PATCH", ops + "/account", admin, 403, json={"full_name":"Test"})
request("POST", "/api/auth/register", expected=401, json={"email":"test@example.com","full_name":"Test","password":password})
other = request("POST", "/api/auth/register", admin, 201, json={
    "email":suffix+"@example.com", "full_name":"QA Driver", "password":password, "role":"driver"
}).json()
other_token = request("POST", "/api/auth/login", data={"username":other["email"],"password":password}).json()["access_token"]
request("PATCH", ops + "/users/" + other["id"], admin, 403, json={"role":"fleet_manager"})
request("PATCH", ops + "/users/" + other["id"], manager, 422, json={"role":"driver","password":"changed-password"})
request("POST", ops + "/attendance/me", driver)
assert request("GET", ops + "/attendance/me", driver).json()["status"] == "Present"
request("GET", ops + "/attendance", driver, 403)
drivers = request("GET", ops + "/drivers", admin).json()
driver_id = next(row["id"] for row in drivers if row["email"] == "driver@fleetflow.example.com")
code = "QA-" + suffix
vehicle_body = {"vehicle_id": code, "registration_number": code, "vehicle_type": "Van", "capacity": 550}
vehicle = request("POST", "/api/vehicles", dispatcher, 201, json=vehicle_body).json()
request("POST", "/api/vehicles", admin, 403, json=vehicle_body)
request("POST", "/api/vehicles", manager, 409, json=vehicle_body)
request("POST", f"{ops}/vehicles/{vehicle['id']}/driver", dispatcher, json={"driver_id": driver_id})
today = date.today().isoformat()
request("POST", f"{ops}/drivers/{driver_id}/attendance", manager, json={"day":today,"status":"Present"})
request("POST", f"{ops}/drivers/{driver_id}/license", manager, json={"license_number":"QA-014"})
service = request("POST", ops + "/maintenance", manager, 201, json={
    "vehicle_id":vehicle["id"], "category":"General Inspection", "due_on":today
}).json()
request("POST", f"{ops}/maintenance/{service['id']}/complete", manager, json={"result":"Passed"})
request("POST", ops + "/fuel", manager, 201, json={
    "vehicle_id":vehicle["id"], "recorded_on":today, "liters":15, "distance_km":120, "cost":1400
})
for kind in ("fleet", "fuel", "drivers", "delivery", "maintenance"):
    xlsx = request("GET", f"{ops}/reports/{kind}?format=xlsx", manager)
    assert load_workbook(BytesIO(xlsx.content)).active.max_row >= 1
    assert request("GET", f"{ops}/reports/{kind}?format=pdf", manager).content.startswith(b"%PDF")

shipment = request("POST", "/api/shipments", dispatcher, 201, json={
    "shipment_id":code, "origin":"Hyderabad", "destination":"Gachibowli",
    "origin_lat":17.385, "origin_lon":78.4867, "destination_lat":17.4401,
    "destination_lon":78.3489, "weight_kg":100
}).json()
request("PATCH", f"/api/shipments/{code}/assign", dispatcher, json={"vehicle_id":code})
trip = request("POST", f"/api/shipments/{code}/schedule", dispatcher, 201, json={
    "scheduled_departure":datetime.now(timezone.utc).isoformat(), "mode":"eco"
}).json()
path = "/api/trips/" + trip["id"]
assert request("GET", "/api/trips", other_token).json() == []
assert request("GET", "/api/shipments", other_token).json() == []
with connect(base.replace("http", "ws", 1) + "/ws/trips", open_timeout=10) as socket:
    socket.send(json.dumps({"token":other_token}))
    assert json.loads(socket.recv(timeout=10))["trips"] == []
request("POST", path + "/start", other_token, 403)
request("POST", path + "/start", admin, 403)
request("POST", path + "/start", driver)
assert request("POST", path + "/stop", driver).json()["status"] == "Stopped"
request("PATCH", "/api/vehicles/" + code + "/status?status_value=Available", dispatcher, 409)
request("POST", f"{ops}/vehicles/{vehicle['id']}/driver", dispatcher, 409, json={"driver_id":other["id"]})
request("POST", path + "/simulate-step", dispatcher, 409)
assert request("POST", path + "/resume", driver).json()["status"] == "In Transit"
request("POST", path + "/deliver", other_token, 403)
request("POST", path + "/simulate-step", driver, 403)
request("POST", path + "/stop", other_token, 403)
request("PATCH", f"/api/shipments/{code}/status", other_token, 403, json={"status":"Delayed"})
request("GET", path + "/locations", driver, 403)
request("DELETE", ops + "/users/" + other["id"], admin, 204)
request("GET", "/api/auth/me", other_token, 401)
request("POST", "/api/auth/login", expected=403, data={"username":other["email"],"password":password})
request("POST", path + "/location", dispatcher, json={"latitude":17.40,"longitude":78.41})
locations = request("GET", path + "/locations", admin).json()
assert locations[-1]["source"] == "device"
request("POST", path + "/recalculate?mode=shortest", dispatcher)
request("PATCH", f"/api/shipments/{code}/status", driver, json={"status":"Delayed","reason":"Road closure"})
request("POST", path + "/simulate-step", dispatcher)
with connect(base.replace("http", "ws", 1) + "/ws/trips", open_timeout=10) as socket:
    socket.send(json.dumps({"token":admin}))
    snapshot = json.loads(socket.recv(timeout=10))
    assert any(row["id"] == trip["id"] and row["status"] == "Delayed" and row["progress"] == 5
               for row in snapshot["trips"])
assert request("POST", path + "/deliver", driver).json()["status"] == "Delivered"
assert any(row["id"] == shipment["id"] and row["status"] == "Delivered" for row in request("GET", "/api/shipments", admin).json())
events = request("GET", ops + "/events", admin, params={"subject":code}).json()
assert {"Delivery","Route change","Trip assignment"}.issubset(row["kind"] for row in events)
assert any("Road closure" in row["message"] for row in events)
assert any(row["vehicle"] == code and row["last_inspection"] == "Passed"
           for row in request("GET", ops + "/analytics", admin).json()["health"])
print("Compose smoke passed: frontend, authentication, roles, driver, maintenance, fuel, 10 exports, dispatch, GPS, WebSocket, delivery and alerts.")
