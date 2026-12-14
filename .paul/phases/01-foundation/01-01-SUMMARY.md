---
phase: 01-foundation
plan: "01"
status: complete
---
# 01-01 SUMMARY: Foundation (UNIFY)

Note: this phase was carried out before PAUL was adopted. This summary reconciles it after the fact.

## Delivered
- `kavach/config.py`: settings from env/.env (providers, thresholds, audit DB path).
- `kavach/llm.py`: chain Agentic (optional) → NIM models → fallback provider → `None`, so callers use deterministic templates. Includes a per-target cooldown, stats, removal of `<think>` blocks, and lenient JSON parsing.
- `kavach/risk.py`: synthetic data generator (4 scam types, 1% label noise), logistic regression over 11 features, and explanations as log-odds against a **typical genuine payment** baseline. Includes a demo payee directory.

## Verified (actual numbers)
- Holdout (6k synthetic, different seed): **AUC 0.937**, flag rate 5.5% at the 0.35 threshold, **recall 0.79, false-positive rate 0.5%**. Startup training takes 2.5s.
- Demo payees: kirana ₹480 → 0.0015 (low). "Safe custody" ₹48k on a 40-minute call → 1.0 (critical). KYC desk with screen share → 1.0. Unknown payee ₹15k on a 25-minute call → 0.46 (high, triggers the voice check). Landlord ₹12k → 0.03 (low).

## Plan vs actual / decisions
- D1: Logistic regression rather than gradient boosting, because each decision has to be explainable to users and auditors (judging criterion plus RBI fit).
- D2: The first version scored AUC 1.0 because the synthetic data was too clean, and the call features were collinear, which flipped an explanation. Fixed by making the classes overlap realistically, merging the call features into `live_call`, and explaining against a baseline.
- D3: Scores saturate near 1.0 for known mule payees. This is acceptable because the voice check still runs and the posterior is capped by the decision policy.

## Deferred issues
- ISSUE-1: The "mule pattern" label shows up for 1–6 payers on low-risk payments. Fix the label threshold in phase 02 (make it conditional on payers ≥ 10).
- ISSUE-2: sklearn emits a FutureWarning on 1.10. It's harmless now (C removed), so re-check on upgrade.
