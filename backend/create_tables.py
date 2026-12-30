from app.core.database import Base, engine

# Import all models
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.maintenance import Maintenance

print("Creating FleetFlow PostgreSQL tables...")

Base.metadata.create_all(bind=engine)

print("FleetFlow PostgreSQL tables created successfully!")