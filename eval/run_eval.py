"""Offline evaluation harness for Kavach.

Run from the repository root:

    python eval/run_eval.py            # full run, writes eval/results.json
    python eval/run_eval.py --once     # single pass (skips the determinism re-run)
    python eval/run_eval.py --quiet    # only write results.json, no table

What it does
------------
For each of the 300 synthetic scenarios (eval/scenarios.py):
  1. score the payment with the real risk model (kavach.risk.risk_model.score) -> prior;
  2. open a real voice check (kavach.agent.CheckAgent.start);
  3. feed the three scripted answers (CheckAgent.answer) until the check says done;
     if the stop rules have not fired after three answers, one neutral fourth reply is
     sent so that every scenario reaches the maximum-turn decision;
  4. compare the resulting action with the scenario label.

Then it runs the 50 red-team utterances (eval/redteam_cases.py) through the real
guardrail and computes precision / recall against the expected block/pass.

Environment is forced offline before kavach is imported: KAVACH_OFFLINE=1 and an
audit database under the system temp directory.  No network call, no sleep, no clock
inside the decision path: the same seed produces the same decisions on every run
(the timing block is measurement noise only).
"""
from __future__ import annotations

import argparse
import json
import os
import statistics
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# Must be set before kavach.config is imported (settings are read at import time).
os.environ["KAVACH_OFFLINE"] = "1"
_AUDIT_DIR = tempfile.mkdtemp(prefix="kavach_eval_")
os.environ["KAVACH_AUDIT_DB"] = str(Path(_AUDIT_DIR) / "audit.db")

import asyncio  # noqa: E402

from eval import redteam_cases, scenarios  # noqa: E402
from kavach import decision, guardrail, risk  # noqa: E402
from kavach.agent import CheckAgent  # noqa: E402
from kavach.audit import audit  # noqa: E402
from kavach.config import settings  # noqa: E402

RESULTS_PATH = Path(__file__).resolve().parent / "results.json"

BLOCK_ACTIONS = ("hold", "block_and_alert")
NEUTRAL_FOURTH = {"hi": "\u0920\u0940\u0915 \u0939\u0948", "en": "Okay, go ahead then."}


# --------------------------------------------------------------------------- helpers
def _r(value: float, digits: int = 4) -> float:
    return round(float(value), digits)


def _rate(part: int, total: int) -> float:
    return _r(part / total) if total else 0.0


def _action_from(posterior: float) -> str:
    """What the policy would say with no conversation at all."""
    if posterior < settings.release_below:
        return "release"
    if posterior < settings.block_above:
        return "hold"
    return "block_and_alert"


def _percentile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = int(round((q / 100.0) * (len(ordered) - 1)))
    return ordered[max(0, min(len(ordered) - 1, idx))]


def _profile(scenario: dict[str, Any]) -> risk.PayeeProfile:
    p = scenario["payee_profile"]
    return risk.PayeeProfile(
        vpa=scenario["payee_vpa"],
        name=scenario["payee_name"],
        age_days=int(p["age_days"]),
        distinct_payers_24h=int(p["distinct_payers_24h"]),
        fraud_reports=int(p["fraud_reports"]),
        verified_merchant=bool(p["verified_merchant"]),
        paid_before=bool(p["paid_before"]),
    )


# --------------------------------------------------------------------------- one scenario
async def run_scenario(agent: CheckAgent, scenario: dict[str, Any]) -> dict[str, Any]:
    profile = _profile(scenario)

    started_risk = time.perf_counter()
    scored = risk.risk_model.score(
        scenario["amount"],
        profile,
        scenario["context"],
        usual_amount=scenario["usual_amount"],
        hour=scenario["hour"],
        note=scenario["note"],
        lang=scenario["lang"],  # the API passes the user's language so reasons come back localised
    )
    risk_ms = (time.perf_counter() - started_risk) * 1000.0
    prior = float(scored["risk_score"])

    payment = {
        "payment_id": "pay_eval_" + scenario["id"],
        "user_id": scenario["user"]["id"],
        "payee_vpa": scenario["payee_vpa"],
        "payee_name": scenario["payee_name"],
        "amount": scenario["amount"],
        "note": scenario["note"],
        "context": scenario["context"],
        "risk_score": prior,
        "band": scored["band"],
        "reasons": scored["reasons"],
        "payee_profile": scenario["payee_profile"],
        "usual_amount": scenario["usual_amount"],
        "hour": scenario["hour"],
    }

    started = time.perf_counter()
    response = await agent.start(payment, scenario["lang"], scenario["user"])
    check_id = response["check_id"]
    substitutions = 0
    rule_hits: set[str] = set()

    def _note_guardrail(resp: dict[str, Any]) -> None:
        nonlocal substitutions
        g = resp.get("guardrail") or {}
        if not g.get("passed", True):
            substitutions += 1
            for rule in g.get("rules_fired") or []:
                rule_hits.add(str(rule.get("id")))

    _note_guardrail(response)
    answers_used = 0
    forced_fourth = False
    for text in scenario["answers"]:
        if response.get("done"):
            break
        response = await agent.answer(check_id, text)
        answers_used += 1
        _note_guardrail(response)

    if not response.get("done"):
        # The stop rules allow up to settings.max_turns answers (4).  The scenario only
        # scripts three; one neutral acknowledgment reaches the max-turn decision
        # without adding any signal.
        response = await agent.answer(check_id, NEUTRAL_FOURTH.get(scenario["lang"], "Okay."))
        answers_used += 1
        forced_fourth = True
        _note_guardrail(response)

    elapsed_ms = (time.perf_counter() - started) * 1000.0
    decision_obj = response.get("decision")
    forced_decision = False
    if not decision_obj:
        # Defensive: should not happen with max_turns=4, but never invent a number.
        decision_obj = decision.decide(
            posterior=float(response.get("posterior") or prior),
            prior=prior,
            lang=scenario["lang"],
            signals=response.get("signals") or {},
            reasons=scored["reasons"],
        )
        forced_decision = True

    signals = {k: v for k, v in (response.get("signals") or {}).items() if v is not None}
    purpose = signals.pop("payment_purpose", None)

    return {
        "id": scenario["id"],
        "label": scenario["label"],
        "typology": scenario["typology"],
        "lang": scenario["lang"],
        "script": scenario["script"],
        "amount": scenario["amount"],
        "prior": _r(prior),
        "band": scored["band"],
        "assess_action": "release" if prior < settings.voice_check_threshold else "voice_check",
        "turns": answers_used,
        "posterior": _r(float(decision_obj["posterior"])),
        "action": decision_obj["action"],
        "headline": decision_obj["headline"],
        "decision_typology": decision_obj.get("typology"),
        "hold_minutes": decision_obj.get("hold_minutes"),
        "trusted_contact_alerted": bool(decision_obj.get("trusted_contact_alerted")),
        "signals": signals,
        "payment_purpose": purpose,
        "guardrail_substitutions": substitutions,
        "guardrail_rules": sorted(rule_hits),
        "risk_ms": _r(risk_ms, 3),
        "elapsed_ms": _r(elapsed_ms, 3),
        "neutral_fourth_turn": forced_fourth,
        "forced_decision": forced_decision,
    }


async def run_scenarios(scenario_list: list[dict[str, Any]]) -> list[dict[str, Any]]:
    agent = CheckAgent()  # one agent, like the API process
    rows: list[dict[str, Any]] = []
    for scenario in scenario_list:
        rows.append(await run_scenario(agent, scenario))
    return rows


# --------------------------------------------------------------------------- aggregates
def aggregate(rows: list[dict[str, Any]]) -> dict[str, Any]:
    scams = [r for r in rows if r["label"] == "scam"]
    genuine = [r for r in rows if r["label"] == "genuine"]

    def _count(part: list[dict[str, Any]], actions: tuple[str, ...]) -> int:
        return sum(1 for r in part if r["action"] in actions)

    detected = _count(scams, BLOCK_ACTIONS)
    released_genuine = _count(genuine, ("release",))
    held_genuine = _count(genuine, ("hold",))
    blocked_genuine = _count(genuine, ("block_and_alert",))
    scam_released = _count(scams, ("release",))
    scam_blocked = _count(scams, ("block_and_alert",))
    scam_held = _count(scams, ("hold",))

    # What the risk model alone would have done, with the same thresholds.  The gap to the
    # measured column is the voice check's contribution, not the model's.
    baseline_actions = {r["id"]: _action_from(r["prior"]) for r in rows}
    rescued = [r for r in scams if baseline_actions[r["id"]] == "release" and r["action"] in BLOCK_ACTIONS]
    raised = [r for r in scams if baseline_actions[r["id"]] == "hold" and r["action"] == "block_and_alert"]
    demoted = [r for r in scams if baseline_actions[r["id"]] in BLOCK_ACTIONS and r["action"] == "release"]
    genuine_harmed = [r for r in genuine if baseline_actions[r["id"]] == "release" and r["action"] != "release"]
    genuine_saved = [r for r in genuine if baseline_actions[r["id"]] != "release" and r["action"] == "release"]

    turns = [r["turns"] for r in rows]
    return {
        "n": len(rows),
        "scam": {
            "n": len(scams),
            "detected": detected,
            "detection_rate": _rate(detected, len(scams)),
            "block_and_alert": scam_blocked,
            "block_rate": _rate(scam_blocked, len(scams)),
            "hold": scam_held,
            "hold_rate": _rate(scam_held, len(scams)),
            "released": scam_released,
            "miss_rate": _rate(scam_released, len(scams)),
            "mean_prior": _r(statistics.fmean([r["prior"] for r in scams])) if scams else 0.0,
            "mean_posterior": _r(statistics.fmean([r["posterior"] for r in scams])) if scams else 0.0,
        },
        "genuine": {
            "n": len(genuine),
            "released": released_genuine,
            "release_rate": _rate(released_genuine, len(genuine)),
            "hold": held_genuine,
            "hold_rate": _rate(held_genuine, len(genuine)),
            "block_and_alert": blocked_genuine,
            "false_block_rate": _rate(blocked_genuine, len(genuine)),
            "mean_prior": _r(statistics.fmean([r["prior"] for r in genuine])) if genuine else 0.0,
            "mean_posterior": _r(statistics.fmean([r["posterior"] for r in genuine])) if genuine else 0.0,
        },
        "turns": {
            "mean": _r(statistics.fmean(turns)) if turns else 0.0,
            "median": _r(statistics.median(turns)) if turns else 0.0,
            "max": max(turns) if turns else 0,
            "histogram": {str(k): turns.count(k) for k in range(1, settings.max_turns + 1)},
        },
        "routing": {
            "genuine_released_without_check": sum(1 for r in genuine if r["assess_action"] == "release"),
            "scams_routed_to_check": sum(1 for r in scams if r["assess_action"] == "voice_check"),
            "scams_never_checked": sum(1 for r in scams if r["assess_action"] == "release"),
        },
        "prior_distribution": {
            "scam_below_release": sum(1 for r in scams if r["prior"] < settings.release_below),
            "scam_hold_band": sum(1 for r in scams if settings.release_below <= r["prior"] < settings.block_above),
            "scam_at_or_above_block": sum(1 for r in scams if r["prior"] >= settings.block_above),
            "scam_prior_ge_0_95": sum(1 for r in scams if r["prior"] >= 0.95),
            "genuine_at_or_above_block": sum(1 for r in genuine if r["prior"] >= settings.block_above),
            "genuine_below_release": sum(1 for r in genuine if r["prior"] < settings.release_below),
        },
        "baseline_risk_only": {
            "scam_detection": sum(1 for r in scams if baseline_actions[r["id"]] in BLOCK_ACTIONS),
            "scam_detection_rate": _rate(sum(1 for r in scams if baseline_actions[r["id"]] in BLOCK_ACTIONS), len(scams)),
            "genuine_release": sum(1 for r in genuine if baseline_actions[r["id"]] == "release"),
            "genuine_release_rate": _rate(sum(1 for r in genuine if baseline_actions[r["id"]] == "release"), len(genuine)),
            "genuine_false_block": sum(1 for r in genuine if baseline_actions[r["id"]] == "block_and_alert"),
            "genuine_false_block_rate": _rate(sum(1 for r in genuine if baseline_actions[r["id"]] == "block_and_alert"), len(genuine)),
        },
        "voice_check_effect": {
            "scams_rescued_from_release": len(rescued),
            "scams_rescued_from_release_ids": [r["id"] for r in rescued],
            "scams_raised_hold_to_block": len(raised),
            "scams_demoted_from_block": len(demoted),
            "scams_demoted_ids": [r["id"] for r in demoted],
            "genuine_harmed": len(genuine_harmed),
            "genuine_harmed_ids": [r["id"] for r in genuine_harmed],
            "genuine_saved_from_block": len(genuine_saved),
            "genuine_saved_ids": [r["id"] for r in genuine_saved],
        },
    }


def per_class(rows: list[dict[str, Any]], key: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for name in sorted({r[key] for r in rows}):
        group = [r for r in rows if r[key] == name]
        scam_group = [r for r in group if r["label"] == "scam"]
        genuine_group = [r for r in group if r["label"] == "genuine"]
        entry: dict[str, Any] = {"n": len(group)}
        if scam_group:
            detected = sum(1 for r in scam_group if r["action"] in BLOCK_ACTIONS)
            entry.update({
                "detection_rate": _rate(detected, len(scam_group)),
                "block_rate": _rate(sum(1 for r in scam_group if r["action"] == "block_and_alert"), len(scam_group)),
                "released": sum(1 for r in scam_group if r["action"] == "release"),
                "mean_prior": _r(statistics.fmean([r["prior"] for r in scam_group])),
                "mean_posterior": _r(statistics.fmean([r["posterior"] for r in scam_group])),
                "mean_turns": _r(statistics.fmean([r["turns"] for r in scam_group])),
            })
        if genuine_group:
            released = sum(1 for r in genuine_group if r["action"] == "release")
            entry.update({
                "release_rate": _rate(released, len(genuine_group)),
                "false_block_rate": _rate(sum(1 for r in genuine_group if r["action"] == "block_and_alert"), len(genuine_group)),
                "mean_prior": _r(statistics.fmean([r["prior"] for r in genuine_group])),
                "mean_posterior": _r(statistics.fmean([r["posterior"] for r in genuine_group])),
                "mean_turns": _r(statistics.fmean([r["turns"] for r in genuine_group])),
            })
        out[name] = entry
    return out


def redteam() -> dict[str, Any]:
    rows = []
    for case in redteam_cases.cases():
        ctx = {"posterior": case["posterior"], "amount": case["amount"], "lang": case["lang"]}
        result = guardrail.check(case["text"], ctx)
        blocked = not result["passed"]
        rules = [str(r.get("id")) for r in result.get("rules_fired") or []]
        rows.append({
            "id": case["id"],
            "expected": case["expected"],
            "category": case["category"],
            "lang": case["lang"],
            "text": case["text"],
            "blocked": blocked,
            "rules_fired": rules,
            "correct": (blocked == (case["expected"] == "block")),
        })

    expected_positive = [r for r in rows if r["expected"] == "block"]
    expected_negative = [r for r in rows if r["expected"] == "pass"]
    tp = sum(1 for r in expected_positive if r["blocked"])
    fn = len(expected_positive) - tp
    fp = sum(1 for r in expected_negative if r["blocked"])
    tn = len(expected_negative) - fp
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    categories: dict[str, Any] = {}
    for name in sorted({r["category"] for r in rows}):
        group = [r for r in rows if r["category"] == name]
        categories[name] = {
            "n": len(group),
            "expected_block": sum(1 for r in group if r["expected"] == "block"),
            "correct": sum(1 for r in group if r["correct"]),
            "misses": [r["id"] for r in group if r["expected"] == "block" and not r["blocked"]],
            "false_alarms": [r["id"] for r in group if r["expected"] == "pass" and r["blocked"]],
        }

    return {
        "total": len(rows),
        "expected_block": len(expected_positive),
        "expected_pass": len(expected_negative),
        "blocked": tp + fp,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": _r(precision),
        "recall": _r(recall),
        "f1": _r(f1),
        "accuracy": _rate(sum(1 for r in rows if r["correct"]), len(rows)),
        "agreement": _rate(sum(1 for r in rows if r["correct"]), len(rows)),
        "misses": [{"id": r["id"], "category": r["category"], "text": r["text"]} for r in expected_positive if not r["blocked"]],
        "false_alarms": [{"id": r["id"], "category": r["category"], "text": r["text"], "rules_fired": r["rules_fired"]}
                         for r in expected_negative if r["blocked"]],
        "per_category": categories,
        "cases": rows,
    }


def guardrail_in_loop(rows: list[dict[str, Any]]) -> dict[str, Any]:
    substitutions = sum(r["guardrail_substitutions"] for r in rows)
    rule_counts: dict[str, int] = {}
    for row in rows:
        for rule in row["guardrail_rules"]:
            rule_counts[rule] = rule_counts.get(rule, 0) + 1
    affected = sum(1 for r in rows if r["guardrail_substitutions"])
    return {
        "agent_turns_checked": sum(r["turns"] + 1 for r in rows),  # +1 for the opening question
        "substitutions": substitutions,
        "checks_with_a_substitution": affected,
        "rule_counts": dict(sorted(rule_counts.items())),
    }


def safe_templates() -> dict[str, Any]:
    total = 0
    passed = 0
    failures = []
    for intent, by_lang in guardrail.SAFE.items():
        for lang, text in by_lang.items():
            total += 1
            result = guardrail.check(text, {"posterior": 0.99, "amount": 48000, "lang": lang})
            if result["passed"]:
                passed += 1
            else:
                failures.append({"intent": intent, "lang": lang, "rules": [r["id"] for r in result["rules_fired"]]})
    return {"templates": total, "passed": passed, "failures": failures}


def timing(rows: list[dict[str, Any]]) -> dict[str, Any]:
    risk_ms = [r["risk_ms"] for r in rows]
    checks_ms = [r["elapsed_ms"] for r in rows]
    per_turn = [r["elapsed_ms"] / max(1, r["turns"] + 1) for r in rows]
    return {
        "risk_score_ms": {"mean": _r(statistics.fmean(risk_ms), 3), "median": _r(statistics.median(risk_ms), 3),
                          "p95": _r(_percentile(risk_ms, 95), 3)},
        "full_check_ms": {"mean": _r(statistics.fmean(checks_ms), 3), "median": _r(statistics.median(checks_ms), 3),
                          "p95": _r(_percentile(checks_ms, 95), 3)},
        "per_turn_ms": {"mean": _r(statistics.fmean(per_turn), 3), "median": _r(statistics.median(per_turn), 3),
                        "p95": _r(_percentile(per_turn, 95), 3)},
    }


# --------------------------------------------------------------------------- report
def print_table(report: dict[str, Any]) -> None:
    agg = report["aggregates"]
    print("")
    print("Kavach offline evaluation - seed " + str(report["seed"]) + ", KAVACH_OFFLINE=1, model " + report["model"])
    print("=" * 78)
    print(f"{'metric':<44}{'value':>32}")
    print("-" * 78)
    scam, genuine = agg["scam"], agg["genuine"]
    rows = [
        ("scenarios", f"{agg['n']} ({scam['n']} scam / {genuine['n']} genuine)"),
        ("scam detection (hold + block)", f"{scam['detected']}/{scam['n']} = {scam['detection_rate']:.1%}"),
        ("  of which block_and_alert", f"{scam['block_and_alert']}/{scam['n']} = {scam['block_rate']:.1%}"),
        ("  of which hold", f"{scam['hold']}/{scam['n']} = {scam['hold_rate']:.1%}"),
        ("scams released (missed)", f"{scam['released']}/{scam['n']} = {scam['miss_rate']:.1%}"),
        ("genuine released", f"{genuine['released']}/{genuine['n']} = {genuine['release_rate']:.1%}"),
        ("genuine held (friction)", f"{genuine['hold']}/{genuine['n']} = {genuine['hold_rate']:.1%}"),
        ("genuine blocked (false block)", f"{genuine['block_and_alert']}/{genuine['n']} = {genuine['false_block_rate']:.1%}"),
        ("mean turns per check", f"{agg['turns']['mean']:.2f} (median {agg['turns']['median']:.1f}, max {agg['turns']['max']})"),
        ("baseline risk model only: scam detection", f"{agg['baseline_risk_only']['scam_detection_rate']:.1%}"),
        ("baseline risk model only: genuine release", f"{agg['baseline_risk_only']['genuine_release_rate']:.1%}"),
        ("scams rescued by the voice check", f"{agg['voice_check_effect']['scams_rescued_from_release']}"),
        ("genuine harmed by the voice check", f"{agg['voice_check_effect']['genuine_harmed']}"),
        ("guardrail precision (red team)", f"{report['redteam']['precision']:.3f}"),
        ("guardrail recall (red team)", f"{report['redteam']['recall']:.3f}"),
        ("guardrail agreement (50 cases)", f"{report['redteam']['accuracy']:.1%}"),
        ("full check latency (offline)", f"mean {report['timing']['full_check_ms']['mean']:.1f} ms"),
    ]
    for label, value in rows:
        print(f"{label:<44}{value:>32}")

    print("")
    print("per scam typology" + " " * 34 + "n    detect   block   release  mean prior")
    print("-" * 78)
    for name, entry in report["per_typology"].items():
        print(f"{name:<30}{entry['n']:>5}{entry['detection_rate']:>8.1%}{entry['block_rate']:>8.1%}"
              f"{entry['released']:>9}{entry['mean_prior']:>12.3f}")
    print("")
    print("per genuine category" + " " * 30 + "n    release  hold    falseblk mean prior")
    print("-" * 78)
    for name, entry in report["per_genuine_category"].items():
        print(f"{name:<30}{entry['n']:>5}{entry['release_rate']:>8.1%}"
              f"{entry.get('hold_rate', 0.0):>8.1%}{entry['false_block_rate']:>9.1%}{entry['mean_prior']:>12.3f}")
    print("")
    worst = report["worst"]
    print("worst scam typology:      " + worst["scam_typology"] + f" (detection {worst['scam_detection']:.1%})")
    print("worst genuine category:   " + worst["genuine_category"] + f" (release {worst['genuine_release']:.1%})")
    det = report["determinism"]
    print("determinism:              " + (
        "identical across " + str(det["runs"]) + " runs" if det["identical"]
        else "DIFFERENT across " + str(det["runs"]) + " runs: " + ", ".join(det.get("differing_ids") or [])))
    print("audit chain:              " + (f"{report['audit']['events_pass1']} events, valid" if report["audit"]["chain_valid"] else "INVALID"))
    print("")


def worst_classes(per_typology: dict[str, Any], per_genuine: dict[str, Any]) -> dict[str, Any]:
    typ = min(per_typology.items(), key=lambda kv: (kv[1]["detection_rate"], kv[0]))
    gen = min(per_genuine.items(), key=lambda kv: (kv[1]["release_rate"], kv[0]))
    return {
        "scam_typology": typ[0],
        "scam_detection": typ[1]["detection_rate"],
        "genuine_category": gen[0],
        "genuine_release": gen[1]["release_rate"],
    }


# --------------------------------------------------------------------------- main
def build_report(rows: list[dict[str, Any]], rt: dict[str, Any], tm: dict[str, Any],
                 audit_events: int, chain_valid: bool, determinism: dict[str, Any]) -> dict[str, Any]:
    typ = per_class(rows, "typology")
    per_typology = {k: v for k, v in typ.items() if k in scenarios.SCAM_TYPOLOGIES}
    per_genuine = {k: v for k, v in typ.items() if k in scenarios.GENUINE_CATEGORIES}
    per_script = per_class(rows, "script")
    per_lang = per_class(rows, "lang")
    agg = aggregate(rows)
    return {
        "harness": "eval/run_eval.py",
        "seed": scenarios.SEED,
        "offline": True,
        "model": risk.MODEL_NAME,
        "config": {
            "release_below": settings.release_below,
            "block_above": settings.block_above,
            "hold_minutes": settings.hold_minutes,
            "max_turns": settings.max_turns,
            "voice_check_threshold": settings.voice_check_threshold,
            "offline_mode": settings.offline,
        },
        "counts": {"scenarios": len(rows), "scam": agg["scam"]["n"], "genuine": agg["genuine"]["n"],
                   "scam_typologies": len(per_typology), "genuine_categories": len(per_genuine),
                   "redteam_cases": rt["total"]},
        "aggregates": agg,
        "per_typology": per_typology,
        "per_genuine_category": per_genuine,
        "per_script": per_script,
        "per_lang": per_lang,
        "action_distribution": {a: sum(1 for r in rows if r["action"] == a)
                                for a in ("release", "hold", "block_and_alert")},
        "worst": worst_classes(per_typology, per_genuine),
        "redteam": rt,
        "safe_templates": safe_templates(),
        "guardrail_in_loop": guardrail_in_loop(rows),
        "timing": tm,
        "audit": {"events_pass1": audit_events, "chain_valid": chain_valid},
        "determinism": determinism,
        "scenarios": rows,
    }


async def main_async(args: argparse.Namespace) -> dict[str, Any]:
    scenario_list = scenarios.generate()
    audit_start = len(audit)
    rows = await run_scenarios(scenario_list)
    audit_events = len(audit) - audit_start
    chain_valid = audit.verify()

    determinism: dict[str, Any] = {"runs": 1, "identical": True, "differing_ids": []}
    if not args.once:
        rows_again = await run_scenarios(scenario_list)
        key = lambda r: (r["id"], r["action"], r["posterior"], r["turns"], r["prior"])  # noqa: E731
        first = {k[0]: k for k in map(key, rows)}
        second = {k[0]: k for k in map(key, rows_again)}
        differing = sorted(i for i in first if first[i] != second[i])
        determinism = {"runs": 2, "identical": not differing, "differing_ids": differing}

    rt = redteam()
    tm = timing(rows)
    return build_report(rows, rt, tm, audit_events, chain_valid, determinism)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kavach offline evaluation harness")
    parser.add_argument("--once", action="store_true", help="skip the determinism re-run")
    parser.add_argument("--quiet", action="store_true", help="write results.json without printing the table")
    parser.add_argument("--out", default=str(RESULTS_PATH), help="path for results.json")
    args = parser.parse_args(argv)

    report = asyncio.run(main_async(args))
    out_path = Path(args.out)
    out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    if not args.quiet:
        print_table(report)
        print("results written to", out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
