"""Add driver, maintenance, fuel and notification records."""
from alembic import op
from app.models import operations

revision = "0003_operations"
down_revision = "0002_logistics"
branch_labels = None
depends_on = None

TABLES = (
    operations.DriverProfile, operations.Attendance, operations.Maintenance,
    operations.Fuel, operations.Event, operations.NotificationReceipt,
)

def upgrade():
    for model in TABLES:
        model.__table__.create(op.get_bind())

def downgrade():
    for model in reversed(TABLES):
        model.__table__.drop(op.get_bind())
