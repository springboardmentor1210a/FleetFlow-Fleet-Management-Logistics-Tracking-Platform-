import os
import signal
import subprocess
import sys
import time


def main():
    url = os.environ["DATABASE_URL"]
    if url.startswith("postgresql://"):
        os.environ["DATABASE_URL"] = url.replace("postgresql://", "postgresql+psycopg://", 1)
    if os.getenv("DEMO_MODE") != "false" or not os.getenv("ADMIN_EMAIL") or len(os.getenv("ADMIN_PASSWORD", "")) < 12:
        raise SystemExit("Configure the initial administrator and disable sample accounts.")
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
    subprocess.run([sys.executable, "seed_demo.py"], check=True)
    os.environ.pop("ADMIN_PASSWORD", None)
    services = []
    def stop(*args):
        raise SystemExit(0)
    signal.signal(signal.SIGTERM, stop)
    try:
        services.append(subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app",
                                         "--host", "0.0.0.0", "--port", os.getenv("PORT", "10000")]))
        services.append(subprocess.Popen([sys.executable, "-m", "celery", "-A", "app.jobs",
                                         "worker", "--beat", "--pool=solo", "--concurrency=1",
                                         "--loglevel=INFO", "--schedule=/tmp/fleetflow-beat"]))
        while all(process.poll() is None for process in services):
            time.sleep(1)
        raise SystemExit("A FleetFlow process exited. Restarting the container.")
    finally:
        for process in services:
            if process.poll() is None:
                process.terminate()
        for process in services:
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    main()
