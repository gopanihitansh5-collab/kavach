"""V2 case lifecycle: creation, conversation updates, resolution transitions and alerts.

Contract: docs/API_V2.md "Status / lifecycle", "GET /api/cases", "GET /api/cases/{case_id}",
"POST /api/cases/{case_id}/resolve" and "POST /api/cases/{case_id}/alert".

All cases below are created through the real HTTP pipeline (assess -> check -> answer
or resolve); nothing is written into the case store directly. The audit and case
databases are throw-away temp files pinned in tests/conftest.py.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from test_v2_support import (
    ANSWER_SCRIPT,
    DIGITAL_ARREST,
    GROCERY,
    HOLD_ANSWERS,
    REASSURE_ANSWERS,
    ROHIT_NEW_ACCOUNT,
    audit_events,
    assess,
    blocked_case,
    get_case,
    held_case,
    list_cases,
    released_case,
    resolve,
    run_check,
    seed,
    send_alert,
    start_check,
)

CASE_DETAIL_KEYS = {
    "case_id", "payment_id", "check_id", "user", "payee_vpa", "payee_name", "amount", "note",
    "context", "risk_score", "band", "action", "status", "typology", "headline", "risk", "trust",
    "playbook", "signals", "decision", "investigation", "alerts", "timeline", "brief", "resolution",
    "evidence", "created_at", "updated_at", "hold_expires_at",
}
CASE_SUMMARY_KEYS = {
    "case_id", "payment_id", "check_id", "user_name", "payee_name", "payee_vpa", "amount",
    "risk_score", "band", "action", "status", "typology", "headline", "created_at", "updated_at",
    "hold_expires_at", "alerts_count", "signals", "value_at_risk", "resolution",
}
COUNT_KEYS = {"in_review", "held", "blocked", "released", "cancelled_hold",
              "released_after_hold", "reported", "total"}


def _iso(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _event_types(client) -> list[str]:
    return [event["type"] for event in audit_events(client)]


# --------------------------------------------------------------------------- creation
def test_low_risk_assessment_creates_a_released_case(client):
    payment = assess(client, GROCERY)
    assert payment.get("case_id"), "POST /api/payments/assess must return case_id"
    case = get_case(client, payment["case_id"])
    assert case["status"] == "released"
    assert case["action"] == "release"
    assert case["payment_id"] == payment["payment_id"]
    assert case["payee_vpa"] == GROCERY["payee_vpa"]
    assert case["payee_name"] == GROCERY["payee_name"]
    assert case["amount"] == GROCERY["amount"]
    assert case["user"]["name"] == "Kamla Devi"
    assert case["check_id"] is None
    assert case["hold_expires_at"] is None
    assert case["risk_score"] == pytest.approx(payment["risk_score"])
    assert case["evidence"]["chain_valid"] is True
    assert [event["event"] for event in case["timeline"]][:1] == ["case_created"]
    assert "payment_assessed" in _event_types(client)


def test_risky_assessment_opens_the_case_in_review_with_full_evidence(client):
    payment = assess(client, DIGITAL_ARREST)
    case = get_case(client, payment["case_id"])
    assert case["status"] == "in_review"
    assert case["action"] == "voice_check"
    assert case["check_id"] is None
    # v2 additions on assess
    for key in ("case_id", "trust", "playbook", "investigation", "next_step"):
        assert key in payment, "POST /api/payments/assess is missing v2 field %r" % key
    assert payment["case_id"] == case["case_id"]
    # Trust + playbook + risk file
    trust = case["trust"]
    assert {"beneficiary", "graph"} <= set(trust)
    for key in ("known", "paid_before", "trust_level", "summary"):
        assert key in trust["beneficiary"], key
    assert "mule_score" in trust["graph"] and isinstance(trust["graph"]["signals"], list)
    playbook = case["playbook"]
    for key in ("id", "name", "match_score", "red_flags", "advice"):
        assert key in playbook, key
    assert isinstance(playbook["red_flags"], list) and playbook["red_flags"]
    risk = case["risk"]
    for key in ("score", "band", "model", "reasons"):
        assert key in risk, key
    assert risk["model"] == "kavach-risk-lr-v1"
    # Trust Council summary on assess
    inv = payment["investigation"]
    for key in ("run_id", "status", "confidence", "agents", "stages", "next_actions"):
        assert key in inv, "investigation summary is missing %r" % key
    assert inv["run_id"].startswith("run_")
    agent_ids = {agent["id"] for agent in inv["agents"]}
    assert {"risk", "graph", "pattern", "conversation", "guardian", "case"} <= agent_ids
    for agent in inv["agents"]:
        for key in ("id", "name", "role", "status", "summary", "findings", "confidence", "latency_ms"):
            assert key in agent, (agent.get("id"), key)
        assert isinstance(agent["findings"], list)
        assert 0.0 <= float(agent["confidence"]) <= 1.0
    for stage in inv["stages"]:
        for key in ("step", "actor", "tool", "observation", "evidence"):
            assert key in stage, key
    assert isinstance(inv["next_actions"], list) and inv["next_actions"]
    # The case file agrees with the assess summary.
    assert case["investigation"]["run_id"] == inv["run_id"]
    # in_review is listed and counted
    listed = list_cases(client)
    assert listed["total"] == 1
    assert listed["counts"]["in_review"] == 1
    assert listed["cases"][0]["status"] == "in_review"


def test_start_check_attaches_the_check_to_the_case(client):
    payment = assess(client, DIGITAL_ARREST)
    start = start_check(client, payment["payment_id"], "hi")
    assert start.get("case_id") == payment["case_id"], "POST /api/checks/start must echo case_id"
    case = get_case(client, payment["case_id"])
    assert case["status"] == "in_review"
    assert case["check_id"] == start["check_id"]
    events = [event["event"] for event in case["timeline"]]
    assert "case_created" in events and "check_started" in events
    assert case["evidence"]["chain_valid"] is True


# --------------------------------------------------------------------------- conversation outcomes
def test_blocked_flow_updates_the_case_and_records_a_simulated_alert(client):
    flow = run_check(client, DIGITAL_ARREST, ANSWER_SCRIPT)
    case = get_case(client, flow["case_id"])
    assert case["status"] == "blocked"
    assert case["action"] == "block_and_alert"
    assert case["check_id"] == flow["check_id"]
    assert case["typology"] == "digital_arrest"
    decision = case["decision"]
    assert decision["action"] == "block_and_alert"
    assert decision["trusted_contact_alerted"] is True
    assert decision["posterior"] >= 0.95
    assert "confidence" in decision
    events = [event["event"] for event in case["timeline"]]
    assert {"case_created", "check_started", "decision"} <= set(events)
    assert case["alerts"], "a blocked payment must record a trusted-contact alert"
    assert case["alerts"][0]["status"] == "simulated"
    assert case["alerts"][0]["channel"] == "trusted_contact"
    assert case["alerts"][0]["to"] == "Rohit (son)"
    assert isinstance(case["alerts"][0]["message"], str) and case["alerts"][0]["message"].strip()
    # The case list summary agrees.
    summary = next(c for c in list_cases(client)["cases"] if c["case_id"] == case["case_id"])
    assert summary["alerts_count"] == len(case["alerts"])
    assert summary["typology"] == "digital_arrest"
    assert summary["value_at_risk"] == case["amount"]
    assert summary["status"] == "blocked"
    # Evidence pack refers to the audit chain.
    assert case["evidence"]["chain_valid"] is True
    assert case["evidence"]["audit_event_seqs"]
    assert all(isinstance(seq, int) for seq in case["evidence"]["audit_event_seqs"])


def test_release_after_check_marks_the_case_released(client):
    flow = run_check(client, ROHIT_NEW_ACCOUNT, REASSURE_ANSWERS)
    case = get_case(client, flow["case_id"])
    assert case["status"] == "released", "a check that ends in release must close the case as released"
    assert case["action"] == "release"
    assert case["check_id"] == flow["check_id"]
    assert case["decision"]["action"] == "release"
    assert case["decision"]["posterior"] <= 0.15
    assert case["alerts"] == []
    assert "decision" in [event["event"] for event in case["timeline"]]
    listed = list_cases(client)
    assert listed["counts"]["released"] == 1
    assert listed["counts"]["in_review"] == 0


def test_hold_flow_creates_a_held_case_with_an_expiry(client):
    flow = run_check(client, ROHIT_NEW_ACCOUNT, HOLD_ANSWERS)
    case = get_case(client, flow["case_id"])
    assert case["status"] == "held"
    assert case["action"] == "hold"
    assert case["decision"]["action"] == "hold"
    assert case["decision"]["hold_minutes"] == 60
    assert case["hold_expires_at"], "a held case must carry hold_expires_at"
    expires = _iso(case["hold_expires_at"])
    assert expires > datetime.now(timezone.utc) - timedelta(minutes=1)
    assert expires <= datetime.now(timezone.utc) + timedelta(minutes=61)
    assert case["alerts"] == []
    listed = list_cases(client)
    assert listed["counts"]["held"] == 1
    assert listed["cases"][0]["hold_expires_at"] == case["hold_expires_at"]


# --------------------------------------------------------------------------- valid transitions
def test_held_case_cancel_hold_keeps_the_money(client):
    case, flow = held_case(client)
    before_alerts = len(case["alerts"])
    response = resolve(client, case["case_id"], "cancel_hold", note="Caller was still on the line", actor="user")
    assert response.status_code == 200, response.text
    body = response.json()
    assert "case" in body and "message" in body
    updated = body["case"]
    assert updated["status"] == "cancelled_hold"
    assert updated["action"] == "hold", "cancelling a hold keeps the policy action hold"
    assert updated["hold_expires_at"] is None
    assert updated["resolution"]["action"] == "cancel_hold"
    assert updated["resolution"]["actor"] == "user"
    assert updated["resolution"]["note"] == "Caller was still on the line"
    assert updated["resolution"]["resolved_at"]
    assert "Hold cancelled" in body["message"]
    assert "money stays" in body["message"].lower()
    assert updated["evidence"]["chain_valid"] is True
    assert "case_resolved" in [event["event"] for event in updated["timeline"]]
    assert "case_resolved" in _event_types(client)
    # The alert history is preserved (cancel does not erase it).
    assert len(updated["alerts"]) == before_alerts
    # The detail endpoint and the list agree.
    again = get_case(client, case["case_id"])
    assert again["status"] == "cancelled_hold"
    listed = list_cases(client)
    assert listed["counts"]["cancelled_hold"] == 1
    assert listed["counts"]["held"] == 0
    assert listed["cases"][0]["resolution"]["action"] == "cancel_hold"


def test_held_case_release_hold_marks_released_after_hold(client):
    case, _flow = held_case(client)
    response = resolve(client, case["case_id"], "release_hold", note="User verified with her son", actor="analyst")
    assert response.status_code == 200, response.text
    updated = response.json()["case"]
    assert updated["status"] == "released_after_hold"
    assert updated["action"] == "hold"
    assert updated["hold_expires_at"] is None
    assert updated["resolution"]["action"] == "release_hold"
    assert updated["resolution"]["actor"] == "analyst"
    assert response.json()["message"].strip()
    assert list_cases(client)["counts"]["released_after_hold"] == 1


def test_held_case_report_moves_it_to_reported(client):
    case, _flow = held_case(client)
    response = resolve(client, case["case_id"], "report", note="Forwarded to fraud ops", actor="analyst")
    assert response.status_code == 200, response.text
    updated = response.json()["case"]
    assert updated["status"] == "reported"
    assert updated["action"] == "hold"
    assert updated["resolution"]["action"] == "report"
    assert list_cases(client)["counts"]["reported"] == 1
    assert "case_resolved" in _event_types(client)


def test_blocked_case_report_moves_it_to_reported(client):
    case, _flow = blocked_case(client)
    response = resolve(client, case["case_id"], "report", note="Complaint filed", actor="analyst")
    assert response.status_code == 200, response.text
    updated = response.json()["case"]
    assert updated["status"] == "reported"
    assert updated["action"] == "block_and_alert", "reporting a blocked case keeps its policy action"
    assert updated["resolution"]["action"] == "report"
    assert updated["resolution"]["note"] == "Complaint filed"
    # The evidence pack and audit chain stay valid after the transition.
    assert updated["evidence"]["chain_valid"] is True


def test_released_case_can_be_reported_later(client):
    """API_V2: release may be flagged with report later through the case endpoint."""
    payment = assess(client, GROCERY)
    response = resolve(client, payment["case_id"], "report", note="User reported a scam after paying")
    assert response.status_code == 200, response.text
    updated = response.json()["case"]
    assert updated["status"] == "reported"
    assert updated["action"] == "release"
    assert updated["resolution"]["action"] == "report"


# --------------------------------------------------------------------------- invalid transitions
def test_invalid_resolve_action_returns_422(client):
    case, _flow = held_case(client)
    response = resolve(client, case["case_id"], "refund")
    assert response.status_code == 422, response.text
    response = resolve(client, case["case_id"], "")
    assert response.status_code == 422, response.text
    assert get_case(client, case["case_id"])["status"] == "held", "a rejected request must not change the case"


@pytest.mark.parametrize("action", ["cancel_hold", "release_hold"])
def test_blocked_case_rejects_non_report_actions_with_409(client, action):
    case, _flow = blocked_case(client)
    response = resolve(client, case["case_id"], action)
    assert response.status_code == 409, response.text
    detail = response.json().get("detail")
    assert isinstance(detail, str) and detail.strip()
    assert get_case(client, case["case_id"])["status"] == "blocked"


@pytest.mark.parametrize("action", ["cancel_hold", "release_hold", "report"])
def test_in_review_case_rejects_every_resolution_with_409(client, action):
    payment = assess(client, DIGITAL_ARREST)
    response = resolve(client, payment["case_id"], action)
    assert response.status_code == 409, response.text
    detail = response.json().get("detail")
    assert isinstance(detail, str) and detail.strip()
    case = get_case(client, payment["case_id"])
    assert case["status"] == "in_review"
    assert case["resolution"] == {}


@pytest.mark.parametrize("action", ["cancel_hold", "release_hold"])
def test_released_case_rejects_hold_actions_with_409(client, action):
    payment = assess(client, GROCERY)
    response = resolve(client, payment["case_id"], action)
    assert response.status_code == 409, response.text
    assert get_case(client, payment["case_id"])["status"] == "released"


def test_closed_cases_reject_further_resolution_with_409(client):
    case, _flow = held_case(client)
    assert resolve(client, case["case_id"], "cancel_hold").status_code == 200
    for action in ("cancel_hold", "release_hold", "report"):
        response = resolve(client, case["case_id"], action)
        assert response.status_code == 409, (action, response.text)
        assert response.json().get("detail")
    assert get_case(client, case["case_id"])["status"] == "cancelled_hold"

    blocked, _flow = blocked_case(client)
    assert resolve(client, blocked["case_id"], "report").status_code == 200
    for action in ("cancel_hold", "release_hold", "report"):
        response = resolve(client, blocked["case_id"], action)
        assert response.status_code == 409, (action, response.text)
    assert get_case(client, blocked["case_id"])["status"] == "reported"


# --------------------------------------------------------------------------- unknown ids
def test_unknown_case_returns_404_everywhere(client):
    unknown = "case_does_not_exist"
    checks = [
        ("GET", "/api/cases/" + unknown, None),
        ("POST", "/api/cases/" + unknown + "/resolve", {"action": "cancel_hold"}),
        ("POST", "/api/cases/" + unknown + "/alert", {}),
        ("POST", "/api/cases/" + unknown + "/brief", {}),
    ]
    for method, path, body in checks:
        response = client.request(method, path, json=body)
        assert response.status_code == 404, (method, path, response.status_code, response.text)
        assert response.json().get("detail") == "unknown case_id", (path, response.json())
    # Unknown check / payment ids keep their v1 detail strings.
    assert client.post("/api/checks/chk_nope/answer", json={"text": "hi"}).json()["detail"] == "unknown check_id"
    assert client.post("/api/checks/chk_nope/redteam", json={"forced_reply": "hi"}).json()["detail"] == "unknown check_id"
    assert client.post("/api/checks/start", json={"payment_id": "pay_nope", "lang": "hi"}).json()["detail"] == "unknown payment_id"


# --------------------------------------------------------------------------- alerts
def test_alert_on_a_held_case_is_simulated_and_idempotent_within_five_seconds(client):
    case, _flow = held_case(client)
    assert case["alerts"] == []
    before = len(audit_events(client, 500))

    first = send_alert(client, case["case_id"], channel="trusted_contact", message="Please call Kamla now.")
    assert first.status_code == 200, first.text
    body = first.json()
    assert {"alert", "case"} <= set(body)
    alert = body["alert"]
    for key in ("id", "channel", "to", "status", "message", "created_at"):
        assert key in alert, key
    assert alert["id"].startswith("alrt_")
    assert alert["status"] == "simulated"
    assert alert["channel"] == "trusted_contact"
    assert alert["to"] == "Rohit (son)"
    assert alert["message"] == "Please call Kamla now."
    updated = body["case"]
    assert len(updated["alerts"]) == 1
    assert updated["alerts"][0]["id"] == alert["id"]
    assert "trusted_contact_alerted" in _event_types(client)
    assert len(audit_events(client, 500)) > before

    # Idempotent within 5 seconds: the resend returns the same alert, no duplicate row.
    second = send_alert(client, case["case_id"], channel="trusted_contact", message="Please call Kamla now.")
    assert second.status_code == 200, second.text
    second_body = second.json()
    assert second_body["alert"]["id"] == alert["id"], "a resend within 5s must return the same alert"
    assert len(get_case(client, case["case_id"])["alerts"]) == 1
    assert second_body["case"]["alerts"][0]["id"] == alert["id"]


def test_alert_on_a_blocked_case_is_allowed_and_keeps_the_alert_list(client):
    case, _flow = blocked_case(client)
    initial = len(case["alerts"])
    assert initial >= 1
    response = send_alert(client, case["case_id"])
    assert response.status_code == 200, "resending an alert on a blocked case must not be a 409"
    body = response.json()
    assert body["alert"]["status"] == "simulated"
    assert body["alert"]["channel"] == "trusted_contact"
    assert len(body["case"]["alerts"]) >= initial
    # The default message explains it is a simulation and never claims an SMS was sent.
    assert "simulated" in body["alert"]["message"].lower()
    # And the case stays blocked.
    assert get_case(client, case["case_id"])["status"] == "blocked"


# --------------------------------------------------------------------------- list + shape
def test_case_list_is_newest_first_with_counts_filters_and_limit(client):
    grocery = assess(client, GROCERY)
    held, _flow = held_case(client)
    blocked, _flow = blocked_case(client)

    listed = list_cases(client)
    ids = [case["case_id"] for case in listed["cases"]]
    assert ids == [blocked["case_id"], held["case_id"], grocery["case_id"]], "cases must be newest-first"
    assert listed["total"] == 3
    assert COUNT_KEYS <= set(listed["counts"]), sorted(COUNT_KEYS - set(listed["counts"]))
    counts = listed["counts"]
    assert counts["total"] == 3
    assert counts["released"] == 1 and counts["held"] == 1 and counts["blocked"] == 1
    assert counts["in_review"] == 0 and counts["cancelled_hold"] == 0
    assert counts["released_after_hold"] == 0 and counts["reported"] == 0
    for summary in listed["cases"]:
        assert CASE_SUMMARY_KEYS <= set(summary), sorted(CASE_SUMMARY_KEYS - set(summary))
        assert summary["status"] in {"released", "held", "blocked"}
        assert summary["user_name"] == "Kamla Devi"
        assert summary["value_at_risk"] == summary["amount"]
        assert isinstance(summary["signals"], dict)
        assert summary["alerts_count"] == (1 if summary["case_id"] == blocked["case_id"] else 0)

    only_blocked = list_cases(client, status="blocked")
    assert [c["case_id"] for c in only_blocked["cases"]] == [blocked["case_id"]]
    assert only_blocked["total"] == 3, "status filter narrows cases, not the portfolio total"
    assert list_cases(client, limit=1)["cases"][0]["case_id"] == blocked["case_id"]
    assert len(list_cases(client, limit=2)["cases"]) == 2
    assert len(list_cases(client, limit=1, status="held")["cases"]) == 1


def test_case_detail_shape_for_a_blocked_case(client):
    case, flow = blocked_case(client)
    missing = CASE_DETAIL_KEYS - set(case)
    assert not missing, "case detail is missing keys: %r" % sorted(missing)
    assert case["user"] == {"id": "u_kamla", "name": "Kamla Devi"} or (
        case["user"].get("id") == "u_kamla" and case["user"].get("name") == "Kamla Devi"
    )
    assert case["context"] == DIGITAL_ARREST["context"]
    assert case["note"] == DIGITAL_ARREST["note"]
    assert case["check_id"] == flow["check_id"]
    decision = case["decision"]
    for key in ("action", "posterior", "headline", "explanation", "trusted_contact_alerted",
                "hold_minutes", "typology", "confidence"):
        assert key in decision, "decision is missing %r" % key
    assert isinstance(decision["explanation"], list) and decision["explanation"]
    assert decision["hold_minutes"] is None
    for key in ("run_id", "status", "confidence", "agents", "stages", "next_actions"):
        assert key in case["investigation"], "case investigation is missing %r" % key
    assert case["investigation"]["status"] == "complete"
    for event in case["timeline"]:
        assert {"ts", "event", "detail"} <= set(event)
        assert isinstance(event["ts"], str)
    for alert in case["alerts"]:
        assert {"id", "channel", "to", "status", "message", "created_at"} <= set(alert)
    assert case["brief"] == {}, "a case must not invent a brief before one is generated"
    assert case["resolution"] == {}


def test_case_evidence_links_resolution_and_audit_chain(client):
    case, _flow = held_case(client)
    resolved = resolve(client, case["case_id"], "cancel_hold", note="verified with son").json()["case"]
    export = client.get("/api/audit/export", params={"limit": 500}).json()
    assert export["chain_valid"] is True
    assert resolved["evidence"]["chain_valid"] is True
    seqs = resolved["evidence"]["audit_event_seqs"]
    assert seqs == sorted(seqs), "audit_event_seqs must be in sequence order"
    assert len(seqs) == len(set(seqs))
    seq_set = {event["seq"] for event in export["events"]}
    assert set(seqs) <= seq_set, "case evidence points at real audit events"
    resolved_events = [e for e in export["events"] if e["type"] == "case_resolved"]
    assert resolved_events, "resolving a case must append a case_resolved audit event"
    assert resolved_events[0]["seq"] in seqs or any(seq in seqs for seq in (e["seq"] for e in resolved_events))


def test_case_survives_reopening_the_store(client):
    """The case is persisted in SQLite, not just in process memory."""
    from kavach.cases import CaseStore
    from kavach.config import settings

    payment = assess(client, DIGITAL_ARREST)
    path = str(settings.cases_db)
    assert not path.replace("\\", "/").endswith("/data/cases.db"), "tests must use a temp case DB"
    reopened = CaseStore(path)
    persisted = reopened.get(payment["case_id"])
    assert persisted is not None and persisted["status"] == "in_review"
    assert persisted["payee_vpa"] == DIGITAL_ARREST["payee_vpa"]
