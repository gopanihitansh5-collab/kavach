# PROJECT: Kavach

## What
AI that checks risky UPI payments **before** the money leaves. Every payment gets a risk score. Low-risk payments (95%+) go through with no extra step. Risky ones get a short spoken check in the user's language. From the answers, Kavach releases the payment, holds it for 60 minutes with the option to cancel, or blocks it and alerts the user's trusted contact. A guardrail checks every agent reply, and every decision is written to a hash-chained audit log.

## Why
- Hackathon: Paytm Build for India AI Hackathon, Mumbai. Theme: Cross-Cutting Plays → **Trust as a product feature**.
- Scams like "digital arrest" trick victims into approving the payment themselves, so PIN and OTP checks don't help. RBI's April 2026 discussion paper proposes a blanket 1-hour hold on transfers above ₹10k. Kavach is the AI-driven, risk-based alternative.
- Builder: Hitansh Gopani, working solo.

## Hard deadlines
| Date | What |
|---|---|
| **16 Dec 2026** (registration closes) | Submission form: pitch PDF ✅, **demo link (Google Drive video)**, **public GitHub repo**, Paytm task screenshot (user) |
| 20 Dec 2026 | Offline event at Paytm, Andheri E. If shortlisted: detailed case study and **functional prototype** (mock screens are not accepted) |

## Judging rules the build must satisfy
1. **AI is core:** without the AI, the product stops working. Here the AI does the risk model, interprets the conversation, runs the voice agent and powers the guardrail.
2. Size of the prize, right to win, regulatory realism (RBI/NPCI/DPDP), and a 30–60 day pilot with a kill metric. These are covered in the case study.

## API inventory (tested 14 Dec 2026, not assumed)
| API | Status | Evidence | Use in Kavach |
|---|---|---|---|
| NVIDIA NIM `nvidia/nemotron-3.5-lightning-30b-a3b` (thinking off) | ✅ verified | Hindi generation 1.6s; JSON signal extraction 0.98s, all fields correct | **Primary**: interpret answers, write agent replies |
| NIM `thinkingmachines/inkling-2-mini` | ✅ verified | Hindi output in about 1.9s (returns reasoning trace) | Fallback #2 |
| NIM `minimaxai/minimax-m3.1-flash` | ⚠️ slow | 11s | Not used in the live path |
| NIM `z-ai/glm-5.3-flash` | ❌ timeout (60s) | | Not used |
| NIM `google/gemma-3-*` | ❌ 404 for this account | | Not used |
| NIM `nvidia/nemotron-3.5-bolt-e4b` | ❌ 400 (marked DEGRADED) | | Not used |
| NIM `nvidia/llama-3.1-nemotron-safety-guard-8b-v3` | ⚠️ works, 3.2s | Verdict correct ("unsafe"), category wrong | Optional second guardrail layer, off the live path |
| NIM `fastino/gliner2-pii` | ⚠️ 422 | Needs a request format specific to that model | Deferred: redacting personal data from the audit log |
| NIM `nvidia/riva-translate-4b-instruct-v2` | ⚠️ 0.5s, but asked for Marathi and returned Hindi | | Deferred: more languages |
| TokenRouter `deepseek/deepseek-v4.1-flash-1017-free` | ⚠️ 7.1s, empty with 200 max tokens (reasoning) | Model list OK | Last-resort fallback (max_tokens ≥ 800) |
| Agentic orchestration service (`Project50/Agentic`, `POST /v1/orchestrate`) | Available locally, not started | Code reviewed | Optional `AGENTIC_URL` mode: picks a verified model per call, with fallback |
| Browser Web Speech API (STT `hi-IN`/`en-IN`, `speechSynthesis`) | Chrome-dependent | | Demo voice I/O. Production would use Bhashini/Sarvam/Riva ASR+TTS |
| Exa search API | Key available | | Not in the product. Research only |

**Secrets:** keys are kept only in `Kavach/.env`, which git ignores. They are never committed, logged or sent to the frontend. Plain-text keys in `Agentic/Master.txt` and `Nvidia.txt` should be **rotated after the event**.

## Execution model
**Runtime (one process):** FastAPI + uvicorn serves the API and the static `web/` UI.
- `assess`: risk model only (no LLM), about 3 ms, so the 95%+ low-risk payments never wait on an LLM.
- Voice check turn: 1 LLM call to extract signals as JSON (about 1s) → deterministic Bayesian log-odds update → 1 LLM call to write the next reply (about 1.5s), with a template as fallback → deterministic guardrail (under 5 ms). Target: **under 3s per turn**, at most 4 turns.
- Every LLM call goes through the chain: Agentic (optional) → NIM primary → NIM secondary → TokenRouter → **deterministic offline fallback**. The demo cannot fail just because a provider is down.
- **Decisions are never made by an LLM.** LLMs turn speech into structured signals and write replies. The posterior and the action come from explainable math, and the guardrail is code.

**Build team:**
| Who | Does what | Harness prompt |
|---|---|---|
| Claude (main session) | Backend: risk, agent, guardrail, decision, audit, API; integration; PAUL loop | 02 Architecture, 11 Software Eng, 14 AI/ML, 15 Security |
| Subagent: frontend | `web/` phone app and explainability console (running) | 08, 09, 10 |
| Subagent: strategy | `docs/CASE_STUDY.md`, `docs/PITCH_SCRIPT.md` (running) | 04, 05, 18 |
| Subagent: QA/eval (phase 04) | 300-scenario eval, red-team suite, pytest | 16, 25 |
| Hitansh (user) | Paytm app task, approve the public GitHub push, record the demo video, upload to Drive, rehearse | n/a |

## Constraints
- No Paytm logos or trademarks in the UI. The UI is a neutral "Kavach demo" style.
- Synthetic data only, and labelled as synthetic everywhere. No real user data.
- Python 3.15 locally. Plain static frontend with no build step, so it works offline.
- Numbers in pitch materials must match `New/make_pitch.py` (8.5 cr MTU, ₹805 cr fraud, pilot of 50k + 50k, kill metric at least 40%).
