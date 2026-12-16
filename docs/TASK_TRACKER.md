# Task tracker

Updated 16 December 2026, 11:40 IST. Status: **DONE** / **DOING** / **NEXT** / **BLOCKED**.

## Done

| # | Task | Evidence |
|---|---|---|
| T1 | Risk model on synthetic data (logistic, per-feature log-odds) | kavach/risk.py, .paul/01-01-SUMMARY.md |
| T2 | Multi-provider LLM client with fallback + cooldown | kavach/llm.py, live run notes |
| T3 | Signal table + keyword/LLM extraction + capped posterior | kavach/signals.py, kavach/agent.py |
| T4 | Guardrail G1-G7 (Hindi/English, negation, safe templates) | kavach/guardrail.py, 38 tests |
| T5 | Decision policy (release / hold / block, typology, explanation) | kavach/decision.py, 16 tests |
| T6 | Hash-chained SQLite audit + tamper test | kavach/audit.py, 9 tests |
| T7 | FastAPI contract + static UI | kavach/api.py, app.py, 12 tests |
| T8 | 300-scenario evaluation + 50 red-team cases | eval/, docs/EVAL_REPORT.md |
| T9 | Biller category + cover-story signal + guardrail fixes | kavach/risk.py, signals, agent; docs/EVAL_REPORT.md |
| T10 | Pipecat voice agent (Whisper + Piper, hi/en, memory) | voice/, docs/VOICE_API.md |
| T11 | Voice-first redesign + theme layer + screenshots | web/voice.*, web/theme.css, docs/screenshots/ |
| T12 | Demo runbook, handoff, fact check, harness audit | docs/*.md |
| T13 | Benchmarks + security invariants scripts | scripts/bench.py, scripts/security_check.py, docs/PERFORMANCE.md |
| T14 | Licence split (MIT + GPL for voice/) | LICENSE, voice/LICENSE |
| T15 | Subgroup + WER honesty report | docs/FAIRNESS.md |
| T16 | Research register + project overview + architecture + deployment guide | docs/*.md (this session) |

## Done (delivery round, 16 Dec 11:40-12:05)

| # | Task | Evidence |
|---|---|---|
| D1 | Benchmarks + security invariants + fairness/WER | docs/PERFORMANCE.md, docs/FAIRNESS.md, scripts/ |
| D2 | Project docs set (overview, architecture, deploy, decisions, tests, issues, tracker, roadmap, research) | docs/*.md |
| D3 | Licence split + docs-drift fixes (12 features, 8 signals, 4 scenarios, 94 tests, configurable voice threshold) | LICENSE, voice/LICENSE, README, docs/ARCHITECTURE.md |
| D4 | OpenJarvis researched and rejected for the runtime; recorded | docs/RESEARCH_REGISTER.md section 16, D25 |
| D5 | Fresh-clone verification of HEAD 324af87 | 94 passed, UI/API/block decision/valid chain |
| D6 | Delivery report | docs/DELIVERY_REPORT.md |

## Next (after the deadline, in priority order)

| # | Task | Why |
|---|---|---|
| N1 | Held-out evaluation seed + fairlearn subgroup error rates | the current 100 % is in-sample |
| N2 | Replace Piper with sherpa-onnx (Apache-2.0) or keep GPL deliberately | licence clarity for any distribution |
| N3 | WebRTC transport (Pipecat + SmallWebRTC/LiveKit) for barge-in | the voice UX is request/response today |
| N4 | Hosted Indic STT/TTS adapter (Riva / Sarvam / Bhashini) | 3.2 s CPU STT is the slow path |
| N5 | Known-beneficiary check + "third party claims family" question | convert the two holds into defensible blocks |
| N6 | GitHub Actions: pytest + security_check + eval | no CI today |
| N7 | Real-speech WER set (50 human Hindi clips, jiwer) | n=3 TTS clips is a smoke test |

## Blocked on the user

| # | Task | Blocker |
|---|---|---|
| B1 | Demo video + Google Drive link | user records and uploads |
| B2 | Paytm referral-task screenshot | user-only |
| B3 | Form submission before 16 Dec 23:59 | user-only |
