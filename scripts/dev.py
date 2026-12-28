"""Run both development services and tear them down together."""

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1]
processes = []


def stop(*_):
    for process in processes:
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGTERM)
    for process in processes:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
    sys.exit(0)


signal.signal(signal.SIGINT, stop)
signal.signal(signal.SIGTERM, stop)
try:
    processes.append(
        subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "apps.api.app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8000",
            ],
            cwd=root,
            start_new_session=True,
        )
    )
    processes.append(
        subprocess.Popen(["npm", "run", "dev"], cwd=root / "apps/web", start_new_session=True)
    )
    print("BUTTERFLY: http://localhost:3000 | API docs: http://localhost:8000/docs", flush=True)
    while all(p.poll() is None for p in processes):
        time.sleep(1)
finally:
    stop()
