
from database import SessionLocal, engine, Base
from models import User
from auth import hash_password, ROLES

Base.metadata.create_all(bind=engine)

db = SessionLocal()

try:
    for role in ROLES:
        username = role.lower().replace(" ", "_")

        existing = db.query(User).filter(
            User.username == username
        ).first()

        if not existing:
            user = User(
                username=username,
                email=f"{username}@fleetflow.local",
                password=hash_password("Fleet@123"),
                role=role
            )
            db.add(user)

    db.commit()
    print("Test users created successfully!")

finally:
    db.close()
