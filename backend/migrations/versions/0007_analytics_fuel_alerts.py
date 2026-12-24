"""Add fuel monitoring records and generated operational alerts."""

from alembic import op
import sqlalchemy as sa


revision = "0007_analytics_fuel_alerts"
down_revision = "0006_maintenance_records"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "fuel_records",
        sa.Column("fuel_record_id", sa.Integer(), nullable=False),
        sa.Column("vehicle_id", sa.Integer(), nullable=False),
        sa.Column("recorded_on", sa.Date(), nullable=False),
        sa.Column("litres", sa.Numeric(10, 2), nullable=False),
        sa.Column("total_cost", sa.Numeric(12, 2), nullable=False),
        sa.Column("odometer_km", sa.Numeric(12, 2), nullable=True),
        sa.Column("notes", sa.String(300), nullable=True),
        sa.Column("recorded_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("litres > 0", name="ck_fuel_records_positive_litres"),
        sa.CheckConstraint("total_cost >= 0", name="ck_fuel_records_nonnegative_cost"),
        sa.CheckConstraint("odometer_km IS NULL OR odometer_km >= 0", name="ck_fuel_records_valid_odometer"),
        sa.ForeignKeyConstraint(["recorded_by"], ["users.user_id"], name="fk_fuel_records_recorded_by_users"),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicles.vehicle_id"], name="fk_fuel_records_vehicle_id_vehicles"),
        sa.PrimaryKeyConstraint("fuel_record_id", name="pk_fuel_records"),
    )
    op.create_index("ix_fuel_records_vehicle_id", "fuel_records", ["vehicle_id"])
    op.create_index("ix_fuel_records_recorded_on", "fuel_records", ["recorded_on"])

    op.create_table(
        "operational_alerts",
        sa.Column("alert_id", sa.Integer(), nullable=False),
        sa.Column("alert_key", sa.String(120), nullable=False),
        sa.Column("severity", sa.String(20), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("description", sa.String(400), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("severity IN ('info', 'warning', 'critical')", name="ck_operational_alerts_valid_severity"),
        sa.PrimaryKeyConstraint("alert_id", name="pk_operational_alerts"),
        sa.UniqueConstraint("alert_key", name="uq_operational_alerts_alert_key"),
    )


def downgrade() -> None:
    op.drop_table("operational_alerts")
    op.drop_index("ix_fuel_records_recorded_on", table_name="fuel_records")
    op.drop_index("ix_fuel_records_vehicle_id", table_name="fuel_records")
    op.drop_table("fuel_records")
