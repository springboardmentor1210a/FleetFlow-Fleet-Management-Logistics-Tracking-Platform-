import sqlite3
from pathlib import Path
from datetime import datetime, date, time

from sqlalchemy import (
    DateTime, Date, Time, Boolean, Integer, Float,
    Numeric, insert, select, func, text
)

from app.core.database import engine
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.maintenance import Maintenance


# SQLite backup file
SQLITE_FILE = Path(__file__).with_name("fleetflow_backup.db")

# Tables in foreign-key dependency order
MODELS = [
    User,
    Vehicle,
    Assignment,
    Maintenance
]


def convert_value(value, column_type):
    """Convert SQLite values into appropriate Python types."""

    if value is None:
        return None

    if isinstance(column_type, DateTime):
        if isinstance(value, datetime):
            return value
        return datetime.fromisoformat(str(value))

    if isinstance(column_type, Date):
        if isinstance(value, date):
            return value
        return date.fromisoformat(str(value))

    if isinstance(column_type, Time):
        if isinstance(value, time):
            return value
        return time.fromisoformat(str(value))

    if isinstance(column_type, Boolean):
        return bool(value)

    if isinstance(column_type, Integer):
        return int(value)

    if isinstance(column_type, Float):
        return float(value)

    if isinstance(column_type, Numeric):
        return value

    return value


def transfer_data():

    if not SQLITE_FILE.exists():
        raise FileNotFoundError(
            f"SQLite backup not found: {SQLITE_FILE}"
        )

    print("Connecting to SQLite backup...")

    sqlite_connection = sqlite3.connect(SQLITE_FILE)
    sqlite_connection.row_factory = sqlite3.Row

    try:
        with engine.begin() as postgres_connection:

            # Make sure PostgreSQL tables are empty
            for model in MODELS:
                table = model.__table__
                count = postgres_connection.execute(
                    select(func.count()).select_from(table)
                ).scalar_one()

                if count > 0:
                    raise RuntimeError(
                        f"PostgreSQL table '{table.name}' "
                        "is not empty. Transfer stopped to avoid duplicates."
                    )

            print("PostgreSQL tables are empty.")
            print("Starting data transfer...\n")

            for model in MODELS:

                table = model.__table__
                table_name = table.name

                rows = sqlite_connection.execute(
                    f'SELECT * FROM "{table_name}"'
                ).fetchall()

                records = []

                for row in rows:
                    record = {}

                    for column in table.columns:
                        column_name = column.name

                        if column_name not in row.keys():
                            raise ValueError(
                                f"Column '{column_name}' missing "
                                f"from SQLite table '{table_name}'."
                            )

                        record[column_name] = convert_value(
                            row[column_name],
                            column.type
                        )

                    records.append(record)

                if records:
                    postgres_connection.execute(
                        insert(table),
                        records
                    )

                print(
                    f"{table_name}: {len(records)} records transferred."
                )

                # Reset the PostgreSQL ID sequence
                primary_key = next(
                    (
                        column for column in table.columns
                        if column.primary_key and column.autoincrement
                    ),
                    None
                )

                if primary_key is not None:
                    sequence_name = postgres_connection.execute(
                        text(
                            "SELECT pg_get_serial_sequence(:table_name, :column_name)"
                        ),
                        {
                            "table_name": table_name,
                            "column_name": primary_key.name
                        }
                    ).scalar_one()

                    if sequence_name:
                        max_id = postgres_connection.execute(
                            select(func.max(primary_key))
                        ).scalar_one()

                        if max_id is not None:
                            postgres_connection.execute(
                                text(
                                    "SELECT setval(:sequence_name, :max_id, true)"
                                ),
                                {
                                    "sequence_name": sequence_name,
                                    "max_id": max_id
                                }
                            )

        print("\nData transfer completed successfully!")

    finally:
        sqlite_connection.close()


if __name__ == "__main__":
    transfer_data()