
from getpass import getpass

from database import SessionLocal
from models import User
from auth import hash_password


def create_initial_admin():
    db = SessionLocal()

    try:
        existing_admin = db.query(User).filter(
        User.role == "Administrator",
        User.is_approved == True
    ).first()

        if existing_admin:
            print("An Administrator already exists.")
            print("Initial setup is no longer available.")
            return

        print("\n=== FleetFlow Initial Administrator Setup ===")

        username = input("Enter administrator username: ").strip()
        email = input("Enter administrator email: ").strip().lower()

        if not username or not email:
            print("Username and email are required.")
            return

        existing_user = db.query(User).filter(
            (User.username == username) |
            (User.email == email)
        ).first()

        if existing_user:
            print("Username or email already exists.")
            return

        password = getpass("Enter password (minimum 8 characters): ")
        confirm_password = getpass("Confirm password: ")

        if len(password) < 8:
            print("Password must contain at least 8 characters.")
            return

        if password != confirm_password:
            print("Passwords do not match.")
            return

        administrator = User(
            username=username,
            email=email,
            password=hash_password(password),
            role="Administrator",
            is_approved=True
        )

        db.add(administrator)
        db.commit()

        print("\nInitial Administrator created successfully.")
        print("You can now log in to FleetFlow.")

    except Exception as error:
        db.rollback()
        print(f"Setup failed: {error}")

    finally:
        db.close()


if __name__ == "__main__":
    create_initial_admin()
