import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool
from dotenv import load_dotenv

from app.core.database import Base

# Load environment variables
load_dotenv()

# Import all models
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.password_reset_token import PasswordResetToken
from app.models.maintenance import Maintenance
from app.models.shipment import Shipment
from app.models.shipment_status_history import ShipmentStatusHistory
from app.models.attendance import Attendance

# Alembic configuration
config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Read PostgreSQL connection URL from .env
database_url = os.getenv("DATABASE_URL")

if not database_url:
    raise ValueError("DATABASE_URL is missing from the .env file")

config.set_main_option(
    "sqlalchemy.url",
    database_url.replace("%", "%%")
)

# Model metadata
target_metadata = Base.metadata


def run_migrations_offline():
    url = config.get_main_option("sqlalchemy.url")

    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    connectable = engine_from_config(
        config.get_section(config.config_ini_section),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True
        )

        with context.begin_transaction():
            context.run_migrations()

    connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()