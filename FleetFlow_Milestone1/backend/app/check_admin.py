"""Report administrator availability without exposing account details."""
from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import User, UserRole


def main():
    with SessionLocal() as db:
        total, active = db.execute(
            select(func.count(), func.count().filter(User.is_active.is_(True)))
            .select_from(User)
            .where(User.role == UserRole.administrator)
        ).one()
    if active:
        print("An active administrator exists.")
    elif total:
        print("Only inactive administrators exist. Review account access.")
    else:
        print("No administrator exists. Initial administrator setup is required.")


if __name__ == "__main__":
    main()
