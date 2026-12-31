import unittest
from types import SimpleNamespace

from fastapi import HTTPException

from app.routers.auth import change_password
from app.schemas import ChangePasswordRequest
from app.security import hash_password, verify_password


class FakeSession:
    def __init__(self):
        self.commits = 0

    def commit(self):
        self.commits += 1


class DriverPasswordTests(unittest.TestCase):
    def setUp(self):
        self.user = SimpleNamespace(hashed_password=hash_password("CurrentPass123"))
        self.db = FakeSession()

    def test_driver_can_change_password_after_verifying_current_password(self):
        payload = ChangePasswordRequest(
            current_password="CurrentPass123",
            new_password="NewPass4567",
        )

        change_password(payload, self.db, self.user)

        self.assertTrue(verify_password("NewPass4567", self.user.hashed_password))
        self.assertEqual(self.db.commits, 1)

    def test_wrong_current_password_does_not_change_password(self):
        payload = ChangePasswordRequest(
            current_password="WrongPass123",
            new_password="NewPass4567",
        )

        with self.assertRaises(HTTPException) as error:
            change_password(payload, self.db, self.user)

        self.assertEqual(error.exception.status_code, 400)
        self.assertTrue(verify_password("CurrentPass123", self.user.hashed_password))
        self.assertEqual(self.db.commits, 0)

    def test_new_password_must_differ_from_current_password(self):
        payload = ChangePasswordRequest(
            current_password="CurrentPass123",
            new_password="CurrentPass123",
        )

        with self.assertRaises(HTTPException) as error:
            change_password(payload, self.db, self.user)

        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(self.db.commits, 0)


if __name__ == "__main__":
    unittest.main()
