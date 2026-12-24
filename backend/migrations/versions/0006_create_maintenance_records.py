"""Create scheduled vehicle maintenance records."""

from alembic import op
import sqlalchemy as sa


revision = "0006_maintenance_records"
down_revision = "0005_trip_scheduling"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "maintenance_records",
        sa.Column("maintenance_id", sa.Integer(), nullable=False),
        sa.Column("vehicle_id", sa.Integer(), nullable=False),
        sa.Column("service_type", sa.String(length=100), nullable=False),
        sa.Column("scheduled_date", sa.Date(), nullable=False),
        sa.Column("notes", sa.String(length=500), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="scheduled", nullable=False),
        sa.Column("created_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('scheduled', 'in_progress', 'completed', 'cancelled')",
            name="ck_maintenance_records_valid_status",
        ),
        sa.ForeignKeyConstraint(["created_by"], ["users.user_id"], name="fk_maintenance_records_created_by_users"),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicles.vehicle_id"], name="fk_maintenance_records_vehicle_id_vehicles"),
        sa.PrimaryKeyConstraint("maintenance_id", name="pk_maintenance_records"),
    )
    op.create_index("ix_maintenance_records_vehicle_id", "maintenance_records", ["vehicle_id"])


def downgrade() -> None:
    op.drop_index("ix_maintenance_records_vehicle_id", table_name="maintenance_records")
    op.drop_table("maintenance_records")
