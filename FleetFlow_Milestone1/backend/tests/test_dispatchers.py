import secrets
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import DispatcherRequest, User, UserRole
from app.security import hash_password, verify_password

REGISTER = "/api/auth/register/dispatcher"
ROOT = "/api/dispatchers"


class DispatcherTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", poolclass=StaticPool,
                                    connect_args={"check_same_thread": False})
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        self.secret = secrets.token_urlsafe(20)
        self.fields = dict(username="alex", full_name="Alex Doe", email="alex@example.com",
                           phone_number="+91 9876543210")
        self.application = dict(self.fields, password=self.secret, confirm_password=self.secret)
        self.direct = dict(self.fields, password=self.secret, is_active=True)
        with Session(self.engine) as db:
            hashed = hash_password(self.secret)
            for role in (UserRole.fleet_manager, UserRole.administrator, UserRole.driver):
                db.add(User(username=role.name, full_name=role.value, role=role,
                            email=role.name + "@example.com", hashed_password=hashed))
            db.commit()

        def session():
            with Session(self.engine) as db:
                yield db

        app.dependency_overrides[get_db] = session
        self.addCleanup(app.dependency_overrides.pop, get_db)
        self.client = self.enterContext(TestClient(app))
        self.manager = self.headers(self.login("fleet_manager"))

    def login(self, name="alex", **changes):
        return self.client.post("/api/auth/login", json={"username": name, "password": self.secret, **changes})

    def headers(self, response):
        self.assertEqual(response.status_code, 200)
        return {"Authorization": "Bearer " + response.json()["access_token"]}

    def apply(self):
        result = self.client.post(REGISTER, json=self.application)
        self.assertEqual(result.status_code, 201)
        self.assertEqual(result.json()["status"], "Pending")
        listing = self.client.get(ROOT, headers=self.manager)
        self.assertNotIn("password", listing.text)
        self.assertNotIn(self.secret, listing.text)
        row = listing.json()["requests"][0]
        with Session(self.engine) as db:
            self.assertTrue(verify_password(self.secret, db.get(DispatcherRequest, row["id"]).hashed_password))
        return f"{ROOT}/requests/{row['id']}"

    def test_registration_and_approval(self):
        path = self.apply()
        self.assertEqual(self.login().status_code, 401)
        for change in (dict(username="ALEX", email="another@example.com"), dict(username="other")):
            self.assertEqual(self.client.post(REGISTER, json={**self.application, **change}).status_code, 409)
        self.assertEqual(self.client.post(ROOT, json=self.direct, headers=self.manager).status_code, 409)
        response = self.client.post(path + "/approve", headers=self.manager)
        self.assertEqual(response.json()["status"], "Approved")
        self.assertEqual(self.client.post(path + "/approve", headers=self.manager).status_code, 409)
        login = self.login(expected_role="Dispatcher")
        self.assertEqual(login.json()["user"]["role"], "Dispatcher")
        self.assertEqual(self.client.get(ROOT, headers=self.headers(login)).status_code, 403)
        self.assertEqual(self.client.post(REGISTER, json=self.application).status_code, 409)
        with Session(self.engine) as db:
            self.assertIsNone(db.query(DispatcherRequest).one().hashed_password)
            self.assertEqual(db.query(User).filter_by(role=UserRole.dispatcher).count(), 1)

    def test_reject_and_history(self):
        path = self.apply()
        for reason, code in [("  ", 422), ("Missing verification", 200)]:
            result = self.client.post(path + "/reject", json={"reason": reason}, headers=self.manager)
            self.assertEqual(result.status_code, code)
        self.assertEqual(self.login().status_code, 401)
        admin = self.headers(self.login("administrator", expected_role="Administrator"))
        row = self.client.get(ROOT, headers=admin).json()["requests"][0]
        self.assertEqual(row["status"], "Rejected")
        self.assertTrue(row["reviewed_at"] and row["reviewed_by_user_id"])
        self.assertEqual(row["rejection_reason"], "Missing verification")
        self.assertEqual(self.client.post(path + "/approve", headers=admin).status_code, 409)
        self.assertEqual(self.client.post(REGISTER, json=self.application).status_code, 201)

    def test_direct_first_login_edit_and_deactivation(self):
        result = self.client.post(ROOT, json=self.direct, headers=self.manager)
        self.assertEqual(result.status_code, 201)
        path = ROOT + "/" + str(result.json()["id"])
        self.assertEqual(self.login().status_code, 403)
        self.assertEqual(self.login(new_password=self.secret).status_code, 422)
        replacement = secrets.token_urlsafe(22)
        token = self.headers(self.login(new_password=replacement))
        self.assertEqual(self.login().status_code, 401)
        self.assertEqual(self.client.get("/api/auth/me", headers=token).status_code, 200)
        edited = self.client.put(path, json=dict(self.fields, full_name="Alex Lee"), headers=self.manager)
        self.assertEqual(edited.json()["full_name"], "Alex Lee")
        for active in (False, True):
            result = self.client.patch(path + "/status", json=dict(is_active=active), headers=self.manager)
            self.assertEqual(result.json()["is_active"], active)
            self.assertEqual(self.client.get("/api/auth/me", headers=token).status_code, 401)
            self.assertEqual(self.login(password=replacement).status_code, 200 if active else 401)

    def test_rbac(self):
        path = self.apply()
        driver = self.headers(self.login("driver"))
        self.assertEqual(self.client.get(ROOT).status_code, 401)
        self.assertEqual(self.client.post(path + "/approve", headers=driver).status_code, 403)
        self.assertEqual(self.client.post(ROOT, json=self.direct, headers=driver).status_code, 403)
        self.assertEqual(self.client.post(ROOT, json=dict(self.direct, role="Administrator"), headers=self.manager).status_code, 422)
        admin = self.login("administrator")
        target = ROOT + "/" + str(admin.json()["user"]["id"])
        self.assertEqual(self.client.patch(target + "/status", json={"is_active": False}, headers=self.manager).status_code, 404)
        self.assertEqual(self.client.put(target, json=self.fields, headers=self.manager).status_code, 404)
        self.assertEqual(self.client.post(path + "/approve", headers=self.headers(admin)).status_code, 200)

    def test_validation_and_limit(self):
        for field, value in [("email", "bad"), ("phone_number", "abcdefgh"), ("full_name", "  "),
                             ("username", " "), ("role", "Administrator"), ("confirm_password", "different")]:
            response = self.client.post(REGISTER, json={**self.application, field: value})
            self.assertEqual(response.status_code, 422)
        incomplete = self.application.copy()
        del incomplete["full_name"]
        invalid = self.client.post(REGISTER, json=incomplete)
        self.assertEqual(invalid.status_code, 422)
        self.assertNotIn(self.secret, invalid.text)
        for _ in range(3):
            self.assertEqual(self.client.post(REGISTER, json={}).status_code, 422)
        self.assertEqual(self.client.post(REGISTER, json=self.application).status_code, 429)
