from alembic import op
import sqlalchemy as sa

revision = "0010_normalize_maintenance_categories"
down_revision = "0009_route_preferences"
branch_labels = None
depends_on = None


def upgrade():
    # This revision exceeds Alembic's default VARCHAR(32) version column.
    if op.get_bind().dialect.name == "postgresql":
        op.alter_column("alembic_version", "version_num", type_=sa.Text())

    op.execute(sa.text("""
        UPDATE maintenance_schedules
        SET service_type = 'Oil Change'
        WHERE lower(service_type) LIKE '%oil%'
    """))
    op.execute(sa.text("""
        UPDATE maintenance_schedules
        SET service_type = 'Tire Replacement'
        WHERE lower(service_type) LIKE '%tire%' OR lower(service_type) LIKE '%tyre%'
    """))
    op.execute(sa.text("""
        UPDATE maintenance_schedules
        SET service_type = 'Engine Service'
        WHERE lower(service_type) LIKE '%engine%'
    """))
    op.execute(sa.text("""
        UPDATE maintenance_schedules
        SET service_type = 'Brake Service'
        WHERE lower(service_type) LIKE '%brake%'
    """))
    op.execute(sa.text("""
        UPDATE maintenance_schedules
        SET service_type = 'General Inspection'
        WHERE lower(service_type) LIKE '%inspection%'
    """))


def downgrade():
    pass
