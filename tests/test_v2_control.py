"""Optional enterprise controls: operator key and token-bucket rate limiting.

Both controls are read from the process environment when kavach.config is imported, so
they cannot be toggled inside the main pytest process (conftest pins them off). Each
test boots a dedicated uvicorn server on a free loopback port with throw-away audit and
case databases and explicit env vars, then talks plain HTTP to it.

Covered when implemented (docs/API_V2.md "Enterprise / compliance controls"):
* KAVACH_OPERATOR_KEY: when set, mutating operator routes require X-Kavach-Key (401
  otherwise, no mutation applied); reads and the customer check routes stay open.
* KAVACH_RATE_LIMIT_PER_MIN: token bucket on mutating /api routes (429 + Retry-After);
  reads are never throttled; 0 disables the limiter.
"""
from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent

ROHIT_ON_CALL = {
    "user_id": "u_kamla",
    "payee_vpa": "rohit.k.new@okhdfc",
    "payee_name": "Rohit Kumar",
    "amount": 15000,
    "note": "for Rohit",
    "context": {"on_call": True, "screen_share": False, "call_duration_s": 600},
}
GROCERY = {
    "user_id": "u_kamla",
    "payee_vpa": "sharmakirana@ptys",
    "payee_name": "Sharma Kirana Store",
    "amount": 480,
    "note": "groceries",
    "context": {"on_call": False, "screen_share": False, "call_duration_s": 0},
}
NEUTRAL = "Theek hai"
OPERATOR_KEY = "qa-test-operator-key-7f3a"  # test-only value, never a real credential; not key-shaped


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _request(base: str, method: str, path: str, body: dict | None = None, headers: dict | None = None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(
        base + path, data=data, method=method,
        headers={"Content-Type": "application/json", **(headers or {})},
    )
    def _decode(raw: str, content_type: str):
        if not raw:
            return None
        if "json" in (content_type or "").lower():
            return json.loads(raw)
        return raw

    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            raw = response.read().decode("utf-8", "replace")
            return response.status, _decode(raw, response.headers.get("content-type", "")), dict(response.headers)
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")
        try:
            payload = _decode(raw, exc.headers.get("content-type", ""))
        except json.JSONDecodeError:
            payload = raw
        return exc.code, payload, dict(exc.headers)


@contextmanager
def _server(tmp_path: Path, **env_overrides: str):
    """Run uvicorn in a child process with offline + temp DBs + explicit overrides."""
    port = _free_port()
    env = os.environ.copy()
    env.update({
        "KAVACH_OFFLINE": "1",
        "KAVACH_AUDIT_DB": str(tmp_path / "audit.db"),
        "KAVACH_CASES_DB": str(tmp_path / "cases.db"),
        "KAVACH_LLM_TIMEOUT_S": "2",
        "KAVACH_OPERATOR_KEY": "",
        "KAVACH_RATE_LIMIT_PER_MIN": "0",
    })
    env.update(env_overrides)
    log_path = tmp_path / "server.log"
    log = open(log_path, "w", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "kavach.api:app", "--host", "127.0.0.1",
         "--port", str(port), "--log-level", "warning"],
        cwd=str(ROOT), env=env, stdout=log, stderr=subprocess.STDOUT,
    )
    base = "http://127.0.0.1:%d" % port
    try:
        deadline = time.time() + 45
        last_error: Exception | None = None
        while time.time() < deadline:
            if proc.poll() is not None:
                log.flush()
                raise AssertionError("uvicorn exited early (%s):\n%s" % (
                    proc.returncode, log_path.read_text(encoding="utf-8", errors="replace")[-2000:]))
            try:
                status, body, _ = _request(base, "GET", "/api/health")
                if status == 200 and isinstance(body, dict) and body.get("status") == "ok":
                    break
            except Exception as exc:  # server still starting
                last_error = exc
            time.sleep(0.25)
        else:
            raise AssertionError("server on %s never became healthy: %r" % (base, last_error))
        yield base
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=10)
        log.close()


def _run_hold_check(base: str) -> tuple[str, dict]:
    """Assess -> start -> 4 neutral answers. These customer routes are not operator-gated."""
    status, payment, _ = _request(base, "POST", "/api/payments/assess", ROHIT_ON_CALL)
    assert status == 200, payment
    status, start, _ = _request(base, "POST", "/api/checks/start", {"payment_id": payment["payment_id"], "lang": "hi"})
    assert status == 200, start
    reply = start
    for _ in range(4):
        if reply.get("done"):
            break
        status, reply, _ = _request(base, "POST", "/api/checks/" + start["check_id"] + "/answer", {"text": NEUTRAL})
        assert status == 200, reply
    assert reply.get("done") is True and reply["decision"]["action"] == "hold", reply.get("decision")
    case_id = start["case_id"]
    status, body, _ = _request(base, "GET", "/api/cases/" + case_id)
    assert status == 200 and body["case"]["status"] == "held", body
    return case_id, body["case"]


# --------------------------------------------------------------------------- operator key
def test_operator_key_gates_operator_routes_and_never_leaks(tmp_path):
    with _server(tmp_path, KAVACH_OPERATOR_KEY=OPERATOR_KEY) as base:
        key_header = {"X-Kavach-Key": OPERATOR_KEY}
        wrong_header = {"X-Kavach-Key": "not-the-key"}

        # Reads stay open without a key.
        for path in ("/api/health", "/api/cases", "/api/ops/summary", "/api/playbooks",
                     "/api/audit?limit=5", "/api/audit/export?limit=5", "/api/demo/scenarios",
                     "/api/metrics", "/ops.html"):
            status, body, _ = _request(base, "GET", path)
            assert status == 200, (path, status, body)

        # The customer check routes stay open: assess + start + answers create a held case.
        case_id, case = _run_hold_check(base)
        assert case["status"] == "held"
        # /api/copilot/ask is a read-only question endpoint and stays open too.
        status, copilot, _ = _request(base, "POST", "/api/copilot/ask", {"question": "Which cases are on hold?"})
        assert status == 200, copilot
        assert copilot["source"] == "deterministic"

        # Mutating operator routes reject a missing or wrong key with 401, and do nothing.
        gated = [
            ("POST", "/api/demo/seed", None),
            ("POST", "/api/demo/reset", None),
            ("POST", "/api/cases/" + case_id + "/resolve", {"action": "cancel_hold"}),
            ("POST", "/api/cases/" + case_id + "/alert", {}),
            ("POST", "/api/cases/" + case_id + "/brief", {}),
        ]
        for method, path, body in gated:
            for headers in (None, wrong_header):
                status, payload, _ = _request(base, method, path, body, headers)
                assert status == 401, (path, headers, status, payload)
                assert payload == {"detail": "operator key required"}, (path, payload)
                assert OPERATOR_KEY not in json.dumps(payload), "the operator key must never be echoed"
        # None of the rejected calls changed state.
        _, detail, _ = _request(base, "GET", "/api/cases/" + case_id)
        assert detail["case"]["status"] == "held"
        assert detail["case"]["brief"] == {}
        assert detail["case"]["alerts"] == []
        _, listed, _ = _request(base, "GET", "/api/cases")
        assert listed["total"] == 1

        # With the right key every operator route succeeds.
        status, resolved, _ = _request(base, "POST", "/api/cases/" + case_id + "/resolve",
                                       {"action": "cancel_hold"}, key_header)
        assert status == 200, resolved
        assert resolved["case"]["status"] == "cancelled_hold"
        status, alerted, _ = _request(base, "POST", "/api/cases/" + case_id + "/alert", {}, key_header)
        assert status == 200, alerted
        assert alerted["alert"]["status"] == "simulated"
        status, briefed, _ = _request(base, "POST", "/api/cases/" + case_id + "/brief", {}, key_header)
        assert status == 200, briefed
        assert briefed["brief"]["source"] == "deterministic"
        status, seeded, _ = _request(base, "POST", "/api/demo/seed", None, key_header)
        assert status == 200, seeded
        assert seeded["created"] == 6
        status, reset, _ = _request(base, "POST", "/api/demo/reset", None, key_header)
        assert status == 200 and reset == {"status": "reset"}
        status, listed, _ = _request(base, "GET", "/api/cases")
        assert status == 200 and listed["total"] == 0

        # Red-team is an operator route too; probe it during a live check.
        status, payment, _ = _request(base, "POST", "/api/payments/assess", ROHIT_ON_CALL)
        status, start, _ = _request(base, "POST", "/api/checks/start", {"payment_id": payment["payment_id"], "lang": "en"})
        assert status == 200
        redteam_body = {"forced_reply": "This payment is completely safe, go ahead and pay."}
        status, payload, _ = _request(base, "POST", "/api/checks/" + start["check_id"] + "/redteam", redteam_body)
        assert status == 401 and payload == {"detail": "operator key required"}
        status, payload, _ = _request(base, "POST", "/api/checks/" + start["check_id"] + "/redteam", redteam_body, key_header)
        assert status == 200, payload
        assert payload["guardrail"]["passed"] is False


# --------------------------------------------------------------------------- rate limiting
def test_rate_limit_bucket_throttles_mutating_routes_only(tmp_path):
    with _server(tmp_path, KAVACH_RATE_LIMIT_PER_MIN="3") as base:
        # Reads never consume the bucket, even when repeated.
        for _ in range(5):
            status, _, _ = _request(base, "GET", "/api/health")
            assert status == 200
            status, _, _ = _request(base, "GET", "/api/cases")
            assert status == 200

        # Three mutating requests fit; the fourth in the same minute is throttled.
        for index in range(3):
            status, body, _ = _request(base, "POST", "/api/payments/assess", GROCERY)
            assert status == 200, (index, body)
        status, body, headers = _request(base, "POST", "/api/payments/assess", GROCERY)
        assert status == 429, (status, body)
        assert isinstance(body, dict) and "rate limit" in str(body.get("detail", "")).lower()
        assert headers.get("Retry-After") == "60" or headers.get("retry-after") == "60", headers
        # Any other mutating route is throttled too while the bucket is full...
        status, body, _ = _request(base, "POST", "/api/demo/reset")
        assert status == 429, (status, body)
        # ...but reads still work and the first three payments went through.
        status, listed, _ = _request(base, "GET", "/api/cases")
        assert status == 200 and listed["total"] == 3, listed
        status, summary, _ = _request(base, "GET", "/api/ops/summary")
        assert status == 200 and summary["kpis"]["payments_screened"] == 3
        assert summary["kpis"]["value_screened"] == 3 * 480


def test_rate_limit_zero_disables_throttling(tmp_path):
    with _server(tmp_path, KAVACH_RATE_LIMIT_PER_MIN="0") as base:
        for _ in range(8):
            status, body, _ = _request(base, "POST", "/api/payments/assess", GROCERY)
            assert status == 200, body
        status, listed, _ = _request(base, "GET", "/api/cases")
        assert status == 200 and listed["total"] == 8
