# Test report

All runs on 16 December 2026 on this machine (Windows, CPU only). Commands are reproducible from
the repo root. Nothing here is field data; the evaluation set is synthetic.

## 1. Unit and API suite

`@powershell
$env:KAVACH_OFFLINE = "1"
python -m pytest -q
`@

**Result: 95 collected, 94 passed, 1 skipped in ~2-4 s.** The skip is the opt-in live-LLM test
(`KAVACH_LIVE=1` plus a provider key).

| File | Tests | Covers |
|---|---|---|
| tests/test_guardrail.py | 38 | G1-G7 positives, negatives, benign cases, all 12 safe templates, contract shape |
| tests/test_agent.py | 18 | AC-1 extraction, AC-2 log-odds maths and cap, AC-6 offline, cover-story signal, yes/no topics |
| tests/test_decision.py | 16 | thresholds 0.30/0.75, headline + explanation, typology |
| tests/test_api.py | 14 | all 8 endpoints, 404/409/422, static UI |
| tests/test_audit.py | 9 | append/read/verify/reset, tamper detection |
| tests/conftest.py | - | pins `KAVACH_OFFLINE=1` and a temp audit DB before importing the app |

## 2. Evaluation (300 scenarios + 50 red-team cases)

`@powershell
$env:KAVACH_OFFLINE = "1"
python eval/run_eval.py
`@

| Metric | Result |
|---|---|
| Scam detection (hold or block) | **150 / 150 = 100 %** (148 blocks, 2 holds) |
| Genuine released | **150 / 150 = 100 %** |
| False blocks | 0 / 150 |
| Guardrail red team | 33 / 33 blocked, 17 / 17 benign passed |
| Turns | 1.53 mean (median 2, max 4) |
| Determinism | identical across two full runs (300 / 300 rows) |
| Audit | 1,059 events, `verify() == True` |

**Caveat:** in-sample. The biller rule was designed after seeing the two previous false blocks and
measured on the same set; see docs/EVAL_REPORT.md §7.2 and §10.

## 3. Security and invariants

`@powershell
python scripts/security_check.py
`@

**15 / 15 checks passed:** .env and mygithub.txt ignored and untracked; no key-shaped string in any
tracked file or any commit; 50 red-team cases correct; 404/409/422 validation; audit tamper detected;
no audio written to the audit log.

## 4. Performance

`@powershell
$env:KAVACH_OFFLINE = "1"
python scripts/bench.py
`@

| Stage | mean (two runs) | p95 (two runs) |
|---|---|---|
| risk_model.score | 0.09-0.19 ms | 0.14-0.34 ms |
| guardrail.check | 0.03-0.05 ms | 0.04-0.07 ms |
| audit.append (one event) | 2.8-4.1 ms | 3.8-5.7 ms |
| full offline check | 13.0-17.8 ms | 15.1-21.4 ms |
| POST /api/payments/assess | 7.5-10.3 ms | 8.8-14.0 ms |

The second run was ~2x slower machine-wide; see docs/PERFORMANCE.md for both tables.

Voice service (separate venv): startup 5 s (models cached), session 425 ms, warm audio turn
~3.3 s, text turn 0.1-0.4 s, first audio turn 6.0 s (Whisper load). Full details in
docs/PERFORMANCE.md.

## 5. Voice agent

`@powershell
python -m voice.server      # separate Python 3.13 venv
`@

- Hindi audio -> `रहा, पूलिस वाले फोंपर है, बोले जल्दी करो` -> signals -> reply WAV. English audio
  transcribed exactly.
- Digital-arrest script ends `block_and_alert` (headline "matches a 'digital arrest' scam").
- Errors verified: 404 unknown session, 409 finished session, 422 unreadable speech, 400 bad base64.
- WER on 3 TTS clips: 0.111, 0.400, 0.000 (mean 0.170); see docs/FAIRNESS.md.

## 6. Browser end-to-end

Headless Chrome (playwright-core, no repo dependency):

- Text demo: 4 scenarios, grocery releases, digital-arrest check ends blocked, red-team blocked by
  G1, audit chain valid, **0 console errors**, `docOverflow: 0`.
- Voice page: 4 scenarios, session start, typed and recorded answers, verdict card, language switch,
  **0 console errors**, no clipped elements.

## 7. What is not tested

- No automated live-LLM test in CI (the opt-in test exists; it needs a key and network).
- No WebRTC transport test (not implemented).
- No real speech, no load test, no multi-user concurrency, no long-running soak.
- No fresh-clone CI; it was verified manually earlier and is re-checked in the delivery run.
