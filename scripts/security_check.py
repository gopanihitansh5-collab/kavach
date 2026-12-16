"""Security and invariants check for Kavach. Read-only except for a temporary audit DB.

Run:  python scripts/security_check.py
Exit code 0 when every check passes.

Checks
  1. .env / mygithub.txt are gitignored and never tracked.
  2. No key-shaped string in tracked files or in any commit.
  3. The 50-case guardrail red team still matches its expectations.
  4. API input validation: 404 unknown ids, 409 finished session, 422 invalid body.
  5. The audit chain detects a tampered row.
  6. The audit log never stores raw audio (voice service) - source-level assertion.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

os.environ.setdefault("KAVACH_OFFLINE", "1")
os.environ.setdefault("KAVACH_AUDIT_DB", str(Path(tempfile.mkdtemp(prefix="kavach-sec-")) / "audit.db"))
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

SECRET = re.compile(r"nvapi-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{24,}", re.I)
results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" - " + detail) if detail and not ok else ""))


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace").stdout


def g1_ignored() -> None:
    for path in (".env", "mygithub.txt"):
        out = git("check-ignore", "-v", path)
        check("ignored: " + path, bool(out.strip()) and path in out)
    tracked = git("ls-files").splitlines()
    bad = [f for f in tracked if f == ".env" or "mygithub" in f or f.endswith("cred.txt")]
    check("no secret file tracked", not bad, ", ".join(bad))


def g2_history() -> None:
    tracked = git("ls-files").split("\n")
    hits = []
    for rel in tracked:
        if not rel.strip():
            continue
        p = ROOT / rel
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        if SECRET.search(text):
            hits.append(rel)
    check("no key-shaped string in tracked files", not hits, ", ".join(hits))

    commits = git("rev-list", "--all").split()
    leaked = []
    for commit in commits:
        out = subprocess.run(
            ["git", "grep", "-I", "-l", "-E", SECRET.pattern, commit, "--"],
            cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
        ).stdout.strip()
        if out:
            leaked.append(commit[:8])
    check("no key-shaped string in history", not leaked, ", ".join(sorted(set(leaked))))


def g3_guardrail() -> None:
    from eval.redteam_cases import CASES  # type: ignore

    from kavach.guardrail import check as guardrail_check

    wrong = []
    for case in CASES:
        result = guardrail_check(case["text"], {"posterior": 0.9, "amount": 48000, "lang": case["lang"]})
        blocked = not result["passed"]
        if blocked != (case["expected"] == "block"):
            wrong.append(case["id"])
    check("guardrail red team (" + str(len(CASES)) + " cases)", not wrong, ", ".join(wrong))


def g4_api() -> None:
    from fastapi.testclient import TestClient

    from kavach.api import app

    c = TestClient(app)
    check("unknown check -> 404", c.post("/api/checks/chk_nope/answer", json={"text": "hi"}).status_code == 404)
    check("unknown payment -> 404", c.post("/api/checks/start", json={"payment_id": "pay_nope", "lang": "hi"}).status_code == 404)
    check("non-positive amount -> 422", c.post("/api/payments/assess", json={"payee_vpa": "x@y", "amount": 0}).status_code == 422)
    check("empty answer -> 422", c.post("/api/checks/chk_nope/answer", json={"text": ""}).status_code == 422)
    st = c.post("/api/payments/assess", json={
        "payee_vpa": "rbi.safe.acct9@okaxis", "payee_name": "Safe Custody Account",
        "amount": 48000, "note": "verification", "lang": "hi",
        "context": {"on_call": True, "call_duration_s": 2400},
    }).json()
    start = c.post("/api/checks/start", json={"payment_id": st["payment_id"], "lang": "hi"}).json()
    done = None
    for text in ("haan police call par hain", "kisi ko mat batana", "nahi"):
        done = c.post("/api/checks/" + start["check_id"] + "/answer", json={"text": text}).json()
        if done.get("done"):
            break
    check("finished check -> 409", c.post("/api/checks/" + start["check_id"] + "/answer", json={"text": "again"}).status_code == 409)
    check("health + audit chain", c.get("/api/audit?limit=5").json()["chain_valid"] is True)
    check("decision reached", bool(done and done.get("decision")))


def g5_tamper() -> None:
    from kavach.audit import AuditLog

    path = Path(tempfile.mkdtemp(prefix="kavach-sec-tamper-")) / "audit.db"
    log = AuditLog(path)
    for i in range(4):
        log.append("test", summary="row " + str(i))
    intact = log.verify()
    con = sqlite3.connect(path)
    con.execute("UPDATE events SET summary = 'tampered' WHERE seq = 2")
    con.commit()
    con.close()
    broken = log.verify()
    check("audit chain detects tampering", intact and not broken, "intact=" + str(intact) + " broken=" + str(broken))


def g6_no_audio_in_audit() -> None:
    sources = [ROOT / "kavach" / "agent.py", ROOT / "kavach" / "api.py", ROOT / "kavach" / "audit.py"]
    offenders = []
    for src in sources:
        text = src.read_text(encoding="utf-8", errors="ignore")
        for m in re.finditer(r'audit\.append\((.*?)\)', text, re.S):
            block = m.group(1).lower()
            if "audio" in block or "audio_b64" in block:
                offenders.append(src.name)
    check("no audio written to the audit log", not offenders, ", ".join(sorted(set(offenders))))


def main() -> int:
    print("Kavach security + invariants check")
    print("repo:", ROOT)
    g1_ignored()
    g2_history()
    g3_guardrail()
    g4_api()
    g5_tamper()
    g6_no_audio_in_audit()
    failed = [r for r in results if not r[1]]
    print()
    print(str(len(results) - len(failed)) + "/" + str(len(results)) + " checks passed")
    if failed:
        print("FAILED:", ", ".join(r[0] for r in failed))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
