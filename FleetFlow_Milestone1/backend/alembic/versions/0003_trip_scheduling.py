from alembic import op
import sqlalchemy as sa

revision = "0003_trip_scheduling"
down_revision = "0002_shipments_tracking"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "shipments",
        sa.Column("scheduled_departure_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade():
    op.drop_column("shipments", "scheduled_departure_at")
