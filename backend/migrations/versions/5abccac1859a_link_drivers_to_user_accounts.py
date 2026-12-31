
"""link drivers to user accounts

Revision ID: 5abccac1859a
Revises: 15d01518ff6c
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '5abccac1859a'
down_revision: Union[str, Sequence[str], None] = '15d01518ff6c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'drivers',
        sa.Column('user_id', sa.Integer(), nullable=True)
    )

    op.create_unique_constraint(
        'uq_drivers_user_id',
        'drivers',
        ['user_id']
    )

    op.create_foreign_key(
        'fk_drivers_user_id_users',
        'drivers',
        'users',
        ['user_id'],
        ['id']
    )


def downgrade() -> None:
    op.drop_constraint(
        'fk_drivers_user_id_users',
        'drivers',
        type_='foreignkey'
    )

    op.drop_constraint(
        'uq_drivers_user_id',
        'drivers',
        type_='unique'
    )

    op.drop_column('drivers', 'user_id')
