from alembic import op
import sqlalchemy as sa

revision = "0011_driver_information"
down_revision = "0010_normalize_maintenance_categories"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("license_number", sa.String(length=50), nullable=True))
        batch_op.add_column(sa.Column("license_category", sa.String(length=50), nullable=True))
        batch_op.add_column(sa.Column("license_expiry", sa.Date(), nullable=True))


def downgrade():
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("license_expiry")
        batch_op.drop_column("license_category")
        batch_op.drop_column("license_number")
