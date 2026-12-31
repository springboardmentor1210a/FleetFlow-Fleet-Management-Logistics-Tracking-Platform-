from alembic import op
import sqlalchemy as sa

revision = "0013_fleet_manager_registrations"
down_revision = "0012_notifications"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "account_registrations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("username", sa.String(length=50), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("registration_token_hash", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="Pending"),
        sa.Column("review_note", sa.String(length=300), nullable=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_account_registrations_id", "account_registrations", ["id"])
    op.create_index("ix_account_registrations_username", "account_registrations", ["username"])
    op.create_index("ix_account_registrations_email", "account_registrations", ["email"])
    op.create_index("ix_account_registrations_status", "account_registrations", ["status"])


def downgrade():
    op.drop_index("ix_account_registrations_status", table_name="account_registrations")
    op.drop_index("ix_account_registrations_email", table_name="account_registrations")
    op.drop_index("ix_account_registrations_username", table_name="account_registrations")
    op.drop_index("ix_account_registrations_id", table_name="account_registrations")
    op.drop_table("account_registrations")
