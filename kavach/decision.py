"""Decision policy: the explainable model decides; the LLM only talks.

Given the posterior after the check, choose one of three actions:
  release          posteriors below the release threshold
  hold             moderate risk: 60 minutes with a cancel window
  block_and_alert  high risk: stop the payment and alert the trusted contact

The explanation is assembled from the log-odds evidence (risk reasons) and the
signals learned in the conversation, so every outcome can be read in one line
per factor. No model is involved here.
"""
from __future__ import annotations

from typing import Any

from . import signals as sig
from .config import settings

RELEASE = "release"
HOLD = "hold"
BLOCK = "block_and_alert"

TYPOLOGIES = ("digital_arrest", "kyc_remote_access", "task_reward", "investment", "impersonation", "unknown")

HEADLINES: dict[str, dict[str, dict[str, str]]] = {
    BLOCK: {
        "digital_arrest": {
            "en": "Payment stopped: matches a 'digital arrest' scam",
            "hi": "भुगतान रोका गया: यह 'डिजिटल अरेस्ट' ठगी जैसा है",
        },
        "kyc_remote_access": {
            "en": "Payment stopped: matches a fake KYC / remote-access scam",
            "hi": "भुगतान रोका गया: यह नकली KYC / रिमोट एक्सेस ठगी जैसा है",
        },
        "task_reward": {
            "en": "Payment stopped: matches a task / reward scam",
            "hi": "भुगतान रोका गया: यह टास्क / इनाम ठगी जैसा है",
        },
        "investment": {
            "en": "Payment stopped: matches an investment / job scam",
            "hi": "भुगतान रोका गया: यह निवेश / नौकरी ठगी जैसा है",
        },
        "impersonation": {
            "en": "Payment stopped: matches a family / friend impersonation scam",
            "hi": "भुगतान रोका गया: यह परिवार या दोस्त बनकर ठगी जैसा है",
        },
        "unknown": {
            "en": "Payment stopped: several strong scam signals",
            "hi": "भुगतान रोका गया: ठगी के कई मज़बूत संकेत मिले",
        },
    },
    HOLD: {
        "digital_arrest": {
            "en": "Payment on hold: possible authority-impersonation scam",
            "hi": "भुगतान रोका गया: अधिकारी बनकर ठगी की आशंका",
        },
        "kyc_remote_access": {
            "en": "Payment on hold: possible KYC / remote-access scam",
            "hi": "भुगतान रोका गया: KYC / रिमोट एक्सेस ठगी की आशंका",
        },
        "task_reward": {
            "en": "Payment on hold: possible task / reward scam",
            "hi": "भुगतान रोका गया: टास्क / इनाम ठगी की आशंका",
        },
        "investment": {
            "en": "Payment on hold: possible investment / job scam",
            "hi": "भुगतान रोका गया: निवेश / नौकरी ठगी की आशंका",
        },
        "impersonation": {
            "en": "Payment on hold: possible family / friend impersonation",
            "hi": "भुगतान रोका गया: परिवार या दोस्त बनकर ठगी की आशंका",
        },
        "unknown": {
            "en": "Payment on hold for 60 minutes",
            "hi": "भुगतान 60 मिनट के लिए रोका गया",
        },
    },
    RELEASE: {
        "unknown": {
            "en": "Payment released",
            "hi": "भुगतान भेज दिया गया",
        },
    },
}

FINAL = {
    BLOCK: {
        "en": "I have stopped this payment. Police, CBI or RBI never ask for money over a phone call. Please hang up.",
        "hi": "मैंने यह भुगतान रोक दिया है। पुलिस, सीबीआई या आरबीआई कभी फ़ोन पर पैसे नहीं माँगते। कृपया फ़ोन काट दीजिए।",
    },
    HOLD: {
        "en": "I am holding this payment for one hour so you can talk to someone you trust. You can cancel it any time.",
        "hi": "मैं इस भुगतान को एक घंटे के लिए रोक रही हूँ, ताकि आप किसी भरोसेमंद व्यक्ति से बात कर सकती हैं। आप इसे कभी भी रद्द कर सकती हैं।",
    },
    RELEASE: {
        "en": "Thank you. Everything looks fine, the payment has been sent.",
        "hi": "धन्यवाद। सब ठीक लग रहा है, भुगतान भेज दिया गया है।",
    },
}


def infer_typology(signals: dict[str, Any], reasons: list[str] | None = None) -> str:
    """Name the scam pattern the evidence looks like. Order matters: most specific first."""
    s = signals or {}
    if s.get("authority_claim"):
        return "digital_arrest"
    if s.get("credential_or_app_request"):
        return "kyc_remote_access"
    if s.get("investment_or_job_offer"):
        return "investment"
    if s.get("reward_or_refund_promise"):
        return "task_reward"
    if s.get("third_party_claims_family"):
        return "impersonation"
    if s.get("secrecy_requested") and s.get("on_call_instructed"):
        return "digital_arrest"
    for reason in reasons or []:
        text = str(reason).lower()
        if "imitat" in text or "impersonat" in text:
            return "impersonation"
    return "unknown"


def decide(
    *,
    posterior: float,
    prior: float | None = None,
    lang: str = "en",
    signals: dict[str, Any] | None = None,
    reasons: list[Any] | None = None,
) -> dict[str, Any]:
    """Turn the final posterior into an action, a headline and a short explanation."""
    lang = "hi" if lang == "hi" else "en"
    p = max(0.0, min(1.0, float(posterior)))
    if p < settings.release_below:
        action = RELEASE
    elif p < settings.block_above:
        action = HOLD
    else:
        action = BLOCK

    reason_labels = _reason_labels(reasons)
    typology = infer_typology(signals or {}, reason_labels) if action != RELEASE else "unknown"

    headlines = HEADLINES[action]
    headline = headlines.get(typology, headlines["unknown"])[lang]

    if action == RELEASE:
        explanation = _lowering_labels(signals or {}, lang) + _negative_reason_labels(reasons)
        if not explanation:
            explanation = ["No strong risk factors: this payment looks normal for you"]
        if len(explanation) < 2:
            explanation.append("The payee and amount match your normal behaviour" if lang == "en"
                               else "पाने वाला और राशि आपके सामान्य व्यवहार से मेल खाते हैं")
    else:
        explanation = _raising_labels(signals or {}, lang) + reason_labels
    explanation = _dedupe(explanation)[:4]

    return {
        "action": action,
        "posterior": round(p, 3),
        "headline": headline,
        "explanation": explanation,
        "trusted_contact_alerted": action == BLOCK,
        "hold_minutes": settings.hold_minutes if action == HOLD else None,
        "typology": typology,
        "prior": None if prior is None else round(float(prior), 3),
        "confidence": round(1.0 - 2.0 * min(p, 1.0 - p), 3),
    }


def speech(action: str, lang: str = "en") -> str:
    """The final spoken sentence for an action (guardrail-checked by the caller)."""
    lang = "hi" if lang == "hi" else "en"
    return FINAL.get(action, FINAL[RELEASE])[lang]


# --------------------------------------------------------------------------- helpers
def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        text = str(item).strip()
        if not text or text in seen:
            continue
        seen.add(text)
        out.append(text)
    return out


def _reason_labels(reasons: list[Any] | None) -> list[str]:
    """Accept risk-model reason dicts ({"label","contribution",...}) or plain strings."""
    out: list[tuple[float, str]] = []
    for reason in reasons or []:
        if isinstance(reason, dict):
            label = reason.get("label") or reason.get("feature")
            contribution = float(reason.get("contribution") or 0.0)
        else:
            label, contribution = str(reason), 1.0
        if label:
            out.append((contribution, str(label)))
    out.sort(key=lambda x: -x[0])
    return [label for contribution, label in out if contribution > 0.0]


def _negative_reason_labels(reasons: list[Any] | None) -> list[str]:
    out: list[tuple[float, str]] = []
    for reason in reasons or []:
        if isinstance(reason, dict):
            label = reason.get("label") or reason.get("feature")
            contribution = float(reason.get("contribution") or 0.0)
        else:
            label, contribution = str(reason), -1.0
        if label:
            out.append((contribution, str(label)))
    out.sort(key=lambda x: x[0])
    return [label for contribution, label in out if contribution < 0.0]


def _raising_labels(signals: dict[str, Any], lang: str) -> list[str]:
    scored = []
    for name, value in signals.items():
        weight = sig.weight_for(name, value)
        if weight is not None and weight > 0:
            scored.append((weight, sig.label_for(name, value, lang)))
    scored.sort(key=lambda x: -x[0])
    return [label for _, label in scored]


def _lowering_labels(signals: dict[str, Any], lang: str) -> list[str]:
    scored = []
    for name, value in signals.items():
        weight = sig.weight_for(name, value)
        if weight is not None and weight < 0:
            scored.append((-weight, sig.label_for(name, value, lang)))
    scored.sort(key=lambda x: -x[0])
    return [label for _, label in scored]
