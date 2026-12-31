from alembic import op
import sqlalchemy as sa

revision = "0002_shipments_tracking"
down_revision = "0001_initial"
branch_labels = None
depends_on = None

shipment_status = sa.Enum(
    "Pending",
    "Assigned",
    "Picked Up",
    "In Transit",
    "Delivered",
    "Delayed",
    "Cancelled",
    name="shipment_status",
    native_enum=False,
)

def upgrade():
    op.create_table(
        "shipments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tracking_number", sa.String(40), nullable=False),
        sa.Column("package_description", sa.String(240), nullable=False),
        sa.Column("weight_kg", sa.Float(), nullable=True),
        sa.Column("origin_name", sa.String(160), nullable=False),
        sa.Column("origin_latitude", sa.Float(), nullable=False),
        sa.Column("origin_longitude", sa.Float(), nullable=False),
        sa.Column("destination_name", sa.String(160), nullable=False),
        sa.Column("destination_latitude", sa.Float(), nullable=False),
        sa.Column("destination_longitude", sa.Float(), nullable=False),
        sa.Column("stops", sa.JSON(), nullable=False),
        sa.Column("status", shipment_status, nullable=False, server_default="Pending"),
        sa.Column("assigned_driver_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("assigned_vehicle_id", sa.Integer(), sa.ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("estimated_arrival", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("current_latitude", sa.Float(), nullable=True),
        sa.Column("current_longitude", sa.Float(), nullable=True),
        sa.Column("location_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("route_distance_meters", sa.Integer(), nullable=True),
        sa.Column("route_duration_seconds", sa.Integer(), nullable=True),
        sa.Column("route_polyline", sa.Text(), nullable=True),
        sa.Column("optimized_stop_order", sa.JSON(), nullable=True),
        sa.Column("route_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_shipments_id", "shipments", ["id"])
    op.create_index("ix_shipments_tracking_number", "shipments", ["tracking_number"], unique=True)
    op.create_index("ix_shipments_assigned_driver_id", "shipments", ["assigned_driver_id"])
    op.create_index("ix_shipments_assigned_vehicle_id", "shipments", ["assigned_vehicle_id"])

    op.create_table(
        "shipment_locations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("shipment_id", sa.Integer(), sa.ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("accuracy_meters", sa.Float(), nullable=True),
        sa.Column("speed_kph", sa.Float(), nullable=True),
        sa.Column("heading_degrees", sa.Float(), nullable=True),
        sa.Column("reported_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_shipment_locations_id", "shipment_locations", ["id"])
    op.create_index("ix_shipment_locations_shipment_id", "shipment_locations", ["shipment_id"])

    op.create_table(
        "shipment_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("shipment_id", sa.Integer(), sa.ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("previous_status", sa.String(30), nullable=True),
        sa.Column("new_status", sa.String(30), nullable=False),
        sa.Column("note", sa.String(240), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_shipment_events_id", "shipment_events", ["id"])
    op.create_index("ix_shipment_events_shipment_id", "shipment_events", ["shipment_id"])

def downgrade():
    op.drop_index("ix_shipment_events_shipment_id", table_name="shipment_events")
    op.drop_index("ix_shipment_events_id", table_name="shipment_events")
    op.drop_table("shipment_events")
    op.drop_index("ix_shipment_locations_shipment_id", table_name="shipment_locations")
    op.drop_index("ix_shipment_locations_id", table_name="shipment_locations")
    op.drop_table("shipment_locations")
    op.drop_index("ix_shipments_assigned_vehicle_id", table_name="shipments")
    op.drop_index("ix_shipments_assigned_driver_id", table_name="shipments")
    op.drop_index("ix_shipments_tracking_number", table_name="shipments")
    op.drop_index("ix_shipments_id", table_name="shipments")
    op.drop_table("shipments")
