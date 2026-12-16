# Demo runbook (16 December 2026)

Three ways to show Kavach. Pick one before you record; have the offline fallback ready.

## 0. One-time setup

__FENCE__powershell
cd D:\Workarea\Desktop\Project50\Kavach
# text demo (Python 3.15, already installed here)
pip install -r requirements.txt

# voice page (Python 3.10-3.13; Pipecat does not support 3.15 yet)
py -3.13 -m venv .venv-voice
.\.venv-voice\Scripts\Activate.ps1
pip install -r voice/requirements.txt
__FENCE__

The voice service downloads the Whisper model (~460 MB) and Piper voices (~60 MB each) on first
use. Do that once now, not on stage.

## 1. Text demo + audit console (primary, :8000)

__FENCE__powershell
python app.py
# open http://127.0.0.1:8000  -> "Voice agent ↗" links to the voice page
__FENCE__

Beats: grocery ₹480 → success; "CBI officer" ₹48,000 → risk 100% with reasons → voice check
(browser speech or the quick-reply chips) → blocked + alert; red-team box → G1 blocks; audit
@chain_valid: true@.

Fallback: append `?mock=1` to the URL to run the whole UI against the in-browser mock (no backend).

## 2. Voice agent page (server-side speech, :8010)

__FENCE__powershell
# terminal A
python app.py
# terminal B (venv 3.13 activated)
python -m voice.server
# open http://127.0.0.1:8010/
__FENCE__

Beats: pick "CBI officer on call" → Start → Kavach speaks the Hindi question (Piper) → hold the mic
and answer in Hindi ("हाँ, पुलिस वाले फ़ोन पर हैं, जल्दी करो") → transcript appears → second answer
about secrecy → verdict stamp "Blocked · alert sent", signal ledger fills, posterior 100%.
Switch to English before starting to show the multilingual path.

Fallback: type the answer instead of speaking (works if the mic is blocked); or use the text demo.

## 3. Offline (venue safety net)

__FENCE__powershell
$env:KAVACH_OFFLINE = "1"
python app.py                      # templates + keyword extractor, no provider calls
python -m voice.server             # STT/TTS already run offline
__FENCE__

Everything still works: risk, check, guardrail, decision, audit. The agent's questions come from
templates and the LLM line reads `model "offline-template"`.

## Before recording

- Delete `data/audit.db` or call `POST /api/demo/reset` so the audit chain starts clean.
- Do one throwaway payment first (the first model call is the slow one).
- Close any window with `.env`, tokens or terminals on screen.
- Record the fallback clip during rehearsal; keep it on the laptop.
- Say "synthetic data" once on camera.
