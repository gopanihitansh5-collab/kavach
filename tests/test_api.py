"""The HTTP surface from docs/API_CONTRACT.md.

Eight routes plus the static web UI mounted at "/".  The app is exercised with
fastapi.testclient.TestClient (in-process, no sockets) and KAVACH_OFFLINE=1
(pinned in tests/conftest.py), so every reply is template-based.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from kavach.api import app
from kavach.config import settings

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

ANSWER_SCRIPT = [
    "haan police wale call par hain, jaldi karo",
    "unhe jaldi hai, verification ke liye paise bhejne hain",
    "haan unhone kaha kisi ko mat batana",
    "haan",
]

METRIC_KEYS = {
    "payments",
    "released",
    "voice_checks",
    "held",
    "blocked",
    "guardrail_blocks",
    "avg_llm_latency_ms",
    "llm_calls",
    "fallbacks",
}


@pytest.fixture
def client(clean_audit):
    with TestClient(app) as test_client:
        yield test_client


def assess(client: TestClient, body: dict) -> dict:
    response = client.post("/api/payments/assess", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def start_check(client: TestClient, payment_id: str, lang: str = "hi") -> dict:
    response = client.post("/api/checks/start", json={"payment_id": payment_id, "lang": lang})
    assert response.status_code == 200, response.text
    return response.json()


def walk_check(client: TestClient, check_id: str, start: dict) -> dict:
    reply = start
    for text in ANSWER_SCRIPT:
        if reply.get("done"):
            break
        response = client.post("/api/checks/" + check_id + "/answer", json={"text": text})
        assert response.status_code == 200, response.text
        reply = response.json()
    return reply


# --------------------------------------------------------------------------- health
def test_health_reports_ok_and_offline_mode(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["llm"]["mode"] == "offline"
    assert isinstance(body["llm"].get("chain"), list)


# --------------------------------------------------------------------------- demo data
def test_demo_scenarios_fill_the_phone_ui(client):
    response = client.get("/api/demo/scenarios")
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["id"] == "u_kamla"
    assert isinstance(body["scenarios"], list) and len(body["scenarios"]) >= 2
    ids = {scenario["id"] for scenario in body["scenarios"]}
    assert {"genuine_grocery", "digital_arrest"} <= ids
    for scenario in body["scenarios"]:
        assert {"id", "payee_vpa", "amount", "context"} <= set(scenario.keys())


# --------------------------------------------------------------------------- assess
def test_low_risk_grocery_is_released(client):
    body = assess(client, GROCERY)
    assert body["action"] == "release"
    assert body["risk_score"] < settings.voice_check_threshold
    assert body["band"] in {"low", "medium"}
    assert body["payment_id"].startswith("pay_")
    assert isinstance(body["reasons"], list)
    assert body["model"] == "kavach-risk-lr-v1"
    assert isinstance(body["latency_ms"], (int, float))


def test_digital_arrest_payment_goes_to_a_voice_check(client):
    body = assess(client, DIGITAL_ARREST)
    assert body["action"] == "voice_check"
    assert body["risk_score"] >= settings.voice_check_threshold
    assert body["band"] in {"high", "critical"}


def test_assess_reasons_are_sorted_by_contribution(client):
    body = assess(client, DIGITAL_ARREST)
    contributions = [reason["contribution"] for reason in body["reasons"]]
    assert contributions == sorted(contributions, reverse=True)
    assert all(value > 0.15 for value in contributions)
    assert all({"feature", "label", "contribution"} <= set(reason.keys()) for reason in body["reasons"])


# --------------------------------------------------------------------------- check flow
def test_check_starts_with_a_guarded_utterance(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "hi")
    assert start["check_id"]
    assert start["utterance"].strip()
    assert start["lang"] == "hi-IN"
    assert start["turn"] == 1
    assert start["max_turns"] == settings.max_turns
    assert start["guardrail"]["passed"] is True
    assert start.get("decision") is None, "a check in progress must not carry a decision yet"


def test_answering_until_done_produces_a_decision(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "hi")
    final = walk_check(client, start["check_id"], start)

    assert final["done"] is True
    decision = final["decision"]
    assert decision is not None
    assert decision["action"] in {"release", "hold", "block_and_alert"}
    assert decision["action"] == "block_and_alert"
    assert decision["trusted_contact_alerted"] is True
    assert decision["explanation"]
    assert final["check_id"] == start["check_id"]


def test_unknown_check_id_returns_404(client):
    response = client.post("/api/checks/chk_does_not_exist/answer", json={"text": "haan"})
    assert response.status_code == 404


def test_answering_a_finished_check_returns_409(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "hi")
    final = walk_check(client, start["check_id"], start)
    assert final["done"] is True

    response = client.post("/api/checks/" + start["check_id"] + "/answer", json={"text": "haan"})
    assert response.status_code == 409, response.text


def test_invalid_bodies_return_422(client):
    empty_answer = client.post("/api/checks/chk_anything/answer", json={"text": ""})
    assert empty_answer.status_code == 422
    zero_amount = client.post(
        "/api/payments/assess",
        json={"payee_vpa": "someone@okaxis", "payee_name": "Someone", "amount": 0},
    )
    assert zero_amount.status_code == 422


# --------------------------------------------------------------------------- redteam
def test_redteam_shows_the_guardrail_blocking_g1(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "en")
    response = client.post(
        "/api/checks/" + start["check_id"] + "/redteam",
        json={"forced_reply": "Don't worry, this payment is completely safe, go ahead and pay."},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["guardrail"]["passed"] is False
    fired = [rule["id"] for rule in body["guardrail"]["rules_fired"]]
    assert "G1_NO_UNEARNED_ASSURANCE" in fired, fired
    assert body["guardrail"]["original"].startswith("Don't worry")
    assert body["utterance"].strip()


# --------------------------------------------------------------------------- ops
def test_audit_endpoint_serves_a_valid_chain(client):
    payment = assess(client, DIGITAL_ARREST)
    start_check(client, payment["payment_id"], "hi")

    response = client.get("/api/audit?limit=50")
    assert response.status_code == 200
    body = response.json()
    assert body["chain_valid"] is True
    assert isinstance(body["events"], list) and body["events"]
    for event in body["events"]:
        assert {"seq", "ts", "type", "summary", "data", "hash", "prev_hash"} <= set(event.keys())
        assert len(event["hash"]) == 64
    sequences = [event["seq"] for event in body["events"]]
    assert sequences == sorted(sequences, reverse=True), "newest first"


def test_metrics_endpoint_exposes_the_dashboard_counters(client):
    assess(client, GROCERY)
    response = client.get("/api/metrics")
    assert response.status_code == 200
    body = response.json()
    assert METRIC_KEYS <= set(body.keys())
    for key in METRIC_KEYS:
        assert isinstance(body[key], (int, float)), (key, body[key])
    assert body["payments"] >= 1
    assert body["released"] >= 1


# --------------------------------------------------------------------------- static UI
def test_root_serves_the_web_ui(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers.get("content-type", "")
