"""create attendance table

Revision ID: 55db25722610
Revises: 65e0515dc00b
Create Date: 2026-12-21 21:28:18.967086
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Revision identifiers
revision: str = '55db25722610'
down_revision: Union[str, Sequence[str], None] = '65e0515dc00b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    # Create attendance table
    op.create_table(
        'attendance',

        sa.Column('id', sa.Integer(), nullable=False),

        sa.Column('driver_id', sa.Integer(), nullable=False),

        sa.Column('attendance_date', sa.Date(), nullable=False),

        sa.Column('status', sa.String(), nullable=False),

        sa.Column(
            'check_in',
            sa.DateTime(timezone=True),
            nullable=True
        ),

        sa.Column(
            'check_out',
            sa.DateTime(timezone=True),
            nullable=True
        ),

        sa.Column('notes', sa.String(), nullable=True),

        sa.Column('recorded_by', sa.Integer(), nullable=False),

        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),

        sa.Column(
            'updated_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),

        sa.ForeignKeyConstraint(
            ['driver_id'],
            ['users.id']
        ),

        sa.ForeignKeyConstraint(
            ['recorded_by'],
            ['users.id']
        ),

        sa.PrimaryKeyConstraint('id'),

        sa.UniqueConstraint(
            'driver_id',
            'attendance_date',
            name='uq_driver_attendance_date'
        )
    )

    # Create attendance indexes
    op.create_index(
        op.f('ix_attendance_attendance_date'),
        'attendance',
        ['attendance_date'],
        unique=False
    )

    op.create_index(
        op.f('ix_attendance_driver_id'),
        'attendance',
        ['driver_id'],
        unique=False
    )

    op.create_index(
        op.f('ix_attendance_id'),
        'attendance',
        ['id'],
        unique=False
    )


def downgrade() -> None:

    # Remove only the attendance table
    op.drop_index(
        op.f('ix_attendance_id'),
        table_name='attendance'
    )

    op.drop_index(
        op.f('ix_attendance_driver_id'),
        table_name='attendance'
    )

    op.drop_index(
        op.f('ix_attendance_attendance_date'),
        table_name='attendance'
    )

    op.drop_table('attendance')