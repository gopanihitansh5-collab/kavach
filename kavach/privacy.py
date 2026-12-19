"""Data-minimisation helpers for exports and case evidence.

Audio is never stored.  The case file keeps the fields needed for an investigation;
exports can be redacted so a VPA, phone number or account-like identifier does not
leave the trust boundary.  Redaction is format-preserving for operator usability
(e.g. \"rbi...@okaxis\" -> \"rbi***@okaxis\").
"""
from __future__ import annotations

import re
from typing import Any

_VPA = re.compile(r"\b([A-Za-z0-9._-]{2,})@([A-Za-z0-9.-]+)\b")
_PHONE = re.compile(r"(?<!\d)(?:\+91[\s-]?)?([6-9]\d{9})(?!\d)")
_CARD = re.compile(r"\b(\d{4})[ -]?(\d{4})[ -]?(\d{4})[ -]?(\d{4})\b")
_PAN = re.compile(r"\b([A-Z]{5})(\d{4})([A-Z])\b")


def mask_vpa(value: str) -> str:
    def repl(m: re.Match[str]) -> str:
        local, domain = m.group(1), m.group(2)
        keep = local[:3] if len(local) > 5 else local[:1]
        return keep + "***@" + domain

    return _VPA.sub(repl, value)


def mask_phone(value: str) -> str:
    return _PHONE.sub(lambda m: "+91-XXXXXX" + m.group(1)[-4:], value)


def redact_text(value: str) -> str:
    if not isinstance(value, str):
        return value
    out = mask_vpa(value)
    out = mask_phone(out)
    out = _CARD.sub(r"XXXX-XXXX-XXXX-\4", out)
    out = _PAN.sub(r"XXXXX\2X", out)
    return out


def redact_obj(value: Any) -> Any:
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, list):
        return [redact_obj(v) for v in value]
    if isinstance(value, dict):
        return {k: redact_obj(v) for k, v in value.items()}
    return value
