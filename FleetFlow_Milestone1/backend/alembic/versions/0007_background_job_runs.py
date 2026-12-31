import sqlalchemy as sa
from alembic import op

revision = "0007_background_job_runs"
down_revision = "0006_driver_attendance"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "background_job_runs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("task_id", sa.String(36), nullable=False),
        sa.Column("task_name", sa.String(120), nullable=False),
        sa.Column("requested_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(30), nullable=False),
        sa.Column("result_data", sa.JSON(), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_background_job_runs_id", "background_job_runs", ["id"])
    op.create_index("ix_background_job_runs_task_id", "background_job_runs", ["task_id"], unique=True)
    op.create_index("ix_background_job_runs_task_name", "background_job_runs", ["task_name"])
    op.create_index("ix_background_job_runs_status", "background_job_runs", ["status"])


def downgrade():
    op.drop_index("ix_background_job_runs_status", table_name="background_job_runs")
    op.drop_index("ix_background_job_runs_task_name", table_name="background_job_runs")
    op.drop_index("ix_background_job_runs_task_id", table_name="background_job_runs")
    op.drop_index("ix_background_job_runs_id", table_name="background_job_runs")
    op.drop_table("background_job_runs")
