"""Create users and vehicles tables.

Revision ID: 0001_initial
Revises:
"""
from alembic import op
import sqlalchemy as sa

revision = '0001_initial'
down_revision = None
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('users',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('full_name', sa.String(100), nullable=False),
        sa.Column('email', sa.String(255), nullable=False),
        sa.Column('hashed_password', sa.String(512), nullable=False),
        sa.Column('role', sa.String(30), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
    )
    op.create_index('ix_users_email', 'users', ['email'], unique=True)
    op.create_table('vehicles',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('vehicle_id', sa.String(40), nullable=False),
        sa.Column('registration_number', sa.String(50), nullable=False, unique=True),
        sa.Column('vehicle_type', sa.String(50), nullable=False),
        sa.Column('capacity', sa.Integer(), nullable=False),
        sa.Column('fuel_type', sa.String(30), nullable=False),
        sa.Column('status', sa.String(30), nullable=False),
        sa.Column('assigned_driver_id', sa.String(36), sa.ForeignKey('users.id'), nullable=True),
        sa.CheckConstraint('capacity > 0', name='vehicle_capacity_positive'),
    )
    op.create_index('ix_vehicles_vehicle_id', 'vehicles', ['vehicle_id'], unique=True)

def downgrade():
    op.drop_index('ix_vehicles_vehicle_id', table_name='vehicles')
    op.drop_table('vehicles')
    op.drop_index('ix_users_email', table_name='users')
    op.drop_table('users')
