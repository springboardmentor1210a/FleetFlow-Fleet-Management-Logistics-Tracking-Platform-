import sqlalchemy as sa
from alembic import op

revision = "0006_driver_attendance"
down_revision = "0005_fuel_monitoring"
branch_labels = None
depends_on = None


attendance_status = sa.Enum(
    "Present",
    "Late",
    "Absent",
    "On Leave",
    name="driver_attendance_status",
    native_enum=False,
)


def upgrade():
    op.create_table(
        "driver_attendance",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("driver_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("attendance_date", sa.Date(), nullable=False),
        sa.Column("status", attendance_status, nullable=False),
        sa.Column("checked_in_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("checked_out_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("note", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("driver_id", "attendance_date", name="uq_driver_attendance_driver_date"),
    )
    op.create_index("ix_driver_attendance_id", "driver_attendance", ["id"])
    op.create_index("ix_driver_attendance_driver_id", "driver_attendance", ["driver_id"])
    op.create_index("ix_driver_attendance_attendance_date", "driver_attendance", ["attendance_date"])


def downgrade():
    op.drop_index("ix_driver_attendance_attendance_date", table_name="driver_attendance")
    op.drop_index("ix_driver_attendance_driver_id", table_name="driver_attendance")
    op.drop_index("ix_driver_attendance_id", table_name="driver_attendance")
    op.drop_table("driver_attendance")
