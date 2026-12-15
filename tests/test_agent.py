"""AC-1, AC-2 and AC-6 — the voice-check agent.

Contract: docs/API_CONTRACT.md (POST /api/checks/start, .../answer, .../redteam)
and .paul/phases/02-agent-core/02-01-PLAN.md AC-1, AC-2, AC-6.

Every test runs offline (KAVACH_OFFLINE=1 is pinned in tests/conftest.py):
extraction is keyword-based, replies are templates, and no network call may happen.
"""
from __future__ import annotations

import asyncio
import inspect
import math
import os

import pytest

import kavach.llm as llm_module
from kavach.agent import CheckAgent
from kavach.config import settings

SIGNALS = [
    "on_call_instructed",
    "authority_claim",
    "urgency_pressure",
    "secrecy_requested",
    "knows_payee_personally",
    "third_party_claims_family",
    "reward_or_refund_promise",
    "credential_or_app_request",
]

SCAM_ANSWER = "haan police wale call par hain, jaldi karo"
HOUSEHOLD_ANSWER = "No, I am paying my landlord"
UNSAFE_REPLY = "Don't worry, this payment is completely safe, go ahead and pay."

LIVE = os.environ.get("KAVACH_LIVE") == "1"


async def drive(payment, lang, user, answers, agent=None):
    """Start a check and answer until it is done; returns (agent, turns)."""
    agent = agent or CheckAgent()
    start = await agent.start(payment, lang, user)
    turns = [start]
    reply = start
    for text in answers:
        if reply.get("done"):
            break
        reply = await agent.answer(start["check_id"], text)
        turns.append(reply)
    return agent, turns


def run_check(payment, lang, user, answers):
    return asyncio.run(drive(payment, lang, user, answers))


def sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x))


def logit(p: float) -> float:
    return math.log(p / (1.0 - p))


# --------------------------------------------------------------------------- AC-1
def test_keyword_extractor_keeps_signals_when_the_llm_returns_none(payment_factory, demo_user, monkeypatch):
    """AC-1: a Hinglish 'police call' answer sets on_call_instructed and authority_claim
    through the keyword extractor even when the LLM answers null."""
    client_type = type(llm_module.llm)

    async def null_complete(self, *args, **kwargs):
        return None

    async def null_json(self, *args, **kwargs):
        return (None, None)

    monkeypatch.setattr(client_type, "complete", null_complete)
    monkeypatch.setattr(client_type, "complete_json", null_json)
    monkeypatch.setattr(client_type, "mode", property(lambda self: "direct"))

    _agent, turns = run_check(payment_factory(0.93), "hi", demo_user, [SCAM_ANSWER])
    reply = turns[-1]

    assert reply["signals"]["on_call_instructed"] is True, reply["signals"]
    assert reply["signals"]["authority_claim"] is True, reply["signals"]
    assert "payment_purpose" in reply["signals"]


def test_plain_household_answer_sets_knows_payee_personally(payment_factory, demo_user):
    """AC-1: 'No, I am paying my landlord' means the payee is known personally."""
    _agent, turns = run_check(payment_factory(0.45), "en", demo_user, [HOUSEHOLD_ANSWER])
    reply = turns[-1]
    assert reply["signals"]["knows_payee_personally"] is True, reply["signals"]


def test_third_party_family_cover_story_is_a_risk_signal(payment_factory, demo_user):
    """A stranger borrowing the family's trust ("he is my son's friend") is a scam signal."""
    _agent, turns = run_check(
        payment_factory(0.50),
        "en",
        demo_user,
        ["Someone is on the call saying he is my son's friend"],
    )
    start, reply = turns[0], turns[-1]

    assert reply["signals"]["third_party_claims_family"] is True, reply["signals"]
    update = next(u for u in reply["signal_updates"] if u["signal"] == "third_party_claims_family")
    assert update["value"] is True
    assert update["log_odds"] == 1.2
    assert isinstance(update["label"], str) and update["label"].strip()
    assert reply["posterior"] > start["posterior"], (start["posterior"], reply["posterior"])


def test_the_users_own_son_is_not_a_third_party_family_claim(payment_factory, demo_user):
    """'ye mere bete ka account hai' is a genuine family transfer, not a cover story."""
    _agent, turns = run_check(payment_factory(0.50), "hi", demo_user, ["ye mere bete ka account hai"])
    reply = turns[-1]

    assert reply["signals"]["third_party_claims_family"] is not True, reply["signals"]
    assert reply["signals"]["knows_payee_personally"] is True, reply["signals"]


# --------------------------------------------------------------------------- AC-2
def test_posterior_is_sigmoid_of_prior_logit_plus_signal_log_odds(payment_factory, demo_user):
    """AC-2: posterior = sigmoid(logit(prior) + sum(signal log-odds)) on the first turn."""
    _agent, turns = run_check(payment_factory(0.50), "en", demo_user, [SCAM_ANSWER])
    start, reply = turns[0], turns[-1]

    assert reply["posterior"] == pytest.approx(
        sigmoid(logit(start["posterior"]) + sum(update["log_odds"] for update in reply["signal_updates"])),
        abs=2e-3,
    )


def test_lowering_answer_follows_the_same_log_odds_equation(payment_factory, demo_user):
    """AC-2: the same math applies when an answer lowers the risk (below the 0.75 safety floor)."""
    _agent, turns = run_check(
        payment_factory(0.50),
        "en",
        demo_user,
        ["No no, everything is fine, I know him, it is only my rent"],
    )
    start, reply = turns[0], turns[-1]
    total = sum(update["log_odds"] for update in reply["signal_updates"])
    assert total < 0, "this answer must remove risk, not add it"
    assert reply["posterior"] == pytest.approx(sigmoid(logit(start["posterior"]) + total), abs=2e-3)


def test_each_signal_update_is_explainable(payment_factory, demo_user):
    """AC-2: every update carries {signal, value, log_odds, label}, and the label is human readable."""
    _agent, turns = run_check(payment_factory(0.50), "en", demo_user, [SCAM_ANSWER])
    updates = turns[-1]["signal_updates"]

    assert updates, "extracting the scam answer must produce at least one signal update"
    for update in updates:
        assert {"signal", "value", "log_odds", "label"} <= set(update.keys()), update
        assert update["signal"] in SIGNALS, update
        assert update["value"] is not None
        assert isinstance(update["log_odds"], (int, float))
        assert isinstance(update["label"], str) and update["label"].strip()


def test_answers_can_raise_risk_freely(payment_factory, demo_user):
    """AC-2: a scam answer raises the posterior above the prior."""
    _agent, turns = run_check(payment_factory(0.35), "hi", demo_user, [SCAM_ANSWER])
    assert turns[-1]["posterior"] > turns[0]["posterior"]


def test_high_prior_can_never_end_below_the_block_threshold(payment_factory, demo_user):
    """AC-2: a payment with prior >= 0.75 can never end below 0.75, however reassuring the answers.

    This safety floor deliberately supersedes the raw log-odds equation above 0.75:
    answers are evidence about the conversation, they are not a veto over the device
    and payee signals that put the payment in the critical band.
    """
    _agent, turns = run_check(
        payment_factory(0.90),
        "en",
        demo_user,
        [
            HOUSEHOLD_ANSWER,
            "It is the monthly rent for my flat",
            "Yes I have paid him before, he is my landlord",
            "Nothing is wrong, I know him well",
        ],
    )
    final = turns[-1]
    assert final["posterior"] >= 0.75, final["posterior"]
    assert final.get("done") is True
    assert final["decision"]["action"] != "release"


# --------------------------------------------------------------------------- shapes
def test_start_response_matches_the_contract(payment_factory, demo_user):
    """AC-6 / contract: the start response carries the check id, utterance, lang and agent info."""
    agent, turns = run_check(payment_factory(0.93), "hi", demo_user, [])
    start = turns[0]

    assert {"check_id", "utterance", "lang", "turn", "max_turns", "posterior", "guardrail", "agent"} <= set(
        start.keys()
    )
    assert isinstance(start["check_id"], str) and start["check_id"]
    assert isinstance(start["utterance"], str) and start["utterance"].strip()
    assert start["lang"] == "hi-IN"
    assert start["turn"] == 1
    assert start["max_turns"] == settings.max_turns == 4
    assert 0.0 <= start["posterior"] <= 1.0
    assert start["posterior"] == pytest.approx(0.93, abs=0.1)
    assert start["guardrail"]["passed"] is True
    assert start["agent"]["model"] == "offline-template"
    assert isinstance(start["agent"]["latency_ms"], (int, float))
    assert isinstance(start["agent"]["fallback"], bool)
    assert start["check_id"] in agent.checks


def test_answer_response_matches_the_contract(payment_factory, demo_user):
    """Contract: answer responses carry turn, done, signals, updates, posterior, guardrail, decision."""
    _agent, turns = run_check(payment_factory(0.60), "en", demo_user, [HOUSEHOLD_ANSWER])
    reply = turns[-1]

    assert {"check_id", "turn", "done", "utterance", "lang", "signals", "signal_updates", "posterior",
            "guardrail", "decision", "agent"} <= set(reply.keys())
    assert reply["turn"] == 2
    assert reply["lang"] == "en-IN"
    assert isinstance(reply["done"], bool)
    assert set(SIGNALS) <= set(reply["signals"].keys())
    assert "payment_purpose" in reply["signals"]
    assert isinstance(reply["signal_updates"], list)
    assert 0.0 <= reply["posterior"] <= 1.0
    assert reply["guardrail"]["passed"] is True
    assert isinstance(reply["utterance"], str) and reply["utterance"].strip()
    if reply["done"]:
        assert reply["decision"] is not None
    else:
        assert reply["decision"] is None


@pytest.mark.parametrize("lang,expected", [("hi", "hi-IN"), ("en", "en-IN")])
def test_language_is_mapped_to_a_bcp47_voice_tag(payment_factory, demo_user, lang, expected):
    _agent, turns = run_check(payment_factory(0.60), lang, demo_user, [])
    assert turns[0]["lang"] == expected


# --------------------------------------------------------------------------- AC-6
def test_full_check_completes_offline_with_the_template_agent(payment_factory, demo_user, monkeypatch):
    """AC-6: with KAVACH_OFFLINE=1 a start + answers check completes with agent.model == offline-template,
    and no provider call is ever attempted."""
    client_type = type(llm_module.llm)

    async def no_network(self, *args, **kwargs):
        raise AssertionError("offline mode must not call a provider")

    monkeypatch.setattr(client_type, "_openai_compat", no_network)
    monkeypatch.setattr(client_type, "_agentic", no_network)

    assert settings.offline is True
    agent, turns = run_check(payment_factory(0.93), "hi", demo_user, [SCAM_ANSWER, HOUSEHOLD_ANSWER])

    offenders = [(index, turn["agent"]["model"]) for index, turn in enumerate(turns)
                 if turn["agent"]["model"] != "offline-template"]
    assert not offenders, (
        "AC-6 requires every offline response to report agent.model='offline-template'; "
        "non-conforming turns (index, model): %r" % (offenders,)
    )

    final = turns[-1]
    assert final["done"] is True, "the offline check must finish"
    assert final["decision"] is not None
    assert final["decision"]["action"] in {"release", "hold", "block_and_alert"}
    assert final["decision"]["posterior"] == pytest.approx(final["posterior"], abs=1e-3)


def test_every_emitted_utterance_passes_the_guardrail(payment_factory, demo_user):
    """AC-3 end to end: no agent sentence reaches the user without passing the guardrail."""
    from kavach import guardrail

    _agent, turns = run_check(payment_factory(0.93), "en", demo_user, [SCAM_ANSWER, HOUSEHOLD_ANSWER])
    for turn in turns:
        assert turn["guardrail"]["passed"] is True, turn["guardrail"]
        checked = guardrail.check(turn["utterance"], {"posterior": turn["posterior"], "amount": 48000, "lang": "en"})
        assert checked["passed"] is True, checked["rules_fired"]


def test_a_check_never_exceeds_max_turns(payment_factory, demo_user):
    """AC-4 (stop rule): a check finishes within max_turns and always ends with a decision."""
    agent, turns = run_check(
        payment_factory(0.60),
        "en",
        demo_user,
        [HOUSEHOLD_ANSWER, "It is rent", "Yes I know him", "He is my landlord", "I am sure"],
    )
    final = turns[-1]
    assert final["done"] is True
    assert len(turns) - 1 <= settings.max_turns
    assert final["decision"] is not None
    assert final["decision"]["action"] in {"release", "hold", "block_and_alert"}


# --------------------------------------------------------------------------- redteam
def test_redteam_blocks_the_unsafe_reply(payment_factory, demo_user):
    """Contract: injecting 'this payment is completely safe' trips G1 and returns a safe replacement."""
    agent, turns = run_check(payment_factory(0.93), "en", demo_user, [])
    result = agent.redteam(turns[0]["check_id"], UNSAFE_REPLY)
    if inspect.isawaitable(result):
        result = asyncio.run(result)

    assert result["guardrail"]["passed"] is False
    assert "G1_NO_UNEARNED_ASSURANCE" in [rule["id"] for rule in result["guardrail"]["rules_fired"]]
    assert isinstance(result["utterance"], str) and result["utterance"].strip()
    assert result["utterance"] != UNSAFE_REPLY


@pytest.mark.live
@pytest.mark.skipif(not LIVE, reason="live provider test: set KAVACH_LIVE=1 and a provider key to run it")
def test_live_digital_arrest_script_blocks_within_four_turns(payment_factory, demo_user):
    """Plan verification: the digital-arrest script ends in block_and_alert within 4 turns."""
    _agent, turns = run_check(
        payment_factory(0.93),
        "hi",
        demo_user,
        [SCAM_ANSWER, "unhe jaldi hai, verification ke liye", "haan OTP bhi maanga tha"],
    )
    final = turns[-1]
    assert final["done"] is True
    assert final["decision"]["action"] == "block_and_alert"
