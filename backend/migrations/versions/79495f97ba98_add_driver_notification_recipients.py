
"""add driver notification recipients

Revision ID: 79495f97ba98
Revises: 21b8632e4cab
Create Date: 2026-12-23 15:16:57.041299

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '79495f97ba98'
down_revision: Union[str, Sequence[str], None] = '21b8632e4cab'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'notifications',
        sa.Column('user_id', sa.Integer(), nullable=True)
    )

    op.add_column(
        'notifications',
        sa.Column('trip_id', sa.Integer(), nullable=True)
    )

    op.alter_column(
        'notifications',
        'maintenance_id',
        existing_type=sa.INTEGER(),
        nullable=True
    )

    op.alter_column(
        'notifications',
        'vehicle_id',
        existing_type=sa.INTEGER(),
        nullable=True
    )

    op.create_index(
        'ix_notifications_user_id',
        'notifications',
        ['user_id'],
        unique=False
    )

    op.create_foreign_key(
        'fk_notifications_user_id_users',
        'notifications',
        'users',
        ['user_id'],
        ['id']
    )

    op.create_foreign_key(
        'fk_notifications_trip_id_trips',
        'notifications',
        'trips',
        ['trip_id'],
        ['id']
    )


def downgrade() -> None:
    op.drop_constraint(
        'fk_notifications_trip_id_trips',
        'notifications',
        type_='foreignkey'
    )

    op.drop_constraint(
        'fk_notifications_user_id_users',
        'notifications',
        type_='foreignkey'
    )

    op.drop_index(
        'ix_notifications_user_id',
        table_name='notifications'
    )

    op.alter_column(
        'notifications',
        'vehicle_id',
        existing_type=sa.INTEGER(),
        nullable=False
    )

    op.alter_column(
        'notifications',
        'maintenance_id',
        existing_type=sa.INTEGER(),
        nullable=False
    )

    op.drop_column('notifications', 'trip_id')
    op.drop_column('notifications', 'user_id')
