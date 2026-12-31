"""Start the web, worker, or scheduler process on Render."""
import os
import subprocess
import sys
import time
from urllib.parse import unquote, urlparse


def configure_database():
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is required on Render.")
    parsed = urlparse(url)
    if parsed.scheme not in ("postgres", "postgresql") or not parsed.hostname:
        raise RuntimeError("DATABASE_URL must be a PostgreSQL connection URL.")
    os.environ.update({
        "POSTGRES_HOST": parsed.hostname,
        "POSTGRES_PORT": str(parsed.port or 5432),
        "POSTGRES_DB": unquote(parsed.path.lstrip("/")),
        "POSTGRES_USER": unquote(parsed.username or ""),
        "POSTGRES_PASSWORD": unquote(parsed.password or ""),
    })


def wait_for_migrations():
    from alembic.config import Config
    from alembic.migration import MigrationContext
    from alembic.script import ScriptDirectory
    from app.database import engine

    heads = set(ScriptDirectory.from_config(Config("alembic.ini")).get_heads())
    for _ in range(120):
        try:
            with engine.connect() as connection:
                if set(MigrationContext.configure(connection).get_current_heads()) == heads:
                    return
        except Exception:
            pass
        time.sleep(2)
    raise RuntimeError("Timed out waiting for database migrations.")


if __name__ == "__main__":
    configure_database()
    mode = sys.argv[1] if len(sys.argv) > 1 else "web"
    if mode == "web":
        subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
        if os.environ.get("DEMO_ADMIN_PASSWORD"):
            subprocess.run([sys.executable, "-m", "app.demo_bootstrap"], check=True)
        command = [sys.executable, "-m", "uvicorn", "app.render_web:app", "--host", "0.0.0.0", "--port", os.environ.get("PORT", "10000")]
    elif mode in ("worker", "beat"):
        wait_for_migrations()
        command = [sys.executable, "-m", "celery", "-A", "app.celery_app:celery_app", mode, "--loglevel=INFO"]
        if mode == "beat":
            command.append("--schedule=/tmp/fleetflow-beat")
        else:
            command.extend(["--pool=solo", "--concurrency=1"])
    else:
        raise SystemExit("Expected web, worker, or beat.")
    os.execv(sys.executable, command)
