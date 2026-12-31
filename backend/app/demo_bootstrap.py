"""Initialize the first account in an empty demo database."""
import os

from sqlalchemy import select

from .auth import password_hasher
from .database import SessionLocal
from .models import User


def main():
    password = os.environ["DEMO_ADMIN_PASSWORD"]
    if len(password) < 12:
        raise RuntimeError("Demo administrator password must have at least 12 characters.")
    with SessionLocal() as db:
        if db.scalar(select(User.user_id).limit(1)) is not None:
            return
        db.add(User(
            full_name="FleetFlow Demo Admin", email="admin@fleetflow.example",
            password_hash=password_hasher.hash(password), role="administrator",
        ))
        db.commit()
    print("Demo administrator created.")


if __name__ == "__main__":
    main()
