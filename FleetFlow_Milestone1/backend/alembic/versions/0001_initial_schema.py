from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ENUM

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None

# Explicit checkfirst calls own type creation, including when a type already exists.
user_role = ENUM("administrator", "fleet_manager", "driver", "dispatcher", name="user_role", create_type=False)
vehicle_status = ENUM("active", "in_transit", "maintenance", "idle", name="vehicle_status", create_type=False)

def upgrade():
    bind = op.get_bind()
    user_role.create(bind, checkfirst=True)
    vehicle_status.create(bind, checkfirst=True)
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("username", sa.String(50), nullable=False),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("role", user_role, nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_users_id", "users", ["id"])
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_table(
        "vehicles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("vehicle_id", sa.String(30), nullable=False),
        sa.Column("registration_number", sa.String(30), nullable=False),
        sa.Column("vehicle_type", sa.String(50), nullable=False),
        sa.Column("capacity", sa.Float(), nullable=False, server_default="0"),
        sa.Column("fuel_type", sa.String(30), nullable=False, server_default="Diesel"),
        sa.Column("status", vehicle_status, nullable=False, server_default="active"),
        sa.Column("assigned_driver_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_vehicles_id", "vehicles", ["id"])
    op.create_index("ix_vehicles_vehicle_id", "vehicles", ["vehicle_id"], unique=True)
    op.create_index("ix_vehicles_registration_number", "vehicles", ["registration_number"], unique=True)

def downgrade():
    op.drop_index("ix_vehicles_registration_number", table_name="vehicles")
    op.drop_index("ix_vehicles_vehicle_id", table_name="vehicles")
    op.drop_index("ix_vehicles_id", table_name="vehicles")
    op.drop_table("vehicles")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_index("ix_users_username", table_name="users")
    op.drop_index("ix_users_id", table_name="users")
    op.drop_table("users")
    vehicle_status.drop(op.get_bind(), checkfirst=True)
    user_role.drop(op.get_bind(), checkfirst=True)
