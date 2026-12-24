"""Create scheduled shipment, vehicle, and driver assignments."""

from alembic import op
import sqlalchemy as sa


revision = "0005_trip_scheduling"
down_revision = "0004_shipment_tracking"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "trips",
        sa.Column("trip_id", sa.Integer(), nullable=False),
        sa.Column("shipment_id", sa.Integer(), nullable=False),
        sa.Column("vehicle_id", sa.Integer(), nullable=False),
        sa.Column("driver_id", sa.Integer(), nullable=False),
        sa.Column("planned_departure", sa.DateTime(timezone=True), nullable=False),
        sa.Column("planned_arrival", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="scheduled", nullable=False),
        sa.Column("created_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('scheduled', 'in_progress', 'completed', 'cancelled')",
            name="ck_trips_valid_status",
        ),
        sa.CheckConstraint(
            "planned_arrival > planned_departure",
            name="ck_trips_valid_schedule_window",
        ),
        sa.ForeignKeyConstraint(["created_by"], ["users.user_id"], name="fk_trips_created_by_users"),
        sa.ForeignKeyConstraint(["driver_id"], ["drivers.driver_id"], name="fk_trips_driver_id_drivers"),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.shipment_id"], name="fk_trips_shipment_id_shipments"),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicles.vehicle_id"], name="fk_trips_vehicle_id_vehicles"),
        sa.PrimaryKeyConstraint("trip_id", name="pk_trips"),
        sa.UniqueConstraint("shipment_id", name="uq_trips_shipment_id"),
    )
    op.create_index("ix_trips_vehicle_window", "trips", ["vehicle_id", "planned_departure", "planned_arrival"])
    op.create_index("ix_trips_driver_window", "trips", ["driver_id", "planned_departure", "planned_arrival"])


def downgrade() -> None:
    op.drop_index("ix_trips_driver_window", table_name="trips")
    op.drop_index("ix_trips_vehicle_window", table_name="trips")
    op.drop_table("trips")
