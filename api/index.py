"""Vercel Python entrypoint for Kavach V2.

Exports the FastAPI ``app`` from ``kavach.api``. With ``"framework": null`` in
vercel.json, Vercel maps ``api/index.py`` to the ``/api`` function and the rewrites
send every path to it, so one serverless function serves both the JSON API and
the static ``web/`` UI (FastAPI mounts ``web/`` at ``/``).

Serverless note: on Vercel the project filesystem is read-only except ``/tmp``.
The SQLite audit/case stores are therefore defaulted to ``/tmp`` when running on
Vercel, unless the project environment already sets ``KAVACH_AUDIT_DB`` /
``KAVACH_CASES_DB`` (for example a mounted persistent volume or a Neon-backed
store once one exists). Locally this module changes nothing: ``VERCEL`` is unset
and ``app.py`` / ``uvicorn`` remain the normal entrypoints.

Local import smoke test:
    .venv\\Scripts\\python.exe -c "import sys; sys.path.insert(0, 'api'); import index; print(index.app.title)"
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Only /tmp is writable on Vercel Functions. Default the two SQLite stores there
# so the first assess/case write does not fail with a read-only filesystem error.
if os.environ.get("VERCEL"):
    os.environ.setdefault("KAVACH_AUDIT_DB", "/tmp/kavach_audit.db")
    os.environ.setdefault("KAVACH_CASES_DB", "/tmp/kavach_cases.db")
    os.environ.setdefault("KAVACH_HOST", "0.0.0.0")

from kavach.api import app  # noqa: E402  (import after the Vercel env defaults)

__all__ = ["app"]
