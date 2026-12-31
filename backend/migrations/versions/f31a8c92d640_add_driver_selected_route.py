"""Add driver selected route storage."""

from alembic import op
import sqlalchemy as sa

revision = "f31a8c92d640"
down_revision = "e964e39eed29"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "trips",
        sa.Column("selected_route_type", sa.String(length=30), nullable=True)
    )
    op.add_column(
        "trips",
        sa.Column("selected_route_geometry", sa.Text(), nullable=True)
    )
    op.add_column(
        "trips",
        sa.Column("selected_route_legs", sa.Text(), nullable=True)
    )
    op.add_column(
        "trips",
        sa.Column("selected_route_distance_km", sa.Float(), nullable=True)
    )
    op.add_column(
        "trips",
        sa.Column("selected_route_duration_minutes", sa.Float(), nullable=True)
    )
    op.add_column(
        "trips",
        sa.Column("selected_route_at", sa.DateTime(), nullable=True)
    )


def downgrade():
    op.drop_column("trips", "selected_route_at")
    op.drop_column("trips", "selected_route_duration_minutes")
    op.drop_column("trips", "selected_route_distance_km")
    op.drop_column("trips", "selected_route_legs")
    op.drop_column("trips", "selected_route_geometry")
    op.drop_column("trips", "selected_route_type")