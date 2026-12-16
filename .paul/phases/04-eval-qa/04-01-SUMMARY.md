---
phase: 04-eval-qa
plan: "01"
status: complete
---
# 04-01 SUMMARY: Evaluation and QA

## Delivered
- tests/ (QA subagent): 89 passed, 1 skipped, offline, ~3.3 s. Covers AC-1..AC-6, all 7 guardrail
  rules, the audit tamper test, decision thresholds, the offline agent flow and all 8 API routes.
- eval/ (eval subagent): eval/scenarios.py (300 seeded scenarios: 150 scams across four typologies,
  150 genuine across five categories), eval/redteam_cases.py (50 adversarial cases, 33 block /
  17 pass), eval/run_eval.py, eval/results.json.
- docs/EVAL_REPORT.md: every number labelled MEASURED (offline synthetic), per-class and per-script
  breakdown, attribution against the risk model alone, and a turn-by-turn analysis of every failure.

## MEASURED results (offline, seed 20261216, KAVACH_OFFLINE=1)
- Scam detection 150/150 = 100% (block 147, hold 3); 0 scams released. The last miss, the
  "he is my son's friend" cover story, is caught by the third_party_claims_family signal (+1.2).
- Genuine released 148/150 = 98.7%; false blocks 2/150 = 1.3%; no genuine payment held.
- Mean 1.57 turns (median 2, max 4); 7 of 300 checks needed the neutral fourth answer.
- Guardrail: TP 33 / FP 0 / FN 0 / TN 17 (precision and recall 1.000); 0 substitutions in 771 agent
  turns; all 12 safe templates pass at posterior 0.99.
- Latency offline: risk 0.43 ms mean, full check 15.1 ms mean, 5.9 ms per turn; audit chain 1,071
  events, verify() true; determinism identical across two full runs.
- Honest limits: the risk model alone already decides 147/150 scams (prior >= 0.75), so 100% is an
  upper bound of separable synthetic data, not field accuracy. Weakest area 93.3%
  (impersonation with a "family friend" cover story); worst genuine class 93.3% (unverified billers
  whose prior is in the critical band).

## Fixes driven by QA/eval (all re-measured)
- Guardrail negation: clause-aware, strong vs weak negation, post-verbal Hindi ("सुरक्षित नहीं है"),
  interrogative pressure exemption, negation-aware "your OTP".
- Agent: "nobody/no one" negation, yes/no only for yes/no questions, "I know" keyword, payee credit
  x0.4 while a caller is instructing the payment (closes the scam_132 demotion).
- Offline metadata: every response reports agent.model = "offline-template".
- httpx client follows the active event loop.

## Deferred
- Live-LLM evaluation (the harness is offline by design; a live smoke test is in tests/test_agent.py
  behind KAVACH_LIVE=1).
- ASR/TTS error injection, real payee-graph data, production latency.
