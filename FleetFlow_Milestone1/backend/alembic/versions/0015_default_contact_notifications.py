from alembic import op
import sqlalchemy as sa

revision = "0015_default_contact_notifications"
down_revision = "0014_registration_phone"
branch_labels = None
depends_on = None


def upgrade():
    connection = op.get_bind()
    connection.execute(sa.text("""
        INSERT INTO notification_preferences (user_id, email_enabled, sms_enabled, push_enabled, updated_at)
        SELECT users.id, TRUE, TRUE, FALSE, CURRENT_TIMESTAMP
        FROM users
        LEFT JOIN notification_preferences ON notification_preferences.user_id = users.id
        WHERE notification_preferences.user_id IS NULL
    """))


def downgrade():
    # Leave user notification choices intact when rolling back.
    pass
