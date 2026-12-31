"""Run only the web process on the free Render instance."""
import os
import sys

if __name__ == "__main__":
    os.execv(sys.executable, [sys.executable, "render_start.py", "web"])
