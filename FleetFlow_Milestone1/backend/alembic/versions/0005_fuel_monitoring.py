import sqlalchemy as sa
from alembic import op

revision = "0005_fuel_monitoring"
down_revision = "0004_maintenance_scheduling"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "fuel_records",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("vehicle_id", sa.Integer(), sa.ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("liters", sa.Float(), nullable=False),
        sa.Column("odometer_km", sa.Float(), nullable=False),
        sa.Column("cost", sa.Float(), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_fuel_records_id", "fuel_records", ["id"])
    op.create_index("ix_fuel_records_vehicle_id", "fuel_records", ["vehicle_id"])
    op.create_index("ix_fuel_records_recorded_at", "fuel_records", ["recorded_at"])


def downgrade():
    op.drop_index("ix_fuel_records_recorded_at", table_name="fuel_records")
    op.drop_index("ix_fuel_records_vehicle_id", table_name="fuel_records")
    op.drop_index("ix_fuel_records_id", table_name="fuel_records")
    op.drop_table("fuel_records")
