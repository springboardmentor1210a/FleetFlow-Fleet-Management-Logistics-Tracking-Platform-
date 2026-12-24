"""Add shipment tracking, delivery status history, and GPS locations."""

from alembic import op
import sqlalchemy as sa

revision = "0004_shipment_tracking"
down_revision = "0003_create_drivers"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipments",
        sa.Column("shipment_id", sa.Integer(), nullable=False),
        sa.Column("tracking_number", sa.String(length=40), nullable=False),
        sa.Column("description", sa.String(length=200), nullable=False),
        sa.Column("origin", sa.String(length=200), nullable=False),
        sa.Column("destination", sa.String(length=200), nullable=False),
        sa.Column("estimated_delivery", sa.Date(), nullable=True),
        sa.Column("current_status", sa.String(length=30), server_default="pending", nullable=False),
        sa.Column("created_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "current_status IN ('pending', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'delayed', 'cancelled')",
            name="ck_shipments_valid_status",
        ),
        sa.ForeignKeyConstraint(["created_by"], ["users.user_id"], name="fk_shipments_created_by_users"),
        sa.PrimaryKeyConstraint("shipment_id", name="pk_shipments"),
        sa.UniqueConstraint("tracking_number", name="uq_shipments_tracking_number"),
    )
    op.create_table(
        "shipment_status_events",
        sa.Column("event_id", sa.Integer(), nullable=False),
        sa.Column("shipment_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("note", sa.String(length=300), nullable=True),
        sa.Column("changed_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["changed_by"], ["users.user_id"], name="fk_shipment_status_events_changed_by_users"),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.shipment_id"], name="fk_shipment_status_events_shipment_id_shipments", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("event_id", name="pk_shipment_status_events"),
    )
    op.create_index("ix_shipment_status_events_shipment_id", "shipment_status_events", ["shipment_id"])
    op.create_table(
        "shipment_locations",
        sa.Column("location_id", sa.Integer(), nullable=False),
        sa.Column("shipment_id", sa.Integer(), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("accuracy_m", sa.Float(), nullable=True),
        sa.Column("source", sa.String(length=20), server_default="browser_gps", nullable=False),
        sa.Column("recorded_by", sa.Integer(), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("latitude >= -90 AND latitude <= 90", name="ck_shipment_locations_valid_latitude"),
        sa.CheckConstraint("longitude >= -180 AND longitude <= 180", name="ck_shipment_locations_valid_longitude"),
        sa.ForeignKeyConstraint(["recorded_by"], ["users.user_id"], name="fk_shipment_locations_recorded_by_users"),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.shipment_id"], name="fk_shipment_locations_shipment_id_shipments", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("location_id", name="pk_shipment_locations"),
    )
    op.create_index("ix_shipment_locations_shipment_id", "shipment_locations", ["shipment_id"])


def downgrade() -> None:
    op.drop_index("ix_shipment_locations_shipment_id", table_name="shipment_locations")
    op.drop_table("shipment_locations")
    op.drop_index("ix_shipment_status_events_shipment_id", table_name="shipment_status_events")
    op.drop_table("shipment_status_events")
    op.drop_table("shipments")
