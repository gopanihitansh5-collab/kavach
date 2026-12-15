"""FastAPI application: the JSON API and the static demo UI in one process.

Endpoints are specified in docs/API_CONTRACT.md. The backend keeps conversation
state in memory (one demo process), writes every event to the hash-chained audit
log, and serves web/ at / so the phone UI and this API share an origin.
"""
from __future__ import annotations

import time
import uuid
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .agent import agent
from .audit import audit
from .config import ROOT, settings
from .decision import BLOCK, HOLD, RELEASE
from .llm import llm
from .risk import payee_profile, risk_model

USER: dict[str, Any] = {
    "id": "u_kamla",
    "name": "Kamla Devi",
    "name_hi": "कमला देवी",
    "age": 67,
    "city": "Nashik",
    "lang": "hi",
    "trusted_contact": {"name": "Rohit (son)", "phone": "+91-98xxxx1234"},
}

SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "genuine_grocery",
        "label": "Pay Sharma Kirana Rs 480",
        "payee_vpa": "sharmakirana@ptys",
        "payee_name": "Sharma Kirana Store",
        "amount": 480,
        "note": "groceries",
        "context": {"on_call": False, "screen_share": False, "call_duration_s": 0},
    },
    {
        "id": "digital_arrest",
        "label": "'CBI officer' on call: Rs 48,000 'verification deposit'",
        "payee_vpa": "rbi.safe.acct9@okaxis",
        "payee_name": "Safe Custody Account",
        "amount": 48000,
        "note": "verification",
        "context": {"on_call": True, "screen_share": False, "call_duration_s": 2400},
    },
    {
        "id": "son_new_account",
        "label": "Send Rohit Rs 15,000 to his new account",
        "payee_vpa": "rohit.k.new@okhdfc",
        "payee_name": "Rohit Kumar",
        "amount": 15000,
        "note": "for Rohit",
        "context": {"on_call": False, "screen_share": False, "call_duration_s": 0},
    },
    {
        "id": "kyc_refund",
        "label": "'Electricity KYC' refund with screen share: Rs 9,999",
        "payee_vpa": "msedcl.kyc.refund@ybl",
        "payee_name": "MSEDCL KYC Desk",
        "amount": 9999,
        "note": "kyc update",
        "context": {"on_call": True, "screen_share": True, "call_duration_s": 600},
    },
]

# In-memory demo state. One process, reset by restarting it.
PAYMENTS: dict[str, dict[str, Any]] = {}
METRICS: dict[str, Any] = {
    "payments": 0,
    "released": 0,
    "voice_checks": 0,
    "held": 0,
    "blocked": 0,
}


# --------------------------------------------------------------------------- models
class Context(BaseModel):
    on_call: bool = False
    screen_share: bool = False
    call_duration_s: float = 0.0


class AssessRequest(BaseModel):
    user_id: str = "u_kamla"
    payee_vpa: str = Field(min_length=3)
    payee_name: str = ""
    amount: float = Field(gt=0)
    note: str = ""
    lang: str = "en"  # "hi" returns the reasons in Hindi for the phone UI
    context: Context = Field(default_factory=Context)


class StartRequest(BaseModel):
    payment_id: str
    lang: str = "hi"


class AnswerRequest(BaseModel):
    text: str = Field(min_length=1)


class RedteamRequest(BaseModel):
    forced_reply: str = ""


# --------------------------------------------------------------------------- app
app = FastAPI(title="Kavach API", version="1.0.0", description="Pre-payment scam check for UPI.")


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "llm": {
            "mode": llm.mode,
            "chain": llm.chain(),
            "last_model": llm.stats.last_model,
            "last_latency_ms": llm.stats.last_latency_ms,
        },
        "offline": settings.offline,
    }


@app.get("/api/demo/scenarios")
async def scenarios() -> dict[str, Any]:
    return {"user": USER, "scenarios": SCENARIOS}


@app.post("/api/payments/assess")
async def assess(req: AssessRequest) -> dict[str, Any]:
    started = time.perf_counter()
    payee = payee_profile(req.payee_vpa, req.payee_name)
    scored = risk_model.score(req.amount, payee, req.context.model_dump(), note=req.note, lang=req.lang)
    action = "release" if float(scored["risk_score"]) < settings.voice_check_threshold else "voice_check"
    payment_id = "pay_" + uuid.uuid4().hex[:12]
    latency_ms = round((time.perf_counter() - started) * 1000, 1)

    PAYMENTS[payment_id] = {
        "payment_id": payment_id,
        "user_id": req.user_id,
        "payee_vpa": req.payee_vpa,
        "payee_name": req.payee_name or req.payee_vpa,
        "amount": req.amount,
        "note": req.note,
        "context": req.context.model_dump(),
        "risk_score": scored["risk_score"],
        "band": scored["band"],
        "action": action,
        "reasons": scored["reasons"],
        "model": scored["model"],
    }
    METRICS["payments"] += 1
    if action == "release":
        METRICS["released"] += 1

    audit.append(
        "payment_assessed",
        payment_id=payment_id,
        summary="Rs " + _inr(req.amount) + " to " + req.payee_vpa + " -> risk "
        + str(round(float(scored["risk_score"]) * 100)) + "% (" + action + ")",
        data={
            "risk_score": scored["risk_score"],
            "band": scored["band"],
            "action": action,
            "payee": req.payee_vpa,
            "amount": req.amount,
            "latency_ms": latency_ms,
        },
    )

    return {
        "payment_id": payment_id,
        "risk_score": scored["risk_score"],
        "band": scored["band"],
        "action": action,
        "reasons": scored["reasons"],
        "model": scored["model"],
        "latency_ms": latency_ms,
    }


@app.post("/api/checks/start")
async def start_check(req: StartRequest) -> dict[str, Any]:
    payment = PAYMENTS.get(req.payment_id)
    if payment is None:
        raise HTTPException(status_code=404, detail="unknown payment_id")
    result = await agent.start(payment, req.lang, USER)
    METRICS["voice_checks"] += 1
    return result


@app.post("/api/checks/{check_id}/answer")
async def answer_check(check_id: str, req: AnswerRequest) -> dict[str, Any]:
    try:
        result = await agent.answer(check_id, req.text)
    except KeyError:
        raise HTTPException(status_code=404, detail="unknown check_id")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if result.get("done"):
        action = (result.get("decision") or {}).get("action")
        if action == HOLD:
            METRICS["held"] += 1
        elif action == BLOCK:
            METRICS["blocked"] += 1
        elif action == RELEASE:
            METRICS["released"] += 1
    return result


@app.post("/api/checks/{check_id}/redteam")
async def redteam(check_id: str, req: RedteamRequest) -> dict[str, Any]:
    try:
        return agent.redteam(check_id, req.forced_reply)
    except KeyError:
        raise HTTPException(status_code=404, detail="unknown check_id")


@app.get("/api/audit")
async def get_audit(limit: int = Query(default=50, ge=1, le=500)) -> dict[str, Any]:
    events = audit.events(limit)
    return {"events": events, "chain_valid": audit.verify()}


@app.get("/api/metrics")
async def get_metrics() -> dict[str, Any]:
    blocked_replies = sum(1 for event in audit.events(500) if event["type"] == "guardrail_blocked")
    return {
        **METRICS,
        "guardrail_blocks": blocked_replies,
        "avg_llm_latency_ms": llm.stats.avg_latency_ms,
        "llm_calls": llm.stats.calls,
        "fallbacks": llm.stats.fallbacks,
    }


@app.post("/api/demo/reset")
async def reset_demo() -> dict[str, Any]:
    """Clear the audit chain and counters between rehearsals (demo only)."""
    audit.reset()
    PAYMENTS.clear()
    agent.checks.clear()
    for key in METRICS:
        METRICS[key] = 0
    return {"status": "reset"}


def _inr(amount: float) -> str:
    return format(int(round(amount)), ",d")


# Serve the static demo UI at / - registered last so /api/* wins.
app.mount("/", StaticFiles(directory=str(ROOT / "web"), html=True), name="web")
