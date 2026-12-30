from app.core.database import engine
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.fuel import FuelRecord

try:
    FuelRecord.__table__.create(
        bind=engine,
        checkfirst=True
    )

    print("Fuel records table created successfully!")

except Exception as e:
    print("Error creating fuel records table:")
    print(e)