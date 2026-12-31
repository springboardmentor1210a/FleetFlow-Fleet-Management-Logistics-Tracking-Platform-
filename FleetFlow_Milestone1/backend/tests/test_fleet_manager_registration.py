import unittest
from datetime import datetime, timezone

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.dependencies import get_current_user
from app.main import app
from app.models import AccountRegistration, User, UserRole
from app.routers.auth import (
    approve_fleet_manager_registration,
    fleet_manager_registration_status,
    reject_fleet_manager_registration,
    request_fleet_manager_registration,
)
from app.schemas import FleetManagerRegistrationCreate, LoginRequest, RegistrationDecision
from app.routers.auth import login
from app.security import verify_password


class FleetManagerRegistrationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.session = self.Session()
        self.admin = User(
            username="admin-registration-test",
            full_name="Registration Admin",
            email="admin-registration-test@example.com",
            hashed_password="not-a-real-password-hash",
            role=UserRole.administrator,
            is_active=True,
            created_at=datetime.now(timezone.utc),
        )
        self.session.add(self.admin)
        self.session.commit()

    def tearDown(self):
        self.session.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_request_creates_no_user_until_approval_then_status_returns_login_token(self):
        payload = FleetManagerRegistrationCreate(
            username="pending-manager",
            full_name="Pending Manager",
            email="PENDING@example.com",
            phone_number="9876543210",
            password="SecurePass123",
        )

        request = request_fleet_manager_registration(payload, self.session)

        self.assertEqual(request["status"], "Pending")
        self.assertIsNone(self.session.query(User).filter_by(username="pending-manager").first())
        with self.assertRaises(HTTPException) as error:
            login(LoginRequest(username="pending-manager", password="SecurePass123"), self.session)
        self.assertEqual(error.exception.status_code, 401)

        registration = self.session.get(AccountRegistration, request["registration_id"])
        self.assertTrue(verify_password("SecurePass123", registration.hashed_password))
        approved = approve_fleet_manager_registration(registration.id, self.session, self.admin)
        self.assertEqual(approved["status"], "Approved")
        self.assertEqual(registration.hashed_password, "")

        manager = self.session.query(User).filter_by(username="pending-manager").one()
        self.assertEqual(manager.role, UserRole.fleet_manager)
        self.assertEqual(manager.email, "pending@example.com")
        result = fleet_manager_registration_status(
            registration.id,
            request["registration_token"],
            self.session,
        )
        self.assertEqual(result["status"], "Approved")
        self.assertEqual(result["user"]["role"], UserRole.fleet_manager.value)
        self.assertTrue(result["access_token"])

    def test_registration_token_is_required_to_check_status(self):
        request = request_fleet_manager_registration(
            FleetManagerRegistrationCreate(
                username="private-manager",
                full_name="Private Manager",
                email="private@example.com",
                phone_number="9876543210",
                password="SecurePass123",
            ),
            self.session,
        )

        with self.assertRaises(HTTPException) as error:
            fleet_manager_registration_status(
                request["registration_id"],
                "wrong-registration-token-value",
                self.session,
            )
        self.assertEqual(error.exception.status_code, 404)

    def test_rejection_does_not_create_an_account_and_discards_password_hash(self):
        request = request_fleet_manager_registration(
            FleetManagerRegistrationCreate(
                username="rejected-manager",
                full_name="Rejected Manager",
                email="rejected@example.com",
                phone_number="9876543210",
                password="SecurePass123",
            ),
            self.session,
        )
        registration = self.session.get(AccountRegistration, request["registration_id"])

        result = reject_fleet_manager_registration(
            registration.id,
            RegistrationDecision(review_note="Please contact the fleet office."),
            self.session,
            self.admin,
        )

        self.assertEqual(result["status"], "Rejected")
        self.assertEqual(result["review_note"], "Please contact the fleet office.")
        self.assertEqual(registration.hashed_password, "")
        self.assertIsNone(self.session.query(User).filter_by(username="rejected-manager").first())
        self.assertEqual(
            fleet_manager_registration_status(
                registration.id,
                request["registration_token"],
                self.session,
            )["status"],
            "Rejected",
        )

    def test_google_login_is_removed(self):
        with TestClient(app) as client:
            self.assertEqual(client.post("/api/auth/google", json={}).status_code, 404)

    def test_driver_requires_manager_approval(self):
        app.dependency_overrides[get_db] = lambda: self.session
        self.addCleanup(app.dependency_overrides.clear)
        data = dict(username="applicant", password="SecurePass123", full_name="Driver Applicant",
                    email="driver@example.com", phone_number="9876543210",
                    license_number="TN123456", license_category="HMV", license_expiry="2099-01-01")
        credentials = dict(username=data["username"], password=data["password"], expected_role="Driver")
        with TestClient(app) as client:
            endpoint = "/api/auth/register/driver"
            self.assertEqual(client.post(endpoint, json={**data, "license_expiry": "2001-01-01"}).status_code, 422)
            request_id = client.post(endpoint, json=data).json()["registration_id"]
            self.assertEqual(client.post("/api/auth/login", json=credentials).status_code, 401)
            app.dependency_overrides[get_current_user] = lambda: self.admin
            queue = "/api/auth/registrations"
            self.assertEqual(client.get(queue).json(), [])
            self.assertEqual(client.post(f"{queue}/{request_id}/approve").status_code, 404)
            self.admin.role = UserRole.fleet_manager
            self.session.commit()
            self.assertEqual(client.get(queue).json()[0]["license_number"], data["license_number"])
            self.assertEqual(client.post(f"{queue}/{request_id}/reject", json={}).status_code, 200)
            self.assertEqual(client.post("/api/auth/login", json=credentials).status_code, 401)
            request_id = client.post(endpoint, json=data).json()["registration_id"]
            self.assertEqual(client.post(f"{queue}/{request_id}/approve").status_code, 200)
            self.assertEqual(client.post("/api/auth/login", json=credentials).json()["user"]["role"], "Driver")
            driver = self.session.query(User).filter_by(username="applicant").one()
            self.assertEqual(driver.license_category, "HMV")
            self.assertEqual(str(driver.license_expiry), data["license_expiry"])

    def test_manager_creation_and_registration_review_are_admin_only(self):
        manager_user = User(
            username="existing-manager",
            full_name="Existing Manager",
            email="existing-manager@example.com",
            hashed_password="not-a-real-password-hash",
            role=UserRole.fleet_manager,
            is_active=True,
        )
        self.session.add(manager_user)
        self.session.commit()
        app.dependency_overrides[get_db] = lambda: self.session
        app.dependency_overrides[get_current_user] = lambda: manager_user
        try:
            with TestClient(app) as client:
                pending = client.post("/api/auth/register", json={
                    "username": "pending", "full_name": "Pending Manager",
                    "email": "pending@example.com", "phone_number": "9876543210",
                    "password": "SecurePass123",
                }).json()["registration_id"]
                self.assertEqual(client.get("/api/auth/registrations").json(), [])
                self.assertEqual(client.post(f"/api/auth/registrations/{pending}/approve").status_code, 404)
                self.assertEqual(client.get("/api/users/fleet-managers").status_code, 403)
                self.assertEqual(
                    client.post("/api/users/fleet-managers", json={
                        "username": "not-admin-created",
                        "full_name": "Not Admin Created",
                        "email": "not-admin-created@example.com",
                        "phone_number": "9876543210",
                        "password": "SecurePass123",
                    }).status_code,
                    403,
                )

                app.dependency_overrides[get_current_user] = lambda: self.admin
                response = client.post("/api/users/fleet-managers", json={
                    "username": "admin-created",
                    "full_name": "Admin Created",
                    "email": "admin-created@example.com",
                    "phone_number": "9876543210",
                    "password": "SecurePass123",
                })
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["username"], "admin-created")
                self.assertEqual(
                    client.get("/api/users/fleet-managers").status_code,
                    200,
                )
        finally:
            app.dependency_overrides.clear()

    def test_registration_http_flow_authenticates_only_after_admin_approval(self):
        app.dependency_overrides[get_db] = lambda: self.session
        app.dependency_overrides[get_current_user] = lambda: self.admin
        try:
            with TestClient(app) as client:
                response = client.post("/api/auth/register", json={
                    "username": "http-manager",
                    "full_name": "HTTP Manager",
                    "email": "http-manager@example.com",
                    "phone_number": "9876543210",
                    "password": "SecurePass123",
                })
                self.assertEqual(response.status_code, 201)
                request = response.json()
                self.assertIsNone(self.session.query(User).filter_by(username="http-manager").first())
                status_response = client.get(
                    f"/api/auth/register/{request['registration_id']}/status",
                    headers={"X-Registration-Token": request["registration_token"]},
                )
                self.assertEqual(status_response.json()["status"], "Pending")
                self.assertNotIn("access_token", status_response.json())

                approval = client.post(
                    f"/api/auth/registrations/{request['registration_id']}/approve"
                )
                self.assertEqual(approval.status_code, 200)

                app.dependency_overrides.pop(get_current_user)
                status_response = client.get(
                    f"/api/auth/register/{request['registration_id']}/status",
                    headers={"X-Registration-Token": request["registration_token"]},
                )
                self.assertEqual(status_response.status_code, 200)
                login_token = status_response.json()["access_token"]
                profile = client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {login_token}"},
                )
                self.assertEqual(profile.status_code, 200)
                self.assertEqual(profile.json()["role"], UserRole.fleet_manager.value)
        finally:
            app.dependency_overrides.clear()


if __name__ == "__main__":
    unittest.main()
