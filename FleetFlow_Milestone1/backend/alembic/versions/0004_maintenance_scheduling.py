from alembic import op
import sqlalchemy as sa

revision = "0004_maintenance_scheduling"
down_revision = "0003_trip_scheduling"
branch_labels = None
depends_on = None

maintenance_status = sa.Enum(
    "Scheduled",
    "In Progress",
    "Completed",
    "Cancelled",
    name="maintenance_status",
    native_enum=False,
)


def upgrade():
    op.create_table(
        "maintenance_schedules",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("vehicle_id", sa.Integer(), sa.ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("service_type", sa.String(100), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", maintenance_status, nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_maintenance_schedules_id", "maintenance_schedules", ["id"])
    op.create_index("ix_maintenance_schedules_vehicle_id", "maintenance_schedules", ["vehicle_id"])
    op.create_index("ix_maintenance_schedules_scheduled_at", "maintenance_schedules", ["scheduled_at"])


def downgrade():
    op.drop_index("ix_maintenance_schedules_scheduled_at", table_name="maintenance_schedules")
    op.drop_index("ix_maintenance_schedules_vehicle_id", table_name="maintenance_schedules")
    op.drop_index("ix_maintenance_schedules_id", table_name="maintenance_schedules")
    op.drop_table("maintenance_schedules")
