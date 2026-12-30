"""Add driver licence fields to users

Revision ID: a71c9d42e8f0
Revises: 55db25722610
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a71c9d42e8f0'
down_revision: Union[str, Sequence[str], None] = '55db25722610'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('license_number', sa.String(), nullable=True)
    )

    op.add_column(
        'users',
        sa.Column('license_type', sa.String(), nullable=True)
    )

    op.add_column(
        'users',
        sa.Column('license_expiry_date', sa.Date(), nullable=True)
    )

    op.create_index(
        'ix_users_license_number',
        'users',
        ['license_number'],
        unique=True
    )


def downgrade() -> None:
    op.drop_index(
        'ix_users_license_number',
        table_name='users'
    )

    op.drop_column('users', 'license_expiry_date')
    op.drop_column('users', 'license_type')
    op.drop_column('users', 'license_number')