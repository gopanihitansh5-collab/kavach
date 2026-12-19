#!/usr/bin/env python3
"""Kavach one-command launcher: FastAPI backend + Next.js Trust OS UI.

    python start.py                 # build Next if needed, start API + UI, open Chrome
    python start.py --voice         # also start the local Pipecat voice agent (:8010)
    python start.py --dev           # run Next in development mode
    python start.py --no-open       # don't open a browser (CI / servers)
    python start.py --reset         # reset the demo portfolio and seed six cases
    python start.py --rebuild       # force a fresh Next production build

What it starts:
  * FastAPI backend  -> http://127.0.0.1:8000  (API + legacy fallback /ops.html)
  * Next.js UI       -> http://localhost:3000  (Trust Operations, /customer, /judge)
  * Pipecat voice    -> http://127.0.0.1:8010  (only with --voice; separate .venv-voice)

The script uses the project-local .venv for the backend and the project's
web-next/ directory for the UI. It is safe to re-run: an already-healthy API/UI
is reused instead of starting a duplicate. Ctrl+C stops the processes it started.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
IS_WIN = os.name == "nt"
API_PORT = 8000
NEXT_PORT = 3000
VOICE_PORT = 8010
TMP = ROOT / ".tmp"


def say(msg: str) -> None:
    print(msg, flush=True)


def venv_python(name: str = ".venv") -> Path | None:
    base = ROOT / name
    candidate = base / ("Scripts/python.exe" if IS_WIN else "bin/python")
    return candidate if candidate.exists() else None


def http_json(url: str, method: str = "GET", timeout: float = 4.0, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode() or "{}")


def healthy(url: str) -> bool:
    """True when the URL answers with a 2xx/3xx, whether JSON (API) or HTML (UI)."""
    try:
        req = urllib.request.Request(url, method="GET", headers={"Accept": "*/*"})
        with urllib.request.urlopen(req, timeout=2.5) as r:
            return 200 <= int(r.status) < 400
    except Exception:
        return False


def wait_for(url: str, seconds: float, label: str) -> bool:
    deadline = time.time() + seconds
    while time.time() < deadline:
        if healthy(url):
            say(f"  ready: {label} ({url})")
            return True
        time.sleep(0.5)
    return False


def kill(proc: subprocess.Popen | None) -> None:
    if proc is None or proc.poll() is not None:
        return
    try:
        if IS_WIN:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True, timeout=10)
        else:
            proc.terminate()
            try:
                proc.wait(timeout=6)
            except subprocess.TimeoutExpired:
                proc.kill()
    except Exception:
        pass


def tail(path: Path, lines: int = 18) -> str:
    try:
        return "\n".join(path.read_text(encoding="utf-8", errors="replace").splitlines()[-lines:])
    except Exception:
        return ""


def spawn(cmd: list[str], cwd: Path, log_name: str, env: dict | None = None) -> tuple[subprocess.Popen, Path]:
    TMP.mkdir(exist_ok=True)
    log = TMP / log_name
    f = open(log, "w", encoding="utf-8", errors="replace")
    proc = subprocess.Popen(cmd, cwd=str(cwd), stdout=f, stderr=subprocess.STDOUT, env=env, start_new_session=False if IS_WIN else True)
    # keep a reference so the file is not garbage-collected while the child runs
    proc._kavach_log = f  # type: ignore[attr-defined]
    return proc, log


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Kavach: FastAPI + Next.js Trust OS (and optional voice agent).")
    parser.add_argument("--dev", action="store_true", help="run the Next.js UI in development mode")
    parser.add_argument("--voice", action="store_true", help="also start the Pipecat voice agent on :8010")
    parser.add_argument("--rebuild", action="store_true", help="force a fresh Next production build")
    parser.add_argument("--reset", action="store_true", help="reset the demo portfolio and seed six cases")
    parser.add_argument("--no-seed", action="store_true", help="do not auto-seed an empty portfolio")
    parser.add_argument("--no-open", action="store_true", help="do not open the browser")
    parser.add_argument("--no-next", action="store_true", help="start only the API (legacy UI at :8000/ops.html)")
    parser.add_argument("--no-voice", action="store_true", help="disable voice even if --voice is set (kept for scripts)")
    args = parser.parse_args()

    api = f"http://127.0.0.1:{API_PORT}"
    web = f"http://localhost:{NEXT_PORT}"
    procs: list[tuple[str, subprocess.Popen | None]] = []
    api_proc = next_proc = None

    say("")
    say("  KAVACH · Trust OS for UPI payments")
    say("  ===================================")
    say(f"  project: {ROOT}")

    # ---------------------------------------------------------------- backend
    py = venv_python(".venv")
    if py is None:
        say("! .venv is missing. Run: python -m venv .venv && .venv\\Scripts\\python -m pip install -r requirements.txt")
        return 1
    if healthy(api + "/api/health"):
        say("  API already healthy - reusing " + api)
    else:
        api_proc, api_log = spawn([str(py), "app.py", "--host", "127.0.0.1", "--port", str(API_PORT)], ROOT, "start-api.log")
        procs.append(("API", api_proc))
        if not wait_for(api + "/api/health", 25, "FastAPI backend"):
            say("! API did not become healthy. Last log lines:")
            say(tail(api_log))
            for _, p in procs:
                kill(p)
            return 1

    # ---------------------------------------------------------------- voice (optional)
    if args.voice and not args.no_voice:
        vpy = venv_python(".venv-voice")
        if vpy is None:
            say("  voice skipped: .venv-voice not found (run scripts/setup.ps1 or create it with Python 3.13)")
        elif healthy(f"http://127.0.0.1:{VOICE_PORT}/voice/health"):
            say("  voice already healthy - reusing http://127.0.0.1:8010")
        else:
            vp, vlog = spawn([str(vpy), "-m", "voice.server"], ROOT, "start-voice.log")
            procs.append(("Voice", vp))
            if not wait_for(f"http://127.0.0.1:{VOICE_PORT}/voice/health", 45, "Pipecat voice agent"):
                say("  voice is still warming up (Whisper/Piper models) - see .tmp/start-voice.log")
    else:
        say("  voice: not started (use --voice; Pipecat + local Whisper/Piper on :8010)")

    # ---------------------------------------------------------------- Next.js
    next_dir = ROOT / "web-next"
    if not args.no_next:
        if not next_dir.exists():
            say("! web-next/ is missing")
            for _, p in procs:
                kill(p)
            return 1
        npm = shutil.which("npm.cmd" if IS_WIN else "npm") or shutil.which("npm")
        if not npm:
            say("! npm not found on PATH. Install Node.js 20+ and re-run.")
            for _, p in procs:
                kill(p)
            return 1
        if healthy(web + "/"):
            say("  UI already healthy - reusing " + web)
        else:
            env = os.environ.copy()
            env["KAVACH_API_ORIGIN"] = api
            env.setdefault("NEXT_TELEMETRY_DISABLED", "1")
            build_id = next_dir / ".next" / "BUILD_ID"
            if args.dev:
                next_proc, next_log = spawn([npm, "run", "dev"], next_dir, "start-next.log", env)
                procs.append(("UI", next_proc))
            else:
                if args.rebuild or not build_id.exists() or not (next_dir / "node_modules").exists():
                    say("  building Next.js UI (first run takes a few seconds)...")
                    r = subprocess.run([npm, "run", "build"], cwd=str(next_dir), env=env, capture_output=True, text=True)
                    if r.returncode != 0:
                        say("! Next build failed:")
                        say((r.stderr or r.stdout)[-1200:])
                        for _, p in procs:
                            kill(p)
                        return 1
                next_proc, next_log = spawn([npm, "run", "start"], next_dir, "start-next.log", env)
                procs.append(("UI", next_proc))
            if not wait_for(web + "/", 45, "Next.js Trust OS UI"):
                say("! Next.js UI did not become healthy. Last log lines:")
                say(tail(next_log))
                for _, p in procs:
                    kill(p)
                return 1

    # ---------------------------------------------------------------- seed / reset
    try:
        cases = http_json(api + "/api/cases?limit=1", timeout=6)
        total = int(cases.get("total") or 0)
        if args.reset:
            http_json(api + "/api/demo/reset", method="POST", body={}, timeout=15)
            seeded = http_json(api + "/api/demo/seed", method="POST", body={}, timeout=30)
            say(f"  demo reset + seeded: {seeded.get('created')} cases")
        elif total == 0 and not args.no_seed:
            seeded = http_json(api + "/api/demo/seed", method="POST", body={}, timeout=30)
            say(f"  demo seeded: {seeded.get('created')} cases")
        else:
            say(f"  demo portfolio: {total} case(s) already present")
    except Exception as exc:
        say(f"  (demo seed skipped: {exc})")

    # ---------------------------------------------------------------- done
    say("")
    say("  READY")
    say(f"  Trust Operations : {web}/")
    say(f"  Customer check   : {web}/customer")
    say(f"  Judge & proof    : {web}/judge")
    say(f"  API / legacy UI  : {api}/  (health {api}/api/health, legacy ops {api}/ops.html)")
    if args.voice and not args.no_voice:
        say(f"  Voice agent      : http://127.0.0.1:8010/")
    say("")
    say("  Press Ctrl+C to stop. Logs: .tmp/start-*.log")
    say("")
    if not args.no_open:
        try:
            webbrowser.open(web + "/")
        except Exception:
            pass

    try:
        while True:
            time.sleep(1.0)
            dead = [(n, p) for n, p in procs if p is not None and p.poll() is not None]
            if dead:
                for n, p in dead:
                    say(f"! {n} exited unexpectedly (code {p.returncode}). See .tmp/start-{n.lower()}.log")
                return 1
    except KeyboardInterrupt:
        say("\n  stopping...")
        return 0
    finally:
        for _, p in procs:
            kill(p)


if __name__ == "__main__":
    sys.exit(main())
