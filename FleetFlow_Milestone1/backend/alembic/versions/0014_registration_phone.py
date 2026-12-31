from alembic import op
import sqlalchemy as sa

revision = "0014_registration_phone"
down_revision = "0013_fleet_manager_registrations"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("account_registrations", sa.Column("phone_number", sa.String(length=30), nullable=True))


def downgrade():
    op.drop_column("account_registrations", "phone_number")
