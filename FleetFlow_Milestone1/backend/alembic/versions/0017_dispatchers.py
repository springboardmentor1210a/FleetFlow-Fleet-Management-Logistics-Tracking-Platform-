"""Dispatcher requests, shared registration throttling and first-login protection."""
from alembic import op
import sqlalchemy as sa

revision = "0017_dispatchers"
down_revision = "0016_driver_registration"


def upgrade():
    op.add_column("users", sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))
    requests = op.create_table(
        "dispatcher_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("username", sa.String(50), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("phone_number", sa.String(30), nullable=False),
        sa.Column("hashed_password", sa.String(255)),
        sa.Column("status", sa.String(20), nullable=False, server_default="Pending"),
        sa.Column("rejection_reason", sa.String(300)),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.Column("reviewed_by_user_id", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), unique=True),
        sa.CheckConstraint("status IN ('Pending','Approved','Rejected')", name="ck_dispatcher_status"),
    )
    for field in ("username", "email"):
        pending = requests.c.status == "Pending"
        op.create_index("uq_dispatcher_pending_" + field, requests.name,
                        [sa.func.lower(requests.c[field])], unique=True,
                        postgresql_where=pending, sqlite_where=pending)
    op.create_table(
        "dispatcher_rate_limits",
        sa.Column("client_key", sa.String(64), primary_key=True),
        sa.Column("window", sa.Integer(), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
    )


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT count(*) FROM dispatcher_requests")) or op.get_bind().scalar(
        sa.text("SELECT count(*) FROM users WHERE must_change_password OR session_version > 0")
    ):
        raise RuntimeError("Downgrade would lose dispatcher history or account protections")
    op.drop_table("dispatcher_rate_limits")
    op.drop_table("dispatcher_requests")
    op.drop_column("users", "session_version")
    op.drop_column("users", "must_change_password")
