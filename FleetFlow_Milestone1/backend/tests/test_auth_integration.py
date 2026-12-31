import secrets
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import User, UserRole
from app.security import hash_password


class AuthIntegrationTests(unittest.TestCase):
    def test_portal_and_tracking(self):
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        password = secrets.token_urlsafe(24)
        with Session(engine) as db:
            db.add(User(username="tester", full_name="Test User", email="tester@example.com",
                        hashed_password=hash_password(password), role=UserRole.administrator))
            db.commit()

        def session():
            with Session(engine) as db:
                yield db

        app.dependency_overrides[get_db] = session
        self.addCleanup(app.dependency_overrides.pop, get_db)
        with TestClient(app) as client:
            self.assertEqual(client.get("/api/auth/me").status_code, 401)
            payload = dict(username="tester", password=password, expected_role="Driver")
            self.assertEqual(client.post("/api/auth/login", json=payload).status_code, 403)
            payload["expected_role"] = "Administrator"
            login = client.post("/api/auth/login", json=payload)
            self.assertEqual(login.status_code, 200)
            token = login.json()["access_token"]
            me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(me.json()["role"], "Administrator")
            with client.websocket_connect("/api/ws/tracking") as socket:
                socket.send_json({"type": "authenticate", "token": token})
                self.assertEqual(socket.receive_json()["type"], "connected")
