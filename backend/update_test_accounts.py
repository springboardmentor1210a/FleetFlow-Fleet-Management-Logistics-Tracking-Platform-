from getpass import getpass
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.user import User

db = SessionLocal()

try:
    for user_id in [1, 2]:
        user = db.query(User).filter(User.id == user_id).first()

        if not user:
            raise ValueError(f"User ID {user_id} not found")

        print(f"\nUpdating Account {user_id}")

        username = input("Enter new username: ").strip()
        full_name = input("Enter new full name: ").strip()
        email = input("Enter new email: ").strip().lower()

        password = getpass("Enter new password: ")
        confirm_password = getpass("Confirm new password: ")

        if not username or not full_name or not email:
            raise ValueError("Username, name and email cannot be empty")

        if len(password) < 8:
            raise ValueError("Password must contain at least 8 characters")

        if password != confirm_password:
            raise ValueError("Passwords do not match")

        user.username = username
        user.full_name = full_name
        user.email = email
        user.hashed_password = hash_password(password)

    db.flush()

    for user_id in [1, 2]:
        user = db.query(User).filter(User.id == user_id).first()

        duplicate_username = db.query(User).filter(
            User.username == user.username,
            User.id != user_id
        ).first()

        duplicate_email = db.query(User).filter(
            User.email == user.email,
            User.id != user_id
        ).first()

        if duplicate_username or duplicate_email:
            raise ValueError("Duplicate username or email detected")

    db.commit()
    print("\nBoth accounts updated successfully!")

except Exception as error:
    db.rollback()
    print("\nUpdate failed:", error)

finally:
    db.close()