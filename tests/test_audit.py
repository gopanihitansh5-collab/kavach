"""AC-5 — the audit log is tamper-evident and hash-chained.

Contract: docs/API_CONTRACT.md (GET /api/audit) and
.paul/phases/02-agent-core/02-01-PLAN.md AC-5.

AuditLog(path): append(type, payment_id=..., check_id=..., summary=..., data={})
-> event; events(limit) newest first; verify() -> bool; reset(); len().
"""
from __future__ import annotations

import json
import sqlite3

from kavach.audit import AuditLog


def _append_three(log: AuditLog):
    events = [
        log.append("payment_assessed", payment_id="pay_1", summary="Risk 0.93 critical", data={"risk_score": 0.93}),
        log.append("check_started", payment_id="pay_1", check_id="chk_1", summary="Voice check started (hi)"),
        log.append("answer_scored", check_id="chk_1", summary="authority_claim", data={"posterior": 0.98}),
    ]
    return events


def test_append_contract_shape(tmp_audit):
    """AC-5: each appended event carries the full chained record and a sha256 hash."""
    event = tmp_audit.append(
        "payment_assessed",
        payment_id="pay_1",
        summary="Risk 0.93 critical",
        data={"risk_score": 0.93},
    )
    assert {"seq", "ts", "type", "summary", "data", "prev_hash", "hash"} <= set(event.keys())
    assert event["seq"] == 1
    assert event["type"] == "payment_assessed"
    assert event["payment_id"] == "pay_1"
    assert event["summary"] == "Risk 0.93 critical"
    assert event["data"] == {"risk_score": 0.93}
    assert event["prev_hash"] == "0" * 64, "the first event must chain from the genesis hash"
    assert isinstance(event["hash"], str) and len(event["hash"]) == 64
    int(event["hash"], 16)  # is hexadecimal


def test_chain_links_each_event_to_the_previous_one(tmp_audit):
    """AC-5: hash = sha256(prev_hash + canonical JSON), so every row links to the last."""
    first, second, third = _append_three(tmp_audit)
    assert [first["seq"], second["seq"], third["seq"]] == [1, 2, 3]
    assert second["prev_hash"] == first["hash"]
    assert third["prev_hash"] == second["hash"]
    assert len({first["hash"], second["hash"], third["hash"]}) == 3


def test_events_are_newest_first_and_limited(tmp_audit):
    """AC-5: GET /api/audit serves the newest events first."""
    _append_three(tmp_audit)
    events = tmp_audit.events()
    assert [e["seq"] for e in events] == [3, 2, 1]
    assert [e["seq"] for e in tmp_audit.events(limit=2)] == [3, 2]
    assert len(tmp_audit) == 3


def test_verify_is_true_for_an_untouched_chain(tmp_audit):
    """AC-5: the intact chain verifies."""
    _append_three(tmp_audit)
    assert tmp_audit.verify() is True


def test_verify_is_false_after_a_row_is_edited(tmp_audit):
    """AC-5: UPDATE events SET summary='tampered' WHERE seq=2 must break verification."""
    _append_three(tmp_audit)
    con = sqlite3.connect(str(tmp_audit.path))
    try:
        con.execute("UPDATE events SET summary = ? WHERE seq = 2", ("tampered",))
        con.commit()
    finally:
        con.close()
    assert tmp_audit.verify() is False, "editing a stored event must be detected"


def test_reset_clears_the_log_and_the_chain_verifies_again(tmp_audit):
    """AC-5: the demo reset empties the table, so the chain verifies and len() is 0."""
    _append_three(tmp_audit)
    assert len(tmp_audit) == 3
    tmp_audit.reset()
    assert len(tmp_audit) == 0
    assert tmp_audit.events() == []
    assert tmp_audit.verify() is True


def test_a_log_on_the_same_path_sees_the_same_chain(tmp_path):
    """AC-5: the log is durable in SQLite; a reader process can verify the same chain."""
    path = tmp_path / "audit.db"
    writer = AuditLog(path)
    _append_three(writer)
    reader = AuditLog(path)
    assert len(reader) == 3
    assert reader.verify() is True
    assert [e["seq"] for e in reader.events()] == [3, 2, 1]


def test_unicode_summary_and_nested_data_round_trip(tmp_audit):
    """AC-5: Hindi summaries and nested JSON data survive the store."""
    summary = "जोखिम अधिक: डिजिटल अरेस्ट"
    event = tmp_audit.append("decision", check_id="chk_1", summary=summary, data={"explanation": ["a", {"b": 2}]})
    stored = tmp_audit.events(limit=1)[0]
    assert stored["summary"] == summary
    assert stored["data"] == {"explanation": ["a", {"b": 2}]}
    assert stored["hash"] == event["hash"]
    assert tmp_audit.verify() is True


def test_editing_the_data_column_also_breaks_the_chain(tmp_audit):
    """AC-5: the hash covers the canonical data blob, not only the summary."""
    _append_three(tmp_audit)
    con = sqlite3.connect(str(tmp_audit.path))
    try:
        con.execute("UPDATE events SET data = ? WHERE seq = 3", (json.dumps({"posterior": 0.01}),))
        con.commit()
    finally:
        con.close()
    assert tmp_audit.verify() is False
