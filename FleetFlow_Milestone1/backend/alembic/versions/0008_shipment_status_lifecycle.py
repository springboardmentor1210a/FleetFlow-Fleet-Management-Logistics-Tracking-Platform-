import sqlalchemy as sa
from alembic import op

revision = "0008_shipment_status_lifecycle"
down_revision = "0007_background_job_runs"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(sa.text("UPDATE shipments SET status = 'Created' WHERE status = 'Pending'"))
    op.execute(sa.text("UPDATE shipments SET status = 'In Transit' WHERE status = 'Picked Up'"))
    op.execute(sa.text("UPDATE shipment_events SET previous_status = 'Created' WHERE previous_status = 'Pending'"))
    op.execute(sa.text("UPDATE shipment_events SET new_status = 'Created' WHERE new_status = 'Pending'"))
    op.execute(sa.text("UPDATE shipment_events SET previous_status = 'In Transit' WHERE previous_status = 'Picked Up'"))
    op.execute(sa.text("UPDATE shipment_events SET new_status = 'In Transit' WHERE new_status = 'Picked Up'"))
    with op.batch_alter_table("shipments") as batch_op:
        batch_op.alter_column(
            "status",
            existing_type=sa.String(length=10),
            existing_nullable=False,
            server_default="Created",
        )


def downgrade():
    op.execute(sa.text("UPDATE shipments SET status = 'Pending' WHERE status = 'Created'"))
    op.execute(sa.text("UPDATE shipment_events SET previous_status = 'Pending' WHERE previous_status = 'Created'"))
    op.execute(sa.text("UPDATE shipment_events SET new_status = 'Pending' WHERE new_status = 'Created'"))
    with op.batch_alter_table("shipments") as batch_op:
        batch_op.alter_column(
            "status",
            existing_type=sa.String(length=10),
            existing_nullable=False,
            server_default="Pending",
        )
