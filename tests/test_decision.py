"""AC-4 — the decision policy.

Contract: docs/API_CONTRACT.md (decision object) and
.paul/phases/02-agent-core/02-01-PLAN.md AC-4.

decide(posterior, prior, lang, signals, reasons) ->
    {action, posterior, headline, explanation, trusted_contact_alerted, hold_minutes}
Thresholds from kavach.config: release < 0.30 (< release_below), hold < 0.75,
block_and_alert >= 0.75 (block_above).
"""
from __future__ import annotations

import pytest

from kavach.config import settings
from kavach.decision import decide, infer_typology

DIGITAL_ARREST_SIGNALS = {
    "on_call_instructed": True,
    "authority_claim": True,
    "urgency_pressure": True,
    "secrecy_requested": None,
    "knows_payee_personally": None,
    "reward_or_refund_promise": None,
    "credential_or_app_request": None,
    "payment_purpose": "police verification",
}

REASONS = [
    {"feature": "payee_age_days", "label": "Payee account is only 2 days old", "contribution": 1.84},
    {"feature": "live_call", "label": "You are paying during a 40-minute phone call", "contribution": 1.1},
]


def decide_at(posterior: float, prior: float | None = None, lang: str = "en", signals=None) -> dict:
    return decide(
        posterior=posterior,
        prior=posterior if prior is None else prior,
        lang=lang,
        signals=dict(signals or {}),
        reasons=list(REASONS),
    )


def test_low_posterior_releases():
    """AC-4: posterior < 0.30 -> release, nothing held, nobody alerted."""
    decision = decide_at(0.10)
    assert decision["action"] == "release"
    assert decision["hold_minutes"] is None
    assert decision["trusted_contact_alerted"] is False


def test_mid_posterior_holds_for_sixty_minutes():
    """AC-4: 0.30 <= posterior < 0.75 -> hold for hold_minutes (60)."""
    decision = decide_at(0.50)
    assert decision["action"] == "hold"
    assert decision["hold_minutes"] == 60
    assert decision["hold_minutes"] == settings.hold_minutes


def test_high_posterior_blocks_and_alerts_the_trusted_contact():
    """AC-4: posterior >= 0.75 -> block_and_alert, trusted contact alerted, explanation present."""
    decision = decide_at(0.90, signals=DIGITAL_ARREST_SIGNALS)
    assert decision["action"] == "block_and_alert"
    assert decision["trusted_contact_alerted"] is True
    assert isinstance(decision["explanation"], list) and decision["explanation"]
    assert all(isinstance(item, str) and item.strip() for item in decision["explanation"])
    assert isinstance(decision["headline"], str) and decision["headline"].strip()


@pytest.mark.parametrize(
    "posterior,expected",
    [
        (0.0, "release"),
        (0.29, "release"),
        (0.30, "hold"),
        (0.74, "hold"),
        (0.75, "block_and_alert"),
        (0.99, "block_and_alert"),
        (1.0, "block_and_alert"),
    ],
)
def test_threshold_boundaries(posterior, expected):
    """AC-4: the config boundaries are release < 0.30, hold < 0.75, block >= 0.75."""
    assert decide_at(posterior)["action"] == expected


def test_action_vocabulary_is_closed():
    """AC-4: the action is always one of the three contract values."""
    allowed = {"release", "hold", "block_and_alert"}
    for posterior in (0.0, 0.2, 0.3, 0.5, 0.74, 0.75, 0.9, 1.0):
        assert decide_at(posterior)["action"] in allowed


def test_posterior_is_echoed_not_recomputed():
    """AC-4: the decision reports the posterior it was given."""
    for posterior in (0.12, 0.5, 0.91):
        assert decide_at(posterior)["posterior"] == pytest.approx(posterior, abs=1e-6)


@pytest.mark.parametrize("lang,fragment", [("en", "digital arrest"), ("hi", "डिजिटल अरेस्ट")])
def test_digital_arrest_headline_names_the_scam(lang, fragment):
    """AC-4: the headline names the scam type - digital arrest in English and Hindi."""
    decision = decide_at(0.95, prior=0.93, lang=lang, signals=DIGITAL_ARREST_SIGNALS)
    assert fragment.lower() in decision["headline"].lower(), decision["headline"]


def test_third_party_family_claim_means_impersonation():
    """The "he is my son's friend" cover story is an impersonation pattern."""
    assert infer_typology({"third_party_claims_family": True}, []) == "impersonation"
    # The more specific evidence keeps its priority over the cover story.
    assert infer_typology({"third_party_claims_family": True, "authority_claim": True}, []) == "digital_arrest"


def test_explanation_uses_the_supplied_risk_reasons():
    """AC-4: explanation bullets come from the strongest risk reasons and signals."""
    decision = decide_at(0.90, signals=DIGITAL_ARREST_SIGNALS)
    joined = " | ".join(decision["explanation"])
    assert "2 days old" in joined, decision["explanation"]
    assert any(
        token in joined.lower() for token in ("police", "cbi", "rbi", "authority", "caller")
    ), decision["explanation"]

