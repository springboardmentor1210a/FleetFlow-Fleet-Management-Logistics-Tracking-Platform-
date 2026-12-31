"""add user token version

Revision ID: 662be575287f
Revises: 7a9e36009277
Create Date: 2026-12-28 18:39:35.345468

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '662be575287f'
down_revision: Union[str, Sequence[str], None] = '7a9e36009277'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None



def upgrade():
    op.add_column(
        "users",
        sa.Column(
            "token_version",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0")
        )
    )

    op.alter_column(
        "users",
        "token_version",
        server_default=None
    )


def downgrade():
    op.drop_column("users", "token_version")
