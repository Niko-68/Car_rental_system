"""Brings an EXISTING car_rental database up to date with the current backend.

It looks at what your database already contains and only applies what is missing:
  1. users.is_active          (lets an admin activate / deactivate accounts)
  2. table refresh_tokens     (refresh tokens for the login sessions)
  3. refresh_tokens.rotated_at (only if the table was created by an older version)

Safe to run several times: when everything is already there it does nothing.
The connection comes from DATABASE_URL in backend/.env.

Usage (inside backend/, with the venv activated):
    python migrate.py --dry-run     # show what would be done, change nothing
    python migrate.py               # apply the changes
"""
import argparse
import sys


def main() -> int:
    parser = argparse.ArgumentParser(description="Update the car_rental database schema.")
    parser.add_argument("--dry-run", action="store_true", help="print the SQL without running it")
    args = parser.parse_args()

    try:
        from sqlalchemy import inspect
        from sqlalchemy.exc import SQLAlchemyError
        from sqlalchemy.schema import CreateIndex, CreateTable

        from database import engine
        import models
    except ModuleNotFoundError as e:
        print(f"Missing Python package: {e.name}")
        print("Activate the venv and run:  pip install -r requirements.txt")
        return 1

    target = engine.url.render_as_string(hide_password=True)
    print(f"Database: {target}")

    def columns(insp, table: str) -> set[str]:
        return {c["name"] for c in insp.get_columns(table)}

    def plan() -> list[tuple[str, list[str]]]:
        """List of (description, [SQL statements]) still to apply."""
        insp = inspect(engine)
        tables = set(insp.get_table_names())
        if "users" not in tables:
            print("\nThe table 'users' does not exist: this database has not been created yet.")
            print("Run schema.sql first (mysql> source schema.sql), then run this script again.")
            raise SystemExit(1)

        is_mysql = engine.dialect.name in ("mysql", "mariadb")
        steps: list[tuple[str, list[str]]] = []

        if "is_active" not in columns(insp, "users"):
            if is_mysql:
                sql = ("ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE "
                       "COMMENT 'FALSE = account deactivated by an admin' AFTER password")
            else:
                sql = "ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1"
            steps.append(("Add column users.is_active", [sql]))

        table = models.RefreshToken.__table__
        if "refresh_tokens" not in tables:
            statements = [str(CreateTable(table).compile(dialect=engine.dialect)).strip()]
            statements += [str(CreateIndex(i).compile(dialect=engine.dialect)).strip() for i in table.indexes]
            steps.append(("Create table refresh_tokens", statements))
        elif "rotated_at" not in columns(insp, "refresh_tokens"):
            steps.append(("Add column refresh_tokens.rotated_at",
                          ["ALTER TABLE refresh_tokens ADD COLUMN rotated_at DATETIME NULL"]))
        return steps

    try:
        steps = plan()
    except SQLAlchemyError as e:
        print("\nCannot connect to the database.")
        print("  - Is the MySQL service running?")
        print("  - Is DATABASE_URL correct in backend/.env (user, password, port, database name)?")
        print(f"\nDetails: {str(getattr(e, 'orig', e))[:300]}")
        return 1

    if not steps:
        print("\nNothing to do: the database is already up to date.")
        return 0

    print(f"\n{len(steps)} change(s) needed:")
    for description, statements in steps:
        print(f"\n  * {description}")
        if args.dry_run:
            for sql in statements:
                print("      " + sql.replace("\n", "\n      "))

    if args.dry_run:
        print("\nDry run: nothing was changed. Run again without --dry-run to apply.")
        return 0

    try:
        for description, statements in steps:
            with engine.begin() as conn:
                for sql in statements:
                    conn.exec_driver_sql(sql)
            print(f"  done: {description}")
        remaining = plan()
    except SQLAlchemyError as e:
        print(f"\nThe migration failed: {str(getattr(e, 'orig', e))[:400]}")
        print("Nothing else was applied. Fix the problem above and run the script again.")
        return 1

    if remaining:
        print("\nWarning: some changes are still missing:", [d for d, _ in remaining])
        return 1
    print("\nMigration complete. You can start the server.")
    return 0


if __name__ == "__main__":
    sys.exit(main())