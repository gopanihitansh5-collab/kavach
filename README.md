# Kavach

**AI that checks risky UPI payments before the money leaves.**

Kavach scores every UPI payment for scam risk *before* it is initiated. The large majority that look genuine pass with no extra step. The risky few get a short spoken check in Hindi or English, and an explainable model then **releases** the payment, **holds** it for 60 minutes with a cancel option, or **blocks** it and alerts a trusted contact. Every sentence the agent says passes a guardrail, and every decision is written to a hash-chained audit log.

> **Synthetic data only.** Every person, payee, VPA and payment in this repository is fabricated for a demo. No real user data, no real Paytm data, and no money moves. See [What is real, what is mock](#what-is-real-what-is-mock).

Hackathon prototype for the **Paytm Build for India AI Hackathon**, Mumbai, 20 December 2026 (submission due 16 December 2026). Theme: Cross-Cutting Plays, *Trust as a product feature*.

---

## Why this exists

- Scams like **"digital arrest"** persuade the victim to approve the payment themselves, so PIN, OTP and device-binding checks all pass. The security question is no longer *who is paying* but *why*.
- Reported UPI fraud reached **~₹805 crore across 10.64 lakh cases** up to November FY26, and about half of victims never report (figures and sources: [docs/CASE_STUDY.md](docs/CASE_STUDY.md) §2.3).
- RBI's April 2026 discussion paper proposes a **blanket 1-hour hold on transfers above ₹10,000**. That protects everyone by slowing everyone down, including the delivery rider paying a supplier. Kavach is the risk-based alternative: friction only where the evidence says the payment is being pushed.

## Quickstart (Windows)

Verified on this machine: `python --version` → **Python 3.15.2** (`C:\Python315\python.exe`), `git --version` → **2.56.1.windows.2**.

```powershell
cd D:\Workarea\Desktop\Project50\Kavach

# 1. Virtual environment (either command works)
python -m venv .venv
py -3.15 -m venv .venv

# 2. Activate it (PowerShell)
.\.venv\Scripts\Activate.ps1
# If script execution is blocked for this session:
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

# 3. Dependencies
pip install -r requirements.txt

# 4. Configuration: copy the template, then edit .env
Copy-Item .env.example .env

# 5. Run (FastAPI + uvicorn serve the API and the static web/ UI from one process)
python app.py
# equivalent:
#   uvicorn kavach.api:app --reload --port 8000
```

Then open **http://127.0.0.1:8000** in Chrome.

- **No backend, no keys?** Open **http://127.0.0.1:8000/index.html?mock=1** (or append `?mock=1` to the page URL). `web/mock.js` intercepts every `/api/*` fetch in the browser and serves contract-shaped responses, so the whole UI is clickable with the server switched off.
- **Keys are optional.** With no `NVIDIA_API_KEY` the LLM chain is empty and the system runs in offline mode (`GET /api/health` → `llm.mode: "offline"`). Scoring, the check flow and templates still work.
- **Chrome is required for voice.** Speech-to-text uses the browser Web Speech API (`hi-IN` / `en-IN`); text input and quick-reply chips work in every browser.
- `python app.py` is written to serve the API **and** the contents of `web/` on the same origin, so the UI needs no build step and no second server.

> **Port note:** Kavach owns `:8000`. `.env.example` shows `AGENTIC_URL=http://localhost:8010` only as a shape example; point it at the Agentic service's own port, never at Kavach itself, or every LLM call is sent back into the app.

## The demo, screen by screen

1. **Phone (left)** opens on Kamla Devi, 67, Nashik, with four preset scenarios and a manual "pay someone else" form: a genuine grocery payment, a "digital arrest" scam, a transfer to the son's new account (checked, then released), and a "KYC refund" with screen sharing on. The in-browser mock serves the same four.
2. **Confirm** shows payee, amount, note and the simulated phone context (on a call, screen sharing), then the PIN button.
3. **Assess** — `POST /api/payments/assess` scores the payment in milliseconds. Low risk goes straight to **success**, with the risk percentage shown on the receipt.
4. **Voice check** — for anything above the threshold the payment is paused and Kavach speaks first (`POST /api/checks/start`), then listens. Each answer is posted to `/answer`; at most 4 turns. The transcript, turn counter and posterior are live.
5. **Decision** — release / hold (60 minutes, with a countdown and a cancel action) / block and alert the trusted contact, with a plain-language headline and 2–4 "why" bullets.
6. **Console (right)** — what the bank or a judge sees: live risk gauge and band, **per-feature log-odds reasons**, a risk-over-conversation sparkline, the guardrail verdict for the last agent sentence, the **red-team box** that forces an unsafe reply so the guardrail blocks it live, the hash-chained audit trail with `chain_valid`, and session metrics. The page polls `/api/audit` and `/api/metrics` every 2 s and `/api/health` every 10 s.

## Screens

| Text demo + audit console (port 8000) | Voice agent (port 8010, Pipecat) |
|---|---|
| ![Home](docs/screenshots/text-demo-home.png) | ![Voice greeting](docs/screenshots/voice-agent-greeting.png) |
| ![Decision](docs/screenshots/text-demo-decision.png) | ![Voice verdict](docs/screenshots/voice-agent-verdict.png) |

The left column is the original demo: phone on the left, explainability and audit on the right. The
right column is the voice-first page: local Whisper + Piper speech, ledger transcript, signal
ledger and a verdict stamp — see [docs/VOICE_API.md](docs/VOICE_API.md).

## Architecture

One process, five stages. Two hard rules: **the LLMs never make the decision**, and **nothing fails closed** — if every provider is down the flow still completes.

```
payment intent
      │
      ▼
[1] Risk model ......... kavach/risk.py — logistic regression, 12 features, ~ms
      │  reasons = per-feature log-odds vs a typical genuine payment
      │
      ├── low  ──────────────────────────────────► release (no friction)
      ▼
[2] Voice check ........ LLM agent, Hindi/English, ≤ 4 turns, target < 3 s per turn
      │  each answer → structured signals (authority claim, on-call instruction,
      │  urgency, secrecy, knows payee, purpose) + deterministic log-odds update
      ▼
[3] Decision ........... release (< 0.30) · hold 60 min (< 0.75) · block_and_alert (≥ 0.75)
      │
      ▼
[4] Guardrail .......... every agent utterance checked before it is spoken
      │  G1 no unearned assurance · G2 never ask PIN/OTP/CVV · G3 no refund promise
      │  G4 no authority impersonation · G5 no pay-now pressure · G6 ₹ must match
      │  G7 length/URL/phone limits → safe template substituted in the same language
      ▼
[5] Hash-chained audit .. SQLite, hash = sha256(prev_hash + canonical JSON), verify()
```

**Why logistic regression:** every score decomposes into one signed number per feature, so the same model explains itself to the user, to the bank and to an auditor. A gradient-boosted model would score better on paper and explain worse. Training happens at import on a synthetic generator (12,000 rows, four scam families, ~6% scams, 1% label noise).

**LLM chain (all optional):** Agentic orchestration service → NVIDIA NIM (`nvidia/nemotron-3.5-lightning-30b-a3b` with thinking off, then `thinkingmachines/inkling-2-mini`) → any OpenAI-compatible fallback (`FALLBACK_*`, e.g. TokenRouter/DeepSeek) → **deterministic templates**. A failing target is put on a cooldown (`KAVACH_LLM_COOLDOWN_S`, default 60 s) so the next call skips it.

Measured on synthetic data only, per [.paul/phases/01-foundation/01-01-SUMMARY.md](.paul/phases/01-foundation/01-01-SUMMARY.md) and [.paul/PROJECT.md](.paul/PROJECT.md):

| What | Value | Caveat |
|---|---|---|
| Risk model AUC | **0.923** | 6k synthetic holdout, different seed; 0.937 before the biller feature |
| Recall / false-positive rate | **0.79** / **0.5%** | at the 0.35 voice-check threshold |
| Payments flagged for a check | **5.5%** | i.e. ~94.5% pass untouched |
| Model training at start-up | **2.5 s** | 12k synthetic rows, scikit-learn |
| `assess` latency | **~3 ms** | no LLM on the low-risk path |
| One voice-check turn | **~2.5 s** | ~1 s JSON extraction + ~1.5 s reply; target < 3 s |

These are prototype numbers on synthetic data. They are not field results and this README does not pretend otherwise.

## API

Base URL is the same origin as the UI. All bodies are JSON; all amounts are INR. Full shapes: [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | LLM mode (`direct` / `agentic` / `offline`), fallback chain, last model, last latency |
| `GET` | `/api/demo/scenarios` | Demo user (Kamla Devi) plus preset payees and payments that fill the phone UI |
| `POST` | `/api/payments/assess` | Score a payment → `risk_score`, `band`, `action`, ranked `reasons`, model name, latency |
| `POST` | `/api/checks/start` | Open a voice check → first `utterance`, `lang`, turn counter, posterior, guardrail verdict, agent metadata |
| `POST` | `/api/checks/{check_id}/answer` | Post one spoken or typed answer → signal updates, new posterior, next utterance, or the final `decision` |
| `POST` | `/api/checks/{check_id}/redteam` | Inject a forced agent reply to demonstrate the guardrail blocking it (`G1_NO_UNEARNED_ASSURANCE`) |
| `GET` | `/api/audit?limit=50` | Newest-first events plus `chain_valid` from a full re-hash of the chain |
| `GET` | `/api/metrics` | Payments, released, voice checks, held, blocked, guardrail blocks, LLM calls, average latency, fallbacks |
| `POST` | `/api/demo/reset` | Demo-only convenience: clear the audit chain, payments, live checks and counters between rehearsals |

The console polls `/api/audit` and `/api/metrics` every 2 s and `/api/health` every 10 s — see `web/app.js`.

## Offline mode

`KAVACH_OFFLINE=1` (or no provider keys at all) makes the system deterministic and network-free:

- `GET /api/health` reports `llm.mode: "offline"` and the empty chain.
- Signal extraction falls back to a keyword extractor, and replies come from pre-written Hindi/English templates, so a full check still ends in a release, hold or block.
- The risk model, the posterior maths, the decision policy and the audit chain are unaffected — none of them needs a network.
- The UI degrades quietly: no microphone permission → type the answer or tap a quick-reply chip; no speech synthesis → the transcript carries the conversation.

This is the safety net, not a lesser mode: the demo is designed to be given with the network switched off.

## Configuration

All settings come from environment variables or `.env` (`kavach/config.py`). Defaults shown.

| Variable | Default | Meaning |
|---|---|---|
| `NVIDIA_API_KEY` | *(empty)* | Primary LLM provider. Empty → offline |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` | NIM OpenAI-compatible endpoint |
| `KAVACH_NIM_MODELS` | `nvidia/nemotron-3.5-lightning-30b-a3b,thinkingmachines/inkling-2-mini` | Tried in order |
| `FALLBACK_API_KEY` / `FALLBACK_BASE_URL` / `FALLBACK_MODELS` | *(empty)* | Any OpenAI-compatible second provider |
| `AGENTIC_URL` / `AGENTIC_API_KEY` | *(empty)* | Optional model-routing service (`POST /v1/orchestrate`) |
| `KAVACH_LLM_TIMEOUT_S` | `12` | Per-call timeout |
| `KAVACH_LLM_COOLDOWN_S` | `60` | How long a failed target is skipped |
| `KAVACH_OFFLINE` | `0` | `1` disables all LLM calls |
| `KAVACH_VOICE_THRESHOLD` | `0.35` | Risk at or above which a voice check runs |
| `KAVACH_RELEASE_BELOW` | `0.30` | Release threshold |
| `KAVACH_BLOCK_ABOVE` | `0.75` | Block-and-alert threshold; between the two → hold |
| `KAVACH_HOLD_MINUTES` | `60` | Hold window with a cancel option |
| `KAVACH_MAX_TURNS` | `4` | Turn cap for one check |
| `KAVACH_AUDIT_DB` | `data/audit.db` | SQLite path for the hash-chained log |

Risk bands used for display: `low` < 0.15, `medium` < 0.35, `high` < 0.75, `critical` ≥ 0.75.

## Secrets

- `.env` is the only place keys live, and it is **gitignored** (verified: `git check-ignore -v .env` → `.gitignore:1`). Only `.env.example` — with empty values — is tracked.
- Never commit, log or paste a key. Keys are read server-side only and are never sent to the frontend; the browser talks to `/api/*` and nothing else.
- The working tree also contains `mygithub.txt`, a local credentials file. It is gitignored too (`git ls-files` does not list it) and must stay that way.
- **Rotate any key that has ever been pasted into a chat, a transcript, a screenshot or a commit.** `NVIDIA_API_KEY`, `FALLBACK_API_KEY` and the keys in the sibling `Agentic/` project are all in that category after the event.
- Before pushing: [docs/SHIP_CHECKLIST.md](docs/SHIP_CHECKLIST.md) has the PowerShell scan commands.

## Repo layout

```
Kavach/
├─ app.py                 entry point: FastAPI + uvicorn, serves the API and web/ (phase 03)
├─ kavach/
│  ├─ config.py           settings from env/.env: providers, thresholds, audit path
│  ├─ risk.py             synthetic generator, logistic-regression risk model, 12 features,
│  │                      per-feature log-odds reasons, demo payee directory
│  ├─ llm.py              multi-provider LLM client: chain, cooldown, stats, JSON parsing
│  ├─ api.py              the eight endpoints in docs/API_CONTRACT.md            (phase 03)
│  ├─ signals.py          eight signals with fixed, explainable log-odds weights
│  ├─ agent.py            voice-check state machine, signal extraction, log-odds
│  ├─ guardrail.py        rules G1–G7 plus safe template fallbacks
│  ├─ decision.py         release / hold / block, headline, explanation
│  └─ audit.py            SQLite append + sha256 hash chain + verify()
├─ web/                   static UI, no build step
│  ├─ index.html          phone on the left, explainability & audit console on the right
│  ├─ app.js              screen flow, API calls, polling, console rendering
│  ├─ voice.js            Web Speech API wrapper (speak / listen, chunking, voice choice)
│  ├─ mock.js             in-browser mock of all eight endpoints, active only with ?mock=1
│  └─ styles.css          neutral demo styling; no Paytm logos or trademarks
├─ docs/
│  ├─ API_CONTRACT.md     request/response shapes — the build contract
│  ├─ CASE_STUDY.md       problem, market, regulation, pilot design, risks
│  ├─ PITCH_SCRIPT.md     5-minute script, demo beats, 12 judge Q&As
│  ├─ EVAL_REPORT.md      offline evaluation: every number MEASURED, failures analysed
│  ├─ FACT_CHECK.md       independent check of the external figures in the pitch
│  └─ SHIP_CHECKLIST.md   submission checklist with per-item evidence status
├─ tests/                 pytest suite (offline): 94 passed, 1 skipped
├─ eval/                  300 synthetic scenarios + 50 red-team cases + runner, EVAL_REPORT
├─ pytest.ini             test paths + pytest-asyncio loop scope
├─ .paul/                 PAUL project state: PROJECT, ROADMAP, STATE, phase plans
├─ harness/               AI project master-prompt library used as build scaffolding
├─ New/                   pitch PDF and the script that generates it
├─ data/                  audit.db (created at runtime, gitignored)
├─ requirements.txt       fastapi, uvicorn, httpx, pydantic, numpy, scikit-learn, python-dotenv, pytest
├─ .env.example           template with empty values
└─ .gitignore             .env, mygithub.txt, *cred*.txt, data/*.db, caches, .venv
```

## What is real, what is mock

Read this before quoting anything from the demo. **Build status on 15 December 2026:** the whole backend is in the public repo and verified — risk model, settings, LLM client, guardrail, signal/decision policy, hash-chained audit, FastAPI, the 89-test suite and the web UI. The demo runs from a fresh clone both with a NIM key and with no keys at all (offline). See [Tests and evaluation](#tests-and-evaluation) for the exact evidence.

**Real — verified by reading the code in this repository**

- Explainable risk model: logistic regression over 12 features, trained on a synthetic generator at import, reasons expressed as log-odds against a *typical genuine payment* (`kavach/risk.py`).
- Multi-provider LLM client with ordered fallback, per-target cooldown, latency and call stats, `think`-block stripping and lenient JSON parsing (`kavach/llm.py`).
- Configuration and thresholds from environment/`.env`, including the offline switch and the audit DB path (`kavach/config.py`).
- Static phone UI plus explainability/audit console with no build step, real risk/guardrail/audit/metrics panels and a working red-team control (`web/index.html`, `web/app.js`).
- Browser voice I/O wrapper over `speechSynthesis` / `SpeechRecognition` (`web/voice.js`).
- A complete in-browser mock of all eight endpoints, so the UI runs with no backend at all (`web/mock.js`).
- The explainable signal and decision policy: eight signals with fixed log-odds weights, posterior = sigmoid(logit(prior) + Σ log-odds), release / hold 60 min / block-and-alert thresholds (`kavach/signals.py`, `kavach/agent.py`, `kavach/decision.py`).
- The guardrail G1–G7 in Hindi and English, with clause-aware negation and an import-time self-check that every safe template passes (`kavach/guardrail.py`).
- The tamper-evident audit chain: SQLite + sha256 over canonical JSON, newest-first reads and a full `verify()` that fails on any edited row (`kavach/audit.py`).
- The FastAPI layer: all eight contract endpoints, the static UI on the same origin, and a demo reset (`kavach/api.py`, `app.py`).
- A 89-test pytest suite that runs offline with no provider calls (`tests/`).

**Mock or illustrative — do not quote as results**

- The mock's risk model is a small hand-tuned additive score, and its bands and cut-offs (0.4 / 0.85) differ from the shipped policy.
- The mock's audit chain uses a non-cryptographic FNV-style hash purely to *show* a chain, and returns `chain_valid: true` unconditionally. The real chain is sha256 over canonical JSON.
- Mock LLM latency is simulated; `agent.model` is `mock/kavach-agent-v0`.
- The mock implements only two guardrail rules (G1 unearned assurance, G2 credential request); the full G1–G7 set is the phase-02 build.
- Payee profiles, scenarios, personas and the trusted contact are all fabricated.
- All model metrics above come from synthetic data and are not field performance.

**Not in the prototype at all**

- No connection to Paytm, NPCI or a PSP bank; no real money, no real UPI call, no PIN handling. Kavach never touches the PIN screen.
- No real ASR/TTS vendor: speech is the browser's. Production would use an India-hosted Indic provider (Bhashini, Sarvam or Riva).
- No voice biometrics and no liveness check; the voice check adds evidence and is explicitly **not** authentication.
- No model trained on real fraud data, no shared mule or payee feeds, no iOS device signals, no Marathi (deferred), no PII redaction in the log (deferred).
- No DPDP or data-residency clearance. The case study lists this as an open gap: production providers must be India-resident, and that is not yet confirmed. The prototype sidesteps it by using synthetic data only.

## Tests and evaluation

**Verified on 15 December 2026 (offline unless stated).**

| Check | Command | Result |
|---|---|---|
| Unit + API suite | `KAVACH_OFFLINE=1 python -m pytest -q` | **94 passed, 1 skipped** (the skip is the opt-in live-provider test) |
| Live check, NIM | scripted digital-arrest conversation | start 401–748 ms, answers 774–1377 ms, whole check **2.5–3.7 s**, ends `block_and_alert` |
| Fresh clone | `git clone` → `python app.py` with no `.env` | server boots in offline mode, UI + all endpoints answer |
| Secret scan | key-shaped regex over the working tree **and every commit** | no matches; `.env` and `mygithub.txt` never tracked |
| Repository | GitHub API as an anonymous reader | public, README reachable |

- `tests/` — 6 files: guardrail (38 tests), agent (15), API (12), audit (9), decision (15), shared fixtures. It pins `KAVACH_OFFLINE=1` and a temp audit DB before importing the app, so no test can reach a provider or the repo's `data/`.
- `eval/` — a seeded 300-scenario generator (150 scams across four typologies, 150 genuine) and 50 red-team cases, driven by `eval/run_eval.py`; results land in `eval/results.json` and `docs/EVAL_REPORT.md`. **Measured offline:** scam detection 150/150 (100%, 148 blocks + 2 holds), genuine released 150/150 (100%), false blocks 0/150, guardrail 33/33 and 17/17 benign, mean 1.53 turns, ~15 ms per full check. The report is explicit that this is an upper bound on separable synthetic data and that the biller fix was tuned on the same set; it analyses the two holds and the biller rule turn by turn.
- `docs/FACT_CHECK.md` — an independent news check (15 Dec 2026) of the ₹805 cr UPI fraud, ₹1,935 cr digital-arrest, RBI 1-hour-hold, Paytm Q2 and DPDP dates used in the pitch.
- Everything in both is synthetic, and both say so.

## Limits we are not hiding

- Thresholds are uncalibrated against real traffic; the pilot exists to calibrate them.
- A coached victim can answer "no one is calling". Device context and payee signals do not depend on the answer, and the shipped policy caps how far answers can *lower* risk (3.0 log-odds in total) and floors any payment already in the critical band at 0.75, so a coached "no" can never turn a critical payment into a release.
- False positives cost conversions. The pilot's guardrail is under 1.5% genuine-payment abandonment, killed above 3%.
- Only Hindi and English, only Android-shaped context signals, browser speech only.
- Model quality is measured on synthetic data, so the AUC above says nothing about field performance.

## Documentation

- [docs/CASE_STUDY.md](docs/CASE_STUDY.md) — problem, evidence, market, regulatory route, DPDP consent design, risks, 45-day pilot.
- [docs/PITCH_SCRIPT.md](docs/PITCH_SCRIPT.md) — 5-minute pitch, timed demo beats, backup plan, 12 judge Q&As.
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — the eight endpoints and their exact shapes.
- [docs/EVAL_REPORT.md](docs/EVAL_REPORT.md) — the offline evaluation, with every number labelled MEASURED and the failures analysed.
- [docs/FACT_CHECK.md](docs/FACT_CHECK.md) — independent verification of the external figures used in the pitch.
- [docs/HARNESS_AUDIT.md](docs/HARNESS_AUDIT.md) — independent conformance audit of the prompt library in `harness/`.
- [docs/DELIVERY_REPORT.md](docs/DELIVERY_REPORT.md) — the final delivery report: what was built, measured, reused and what remains.
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md) — every test run and its result, plus what is not tested.
- [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) — severity-ranked issues with mitigations.
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — benchmarks, voice latency and the rejected optimisations.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — components, data flow, trust boundaries, determinism rules.
- [docs/HANDOFF.md](docs/HANDOFF.md) — the build hand-off: what is verified, what is deliberately unfinished, and where to continue.
- [docs/VOICE_API.md](docs/VOICE_API.md) — strict API for the optional voice agent service (Pipecat + Whisper + Piper). Run `python -m voice.server` and open http://127.0.0.1:8010/.
- [docs/SHIP_CHECKLIST.md](docs/SHIP_CHECKLIST.md) — submission checklist with evidence status for every item.
- [.paul/PROJECT.md](.paul/PROJECT.md) — scope, API inventory (which provider models were actually verified), constraints.

## Licence

- **MIT** for the project: `app.py`, `kavach/`, `web/`, `tests/`, `eval/`, `scripts/` and the docs. See [LICENSE](LICENSE).
- **GPL-3.0-or-later for `voice/`**, because the optional voice service uses `piper-tts`, which
  resolves to the GPL fork (the MIT `rhasspy/piper` repository is archived). The full corresponding
  source is this public repository. See [voice/LICENSE](voice/LICENSE) and
  [docs/RESEARCH_REGISTER.md](docs/RESEARCH_REGISTER.md) for the licence audit and the sherpa-onnx
  (Apache-2.0) migration path.
- Third-party components and their licences (Pipecat BSD-2-Clause, faster-whisper MIT, scikit-learn
  BSD-3-Clause, and the rest) are listed in the research register.

## Credits

Built by **Hitansh Gopani** (solo) for the Paytm Build for India AI Hackathon, Mumbai, 20 December 2026.

LLM inference on **NVIDIA NIM** (Nemotron), with an OpenAI-compatible fallback and a deterministic offline path. Built with the **PAUL** plan → apply → unify loop and the AI project master-prompt library in `harness/`. Case study and pitch drafted with AI assistance; every figure in them is either sourced or labelled as an estimate.
