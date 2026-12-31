from alembic import op
import sqlalchemy as sa

revision = "0009_route_preferences"
down_revision = "0008_shipment_status_lifecycle"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "shipments",
        sa.Column("route_preference", sa.String(length=30), nullable=True),
    )
    op.execute(sa.text("UPDATE shipments SET route_preference = 'Fastest' WHERE route_updated_at IS NOT NULL"))


def downgrade():
    op.drop_column("shipments", "route_preference")
