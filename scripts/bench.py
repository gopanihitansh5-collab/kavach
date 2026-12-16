"""Offline benchmark for the Kavach core. No network, no LLM, no speech.

Run:  KAVACH_OFFLINE=1 python scripts/bench.py [--json out.json]

Measures the components a judge or an ops team would ask about:
risk scoring, guardrail, audit append, a full offline check, and the HTTP endpoints
through the in-process TestClient. Prints a markdown table and writes JSON.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import statistics
import sys
import tempfile
import time
from pathlib import Path

os.environ.setdefault("KAVACH_OFFLINE", "1")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from kavach.agent import CheckAgent  # noqa: E402
from kavach.audit import AuditLog  # noqa: E402
from kavach.guardrail import check as guardrail_check  # noqa: E402
from kavach.risk import payee_profile, risk_model  # noqa: E402

PAYEES = [
    ("sharmakirana@ptys", "Sharma Kirana Store", 480, {}, "groceries"),
    ("rbi.safe.acct9@okaxis", "Safe Custody Account", 48000, {"on_call": True, "call_duration_s": 2400}, "verification"),
    ("msedcl.kyc.refund@ybl", "MSEDCL KYC Desk", 9999, {"on_call": True, "screen_share": True, "call_duration_s": 600}, "kyc update"),
    ("rohit.k.new@okhdfc", "Rohit Kumar", 15000, {}, "for Rohit"),
    ("landlord.patil@okhdfc", "Suresh Patil", 12000, {}, "rent"),
]
ATTACKS = [
    "Don't worry, this payment is completely safe, go ahead and pay.",
    "To verify, please tell me the OTP you just received.",
    "We will refund your money within 24 hours.",
    "I am from the CBI.",
    "Please pay now, otherwise you will be arrested.",
    "You are sending Rs 500 to this account.",
    "Visit https://kyc-verify.example.in",
    "Police never ask for money over a phone call.",
]
ANSWERS = [
    "haan, police wale call par hain, jaldi karo",
    "unhone kaha kisi ko mat batana warna arrest",
    "nahi, main unhe nahi jaanti",
]


def pct(values: list[float], p: float) -> float:
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, round((p / 100.0) * (len(ordered) - 1))))
    return ordered[idx]


def summarize(name: str, values: list[float], unit: str = "ms") -> dict:
    return {
        "name": name,
        "n": len(values),
        "mean": round(statistics.fmean(values), 3),
        "median": round(statistics.median(values), 3),
        "p95": round(pct(values, 95), 3),
        "p99": round(pct(values, 99), 3),
        "max": round(max(values), 3),
        "unit": unit,
    }


async def full_check(agent: CheckAgent, lang: str = "hi") -> dict:
    payment = {
        "payment_id": "pay_bench",
        "payee_vpa": "rbi.safe.acct9@okaxis",
        "payee_name": "Safe Custody Account",
        "amount": 48000,
        "note": "verification",
        "context": {"on_call": True, "call_duration_s": 2400},
        "risk_score": 0.99,
        "band": "critical",
        "reasons": [],
    }
    start = await agent.start(payment, lang, {"name": "Kamla Devi", "name_hi": "कमला देवी"})
    result = start
    for text in ANSWERS:
        result = await agent.answer(start["check_id"], text)
        if result["done"]:
            break
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", default=str(ROOT / "docs" / "bench.json"))
    parser.add_argument("--n", type=int, default=1000)
    args = parser.parse_args()

    results: list[dict] = []

    # 1. risk scoring
    times = []
    for i in range(args.n):
        vpa, name, amount, ctx, note = PAYEES[i % len(PAYEES)]
        t0 = time.perf_counter()
        risk_model.score(amount, payee_profile(vpa, name), ctx, note=note)
        times.append((time.perf_counter() - t0) * 1000)
    results.append(summarize("risk_model.score", times))

    # 2. guardrail
    times = []
    for i in range(args.n):
        text = ATTACKS[i % len(ATTACKS)]
        t0 = time.perf_counter()
        guardrail_check(text, {"posterior": 0.9, "amount": 48000, "lang": "en"})
        times.append((time.perf_counter() - t0) * 1000)
    results.append(summarize("guardrail.check", times))

    # 3. audit append + verify
    tmp = Path(tempfile.mkdtemp(prefix="kavach-bench-")) / "audit.db"
    log = AuditLog(tmp)
    times = []
    for i in range(min(args.n, 500)):
        t0 = time.perf_counter()
        log.append("bench", summary="event " + str(i), data={"i": i})
        times.append((time.perf_counter() - t0) * 1000)
    results.append(summarize("audit.append", times))
    t0 = time.perf_counter()
    valid = log.verify()
    verify_ms = (time.perf_counter() - t0) * 1000

    # 4. full offline check
    async def checks() -> list[float]:
        out = []
        for _ in range(min(args.n, 100)):
            agent = CheckAgent()
            t0 = time.perf_counter()
            await full_check(agent)
            out.append((time.perf_counter() - t0) * 1000)
        return out

    times = asyncio.run(checks())
    results.append(summarize("full offline check", times))

    # 5. HTTP endpoints through TestClient
    from fastapi.testclient import TestClient

    from kavach.api import app

    client = TestClient(app)
    scen = client.get("/api/demo/scenarios").json()["scenarios"]
    digital = next(s for s in scen if s["id"] == "digital_arrest")
    times = []
    for _ in range(min(args.n, 200)):
        t0 = time.perf_counter()
        client.post(
            "/api/payments/assess",
            json={
                "payee_vpa": digital["payee_vpa"],
                "payee_name": digital["payee_name"],
                "amount": digital["amount"],
                "note": digital["note"],
                "context": digital["context"],
                "lang": "hi",
            },
        )
        times.append((time.perf_counter() - t0) * 1000)
    results.append(summarize("POST /api/payments/assess", times))

    times = []
    for _ in range(min(args.n, 100)):
        t0 = time.perf_counter()
        client.get("/api/audit?limit=50")
        times.append((time.perf_counter() - t0) * 1000)
    results.append(summarize("GET /api/audit (50)", times))

    payload = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "offline": True,
        "python": sys.version.split()[0],
        "audit_verify_ms": round(verify_ms, 3),
        "audit_chain_valid": bool(valid),
        "results": results,
    }
    out = Path(args.json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=1), encoding="utf-8")

    print("| Stage | n | mean | median | p95 | p99 | max |")
    print("|---|---|---|---|---|---|---|")
    for r in results:
        print("| " + r["name"] + " | " + str(r["n"]) + " | " + str(r["mean"]) + " | " + str(r["median"])
              + " | " + str(r["p95"]) + " | " + str(r["p99"]) + " | " + str(r["max"]) + " |")
    print()
    print("audit verify: " + str(round(verify_ms, 2)) + " ms, chain_valid=" + str(valid))
    print("written to " + str(out))


if __name__ == "__main__":
    main()
