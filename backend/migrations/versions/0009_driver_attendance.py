"""Add daily driver attendance sessions."""

from alembic import op
import sqlalchemy as sa

revision = "0009_driver_attendance"
down_revision = "0008_jobs_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "driver_attendance",
        sa.Column("attendance_id", sa.Integer(), primary_key=True),
        sa.Column("driver_id", sa.Integer(), sa.ForeignKey("drivers.driver_id", ondelete="CASCADE"), nullable=False),
        sa.Column("attendance_date", sa.Date(), nullable=False),
        sa.Column("check_in_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("check_out_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.CheckConstraint("status IN ('checked_in', 'checked_out')", name="ck_driver_attendance_valid_status"),
        sa.UniqueConstraint("driver_id", "attendance_date", name="uq_driver_attendance_driver_id"),
    )
    op.create_index("ix_driver_attendance_driver_id", "driver_attendance", ["driver_id"])


def downgrade() -> None:
    op.drop_index("ix_driver_attendance_driver_id", table_name="driver_attendance")
    op.drop_table("driver_attendance")
