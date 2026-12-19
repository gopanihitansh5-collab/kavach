"""Scam playbook library.

Playbooks are human-authored, versioned descriptions of the fraud scripts Kavach
is designed to catch.  The matcher is deterministic and explainable: it scores the
signals learned in conversation, the risk reasons and the payment text against
each playbook.  It is used for the case narrative, the typology label and the
question plan; it never changes the numeric decision thresholds.
"""
from __future__ import annotations

import re
from typing import Any

PLAYBOOKS: list[dict[str, Any]] = [
    {
        "id": "digital_arrest",
        "name": "Digital arrest / authority impersonation",
        "severity": "critical",
        "description": "A caller impersonates police, CBI, RBI, customs or a court, claims the victim is under investigation and pressures them to transfer money for 'verification' or 'safe custody'.",
        "signals": ["authority_claim", "on_call_instructed", "secrecy_requested", "urgency_pressure"],
        "keywords": r"police|cbi|rbi|ncb|customs|court|magistrate|digital\s*arrest|safe\s*custody|verification|enforcement|cyber\s*cell|अदालत|पुलिस|सीबीआई|आरबीआई|गिरफ्तार",
        "red_flags": [
            "Caller claims to be police / CBI / RBI / customs",
            "Payment is being directed during a live call",
            "Secrecy or arrest threat used to isolate the victim",
            "Payee looks like a 'safe custody' or 'verification' account",
        ],
        "advice": "Hang up. Police, CBI, RBI and courts never demand money over a phone call. Do not pay; call 1930 or report at cybercrime.gov.in.",
    },
    {
        "id": "kyc_remote_access",
        "name": "Fake KYC / remote-access takeover",
        "severity": "critical",
        "description": "A caller claims the account or KYC will be blocked unless the victim shares a screen, installs a remote-access app, or approves a 'refund' payment.",
        "signals": ["credential_or_app_request", "authority_claim", "on_call_instructed", "reward_or_refund_promise"],
        "keywords": r"kyc|screen\s*shar|anydesk|quick\s*support|teamviewer|remote|refund|ओटीपी|पिन|स्क्रीन|रिफंड|केवाईसी",
        "red_flags": [
            "Request for screen sharing or remote-access app",
            "KYC / account-block threat",
            "Refund or 'reverse credit' story",
            "OTP, PIN or credential request",
        ],
        "advice": "Never share your screen, OTP or PIN. No bank or utility will ask you to install a remote-access app. Disconnect and call the official number.",
    },
    {
        "id": "task_reward",
        "name": "Task / reward / refund scam",
        "severity": "high",
        "description": "The victim is promised a reward, cashback, refund or commission and asked to pay a 'fee', 'deposit' or 'tax' first.",
        "signals": ["reward_or_refund_promise", "on_call_instructed", "secrecy_requested", "urgency_pressure"],
        "keywords": r"reward|cashback|refund|prize|lottery|commission|task|part[- ]?time|earning|इनाम|रिफंड|कैशबैक|कमीशन|लॉटरी",
        "red_flags": [
            "Promise of reward, refund or easy earnings",
            "Upfront payment for a promised benefit",
            "Urgency or secrecy around the payment",
        ],
        "advice": "No genuine reward or refund needs an advance payment. Stop, verify the offer independently, and never pay to receive money.",
    },
    {
        "id": "investment",
        "name": "Investment / job / commission scam",
        "severity": "high",
        "description": "A fake investment, trading, work-from-home job or commission offer asks for capital or a joining fee to an unknown account.",
        "signals": ["investment_or_job_offer", "reward_or_refund_promise", "on_call_instructed", "urgency_pressure"],
        "keywords": r"investment|invest|trading|stock|ipo|mutual\s*fund|job|work\s*from\s*home|commission|profit|return|निवेश|ट्रेडिंग|नौकरी|कमीशन",
        "red_flags": [
            "Unsolicited investment / job / commission offer",
            "Guaranteed returns or pressure to act fast",
            "Payment to a personal or new account",
        ],
        "advice": "Verify the entity with SEBI/RBI registries and never send money to a personal account for an investment or job. Guaranteed returns are a red flag.",
    },
    {
        "id": "impersonation",
        "name": "Family / friend impersonation",
        "severity": "high",
        "description": "A scammer claims to be a relative, family friend or trusted contact and asks for money to a new or unknown account.",
        "signals": ["third_party_claims_family", "on_call_instructed", "urgency_pressure"],
        "keywords": r"son|beta|beti|daughter|family\s*friend|friend|hospital|accident|new\s*account|बेटा|बेटी|दोस्त|परिवार|नया\s*खाता",
        "red_flags": [
            "Caller claims to know or be a family member",
            "Request to send money to a new account",
            "Emotional urgency or secrecy",
        ],
        "advice": "Call the family member on their known number before paying. Do not trust a new number or a new account just because the caller knows family details.",
    },
    {
        "id": "biller_spoof",
        "name": "Utility / biller impersonation",
        "severity": "medium",
        "description": "A scammer borrows the name of a familiar utility or biller to collect a fake 'pending bill' or 'KYC update' payment.",
        "signals": ["authority_claim", "credential_or_app_request", "on_call_instructed", "reward_or_refund_promise"],
        "keywords": r"electricity|bijli|बिजली|water\s*bill|gas\s*bill|broadband|dth|utility|msedcl|bescom|tata\s*power|adani",
        "red_flags": [
            "Familiar biller name on a new or unverified UPI ID",
            "Threat of disconnection or KYC block",
            "Payment request during a call or with screen sharing",
        ],
        "advice": "Pay only through the official biller app or website. Verify the UPI handle; a real utility will not ask for a transfer to a personal account.",
    },
]

PLAYBOOK_BY_ID = {p["id"]: p for p in PLAYBOOKS}


def public_playbooks() -> list[dict[str, Any]]:
    """Safe public view without the regex internals."""
    return [
        {k: v for k, v in p.items() if k != "keywords"} | {"signal_count": len(p["signals"])}
        for p in PLAYBOOKS
    ]


def _text_blob(payee_name: str, note: str, signals: dict[str, Any], reasons: list[Any]) -> str:
    parts = [payee_name or "", note or ""]
    for r in reasons or []:
        parts.append(str(r.get("label") if isinstance(r, dict) else r))
    for k, v in (signals or {}).items():
        if v is True:
            parts.append(k.replace("_", " "))
    return " ".join(parts)


def match_playbook(
    *,
    signals: dict[str, Any] | None = None,
    reasons: list[Any] | None = None,
    payee_name: str = "",
    note: str = "",
    context: dict[str, Any] | None = None,
    extra_text: str = "",
) -> dict[str, Any]:
    """Score every playbook; return the strongest match.  Always deterministic."""
    s = signals or {}
    ctx = context or {}
    blob = _text_blob(payee_name, note, s, reasons or []) + " " + (extra_text or "")
    best: dict[str, Any] | None = None

    for pb in PLAYBOOKS:
        score = 0.0
        matched: list[str] = []
        # 1) Conversation / model signals.
        for sig in pb["signals"]:
            if s.get(sig) is True:
                weight = 0.55 if sig in ("authority_claim", "credential_or_app_request", "third_party_claims_family", "investment_or_job_offer") else 0.28
                score += weight
                matched.append(sig.replace("_", " "))
        # 2) Payment context.
        if ctx.get("on_call") and "on_call_instructed" in pb["signals"]:
            score += 0.18
            matched.append("live call context")
        if ctx.get("screen_share") and pb["id"] == "kyc_remote_access":
            score += 0.45
            matched.append("screen sharing active")
        # 3) Text / keyword evidence.
        try:
            hits = sorted(set(m.group(0).lower() for m in re.finditer(pb["keywords"], blob, re.I)))
        except re.error:
            hits = []
        if hits:
            score += min(0.85, 0.28 * len(hits))
            matched.append("keywords: " + ", ".join(hits[:5]))
        # 4) Typology hint from risk reasons (e.g. impersonation text).
        if pb["id"] == "biller_spoof":
            if re.search(r"bill|utility|electricity|bijli|बिजली", blob, re.I):
                score += 0.25
                matched.append("biller wording")
            if s.get("authority_claim") or s.get("credential_or_app_request"):
                score += 0.15

        score = round(min(1.0, score), 2)
        if best is None or score > best["match_score"]:
            red_flags = list(pb["red_flags"])
            if hits:
                red_flags = red_flags[:2] + [f"Matched wording: {', '.join(hits[:4])}"] + red_flags[2:]
            best = {
                "id": pb["id"],
                "name": pb["name"],
                "severity": pb["severity"],
                "match_score": score,
                "red_flags": red_flags,
                "advice": pb["advice"],
                "description": pb["description"],
                "signals": [x for x in pb["signals"] if s.get(x) is True],
            }

    if best is None or best["match_score"] < 0.28:
        return {
            "id": "unknown",
            "name": "No strong playbook match",
            "severity": "low",
            "match_score": best["match_score"] if best else 0.0,
            "red_flags": [],
            "advice": "Continue normal verification. If the user is unsure, hold the payment and ask them to speak to a trusted contact.",
            "description": "The evidence does not yet match a known scam script.",
            "signals": [],
        }
    return best
