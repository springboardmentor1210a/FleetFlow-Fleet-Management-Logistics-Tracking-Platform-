from sqlalchemy import inspect, text

from app.core.database import engine


def migrate_assignments():

    inspector = inspect(engine)

    if "assignments" not in inspector.get_table_names():
        print("Assignments table does not exist.")
        return

    columns = {
        column["name"]
        for column in inspector.get_columns("assignments")
    }

    with engine.begin() as connection:

        # Add dispatcher/creator ID
        if "created_by" not in columns:

            connection.execute(
                text(
                    "ALTER TABLE assignments "
                    "ADD COLUMN created_by INTEGER"
                )
            )

            print("Added created_by column.")

        # Add delivery tracking status
        if "trip_status" not in columns:

            connection.execute(
                text(
                    "ALTER TABLE assignments "
                    "ADD COLUMN trip_status "
                    "VARCHAR DEFAULT 'Assigned' NOT NULL"
                )
            )

            print("Added trip_status column.")

        # Preserve and map existing assignment statuses
        connection.execute(
            text("""
                UPDATE assignments
                SET trip_status = CASE
                    WHEN status = 'Completed' THEN 'Delivered'
                    WHEN status = 'In Progress' THEN 'In Transit'
                    WHEN status = 'Cancelled' THEN 'Cancelled'
                    ELSE 'Assigned'
                END
                WHERE trip_status IS NULL
                   OR trip_status = ''
                   OR trip_status = 'Assigned'
            """)
        )

    print("Assignment migration completed successfully.")


if __name__ == "__main__":
    migrate_assignments()