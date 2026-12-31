from alembic import op
import sqlalchemy as sa

revision = "0016_driver_registration"
down_revision = "0015_default_contact_notifications"


def upgrade():
    op.add_column("account_registrations", sa.Column("requested_role", sa.String(30), nullable=False, server_default="Fleet Manager"))
    for name in ("license_number", "license_category"):
        op.add_column("account_registrations", sa.Column(name, sa.String(50)))
    op.add_column("account_registrations", sa.Column("license_expiry", sa.Date()))


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT count(*) FROM account_registrations WHERE requested_role = 'Driver'")):
        raise RuntimeError("Resolve and archive driver registrations before downgrading")
    for name in ("license_expiry", "license_category", "license_number", "requested_role"):
        op.drop_column("account_registrations", name)
