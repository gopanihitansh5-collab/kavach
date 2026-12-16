# Kavach — deployment guide (local demo)

How to run and verify the two services on a Windows machine. This is a **demo guide**: there is no server deployment, container, TLS, auth or CI configuration here, and the prototype is not production-ready.

Status labels: **VERIFIED** = run on this working tree on 16 December 2026; **DOCUMENTED** = stated
in the repo and not re-run here; **ASSUMED** = plausible, no evidence; **UNKNOWN** = no evidence.

## 1. Prerequisites

| Requirement | Detail | Status |
|---|---|---|
| Windows with PowerShell | All commands below are PowerShell; the OS version itself was not recorded. | VERIFIED (`pwsh` is the shell used for this guide's checks) |
| Python 3.15 for the text demo | `python --version` → 3.15.2 on this machine. | VERIFIED |
| `py` launcher with Python 3.13 for the voice service | `py -0p` lists 3.13; Pipecat does not support 3.15. | VERIFIED (3.13 present); DOCUMENTED (Pipecat support range in `voice/README.md`) |
| Git | Needed only to clone the public repo. | VERIFIED (git commands work here) |
| Chrome | Web Speech API for the text demo's voice check. Typing and chips work in any browser. | DOCUMENTED (`README.md`) |
| Free disk | About 0.6 GB for the optional voice models. | DOCUMENTED (`voice/README.md`: Whisper ~460 MB, Piper ~60 MB per voice) |
| Network | Only for `pip install` and optional LLM calls. The demo runs offline once installed. | DOCUMENTED |

No API key is required for the offline demo. Do not put keys in a shell that will be recorded.

## 2. Text demo + audit console (port 8000)

```powershell
# 1. Get the code (DOCUMENTED: public repo; existing folder VERIFIED)
git clone https://github.com/gopanihitansh5-collab/kavach.git
cd kavach

# 2. Virtual environment (DOCUMENTED in README; not re-run here)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
# If script execution is blocked for this session only:
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

# 3. Dependencies (DOCUMENTED; the suite's imports resolve here, but pip was not re-run)
pip install -r requirements.txt

# 4. Configuration (DOCUMENTED: .env.example is tracked, .env is ignored)
Copy-Item .env.example .env

# 5. Run the API and the UI from one process (DOCUMENTED; no-keys fresh clone VERIFIED in SHIP_CHECKLIST)
python app.py
```

Open **http://127.0.0.1:8000/**. `python app.py --port 8001 --reload` is supported by
`app.py`; keep 8000 or 8127 if you also use the voice page, because those are the only text-demo
origins in the voice service's CORS allowlist (`voice/server.py`).

Equivalent development command: `uvicorn kavach.api:app --reload --port 8000`. The server trains
the risk model at import (about 2.5 s) and creates `data/audit.db` on first use.

## 3. Optional voice service (port 8010)

Runs as a **separate process** from the text demo, with its own Python environment.

```powershell
# once, from the repository root (3.13 VERIFIED present; Pipecat range DOCUMENTED)
py -3.13 -m venv .venv-voice
.\.venv-voice\Scripts\Activate.ps1
pip install -r voice/requirements.txt

# every time, in its own terminal (DOCUMENTED; not re-run in this session)
python -m voice.server
```

Open **http://127.0.0.1:8010/**. The text demo's "Voice agent ↗" pill links there. The first run
downloads the Piper voices and the faster-whisper model (a few hundred MB; Piper caches in
`%TEMP%\kavach-piper`, set by `KAVACH_PIPER_DIR`). Do this once before a demo, not on stage.

Both pages can run at once: same repository, two processes, two in-memory session stores, one shared
`data/audit.db`. Neither process needs the other; the voice service imports `kavach/` directly.

**Not verified in this session:** the voice dependencies are not installed in the base 3.15
interpreter (`pipecat`, `faster_whisper`, `piper`, `av` all report missing), and this guide's
author was not allowed to run network installs. The commands and download sizes are DOCUMENTED in
`voice/README.md` and `docs/DEMO_RUNBOOK.md`; the service was previously verified with Hindi/English
audio round trips (see those files and `.paul/STATE.md`).

## 4. Ports and modes

| Surface | Port | Command | Notes |
|---|---|---|---|
| Text demo + audit console | 8000 | `python app.py` | Serves `/api/*` and `web/` on one origin. |
| Text demo, alternate | any `--port` | `python app.py --port 8001` | Not in the voice CORS allowlist. |
| Voice page | 8010 | `python -m voice.server` | Host and port are fixed in `voice/server.py` `main()`. |
| Voice CORS allowlist | 8000, 8127 | — | `http://127.0.0.1:8000`, `http://localhost:8000`, `http://127.0.0.1:8127`. |
| In-browser mock | 8000 | `http://127.0.0.1:8000/index.html?mock=1` | No backend needed; illustrative only (`web/mock.js`). |

Configuration is read once at import (`kavach/config.py`); restart after changing a variable.

## 5. Environment variables (names only — no values here)

| Variable | Affects | Default in code |
|---|---|---|
| `NVIDIA_API_KEY` | Primary LLM provider; empty → offline | empty |
| `NVIDIA_BASE_URL` | NIM OpenAI-compatible endpoint | NVIDIA NIM URL |
| `KAVACH_NIM_MODELS` | Ordered NIM models | Nemotron, then Inkling |
| `FALLBACK_API_KEY`, `FALLBACK_BASE_URL`, `FALLBACK_MODELS` | Any OpenAI-compatible second provider | empty |
| `AGENTIC_URL`, `AGENTIC_API_KEY` | Optional model-routing service | empty |
| `KAVACH_LLM_TIMEOUT_S` | Per-call timeout | 12 |
| `KAVACH_LLM_COOLDOWN_S` | How long a failed target is skipped | 60 |
| `KAVACH_OFFLINE` | `1` disables all LLM calls | 0 |
| `KAVACH_VOICE_THRESHOLD` | Risk at which a voice check runs | 0.35 |
| `KAVACH_RELEASE_BELOW` | Release threshold | 0.30 |
| `KAVACH_BLOCK_ABOVE` | Block threshold; between the two → hold | 0.75 |
| `KAVACH_HOLD_MINUTES` | Hold window with cancel | 60 |
| `KAVACH_MAX_TURNS` | Turn cap per check | 4 |
| `KAVACH_AUDIT_DB` | SQLite path | `data/audit.db` |
| `KAVACH_HOST`, `KAVACH_PORT` | `app.py` bind address | 127.0.0.1, 8000 |
| `KAVACH_WHISPER_MODEL` | faster-whisper size | `small` |
| `KAVACH_VOICE_HI`, `KAVACH_VOICE_EN` | Piper voice ids | Priyamvada, Amy |
| `KAVACH_PIPER_DIR` | Piper voice cache | `%TEMP%/kavach-piper` |
| `KAVACH_LIVE` | Test-only: opt in to the live-provider test | unset |

Never commit `.env`; it is gitignored. `.env.example` has empty values and is the only tracked
template. Point `AGENTIC_URL` at the Agentic service's own port, never at Kavach's 8000, or every
LLM call loops back into the app. `KAVACH_VOICE_THRESHOLD` is read by the text API; the voice
service hard-codes 0.35 when it labels a scenario as needing a check.

## 6. How to verify

| Check | Command | Expected | Status |
|---|---|---|---|
| Health (offline) | `Invoke-RestMethod http://127.0.0.1:8000/api/health` | `status: ok`, `llm.mode: offline`; the chain is empty only when no key is set | DOCUMENTED (SHIP_CHECKLIST §2); run it again after any change |
| Health (with key) | same | `llm.mode: direct`, chain starts with the NIM model | DOCUMENTED |
| Test suite (unit + API) | `$env:KAVACH_OFFLINE="1"; python -m pytest -q` | **94 passed, 1 skipped** (skip = opt-in live test) | VERIFIED on 16 Dec 2026 |
| Evaluation | `python eval/run_eval.py` | Writes `eval/results.json`; 300 scenarios, 50 red-team cases; numbers in `docs/EVAL_REPORT.md` | DOCUMENTED + results.json present; every number there is MEASURED offline |
| Red-team | UI red-team box, or the 50 cases via the eval run | Guardrail blocks the forced reply, `G1_NO_UNEARNED_ASSURANCE`, safe replacement spoken | VERIFIED offline (SHIP_CHECKLIST) |
| Audit chain | `Invoke-RestMethod "http://127.0.0.1:8000/api/audit?limit=50"` | `chain_valid: true`; tampering flips it to false | VERIFIED through the suite / DOCUMENTED live |
| Voice engines | `Invoke-RestMethod http://127.0.0.1:8010/voice/health` | Engines, voices, `offline: true`, four scenario names | DOCUMENTED |
| Voice text path | `POST /voice/sessions` then `POST /voice/turns` with `text` (no microphone) | Transcript, reply, signals, posterior | DOCUMENTED |
| Browser mock | `/?mock=1` | Entire UI renders with the server stopped | DOCUMENTED (not executed by this guide) |

The evaluation is **in-sample synthetic evidence**, not field accuracy: the risk model alone decides
147/150 scams, and the biller rule was tuned on the same set (docs/EVAL_REPORT.md, docs/HANDOFF.md).

## 7. Reset and clean demo state

```powershell
# Between rehearsals, while the text server is running:
Invoke-RestMethod -Method Post http://127.0.0.1:8000/api/demo/reset

# Or, with the server stopped: delete the audit database and let it be recreated
Remove-Item data\audit.db -ErrorAction SilentlyContinue

# Voice sessions: delete one, or restart the process (all sessions are in memory)
Invoke-RestMethod -Method Delete http://127.0.0.1:8010/voice/sessions/<session_id>
```

`POST /api/demo/reset` clears the audit chain, payments, live checks and counters
(`kavach/api.py`). Restarting either process clears its in-memory state. Voice sessions are purged
once 30 minutes have passed since creation, on the next session creation. `.gitignore` excludes
`data/*.db`, so reset artefacts never reach git.

## 8. Offline mode

Set `KAVACH_OFFLINE=1` in the shell (or `.env`) and restart:

```powershell
$env:KAVACH_OFFLINE = "1"
python app.py                 # terminal A
python -m voice.server        # terminal B; STT/TTS already run locally
```

With no key at all the client reports `offline` anyway. Signal extraction falls back to the keyword
extractor, questions and the final sentence come from templates, and the risk model, posterior,
decision policy and audit chain are unaffected. The voice service's Whisper/Piper models still need
their one-time download; after that, audio processing is local. This is the safety net for a venue
with no network, not a degraded product.

## 9. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Activate.ps1 cannot be loaded` | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in that window, or call `.venv\Scripts\python.exe app.py` directly. |
| Address already in use | Stop the other server, or use `--port 8001`; remember the voice CORS allowlist. |
| `llm.mode: offline` with a key set | `.env` not read (wrong directory), key empty, or `KAVACH_OFFLINE=1` still set in that shell. |
| Microphone does nothing | Chrome only; grant mic permission or type/tap a quick reply. |
| Voice service fails on the first audio turn | Dependencies missing or wrong interpreter: use the 3.13 venv, not 3.15. |
| `422 no speech recognised` | Send the answer as `text` instead, or repeat more clearly. |
| Piper/Whisper download stalls | Do it once on a good connection; models cache in `KAVACH_PIPER_DIR` and the faster-whisper cache. |
| `chain_valid: false` | The audit DB was edited by hand; reset it between rehearsals (demo only). |
| Tests reach a provider | `tests/conftest.py` pins `KAVACH_OFFLINE=1` and a temp DB; only `KAVACH_LIVE=1` opts into the live test. |

## 10. What a real pilot would require (not implemented here)

| Requirement | Why | Status |
|---|---|---|
| Written PSP-bank sign-off for deferred initiation and risk scoring | Kavach sits inside a TPAP; NPCI TPAP rules must allow the hold/reconfirm flow (`docs/CASE_STUDY.md` §8.1–8.2). | **Open / UNKNOWN** |
| India-resident LLM, speech and log providers | RBI's 2018 payment-data storage directive; production fallback chain must be India-only. | **Gap: not confirmed** (CASE_STUDY §8.2) |
| DPDP consent, notice, DPIA, retention and grievance handling | DPDP Act 2023 and Rules 2025; most obligations from 13 May 2027 (VERIFIED date). Raw audio deleted within 24h in the design. | **Designed, not implemented** |
| Trusted-contact notice and 24-hour cooling before a change | RBI discussion paper proposal; also a misuse control. | **Designed** |
| Real labelled fraud data, payee/mule feeds and held-out validation | The model is trained on synthetic data; the biller rule is in-sample. | **Not started** |
| Fairness testing by language, age band and city tier; human review of transcripts | Case-study risk register. | **Planned** |
| Authentication left untouched; no guarantee language | The PIN stays with the PSP/NPCI; guardrail G1 forbids calling a payment safe while assessed risk is above the release floor. | **Implemented as design rules** |
| Production hosting, TLS, authentication, monitoring, CI | None of this exists in the repository. | **UNKNOWN** |

**Do not present this build as production-ready.** It moves no money, connects to no Paytm, NPCI or PSP system, uses synthetic data only, and has no security perimeter beyond loopback binding.
