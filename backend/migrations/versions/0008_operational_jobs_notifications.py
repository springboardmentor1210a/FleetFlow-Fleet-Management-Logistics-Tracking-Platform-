"""Record background job runs and delivery notifications."""

from alembic import op
import sqlalchemy as sa

revision = "0008_jobs_notifications"
down_revision = "0007_analytics_fuel_alerts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "background_job_runs",
        sa.Column("run_id", sa.Integer(), primary_key=True),
        sa.Column("job_name", sa.String(100), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("summary", sa.String(300), nullable=True),
    )
    op.create_table(
        "delivery_notifications",
        sa.Column("notification_id", sa.Integer(), primary_key=True),
        sa.Column("notification_key", sa.String(120), nullable=False, unique=True),
        sa.Column("shipment_id", sa.Integer(), sa.ForeignKey("shipments.shipment_id", ondelete="CASCADE"), nullable=False),
        sa.Column("driver_id", sa.Integer(), sa.ForeignKey("drivers.driver_id", ondelete="CASCADE"), nullable=True),
        sa.Column("audience", sa.String(20), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("description", sa.String(400), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_delivery_notifications_shipment_id", "delivery_notifications", ["shipment_id"])
    op.create_index("ix_delivery_notifications_driver_id", "delivery_notifications", ["driver_id"])


def downgrade() -> None:
    op.drop_table("delivery_notifications")
    op.drop_table("background_job_runs")
