# Execution roadmap

## Milestone M1 — hackathon submission (16 December 2026, 23:59)

| Phase | Scope | Status | Evidence |
|---|---|---|---|
| 01 foundation | repo, config, LLM client, explainable risk model | **done** | .paul/phases/01-foundation |
| 02 agent core | signals, agent, guardrail, decision, audit | **done** | .paul/phases/02-agent-core, 92 tests |
| 03 api + ui | 8 endpoints, static UI, integration | **done** | docs/API_CONTRACT.md, browser runs |
| 04 eval + qa | 300 scenarios, 50 red-team, pytest | **done** | docs/EVAL_REPORT.md |
| 05 ship | README, checklist, secrets, public repo | **done except video/form** | docs/SHIP_CHECKLIST.md |
| 06 case study | case study + pitch script | **draft done** | docs/CASE_STUDY.md, docs/PITCH_SCRIPT.md |
| 07 hardening | offline mode, runbook, rehearsals | **offline + runbook done; rehearsal is the user's** | docs/DEMO_RUNBOOK.md |
| 08 voice agent | Pipecat + Whisper + Piper, strict API, redesign | **done** | voice/, docs/VOICE_API.md, docs/PERFORMANCE.md |
| 09 project docs | overview, architecture, decisions, tests, issues | **done** | docs/PROJECT_OVERVIEW.md, docs/ARCHITECTURE.md, docs/TECHNICAL_DECISIONS.md, docs/TEST_REPORT.md, docs/KNOWN_ISSUES.md |
| 10 delivery | final acceptance, commit, push, report | **done** | docs/DELIVERY_REPORT.md; fresh clone verified |

## Today's remaining sequence

1. Final test + security + eval run; fresh-clone verification.
2. Commit and push (public repo, clean tree).
3. User: record video, Paytm screenshot, submit the form; keep the confirmation.
4. After submission: rotate any key that appeared on screen (see docs/SHIP_CHECKLIST.md §3).

## Milestone M2 — post-hackathon (pilot readiness)

| Horizon | Work | Exit criterion |
|---|---|---|
| 0-2 weeks | held-out eval + fairlearn, CI, WebRTC transport, licence decision | reproducible non-saturated evaluation; CI green; voice call with barge-in |
| 2-6 weeks | hosted Indic STT/TTS, known-beneficiary check, merchant-category feed | <2 s per turn; the two holds become blocks; false-block rate measured on real biller data |
| 6-12 weeks | shadow-mode pilot with a PSP bank, DPIA, India-resident providers | pilot kill metric (≥40 % fraud-loss reduction, <1.5 % abandonment) |
