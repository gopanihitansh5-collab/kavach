# Kavach voice agent

A separate, optional service that runs the safety check as a **spoken, multilingual conversation
with memory**, using Pipecat for the speech pipeline:

```
browser (web/voice.html)
   |  WebM/Opus audio + JSON
   v
FastAPI (voice/server.py, :8010)
   |
   +- STT   Pipecat + faster-whisper (hi / en, offline CPU)
   +- brain kavach.agent.CheckAgent - same risk model, signals, guardrail,
   |        decision policy and hash-chained audit as the text demo
   +- TTS   Pipecat + Piper (Hindi hi_IN-priyamvada, English en_US-amy, offline)
```

The text demo (`python app.py`, :8000) is untouched and is still the primary demo. This service
is the voice-first surface: server-side Indic STT/TTS instead of browser Web Speech, a transcript
and signal memory per session, and a strict API.

## Why Pipecat

Pipecat is transport-agnostic: the same STT/LLM/TTS processors can run over WebRTC (LiveKit, Daily,
SmallWebRTC), WebSocket, or a plain HTTP request as here. The demo can later switch to a real-time
WebRTC call (barge-in, VAD, interruptions) without rewriting the agent. LiveKit would be the media
layer in that case; Pipecat is the orchestration layer, and they compose.

## Run it

Python 3.10-3.13 (Pipecat does not support 3.15 yet). Create a venv with 3.13:

```powershell
# once
py -3.13 -m venv .venv-voice
.\.venv-voice\Scripts\Activate.ps1
pip install -r voice/requirements.txt

# every time
python -m voice.server                 # API + page on http://127.0.0.1:8010
```

Open **http://127.0.0.1:8010/** - pick a scenario, start the check, hold the microphone button to
answer, or type. The first run downloads the Whisper model (~460 MB) and the Piper voices (~60 MB
each) once; after that it runs offline.

Environment:

| Variable | Default | Meaning |
|---|---|---|
| `KAVACH_WHISPER_MODEL` | `small` | faster-whisper model size |
| `KAVACH_VOICE_HI` / `KAVACH_VOICE_EN` | `hi_IN-priyamvada-medium` / `en_US-amy-medium` | Piper voices |
| `KAVACH_PIPER_DIR` | `%TEMP%/kavach-piper` | where voices are cached |
| `KAVACH_OFFLINE` | `0` | `1` disables the NIM calls inside the agent (templates only) |

## API

Strict contract: [docs/VOICE_API.md](../docs/VOICE_API.md). Five endpoints:

- `GET /voice/health`
- `POST /voice/sessions` -> greeting text + WAV + prior
- `POST /voice/turns` (audio or text) -> transcript + reply text + WAV + signals + decision
- `GET /voice/sessions/{id}` -> full memory
- `DELETE /voice/sessions/{id}`

## What is verified

- Hindi and English audio round trips through the service: Piper speech -> faster-whisper transcript
  (Devanagari for Hindi) -> signals -> reply WAV. The digital-arrest script ends
  `block_and_alert` with four signals.
- The redesigned page in a real browser (headless Chrome): four scenarios, session start, typed and
  recorded answers, verdict card, signal ledger, zero console errors.
- Errors: 404 unknown session, 409 finished session, 422 unreadable speech, 400 bad base64.

## What is not

- No live provider (Riva / ElevenLabs / Sarvam / Bhashini) is wired; the factory in
  `voice/services.py` is the single swap point.
- No WebRTC transport yet: audio is one utterance per HTTP request. Barge-in and continuous VAD
  need the Pipecat WebRTC transport and a browser client.
- Audio is not stored; only transcripts and signals live in memory (same as the text demo).
