import sqlite3

connection = sqlite3.connect("fleetflow_backup.db")
cursor = connection.cursor()

tables = cursor.execute("""
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
    AND name NOT LIKE 'sqlite_%'
""").fetchall()

for table in tables:
    table_name = table[0]

    print("\n" + "=" * 45)
    print("TABLE:", table_name)
    print("=" * 45)

    columns = cursor.execute(
        f'PRAGMA table_info("{table_name}")'
    ).fetchall()

    print("\nCOLUMNS:")

    for column in columns:
        print(
            f"Name: {column[1]}, "
            f"Type: {column[2]}, "
            f"Primary Key: {column[5]}"
        )

    foreign_keys = cursor.execute(
        f'PRAGMA foreign_key_list("{table_name}")'
    ).fetchall()

    print("\nFOREIGN KEYS:")

    if foreign_keys:
        for fk in foreign_keys:
            print(
                f"References {fk[2]}.{fk[4]}"
            )
    else:
        print("No foreign keys")

    count = cursor.execute(
        f'SELECT COUNT(*) FROM "{table_name}"'
    ).fetchone()[0]

    print("\nTOTAL RECORDS:", count)

connection.close()