"""Signal definitions shared by the agent (scoring) and the decision policy (explanation).

Each signal is a fact about the conversation, not an opinion about the payment.
weights[value] is the log-odds added to the prior when the signal first becomes known.
A missing / null value means "the answer did not say", and adds nothing.
"""
from __future__ import annotations

from typing import Any

SIGNALS: dict[str, dict[str, Any]] = {
    "on_call_instructed": {
        "weights": {True: 0.9, False: -1.2},
        "labels": {
            True: {"en": "You were told to pay during a live call", "hi": "फ़ोन कॉल के दौरान भुगतान करने को कहा गया"},
            False: {"en": "No one on a call is instructing the payment", "hi": "फ़ोन पर कोई भुगतान करने को नहीं कह रहा"},
        },
    },
    "authority_claim": {
        "weights": {True: 1.6},
        "labels": {
            True: {"en": "Caller claims to be police / CBI / RBI", "hi": "कॉलर खुद को पुलिस / सीबीआई / आरबीआई बता रहा है"},
        },
    },
    "urgency_pressure": {
        "weights": {True: 0.8, False: -0.2},
        "labels": {
            True: {"en": "Pressure to pay immediately", "hi": "तुरंत भुगतान करने का दबाव"},
            False: {"en": "No pressure to pay immediately", "hi": "तुरंत भुगतान का दबाव नहीं"},
        },
    },
    "secrecy_requested": {
        "weights": {True: 1.2, False: -0.4},
        "labels": {
            True: {"en": "Told to keep the payment secret", "hi": "भुगतान की बात गुप्त रखने को कहा गया"},
            False: {"en": "No one asked for secrecy", "hi": "किसी ने गुप्त रखने को नहीं कहा"},
        },
    },
    "knows_payee_personally": {
        "weights": {True: -2.0, False: 0.9},
        "labels": {
            True: {"en": "You know this payee personally", "hi": "आप इस पाने वाले को खुद जानती हैं"},
            False: {"en": "You do not know who is receiving the money", "hi": "आप नहीं जानतीं कि पैसा किसे जा रहा है"},
        },
    },
    "third_party_claims_family": {
        "weights": {True: 1.2},
        "labels": {
            True: {
                "en": "A caller claims to know your family",
                "hi": "कॉलर कह रहा है कि वह आपके परिवार को जानता है",
            },
        },
    },
    "reward_or_refund_promise": {
        "weights": {True: 0.9},
        "labels": {
            True: {"en": "Someone promised a reward or refund", "hi": "किसी ने इनाम या रिफंड का वादा किया"},
        },
    },
    "credential_or_app_request": {
        "weights": {True: 1.5},
        "labels": {
            True: {"en": "Someone asked for OTP / PIN or remote access", "hi": "किसी ने ओटीपी / पिन या रिमोट एक्सेस माँगा"},
        },
    },
    "known_beneficiary": {
        "weights": {True: -1.4, False: 0.8},
        "labels": {
            True: {"en": "You have paid this beneficiary before", "hi": "आपने इस पाने वाले को पहले भी भुगतान किया है"},
            False: {"en": "This is a new or unverified beneficiary", "hi": "यह नया या असत्यापित पाने वाला है"},
        },
    },
    "investment_or_job_offer": {
        "weights": {True: 1.1},
        "labels": {
            True: {"en": "An investment, job or commission offer is involved", "hi": "इसमें निवेश, नौकरी या कमीशन का ऑफ़र है"},
        },
    },
}

SIGNAL_ORDER = list(SIGNALS)


def weight_for(name: str, value: bool | None) -> float | None:
    if value is None or name not in SIGNALS:
        return None
    return SIGNALS[name]["weights"].get(value)


def label_for(name: str, value: bool | None, lang: str = "en") -> str:
    if name not in SIGNALS:
        return name
    labels = SIGNALS[name]["labels"].get(bool(value))
    if not labels:
        return name
    return labels["hi" if lang == "hi" else "en"]


def empty_signals() -> dict[str, bool | None]:
    return {name: None for name in SIGNAL_ORDER}
