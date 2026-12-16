# Kavach voice agent — strict API (v1)

A separate service that runs the spoken safety check: speech in, speech out, a full conversation
memory, and the same risk model, signals, guardrail, decision policy and audit chain as the text
API. Offline by default (local Whisper + local Piper); the LLM is only used to phrase questions and
extract signals when a NIM key is present.

- Base URL: @@http://127.0.0.1:8010@@
- All bodies are JSON. All audio is base64. Errors are @@{"detail": "<message>"}@@.
- Service is stateful in memory (one process). Sessions expire after 30 minutes idle.

## GET /voice/health

@@@json
{
  "status": "ok",
  "agent": {"engine": "kavach", "languages": ["hi", "en"], "max_turns": 4},
  "stt": {"engine": "faster-whisper", "model": "small", "languages": ["hi", "en"]},
  "tts": {"engine": "piper", "voices": {"hi": "hi_IN-priyamvada-medium", "en": "en_US-amy-medium"}},
  "offline": true,
  "scenarios": ["digital_arrest", "kyc_refund", "son_new_account", "genuine_grocery"]
}
@@@

## POST /voice/sessions  → 201

Request:

@@@json
{"lang": "hi", "scenario": "digital_arrest"}
@@@

@@lang@@ is @@hi@@ or @@en@@ (required choice). @@scenario@@ is one of the list from /voice/health.

Response:

@@@json
{
  "session_id": "vs_1a2b3c4d5e6f",
  "lang": "hi",
  "scenario": "digital_arrest",
  "state": "active",
  "greeting": {"text": "…", "audio_b64": "UklGR…", "audio_format": "wav", "sample_rate": 22050},
  "prior": 1.0,
  "band": "critical",
  "max_turns": 4
}
@@@

The greeting is already spoken by the agent; play @@greeting.audio_b64@@ as soon as the session opens.

## POST /voice/turns

Send exactly one of @@audio_b64@@ or @@text@@.

@@@json
{"session_id": "vs_1a2b3c4d5e6f", "audio_b64": "…"}
@@@

Accepted audio: any container the local decoder understands (WebM/Opus from MediaRecorder, WAV,
Ogg, MP4). Max 3 MB. You may also send @@{"text": "haan police call par hai"}@@ for typed input and
for tests.

Response:

@@@json
{
  "session_id": "vs_1a2b3c4d5e6f",
  "transcript": "हां, पूलिस वाले फ़ोन पर हैं, बोले जल्दी करो",
  "reply": {"text": "…", "audio_b64": "UklGR…", "audio_format": "wav", "sample_rate": 22050},
  "signals": {"on_call_instructed": true, "authority_claim": true, "urgency_pressure": true, "…": null},
  "signal_updates": [{"signal": "authority_claim", "value": true, "log_odds": 1.6, "label": "…"}],
  "posterior": 1.0,
  "turn": 2,
  "done": false,
  "decision": null
}
@@@

When @@done@@ is true, @@decision@@ is the same object the text API returns:
@@{"action": "release|hold|block_and_alert", "posterior", "headline", "explanation": [...], "trusted_contact_alerted", "hold_minutes"}@@.

The client should play @@reply.audio_b64@@, show @@transcript@@ as the user's line, and show
@@reply.text@@ as the agent's line.

## GET /voice/sessions/{session_id}

Full memory snapshot for the audit panel:

@@@json
{
  "session_id": "vs_…", "lang": "hi", "scenario": "digital_arrest", "state": "active|done",
  "turn": 2, "max_turns": 4, "prior": 1.0, "posterior": 0.99,
  "signals": {"on_call_instructed": true, "…": null},
  "payment_purpose": "police verification",
  "transcript": [{"role": "agent", "text": "…", "ts": 1765…}, {"role": "user", "text": "…", "ts": …}],
  "decision": null,
  "elapsed_s": 12.4
}
@@@

## DELETE /voice/sessions/{session_id}  → 200

@@@json
{"session_id": "vs_…", "deleted": true}
@@@

## Errors

| Status | When |
|---|---|
| 400 | invalid base64, audio larger than 3 MB, no audio stream, unknown @@scenario@@, empty text |
| 404 | unknown @@session_id@@ |
| 409 | session already finished |
| 422 | no speech recognised (client should ask the user to repeat, or send @@text@@) |
| 500 | unexpected decoder/engine error — logged server-side, never leaks a key |

## Limits and privacy

- Audio is decoded, transcribed and then discarded; only the transcript and structured signals are
  kept (in memory), exactly like the text demo. No audio is written to the audit log.
- Offline engines run on this machine; no audio leaves it unless you add a hosted STT/TTS provider.
- The audit chain is the same SQLite hash chain as the text demo (@@KAVACH_AUDIT_DB@@).
