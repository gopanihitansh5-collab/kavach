# ROADMAP: Kavach

## Milestone M1: Submission-ready (due 16 Dec 2026, 23:59)

| Phase | Name | Scope | Owner | Status |
|---|---|---|---|---|
| 01 | foundation | Repo, config, multi-provider LLM client, explainable risk model on synthetic data | Claude | UNIFY done |
| 02 | agent-core | Voice-check agent (signal extraction + log-odds), guardrail, decision policy, hash-chained audit | Lead + QA subagent | UNIFY done |
| 03 | api-ui | FastAPI endpoints per docs/API_CONTRACT.md, static serving, integration with web/ | Lead + frontend subagent | UNIFY done |
| 04 | eval-qa | 300 synthetic scenarios (detection, false alarms, latency), 50 red-team guardrail cases, pytest suite, docs/EVAL_REPORT.md | QA + eval subagents | UNIFY done |
| 05 | ship | README, .env.example, secret scan, public GitHub repo, demo video script -> user records -> Drive link, form submitted | Lead + user | repo public + code shipped; video and form are the user's |

**M1 exit criteria:** demo runs end to end from a fresh clone with only NVIDIA_API_KEY, and also
with no keys (offline mode). The video shows a genuine payment, a scam caught by voice, and the
red-team block. The repo is public and contains no secrets. The form is submitted.

## Milestone M2: Event-ready (due 19 Dec 2026)

| Phase | Name | Scope |
|---|---|---|
| 06 | case-study | Final CASE_STUDY.md and PITCH_SCRIPT.md (strategy subagent), deck if needed |
| 07 | hardening | Venue-proof demo: offline mode, local backup video, hotspot plan, rehearsal x3, Q&A drill |

## Deferred (not before the event)
- Marathi/Tamil (riva-translate output was unreliable), PII redaction with gliner2-pii, the
  safety-guard model as a second layer, and real ASR/TTS (Bhashini/Sarvam/Riva).
