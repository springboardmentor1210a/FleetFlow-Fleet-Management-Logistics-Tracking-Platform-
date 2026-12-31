"""Run the demo processes together on one free Render web instance."""
import signal
import subprocess
import sys
import time

children = []
stopping = False


def stop(_signum=None, _frame=None):
    global stopping
    stopping = True


signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)
try:
    for mode in ("web", "worker", "beat"):
        children.append(subprocess.Popen([sys.executable, "render_start.py", mode]))
    while not stopping:
        if any(child.poll() is not None for child in children):
            raise SystemExit("A demo process exited; restarting the instance.")
        time.sleep(1)
finally:
    for child in children:
        if child.poll() is None:
            child.terminate()
    for child in children:
        try:
            child.wait(timeout=10)
        except subprocess.TimeoutExpired:
            child.kill()
