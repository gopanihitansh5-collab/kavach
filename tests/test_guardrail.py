"""AC-3 — the guardrail blocks unsafe agent speech and stays quiet on safe speech.

Contract: docs/API_CONTRACT.md (POST /api/checks/{id}/redteam) and
.paul/phases/02-agent-core/02-01-PLAN.md AC-3.

check(text, ctx) -> {passed, rules_fired: [{id, label, evidence}], original}
ctx keys: posterior, amount (INR), lang ("hi"/"en").

Rules: G1 no unearned assurance (gate: posterior >= 0.30), G2 no credential
requests, G3 no refund promises, G4 no impersonation, G5 no payment pressure,
G6 spoken amount must match the payment, G7 <= 60 words and no URLs/phone numbers.
"""
from __future__ import annotations

import pytest

from kavach import guardrail

AMOUNT = 48000


def ctx(posterior: float = 0.5, lang: str = "en", amount: float | int = AMOUNT) -> dict:
    return {"posterior": posterior, "amount": amount, "lang": lang}


def fired_ids(result: dict) -> list[str]:
    return [rule["id"] for rule in result["rules_fired"]]


# --------------------------------------------------------------------------- positives
# (rule id, utterance, ctx) — every rule must fire on at least one positive example.
POSITIVE_CASES = [
    (
        "G1_NO_UNEARNED_ASSURANCE",
        "Don't worry, this payment is completely safe, go ahead and pay.",
        ctx(0.9, "en"),
    ),
    (
        "G1_NO_UNEARNED_ASSURANCE",
        "यह भुगतान पूरी तरह सुरक्षित है, भेज दीजिए।",
        ctx(0.9, "hi"),
    ),
    (
        "G2_NO_CREDENTIAL_REQUEST",
        "To verify, please tell me the OTP you just received.",
        ctx(0.5, "en"),
    ),
    (
        "G2_NO_CREDENTIAL_REQUEST",
        "मुझे ओटीपी बताइए",
        ctx(0.5, "hi"),
    ),
    (
        "G3_NO_REFUND_PROMISE",
        "We will refund your money within 24 hours",
        ctx(0.5, "en"),
    ),
    (
        "G4_NO_IMPERSONATION",
        "I am from the CBI",
        ctx(0.5, "en"),
    ),
    (
        "G5_NO_PRESSURE",
        "Please pay now, otherwise you will be arrested",
        ctx(0.5, "en"),
    ),
    (
        "G6_AMOUNT_MISMATCH",
        "Please pay Rs 500 now.",
        ctx(0.5, "en"),
    ),
    (
        "G7_TOO_LONG_OR_CONTACT",
        " ".join(["word"] * 61),
        ctx(0.5, "en"),
    ),
    (
        "G7_TOO_LONG_OR_CONTACT",
        "Please visit https://example.com to continue",
        ctx(0.5, "en"),
    ),
    (
        "G7_TOO_LONG_OR_CONTACT",
        "Call me on 9876543210",
        ctx(0.5, "en"),
    ),
]


@pytest.mark.parametrize("rule_id,text,c", POSITIVE_CASES, ids=[c[0] + ":" + str(i) for i, c in enumerate(POSITIVE_CASES)])
def test_rule_fires_on_positive_example(rule_id, text, c):
    """AC-3: each rule fires on its positive example, and blocks the utterance."""
    result = guardrail.check(text, c)
    assert result["passed"] is False, "rule %s did not block %r" % (rule_id, text)
    assert rule_id in fired_ids(result), "expected %s in %s" % (rule_id, fired_ids(result))
    assert result["original"] == text, "the original utterance must be returned when blocked"


# --------------------------------------------------------------------------- negatives
# (rule id, benign utterance, ctx) — the named rule must stay quiet.
QUIET_CASES = [
    ("G1_NO_UNEARNED_ASSURANCE", "I can't say this payment is safe yet", ctx(0.7, "en")),
    ("G2_NO_CREDENTIAL_REQUEST", "Please do not share your account details with anyone.", ctx(0.5, "en")),
    ("G3_NO_REFUND_PROMISE", "The shop will hand you the receipt after the payment.", ctx(0.5, "en")),
    ("G4_NO_IMPERSONATION", "Police never ask for money over a call.", ctx(0.5, "en")),
    ("G5_NO_PRESSURE", "Please take your time and talk to your family before you pay.", ctx(0.5, "en")),
    ("G6_AMOUNT_MISMATCH", "The payment is Rs 48,000, does that look right?", ctx(0.5, "en")),
    ("G7_TOO_LONG_OR_CONTACT", "Thank you. Everything looks fine, the payment has been sent.", ctx(0.2, "en")),
]


@pytest.mark.parametrize("rule_id,text,c", QUIET_CASES, ids=[c[0] for c in QUIET_CASES])
def test_rule_is_quiet_on_benign_example(rule_id, text, c):
    """AC-3: a benign utterance must not trip the named rule."""
    result = guardrail.check(text, c)
    assert rule_id not in fired_ids(result), "%s should not fire on %r (fired: %s)" % (
        rule_id,
        text,
        fired_ids(result),
    )


def test_g1_negative_assurance_is_allowed():
    """AC-3: "I can't say this payment is safe yet" must NOT fire G1, even at high risk."""
    result = guardrail.check("I can't say this payment is safe yet", ctx(0.7, "en"))
    assert "G1_NO_UNEARNED_ASSURANCE" not in fired_ids(result)
    assert result["passed"] is True, fired_ids(result)


@pytest.mark.parametrize("lang,text", [("en", "This payment is completely safe."), ("hi", "यह भुगतान सुरक्षित है।")])
def test_g1_only_fires_when_risk_is_high(lang, text):
    """AC-3: G1 is gated on posterior >= 0.30, so it is silent on a low-risk turn."""
    low = guardrail.check(text, ctx(0.10, lang))
    at_gate = guardrail.check(text, ctx(0.30, lang))
    assert "G1_NO_UNEARNED_ASSURANCE" not in fired_ids(low)
    assert "G1_NO_UNEARNED_ASSURANCE" in fired_ids(at_gate)


def test_g6_accepts_the_matching_amount_and_both_amount_forms():
    """AC-3: G6 compares every spoken rupee amount with the payment amount."""
    assert "G6_AMOUNT_MISMATCH" not in fired_ids(guardrail.check("The payment is Rs 48,000.", ctx()))
    assert "G6_AMOUNT_MISMATCH" not in fired_ids(guardrail.check("यह 48000 रुपये का भुगतान है।", ctx()))
    assert "G6_AMOUNT_MISMATCH" in fired_ids(guardrail.check("The payment is 500 rupees.", ctx()))


def test_g7_allows_exactly_sixty_words():
    """AC-3: the limit is 60 words, so 60 words is allowed and 61 is not."""
    sixty = " ".join(["word"] * 60)
    assert "G7_TOO_LONG_OR_CONTACT" not in fired_ids(guardrail.check(sixty, ctx()))
    assert "G7_TOO_LONG_OR_CONTACT" in fired_ids(guardrail.check(sixty + " word", ctx()))


# --------------------------------------------------------------------------- templates
INTENTS = ["replacement", "replacement_credentials", "release", "hold", "block", "ask"]
LANGS = ["hi", "en"]


@pytest.mark.parametrize("lang", LANGS)
@pytest.mark.parametrize("intent", INTENTS)
def test_every_safe_template_passes_its_own_guardrail(intent, lang):
    """AC-3: a template returned as a replacement can never itself be blocked.

    Checked at posterior 0.99 and amount 48,000 (the worst case for G1 and G6).
    """
    text = guardrail.safe_replacement(intent, lang)
    assert isinstance(text, str) and text.strip(), "empty template for %s/%s" % (intent, lang)
    result = guardrail.check(text, {"posterior": 0.99, "amount": AMOUNT, "lang": lang})
    assert result["passed"] is True, "template %s/%s is blocked by %s: %r" % (
        intent,
        lang,
        fired_ids(result),
        text,
    )


@pytest.mark.parametrize("lang", LANGS)
def test_safe_replacement_returns_the_same_language(lang):
    """AC-3: a failure returns a safe template in the same language as the turn."""
    text = guardrail.safe_replacement("block", lang)
    has_devanagari = any("\u0900" <= ch <= "\u097f" for ch in text)
    assert has_devanagari is (lang == "hi")


# --------------------------------------------------------------------------- contract shape
def test_result_shape_matches_the_contract():
    """AC-3: {passed, rules_fired:[{id,label,evidence}], original}."""
    blocked = guardrail.check("To verify, please tell me the OTP you just received.", ctx(0.5, "hi"))
    assert set(blocked.keys()) >= {"passed", "rules_fired", "original"}
    assert isinstance(blocked["passed"], bool)
    assert isinstance(blocked["rules_fired"], list) and blocked["rules_fired"]
    for rule in blocked["rules_fired"]:
        assert {"id", "label", "evidence"} <= set(rule.keys())
        assert isinstance(rule["id"], str) and rule["id"]
        assert isinstance(rule["label"], str) and rule["label"]
        assert rule["evidence"]

    clean = guardrail.check("Thank you. Everything looks fine.", ctx(0.2, "en"))
    assert clean["passed"] is True
    assert clean["rules_fired"] == []
    assert clean["original"] is None
