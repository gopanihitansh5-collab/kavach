#!/usr/bin/env python
"""Live HTTP smoke test for the Kavach V2 Trust Operations API.

Runs against an already-running server (no in-process TestClient, no imports from
kavach). Uses only the Python standard library so it can run anywhere:

    python scripts/v2_smoke.py                          # http://127.0.0.1:8000
    python scripts/v2_smoke.py --base-url http://127.0.0.1:8010

What it exercises, in order:
  health -> reset -> grocery release -> digital arrest check -> blocked case
  -> held case -> alert -> brief -> cancel hold -> cases list/detail -> ops summary
  -> playbooks -> copilot (portfolio + case context) -> seed (6 cases)
  -> audit export (raw + redacted) -> static UI (/ and /ops.html)

The server is left in the seeded six-case demo state. The smoke starts with
POST /api/demo/reset, so DO NOT point it at a server whose state you care about.
Exit code 0 only if every step passes. No secrets are read or printed.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request

GROCERY = {
    "user_id": "u_kamla", "payee_vpa": "sharmakirana@ptys", "payee_name": "Sharma Kirana Store",
    "amount": 480, "note": "groceries",
    "context": {"on_call": False, "screen_share": False, "call_duration_s": 0},
}
DIGITAL_ARREST = {
    "user_id": "u_kamla", "payee_vpa": "rbi.safe.acct9@okaxis", "payee_name": "Safe Custody Account",
    "amount": 48000, "note": "verification",
    "context": {"on_call": True, "screen_share": False, "call_duration_s": 2400},
}
ROHIT_ON_CALL = {
    "user_id": "u_kamla", "payee_vpa": "rohit.k.new@okhdfc", "payee_name": "Rohit Kumar",
    "amount": 15000, "note": "for Rohit",
    "context": {"on_call": True, "screen_share": False, "call_duration_s": 600},
}
ANSWER_SCRIPT = [
    "haan police wale call par hain, jaldi karo",
    "unhe jaldi hai, verification ke liye paise bhejne hain",
    "haan unhone kaha kisi ko mat batana",
    "haan",
]
NEUTRAL = "Theek hai"
TRUSTED_PAYEE_VPA = "rbi.safe.acct9@okaxis"


class SmokeFailure(AssertionError):
    pass


def expect(condition: bool, message: str) -> None:
    if not condition:
        raise SmokeFailure(message)


class Client:
    def __init__(self, base_url: str, timeout: float = 20.0) -> None:
        self.base = base_url.rstrip("/")
        self.timeout = timeout

    def call(self, method: str, path: str, body: dict | None = None, *, expect_status: int = 200):
        data = None if body is None else json.dumps(body).encode("utf-8")
        request = urllib.request.Request(
            self.base + path, data=data, method=method,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                status = response.status
                raw = response.read().decode("utf-8", "replace")
                content_type = response.headers.get("content-type", "")
        except urllib.error.HTTPError as exc:
            status = exc.code
            raw = exc.read().decode("utf-8", "replace")
            content_type = exc.headers.get("content-type", "") if exc.headers else ""
        except urllib.error.URLError as exc:
            raise SmokeFailure("cannot reach %s: %s" % (self.base, exc.reason))
        if status != expect_status:
            raise SmokeFailure("%s %s -> HTTP %d (expected %d): %s" % (method, path, status, expect_status, raw[:300]))
        if "json" in content_type.lower():
            return json.loads(raw) if raw else None
        return raw

    def get(self, path: str):
        return self.call("GET", path)

    def post(self, path: str, body: dict | None = None):
        return self.call("POST", path, body)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kavach V2 live HTTP smoke test")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="running Kavach server (default :8000)")
    parser.add_argument("--timeout", type=float, default=20.0, help="per-request timeout in seconds")
    args = parser.parse_args(argv)

    client = Client(args.base_url, args.timeout)
    state: dict = {}
    checks: list[tuple[str, bool, str]] = []

    def step(name: str):
        def decorator(fn):
            try:
                detail = fn() or ""
                checks.append((name, True, str(detail)))
                print("PASS  %-46s %s" % (name, detail))
            except SmokeFailure as exc:
                checks.append((name, False, str(exc)))
                print("FAIL  %-46s %s" % (name, exc))
            except Exception as exc:  # noqa: BLE001 - report anything unexpected as a failure
                checks.append((name, False, "%s: %s" % (type(exc).__name__, exc)))
                print("FAIL  %-46s %s: %s" % (name, type(exc).__name__, exc))
            return fn
        return decorator

    @step("health: v2 fields + offline mode")
    def _health():
        health = client.get("/api/health")
        expect(health.get("status") == "ok", "status != ok")
        expect(bool(health.get("version")), "missing version")
        expect(isinstance(health.get("features"), dict), "missing features")
        expect(isinstance(health.get("case_store"), dict), "missing case_store")
        state["offline"] = bool(health.get("offline"))
        state["version"] = health.get("version")
        state["initial_cases"] = health["case_store"].get("cases", 0)
        return "version %s, llm=%s, cases=%s" % (
            health.get("version"), health.get("llm", {}).get("mode"), health["case_store"].get("cases"))

    @step("reset: clean demo state")
    def _reset():
        body = client.post("/api/demo/reset")
        expect(body.get("status") == "reset", "unexpected reset body %r" % (body,))
        listed = client.get("/api/cases")
        expect(listed.get("total") == 0, "reset did not clear cases (total=%r)" % (listed.get("total"),))
        return "cases cleared"

    @step("assess grocery -> release + released case")
    def _grocery():
        payment = client.post("/api/payments/assess", GROCERY)
        expect(payment.get("action") == "release", "grocery action=%r" % (payment.get("action"),))
        expect(bool(payment.get("case_id")), "missing case_id")
        case = client.get("/api/cases/" + payment["case_id"])["case"]
        expect(case.get("status") == "released", "case status=%r" % (case.get("status"),))
        expect(case.get("action") == "release", "case action=%r" % (case.get("action"),))
        expect(case.get("evidence", {}).get("chain_valid") is True, "case evidence chain invalid")
        state["grocery_case"] = case["case_id"]
        return "risk %.3f -> released case %s" % (payment["risk_score"], case["case_id"])

    @step("assess digital arrest -> in_review + trust council")
    def _assess_arrest():
        payment = client.post("/api/payments/assess", DIGITAL_ARREST)
        expect(payment.get("action") == "voice_check", "action=%r" % (payment.get("action"),))
        for key in ("case_id", "trust", "playbook", "investigation", "next_step"):
            expect(key in payment, "assess missing v2 field %r" % key)
        expect({a["id"] for a in payment["investigation"].get("agents", [])} >= {
            "risk", "graph", "pattern", "conversation", "guardian", "case"}, "investigation agents incomplete")
        case = client.get("/api/cases/" + payment["case_id"])["case"]
        expect(case.get("status") == "in_review", "case status=%r" % (case.get("status"),))
        state["arrest_case"] = case["case_id"]
        state["arrest_payment"] = payment["payment_id"]
        return "case %s in_review, %d agents" % (case["case_id"], len(payment["investigation"]["agents"]))

    @step("check start: planner metadata + case link")
    def _start():
        start = client.post("/api/checks/start", {"payment_id": state["arrest_payment"], "lang": "hi"})
        for key in ("check_id", "utterance", "guardrail", "planner", "case_id"):
            expect(key in start, "start missing %r" % key)
        plan = start["planner"]
        for key in ("topic", "signal", "why", "expected_information_gain", "decision_confidence", "candidates", "stop_reason"):
            expect(key in plan, "planner missing %r" % key)
        expect(start.get("case_id") == state["arrest_case"], "start case_id mismatch")
        expect(plan.get("stop_reason") is None, "planner stopped before the first answer")
        expect(start["guardrail"].get("passed") is True, "opening utterance failed the guardrail")
        expect(any(c.get("signal") == "investment_or_job_offer" for c in plan["candidates"]), "investment topic not offered")
        state["check_id"] = start["check_id"]
        case = client.get("/api/cases/" + state["arrest_case"])["case"]
        expect(case.get("check_id") == start["check_id"], "check not attached to the case")
        return "check %s, topic %s, %d candidates" % (start["check_id"], plan["topic"], len(plan["candidates"]))

    @step("answer through -> block + high_certainty + trusted alert")
    def _answer():
        reply = None
        for text in ANSWER_SCRIPT:
            reply = client.post("/api/checks/" + state["check_id"] + "/answer", {"text": text})
            if reply.get("done"):
                break
        expect(reply is not None and reply.get("done") is True, "check did not finish")
        decision = reply.get("decision") or {}
        expect(decision.get("action") == "block_and_alert", "decision action=%r" % (decision.get("action"),))
        expect(reply["planner"].get("stop_reason") in {"high_certainty", "low_certainty", "max_turns", "low_value_of_information"},
               "invalid stop reason %r" % (reply["planner"].get("stop_reason"),))
        expect(decision.get("trusted_contact_alerted") is True, "trusted contact not alerted on block")
        expect("confidence" in decision, "decision.confidence missing")
        case = client.get("/api/cases/" + state["arrest_case"])["case"]
        expect(case.get("status") == "blocked", "case status=%r" % (case.get("status"),))
        expect(case.get("action") == "block_and_alert", "case action=%r" % (case.get("action"),))
        expect(len(case.get("alerts", [])) >= 1, "blocked case has no simulated alert")
        expect(case["alerts"][0].get("status") == "simulated", "alert is not simulated")
        state["arrest_block"] = reply["planner"].get("stop_reason")
        return "block_and_alert (stop=%s), alert -> %s" % (
            reply["planner"].get("stop_reason"), case["alerts"][0].get("to"))

    @step("new check: planner re-asks / hold flow -> held case")
    def _hold():
        payment = client.post("/api/payments/assess", ROHIT_ON_CALL)
        expect(payment.get("action") == "voice_check", "Rohit-on-call should need a check")
        start = client.post("/api/checks/start", {"payment_id": payment["payment_id"], "lang": "hi"})
        reply = start
        asked = [start["planner"]["topic"]]
        for _ in range(4):
            if reply.get("done"):
                break
            reply = client.post("/api/checks/" + start["check_id"] + "/answer", {"text": NEUTRAL})
            if reply["planner"].get("topic"):
                expect(reply["planner"]["topic"] not in asked, "planner re-asked topic %r" % reply["planner"]["topic"])
                asked.append(reply["planner"]["topic"])
        expect(reply.get("done") is True, "hold flow did not finish")
        expect(reply["decision"]["action"] == "hold", "expected hold, got %r" % (reply["decision"]["action"],))
        case = client.get("/api/cases/" + payment["case_id"])["case"]
        expect(case.get("status") == "held", "case status=%r" % (case.get("status"),))
        expect(bool(case.get("hold_expires_at")), "held case has no hold_expires_at")
        state["held_case"] = case["case_id"]
        state["held_amount"] = case["amount"]
        return "held %s, topics %s" % (case["case_id"], ",".join(asked))

    @step("alert + brief + cancel_hold on held case")
    def _resolve():
        case_id = state["held_case"]
        alert = client.post("/api/cases/" + case_id + "/alert", {"channel": "trusted_contact", "message": "Please call Kamla now."})
        expect(alert["alert"].get("status") == "simulated", "alert not simulated")
        expect(alert["alert"].get("channel") == "trusted_contact", "alert channel mismatch")
        expect(alert["alert"].get("message") == "Please call Kamla now.", "custom alert message not preserved")
        brief = client.post("/api/cases/" + case_id + "/brief", {})
        body = brief["brief"]
        expect(body.get("source") in {"llm", "deterministic"}, "brief source=%r" % (body.get("source"),))
        if state.get("offline"):
            expect(body.get("source") == "deterministic", "offline server returned a non-deterministic brief")
        for key in ("situation", "why", "next_best_action"):
            expect(key in body.get("sections", {}), "brief section %r missing" % key)
        expect("hold" in body["text"].lower(), "hold brief does not explain the hold")
        before = brief["case"]["decision"]["action"]
        resolved = client.post("/api/cases/" + case_id + "/resolve", {"action": "cancel_hold", "note": "smoke: caller still on the line", "actor": "smoke"})
        expect(resolved["case"].get("status") == "cancelled_hold", "resolve status=%r" % (resolved["case"].get("status"),))
        expect(resolved["case"].get("action") == "hold", "cancel_hold changed the policy action")
        expect("Hold cancelled" in resolved.get("message", ""), "unexpected resolve message")
        expect(resolved["case"]["decision"]["action"] == before, "resolve changed the decision")
        expect(resolved["case"]["resolution"]["action"] == "cancel_hold", "resolution not recorded")
        return "alert simulated, brief %s, cancelled_hold" % body.get("source")

    @step("cases list/detail: counts + filters + evidence")
    def _cases():
        listed = client.get("/api/cases")
        expect(listed.get("total") == 3, "expected 3 cases, got %r" % (listed.get("total"),))
        counts = listed["counts"]
        expect(counts.get("blocked") == 1 and counts.get("released") == 1 and counts.get("cancelled_hold") == 1,
               "counts mismatch: %r" % (counts,))
        ids = [c["case_id"] for c in listed["cases"]]
        expect(ids[0] == state["held_case"], "cases not newest-first")
        blocked = client.get("/api/cases?status=blocked")["cases"]
        expect(len(blocked) == 1 and blocked[0]["case_id"] == state["arrest_case"], "status filter mismatch")
        full = client.get("/api/cases/" + state["arrest_case"])["case"]
        for key in ("risk", "trust", "playbook", "signals", "decision", "investigation", "alerts", "timeline", "evidence", "resolution"):
            expect(key in full, "case detail missing %r" % key)
        expect(full["evidence"].get("chain_valid") is True, "case evidence chain invalid")
        expect("case_resolved" in [t["event"] for t in client.get("/api/cases/" + state["held_case"])["case"]["timeline"]],
               "resolution not in the case timeline")
        return "3 cases: released 1, blocked 1, cancelled_hold 1"

    @step("ops summary: KPI math matches the cases")
    def _ops():
        summary = client.get("/api/ops/summary")
        kpis = summary["kpis"]
        cases = client.get("/api/cases")["cases"]
        expect(kpis["payments_screened"] == 3, "payments_screened=%r" % (kpis["payments_screened"],))
        value_screened = sum(float(c["amount"]) for c in cases)
        expect(abs(kpis["value_screened"] - value_screened) < 0.01, "value_screened mismatch")
        protected = sum(float(c["amount"]) for c in cases if c["status"] in ("blocked", "cancelled_hold", "reported"))
        expect(abs(kpis["value_protected"] - protected) < 0.01, "value_protected=%r expected %r" % (kpis["value_protected"], protected))
        expect(protected == 48000 + 15000, "expected blocked 48000 + cancelled_hold 15000 protected")
        expect(kpis["active_holds"] == 0, "cancelled hold still counted as active")
        expect(kpis["hold_cancel_rate"] == 1.0, "hold_cancel_rate=%r" % (kpis["hold_cancel_rate"],))
        expect(kpis["llm_calls"] == 0 if state.get("offline") else True, "offline server made LLM calls")
        policy = summary["policy"]
        expect(policy["release_below"] == 0.30 and policy["block_above"] == 0.75 and policy["max_turns"] == 4, "policy drift: %r" % (policy,))
        expect([row["stage"] for row in summary["funnel"]] == ["Screened", "Checked", "Held", "Blocked"], "funnel stages changed")
        expect(sum(row["count"] for row in summary["outcomes"]) == 3, "outcomes do not cover every case")
        return "screened 3 / protected %s / protected=%s" % (value_screened, kpis["value_protected"])

    @step("playbooks: 6 published playbooks")
    def _playbooks():
        body = client.get("/api/playbooks")
        expect(body.get("version") == "1.0", "playbook version=%r" % (body.get("version"),))
        playbooks = body.get("playbooks", [])
        expect(len(playbooks) == 6, "expected 6 playbooks, got %d" % len(playbooks))
        ids = {p["id"] for p in playbooks}
        expect({"digital_arrest", "kyc_remote_access", "task_reward", "investment", "impersonation", "biller_spoof"} <= ids,
               "playbook ids incomplete: %r" % (sorted(ids),))
        expect(all(p.get("red_flags") and p.get("advice") and p.get("signals") for p in playbooks), "playbook missing content")
        expect(all("keywords" not in p for p in playbooks), "regex internals leaked in playbooks")
        return "6 playbooks, version 1.0"

    @step("copilot: deterministic portfolio + case context answers")
    def _copilot():
        body = client.post("/api/copilot/ask", {"question": "What is our biggest exposure right now?"})
        for key in ("answer", "source", "model", "latency_ms", "evidence", "suggested_questions"):
            expect(key in body, "copilot missing %r" % key)
        expect(body["source"] in {"llm", "deterministic"}, "copilot source=%r" % (body["source"],))
        if state.get("offline"):
            expect(body["source"] == "deterministic", "offline copilot returned a non-deterministic answer")
        # Open exposure = blocked (48,000) + held (0) + in_review (0); the cancelled hold is not open.
        expect("48,000" in body["answer"], "exposure answer does not mention the open exposure: %r" % body["answer"])
        expect(bool(body.get("evidence")), "copilot returned no evidence")
        scoped = client.post("/api/copilot/ask", {"question": "Why was this case blocked?", "case_id": state["arrest_case"]})
        expect(state["arrest_case"] in scoped["answer"], "case-scoped copilot answer does not cite the case")
        expect("Next action:" in scoped["answer"], "case-scoped copilot answer has no next action")
        expect(bool(scoped.get("evidence")), "case-scoped copilot returned no evidence")
        return "exposure=%r; source=%s" % (body["answer"][:48], body["source"])

    @step("seed: deterministic 6-case demo portfolio")
    def _seed():
        seeded = client.post("/api/demo/seed")
        expect(seeded.get("status") == "seeded", "seed status=%r" % (seeded.get("status"),))
        expect(seeded.get("created") == 6, "seed created=%r" % (seeded.get("created"),))
        expect(len(set(seeded.get("case_ids", []))) == 6, "seed case ids not unique")
        listed = client.get("/api/cases")
        expect(listed.get("total") == 6, "seed did not reset the portfolio (total=%r)" % (listed.get("total"),))
        expect(listed["counts"]["in_review"] == 0, "a seeded case was left in_review")
        expect(listed["counts"]["released"] >= 1 and listed["counts"]["blocked"] >= 2, "seed coverage too thin: %r" % (listed["counts"],))
        summary = client.get("/api/ops/summary")
        kpis = summary["kpis"]
        expect(kpis["payments_screened"] == 6, "ops payments_screened=%r" % (kpis["payments_screened"],))
        protected = sum(float(c["amount"]) for c in listed["cases"] if c["status"] in ("blocked", "cancelled_hold", "reported"))
        expect(abs(kpis["value_protected"] - protected) < 0.01, "seed value_protected mismatch")
        metrics = client.get("/api/metrics")
        for legacy in ("payments", "released", "voice_checks", "held", "blocked"):
            expect(metrics.get(legacy) == 0, "seed bumped v1 metric %r" % legacy)
        expect(metrics.get("cases") == 6, "metrics cases=%r" % (metrics.get("cases"),))
        state["seed_protected"] = kpis["value_protected"]
        state["seed_screened"] = kpis["value_screened"]
        return "%d cases, value protected %s" % (listed["total"], kpis["value_protected"])

    @step("audit export: valid chain + redaction")
    def _export():
        export = client.get("/api/audit/export?limit=500")
        for key in ("exported_at", "chain_valid", "event_count", "events", "redacted"):
            expect(key in export, "audit export missing %r" % key)
        expect(export["chain_valid"] is True, "audit chain invalid")
        expect(export["event_count"] == len(export["events"]) and export["event_count"] > 0, "event_count mismatch")
        raw_text = json.dumps(export)
        expect(TRUSTED_PAYEE_VPA in raw_text, "seeded digital-arrest VPA not present in raw audit export")
        redacted = client.get("/api/audit/export?limit=500&redact=1")
        expect(redacted.get("redacted") is True, "redacted flag not true")
        expect(redacted.get("chain_valid") is True, "redacted export reports an invalid chain")
        expect(redacted["event_count"] == export["event_count"], "redaction changed the event count")
        redacted_text = json.dumps(redacted)
        expect(TRUSTED_PAYEE_VPA not in redacted_text, "raw VPA survived redaction")
        expect("rbi***@okaxis" in redacted_text, "masked VPA missing from redacted export")
        expect(client.get("/api/audit?limit=5").get("chain_valid") is True, "audit chain invalid after export")
        return "%d events, chain valid, VPA masked to rbi***@okaxis" % export["event_count"]

    @step("static UI: / and /ops.html served")
    def _ui():
        root = client.call("GET", "/")
        expect("<html" in root.lower() and "kavach" in root.lower(), "/ does not look like the Kavach UI")
        ops = client.call("GET", "/ops.html")
        expect("<html" in ops.lower() and "kavach" in ops.lower(), "/ops.html does not look like the ops UI")
        return "/ and /ops.html both 200 HTML"

    failed = [row for row in checks if not row[1]]
    print("")
    print("Kavach V2 smoke: %d/%d steps passed on %s" % (len(checks) - len(failed), len(checks), client.base))
    if failed:
        print("FAILED: " + ", ".join(name for name, _, _ in failed))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
