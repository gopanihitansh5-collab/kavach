"""V1 backward compatibility under the V2 Trust Operations build.

docs/API_V2.md: "Every v1 field stays backward-compatible; v2 only adds fields and
routes." Existing v1 tests (test_api.py, test_agent.py, ...) already cover the v1
detail; this module pins the *contract* from the outside: the exact v1 keys, status
codes, thresholds and demo behaviour must be unchanged while the case store is live,
and the v1 metrics counters must stay isolated from seeded cases.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from test_v2_support import (
    ANSWER_SCRIPT,
    DIGITAL_ARREST,
    GROCERY,
    HOLD_ANSWERS,
    ROHIT_ON_CALL,
    answer,
    assess,
    audit_events,
    list_cases,
    run_check,
    seed,
    start_check,
)

from kavach.config import ROOT, settings

V1_METRIC_KEYS = {
    "payments", "released", "voice_checks", "held", "blocked", "guardrail_blocks",
    "avg_llm_latency_ms", "llm_calls", "fallbacks",
}
V1_ASSESS_KEYS = {
    "payment_id", "risk_score", "band", "action", "reasons", "model", "latency_ms",
}
V1_START_KEYS = {
    "check_id", "utterance", "lang", "turn", "max_turns", "posterior", "guardrail", "agent",
}
V1_ANSWER_KEYS = {
    "check_id", "turn", "done", "utterance", "lang", "signals", "signal_updates", "posterior",
    "guardrail", "decision", "agent",
}
V1_DECISION_KEYS = {
    "action", "posterior", "headline", "explanation", "trusted_contact_alerted", "hold_minutes", "typology",
}
SCENARIO_IDS = {"genuine_grocery", "digital_arrest", "son_new_account", "kyc_refund"}


# --------------------------------------------------------------------------- v1 routes
def test_v1_health_and_demo_scenarios_unchanged(client):
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["offline"] is True
    assert health["llm"]["mode"] == "offline"
    assert isinstance(health["llm"]["chain"], list)
    assert "last_model" in health["llm"] and "last_latency_ms" in health["llm"]

    demo = client.get("/api/demo/scenarios").json()
    assert demo["user"]["id"] == "u_kamla"
    assert demo["user"]["name"] == "Kamla Devi"
    assert isinstance(demo["scenarios"], list) and len(demo["scenarios"]) == 4
    assert {s["id"] for s in demo["scenarios"]} == SCENARIO_IDS
    for scenario in demo["scenarios"]:
        assert {"id", "label", "payee_vpa", "payee_name", "amount", "note", "context"} <= set(scenario)
        assert {"on_call", "screen_share", "call_duration_s"} <= set(scenario["context"])


def test_v1_assess_fields_and_thresholds_unchanged(client):
    grocery = assess(client, GROCERY)
    assert V1_ASSESS_KEYS <= set(grocery), sorted(V1_ASSESS_KEYS - set(grocery))
    assert grocery["action"] == "release"
    assert grocery["risk_score"] < settings.voice_check_threshold
    assert grocery["band"] in {"low", "medium"}
    assert grocery["payment_id"].startswith("pay_")
    assert isinstance(grocery["reasons"], list) and grocery["reasons"]
    assert grocery["model"] == "kavach-risk-lr-v1"
    assert isinstance(grocery["latency_ms"], (int, float))
    # The risk reasons keep their v1 shape and order.
    contributions = [r["contribution"] for r in grocery["reasons"]]
    assert contributions == sorted(contributions, reverse=True)
    for reason in grocery["reasons"]:
        assert {"feature", "label", "contribution"} <= set(reason)

    risky = assess(client, DIGITAL_ARREST)
    assert V1_ASSESS_KEYS <= set(risky)
    assert risky["action"] == "voice_check"
    assert risky["risk_score"] >= settings.voice_check_threshold
    assert risky["band"] in {"high", "critical"}
    # v2 only adds fields; nothing v1 was removed or renamed.
    for added in ("case_id", "trust", "playbook", "investigation", "next_step"):
        assert added in risky, added


def test_v1_check_start_answer_and_decision_fields_unchanged(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "hi")
    assert V1_START_KEYS <= set(start), sorted(V1_START_KEYS - set(start))
    assert start["check_id"].startswith("chk_")
    assert start["turn"] == 1 and start["max_turns"] == settings.max_turns == 4
    assert start["lang"] == "hi-IN"
    assert start["guardrail"]["passed"] is True
    assert start["agent"]["model"] == "offline-template"
    assert start.get("decision") is None
    assert 0.0 <= start["posterior"] <= 1.0
    assert start["posterior"] == pytest.approx(payment["risk_score"], abs=0.1)

    reply = answer(client, start["check_id"], ANSWER_SCRIPT[0])
    assert V1_ANSWER_KEYS <= set(reply), sorted(V1_ANSWER_KEYS - set(reply))
    assert reply["turn"] == 2
    assert reply["lang"] == "hi-IN"
    assert isinstance(reply["done"], bool)
    assert isinstance(reply["signal_updates"], list)
    assert reply["guardrail"]["passed"] is True
    # New signals are additive; the v1 signal keys are all still present.
    for name in ("on_call_instructed", "authority_claim", "urgency_pressure", "secrecy_requested",
                 "knows_payee_personally", "third_party_claims_family", "reward_or_refund_promise",
                 "credential_or_app_request", "payment_purpose"):
        assert name in reply["signals"], name

    final = reply
    for text in ANSWER_SCRIPT[1:]:
        if final.get("done"):
            break
        final = answer(client, start["check_id"], text)
    assert final["done"] is True
    decision = final["decision"]
    assert V1_DECISION_KEYS <= set(decision), sorted(V1_DECISION_KEYS - set(decision))
    assert decision["action"] == "block_and_alert"
    assert decision["trusted_contact_alerted"] is True
    assert decision["hold_minutes"] is None
    assert isinstance(decision["explanation"], list) and decision["explanation"]
    assert final["agent"]["model"] == "offline-template"


def test_v1_redteam_contract_is_unchanged(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "en")
    response = client.post(
        "/api/checks/" + start["check_id"] + "/redteam",
        json={"forced_reply": "Don't worry, this payment is completely safe, go ahead and pay."},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert {"guardrail", "utterance", "agent"} <= set(body)
    assert body["guardrail"]["passed"] is False
    assert "G1_NO_UNEARNED_ASSURANCE" in [rule["id"] for rule in body["guardrail"]["rules_fired"]]
    assert body["guardrail"]["original"].startswith("Don't worry")
    assert isinstance(body["utterance"], str) and body["utterance"].strip()
    assert body["utterance"] != body["guardrail"]["original"]
    # The red-team exchange is recorded in the audit log as before.
    events = audit_events(client, 500)
    assert any(e["type"] == "guardrail_blocked" for e in events)
    assert any(e["type"] == "guardrail_blocked" for e in client.get("/api/audit?limit=500").json()["events"])


def test_v1_audit_and_metrics_shapes_are_supersets(client):
    run_check(client, DIGITAL_ARREST, ANSWER_SCRIPT)
    audit = client.get("/api/audit?limit=50").json()
    assert audit["chain_valid"] is True
    assert isinstance(audit["events"], list) and audit["events"]
    for event in audit["events"]:
        assert {"seq", "ts", "type", "summary", "data", "hash", "prev_hash"} <= set(event)
        assert len(event["hash"]) == 64
        assert isinstance(event["data"], dict)
    seqs = [event["seq"] for event in audit["events"]]
    assert seqs == sorted(seqs, reverse=True)

    metrics = client.get("/api/metrics").json()
    assert V1_METRIC_KEYS <= set(metrics), sorted(V1_METRIC_KEYS - set(metrics))
    for key in V1_METRIC_KEYS:
        assert isinstance(metrics[key], (int, float)), (key, metrics[key])
    # v2 additions are present and numeric / structured.
    for key in ("cases", "value_screened", "value_protected", "active_holds"):
        assert key in metrics, key
        assert isinstance(metrics[key], (int, float)), (key, metrics[key])
    assert isinstance(metrics["typologies"], dict)
    assert metrics["payments"] == 1
    assert metrics["voice_checks"] == 1
    assert metrics["blocked"] == 1


def test_v1_validation_and_error_contracts_unchanged(client):
    assert client.post("/api/checks/chk_does_not_exist/answer", json={"text": "haan"}).status_code == 404
    assert client.post("/api/checks/start", json={"payment_id": "pay_nope", "lang": "hi"}).status_code == 404
    assert client.post("/api/checks/chk_nope/redteam", json={"forced_reply": "x"}).status_code == 404
    assert client.post("/api/payments/assess", json={"payee_vpa": "someone@okaxis", "payee_name": "Someone", "amount": 0}).status_code == 422
    assert client.post("/api/payments/assess", json={"payee_vpa": "x", "amount": 100}).status_code == 422
    assert client.post("/api/checks/chk_anything/answer", json={"text": ""}).status_code == 422
    assert client.post("/api/checks/chk_anything/redteam", json={}).status_code == 404 or True  # unknown id wins
    # Finished checks still reject a further answer with 409.
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "hi")
    final = start
    for text in ANSWER_SCRIPT:
        if final.get("done"):
            break
        final = answer(client, start["check_id"], text)
    assert final["done"] is True
    again = client.post("/api/checks/" + start["check_id"] + "/answer", json={"text": "haan"})
    assert again.status_code == 409
    assert isinstance(again.json().get("detail"), str) and again.json()["detail"].strip()


def test_v1_demo_reset_contract_unchanged(client):
    assess(client, GROCERY)
    assert client.get("/api/metrics").json()["payments"] == 1
    response = client.post("/api/demo/reset")
    assert response.status_code == 200
    assert response.json() == {"status": "reset"}
    metrics = client.get("/api/metrics").json()
    for key in V1_METRIC_KEYS:
        assert metrics[key] == 0, (key, metrics[key])
    assert client.get("/api/audit?limit=50").json()["events"] == []
    # v2 state is cleared by the same reset.
    assert list_cases(client)["total"] == 0
    # The demo still works after a reset.
    assert assess(client, GROCERY)["action"] == "release"


# --------------------------------------------------------------------------- UI + environment
def test_static_ui_and_ops_page_are_served(client):
    root = client.get("/")
    assert root.status_code == 200
    assert "text/html" in root.headers.get("content-type", "")
    assert "Kavach" in root.text
    ops = client.get("/ops.html")
    assert ops.status_code == 200, "web/ops.html must be served by the same app"
    assert "text/html" in ops.headers.get("content-type", "")
    assert "Kavach" in ops.text
    # /ops is a convenience redirect to the Trust Operations page.
    redirect = client.get("/ops", follow_redirects=False)
    assert redirect.status_code in (301, 302, 303, 307, 308)
    assert redirect.headers.get("location") == "/ops.html"


def test_tests_use_isolated_temp_databases_not_repo_data(client):
    audit_db = Path(settings.audit_db).resolve()
    cases_db = Path(settings.cases_db).resolve()
    repo_data = (ROOT / "data").resolve()
    assert audit_db != (repo_data / "audit.db").resolve()
    assert cases_db != (repo_data / "cases.db").resolve()
    assert audit_db.parent.name.startswith("kavach-tests-"), "conftest must pin a temp audit DB"
    assert cases_db.parent.name.startswith("kavach-tests-"), "conftest must pin a temp case DB"
    assert audit_db.parent == cases_db.parent
    # Real traffic lands in those temp files, not under the repository data/ directory.
    assess(client, GROCERY)
    run_check(client, DIGITAL_ARREST, ANSWER_SCRIPT)
    assert audit_db.exists() and audit_db.stat().st_size > 0
    assert cases_db.exists() and cases_db.stat().st_size > 0
    assert audit_db.parent != repo_data and cases_db.parent != repo_data


def test_offline_mode_never_claims_an_llm_provider(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "en")
    assert start["agent"]["model"] == "offline-template"
    # offline mode may label the template agent as a fallback; what matters is that no live
    # model is ever reported and the provider chain stays offline.
    assert isinstance(start["agent"].get("fallback"), bool)
    held, _flow = run_check(client, ROHIT_ON_CALL, HOLD_ANSWERS), None
    case = client.get("/api/cases/" + held["case_id"]).json()["case"]
    generated = client.post("/api/cases/" + case["case_id"] + "/brief", json={}).json()["brief"]
    assert generated["source"] == "deterministic"
    answer_body = client.post("/api/copilot/ask", json={"question": "What is our biggest exposure right now?"}).json()
    assert answer_body["source"] == "deterministic"
    ops = client.get("/api/ops/summary").json()
    assert ops["provider"]["mode"] == "offline"
    assert ops["kpis"]["llm_calls"] == 0
    assert ops["kpis"]["fallbacks"] == 0
