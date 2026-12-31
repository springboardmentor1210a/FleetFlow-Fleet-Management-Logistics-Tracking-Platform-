"""Add shipment, trip, location tracking tables.

Revision ID: 0002_logistics
Revises: 0001_initial
"""
from alembic import op
import sqlalchemy as sa

revision = '0002_logistics'
down_revision = '0001_initial'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('shipments',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('shipment_id', sa.String(40), nullable=False),
        sa.Column('origin', sa.String(160), nullable=False),
        sa.Column('destination', sa.String(160), nullable=False),
        sa.Column('origin_lat', sa.Float(), nullable=False),
        sa.Column('origin_lon', sa.Float(), nullable=False),
        sa.Column('destination_lat', sa.Float(), nullable=False),
        sa.Column('destination_lon', sa.Float(), nullable=False),
        sa.Column('weight_kg', sa.Integer(), nullable=False),
        sa.Column('priority', sa.String(12), nullable=False),
        sa.Column('status', sa.String(24), nullable=False),
        sa.Column('vehicle_id', sa.String(36), sa.ForeignKey('vehicles.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint('weight_kg > 0', name='shipment_weight_positive'),
    )
    op.create_index('ix_shipments_shipment_id', 'shipments', ['shipment_id'], unique=True)
    op.create_table('trips',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('shipment_id', sa.String(36), sa.ForeignKey('shipments.id'), nullable=False, unique=True),
        sa.Column('scheduled_departure', sa.DateTime(timezone=True), nullable=False),
        sa.Column('planned_arrival', sa.DateTime(timezone=True), nullable=False),
        sa.Column('estimated_arrival', sa.DateTime(timezone=True), nullable=True),
        sa.Column('actual_arrival', sa.DateTime(timezone=True), nullable=True),
        sa.Column('status', sa.String(24), nullable=False),
        sa.Column('route_geometry', sa.Text(), nullable=False),
        sa.Column('distance_km', sa.Float(), nullable=False),
        sa.Column('duration_minutes', sa.Float(), nullable=False),
        sa.Column('routing_source', sa.String(48), nullable=False),
        sa.Column('traffic_source', sa.String(48), nullable=False),
        sa.Column('progress', sa.Integer(), nullable=False),
        sa.Column('current_lat', sa.Float(), nullable=True),
        sa.Column('current_lon', sa.Float(), nullable=True),
        sa.Column('last_location_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table('gps_locations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('trip_id', sa.String(36), sa.ForeignKey('trips.id'), nullable=False),
        sa.Column('latitude', sa.Float(), nullable=False),
        sa.Column('longitude', sa.Float(), nullable=False),
        sa.Column('recorded_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('source', sa.String(20), nullable=False),
    )
    op.create_index('ix_gps_locations_trip_id', 'gps_locations', ['trip_id'])


def downgrade():
    op.drop_index('ix_gps_locations_trip_id', table_name='gps_locations')
    op.drop_table('gps_locations')
    op.drop_table('trips')
    op.drop_index('ix_shipments_shipment_id', table_name='shipments')
    op.drop_table('shipments')
