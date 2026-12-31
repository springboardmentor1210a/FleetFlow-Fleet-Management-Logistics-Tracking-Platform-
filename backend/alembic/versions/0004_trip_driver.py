"""Keep driver attribution with the trip after a vehicle is reassigned."""
from alembic import op
import sqlalchemy as sa

revision = "0004_trip_driver"
down_revision = "0003_operations"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("trips", sa.Column("assigned_driver_id", sa.String(36), nullable=True))
    op.create_foreign_key("fk_trips_assigned_driver", "trips", "users", ["assigned_driver_id"], ["id"])
    op.create_index("ix_trips_assigned_driver_id", "trips", ["assigned_driver_id"])

def downgrade():
    op.drop_index("ix_trips_assigned_driver_id", table_name="trips")
    op.drop_constraint("fk_trips_assigned_driver", "trips", type_="foreignkey")
    op.drop_column("trips", "assigned_driver_id")
