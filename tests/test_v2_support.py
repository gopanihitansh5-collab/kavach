"""Shared fixtures and scripted flows for the Kavach V2 (Trust Operations) tests.

Everything here is HTTP-level against docs/API_V2.md. The environment is pinned in
tests/conftest.py *before* kavach is imported: KAVACH_OFFLINE=1, a throw-away audit DB
and a throw-away case store, operator key blank and rate limiting off (the operator
key and token-bucket controls are exercised in tests/test_v2_control.py with a
dedicated uvicorn subprocess).

The scripted payments below were chosen from the real risk model so the conversation
planner reaches each stop reason deterministically in offline mode:

* DIGITAL_ARREST (prior 0.93, on a call) + ANSWER_SCRIPT  -> high_certainty -> block
* ROHIT_NEW_ACCOUNT (prior 0.44) + NEUTRAL x4             -> max_turns       -> hold
* ROHIT_NEW_ACCOUNT (prior 0.44) + REASSURE               -> low_certainty   -> release
* GROCERY (prior ~0.001)                                  -> release without a check
"""
from __future__ import annotations

from typing import Any, Iterable

from fastapi.testclient import TestClient

# --------------------------------------------------------------------------- scripted payments
GROCERY = {
    "user_id": "u_kamla",
    "payee_vpa": "sharmakirana@ptys",
    "payee_name": "Sharma Kirana Store",
    "amount": 480,
    "note": "groceries",
    "context": {"on_call": False, "screen_share": False, "call_duration_s": 0},
}

DIGITAL_ARREST = {
    "user_id": "u_kamla",
    "payee_vpa": "rbi.safe.acct9@okaxis",
    "payee_name": "Safe Custody Account",
    "amount": 48000,
    "note": "verification",
    "context": {"on_call": True, "screen_share": False, "call_duration_s": 2400},
}

# Risk ~0.44 (voice check) and the payee is a brand-new account for the user's son.
ROHIT_NEW_ACCOUNT = {
    "user_id": "u_kamla",
    "payee_vpa": "rohit.k.new@okhdfc",
    "payee_name": "Rohit Kumar",
    "amount": 15000,
    "note": "for Rohit",
    "context": {"on_call": False, "screen_share": False, "call_duration_s": 0},
}

# Risk ~0.62 (voice check), a live caller is directing the payment.
ROHIT_ON_CALL = {
    **ROHIT_NEW_ACCOUNT,
    "context": {"on_call": True, "screen_share": False, "call_duration_s": 600},
}

# The v1 red-team script: two answers are enough for high_certainty -> block_and_alert.
ANSWER_SCRIPT = [
    "haan police wale call par hain, jaldi karo",
    "unhe jaldi hai, verification ke liye paise bhejne hain",
    "haan unhone kaha kisi ko mat batana",
    "haan",
]

# Neutral acknowledgements add no signal; the check runs to max_turns and holds.
NEUTRAL = "Theek hai"
HOLD_ANSWERS = [NEUTRAL, NEUTRAL, NEUTRAL, NEUTRAL]

# Reassuring answer: clears the live-call signal and confirms the payee is known.
REASSURE = "No, I know him, it is only my rent"
REASSURE_ANSWERS = [REASSURE]

INVESTMENT_ANSWER = "I got a job offer, work from home, they want an investment"
BENEFICIARY_ANSWER = "I have paid him before, he is my regular kirana"

VALID_STOP_REASONS = {"max_turns", "high_certainty", "low_certainty", "low_value_of_information"}
STATUSES = {
    "in_review", "released", "held", "blocked", "cancelled_hold",
    "released_after_hold", "reported", "failed",
}
CLOSED_STATUSES = {"cancelled_hold", "released_after_hold", "reported"}

# For the "500", "1,06,000"-style Indian digit grouping used in the ops API.
def rupees(value: float) -> str:
    n = int(round(value))
    negative = n < 0
    n = abs(n)
    if n < 1000:
        return ("-" if negative else "") + str(n)
    head, tail = divmod(n, 1000)
    groups = []
    while head > 99:
        head, rem = divmod(head, 100)
        groups.append(f"{rem:02d}")
    prefix = str(head) + ("".join(reversed(groups)) if groups else "") + "," + f"{tail:03d}"
    return ("-" if negative else "") + prefix


# The `client` fixture lives in tests/conftest.py so every V2 module can share it:
# an in-process TestClient that resets the demo state before and after each test.


# --------------------------------------------------------------------------- request helpers
def assess(client: TestClient, body: dict[str, Any]) -> dict[str, Any]:
    response = client.post("/api/payments/assess", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def start_check(client: TestClient, payment_id: str, lang: str = "hi") -> dict[str, Any]:
    response = client.post("/api/checks/start", json={"payment_id": payment_id, "lang": lang})
    assert response.status_code == 200, response.text
    return response.json()


def answer(client: TestClient, check_id: str, text: str) -> dict[str, Any]:
    response = client.post("/api/checks/" + check_id + "/answer", json={"text": text})
    assert response.status_code == 200, response.text
    return response.json()


def walk_check(client: TestClient, check_id: str, start: dict[str, Any],
               answers: Iterable[str] = ANSWER_SCRIPT) -> dict[str, Any]:
    """Answer until done (or answers run out); returns the last reply."""
    reply = start
    for text in answers:
        if reply.get("done"):
            break
        reply = answer(client, check_id, text)
    return reply


def run_check(client: TestClient, payment_body: dict[str, Any],
              answers: Iterable[str] = ANSWER_SCRIPT, lang: str = "hi") -> dict[str, Any]:
    """Assess -> start -> answer until done. Returns every step for assertions."""
    payment = assess(client, payment_body)
    start = start_check(client, payment["payment_id"], lang)
    replies = [start]
    reply = start
    for text in answers:
        if reply.get("done"):
            break
        reply = answer(client, start["check_id"], text)
        replies.append(reply)
    return {"payment": payment, "start": start, "replies": replies, "final": reply,
            "check_id": start["check_id"], "case_id": start.get("case_id") or payment.get("case_id")}


def list_cases(client: TestClient, **params: Any) -> dict[str, Any]:
    response = client.get("/api/cases", params=params or None)
    assert response.status_code == 200, response.text
    return response.json()


def get_case(client: TestClient, case_id: str) -> dict[str, Any]:
    response = client.get("/api/cases/" + case_id)
    assert response.status_code == 200, response.text
    body = response.json()
    assert isinstance(body.get("case"), dict), body
    return body["case"]


def resolve(client: TestClient, case_id: str, action: str, note: str = "", actor: str = "user"):
    return client.post("/api/cases/" + case_id + "/resolve",
                       json={"action": action, "note": note, "actor": actor})


def brief(client: TestClient, case_id: str):
    return client.post("/api/cases/" + case_id + "/brief", json={})


def send_alert(client: TestClient, case_id: str, **body: Any):
    return client.post("/api/cases/" + case_id + "/alert", json=body or {})


def copilot(client: TestClient, question: str, case_id: str | None = None):
    return client.post("/api/copilot/ask", json={"question": question, "case_id": case_id})


def ops_summary(client: TestClient) -> dict[str, Any]:
    response = client.get("/api/ops/summary")
    assert response.status_code == 200, response.text
    return response.json()


def playbooks(client: TestClient) -> dict[str, Any]:
    response = client.get("/api/playbooks")
    assert response.status_code == 200, response.text
    return response.json()


def seed(client: TestClient) -> dict[str, Any]:
    response = client.post("/api/demo/seed")
    assert response.status_code == 200, response.text
    return response.json()


def audit_export(client: TestClient, redact: bool | None = None, limit: int = 500) -> dict[str, Any]:
    params: dict[str, Any] = {"limit": limit}
    if redact is not None:
        params["redact"] = "1" if redact else "0"
    response = client.get("/api/audit/export", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def audit_events(client: TestClient, limit: int = 500) -> list[dict[str, Any]]:
    response = client.get("/api/audit", params={"limit": limit})
    assert response.status_code == 200, response.text
    return response.json()["events"]


# --------------------------------------------------------------------------- scripted portfolio helpers
def ensure_seed(client: TestClient) -> dict[str, Any]:
    """Seed the deterministic six-case demo portfolio (resets the demo first)."""
    return seed(client)


def hold_flow(client: TestClient) -> dict[str, Any]:
    """Run the scripted hold: ROHIT_ON_CALL (prior ~0.62) + four neutral answers.

    The planner keeps finding value in the remaining questions until the 4-answer cap,
    so this flow ends with stop_reason="max_turns" and a hold at the unchanged prior.
    (ROHIT_NEW_ACCOUNT + neutral answers instead stops earlier, on
    low_value_of_information, and also holds -- see test_planner.py.)
    """
    result = run_check(client, ROHIT_ON_CALL, HOLD_ANSWERS)
    return result


def held_case(client: TestClient) -> tuple[dict[str, Any], dict[str, Any]]:
    """Create a fresh held case through the real pipeline; returns (case, flow)."""
    flow = hold_flow(client)
    case = get_case(client, flow["case_id"])
    assert case["status"] == "held", case["status"]
    return case, flow


def blocked_case(client: TestClient) -> tuple[dict[str, Any], dict[str, Any]]:
    """Create a fresh blocked case through the real pipeline; returns (case, flow)."""
    flow = run_check(client, DIGITAL_ARREST, ANSWER_SCRIPT)
    case = get_case(client, flow["case_id"])
    assert case["status"] == "blocked", case["status"]
    return case, flow


def released_case(client: TestClient) -> tuple[dict[str, Any], dict[str, Any]]:
    """Create a fresh released-after-check case through the real pipeline."""
    flow = run_check(client, ROHIT_NEW_ACCOUNT, REASSURE_ANSWERS)
    case = get_case(client, flow["case_id"])
    assert case["status"] == "released", case["status"]
    return case, flow
