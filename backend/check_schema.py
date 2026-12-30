import sqlite3
from sqlalchemy import inspect

from app.core.database import engine, Base

# Import all models
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.maintenance import Maintenance

# SQLite backup
sqlite_connection = sqlite3.connect("fleetflow_backup.db")
sqlite_cursor = sqlite_connection.cursor()

# PostgreSQL/model inspection
postgres_inspector = inspect(engine)

tables = ["users", "vehicles", "assignments", "maintenance"]

print("\nFLEETFLOW DATABASE SCHEMA COMPARISON")
print("=" * 50)

for table in tables:

    print(f"\nTABLE: {table}")
    print("-" * 40)

    # SQLite columns
    sqlite_columns = {
        row[1]
        for row in sqlite_cursor.execute(
            f'PRAGMA table_info("{table}")'
        ).fetchall()
    }

    # SQLAlchemy model columns
    model_columns = {
        column.name
        for column in Base.metadata.tables[table].columns
    }

    print("SQLite columns:")
    print(sorted(sqlite_columns))

    print("\nSQLAlchemy model columns:")
    print(sorted(model_columns))

    missing = sqlite_columns - model_columns
    extra = model_columns - sqlite_columns

    if not missing and not extra:
        print("\nResult: Column names match.")
    else:
        print("\nColumns missing from models:", sorted(missing))
        print("Additional model columns:", sorted(extra))

    # PostgreSQL existing tables
    if postgres_inspector.has_table(table):
        print("PostgreSQL: Table already exists.")
    else:
        print("PostgreSQL: Table does not exist yet.")

sqlite_connection.close()

print("\nSchema comparison completed.")