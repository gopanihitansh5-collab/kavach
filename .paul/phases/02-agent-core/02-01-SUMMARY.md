---
phase: 02-agent-core
plan: "01"
status: complete
---
# 02-01 SUMMARY: Agent core (APPLY + UNIFY)

Goal: the reasoning core of the voice check - signal extraction, the log-odds posterior,
the guardrail, the decision policy and the audit chain. Built and verified 15 Dec 2026.

## Delivered
- kavach/signals.py  - the seven signals, their fixed log-odds weights and bilingual labels.
- kavach/guardrail.py - rules G1-G7 (Hindi + English), clause-aware negation, safe templates,
  and a self_check() at import that fails loudly if a safe template ever trips a rule.
- kavach/audit.py    - SQLite append/read/verify, sha256 chain over canonical JSON, reset().
- kavach/agent.py    - check state machine, keyword + LLM extraction merged so the LLM cannot
  drop a keyword-certain signal, capped log-odds update, question plan, LLM-phrased questions
  with template fallback, guardrail on every sentence, red-team injection.
- kavach/decision.py - release (<0.30) / hold 60 min (<0.75) / block_and_alert (>=0.75),
  scam typology, bilingual headline and explanation drawn from reasons + signals.
- tests/ (with the QA subagent) - 89 passed, 1 skipped, offline, ~3.3 s.
- ISSUE-1 fixed: the mule-pattern reason is only shown for payees with >= 10 distinct payers.

## Plan vs actual
- AC-1 met. Hinglish "haan police wale call par hain, jaldi karo" yields on_call_instructed,
  authority_claim and urgency_pressure through the keyword path, with the LLM stubbed to None.
- AC-2 met, with one documented nuance: after a payment already in the critical band
  (prior >= 0.75) the posterior is floored at 0.75, so answers can raise risk freely but cannot
  argue a critical payment into a release. Total negative influence is capped at 3.0 log-odds.
- AC-3 met. QA found three real defects in the first guardrail draft (see Decisions) and the
  final version passes every positive, negative and benign case from AC-3.
- AC-4 met. 0.10 release, 0.50 hold/60 min, 0.90 block with trusted_contact_alerted true.
  Digital-arrest headlines: "Payment stopped: matches a 'digital arrest' scam" /
  "भुगतान रोका गया: यह 'डिजिटल अरेस्ट' ठगी जैसा है".
- AC-5 met. UPDATE on any row makes verify() false; reset() returns a valid empty chain.
- AC-6 met. Offline, every response reports agent.model = "offline-template". The final turn is
  also offline-template (role "decision-policy") after QA flagged the original "decision-policy"
  label as an AC-6 deviation.
- Live smoke test (NIM, 15 Dec): start 401-748 ms, answer turns 774-1377 ms, a complete
  digital-arrest check in 2.5-3.7 s, ending in block_and_alert, every reply guardrail-clean.

## Decisions
- D8 Signal weights are fixed constants in one table, not learned, so every update is explainable.
- D9 The LLM may write the questions and extract signals; it never writes the decision sentence
  (that is a table in decision.py), which keeps the dangerous sentence deterministic.
- D10 Questions are accepted from the LLM only if they are a real question (contain "?"), stay in
  the requested script, are <= 45 words and do not start with a yes/no answer. Otherwise the
  template is used. This followed live role-confusion ("the model answered as the user").
- D11 Guardrail fixes from QA: clause-aware negation (so "I can't say this is safe yet" passes),
  negation-aware "your OTP" (a refusal is not a request), and interrogative pressure exemption
  (a question about the scammer's pressure is not pressure).
- D12 httpx client is recreated when the event loop changes, so repeated asyncio.run() and
  uvicorn reloads cannot fail with "Event loop is closed".

## Deferred
- A demo preset that ends in "hold" is not shipped; the hold path is covered by tests only.
- Marathi/Tamil, PII redaction and real Indic ASR/TTS remain deferred (as in PROJECT.md).
