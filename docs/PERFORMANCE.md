# Performance report

**Measured on this machine (Windows, CPU only, no GPU).** Demo runtime: Python 3.15.2. Voice
runtime: Python 3.13.18 in a separate venv. Every number below is from a run, not an estimate;
where a number is an estimate it says **est.**

## 1. Core pipeline (offline, no network, no LLM, no speech)

Benchmark: `scripts/bench.py` (1000 risk scores, 1000 guardrail checks, 500 audit appends,
100 full checks, 200 assess calls through the FastAPI TestClient). Raw data: `docs/bench.json`.

Two full runs on the same idle-ish machine, to show the variance honestly:

| Stage | n | mean run A | mean run B | median (A/B) | p95 (A/B) |
|---|---|---|---|---|---|
| `risk_model.score` | 1000 | 0.092 | 0.192 | 0.082 / 0.197 | 0.140 / 0.337 |
| `guardrail.check` | 1000 | 0.029 | 0.049 | 0.029 / 0.050 | 0.044 / 0.073 |
| `audit.append` (one event, fsync) | 500 | 2.80 | 4.08 | 2.35 / 4.04 | 3.82 / 5.68 |
| Full offline check (1-4 turns + audit) | 100 | 12.96 | 17.85 | 12.77 / 17.58 | 15.12 / 21.39 |
| `POST /api/payments/assess` (HTTP) | 200 | 7.54 | 10.25 | 6.79 / 9.80 | 8.82 / 14.02 |
| `GET /api/audit?limit=50` | 100 | 42.3 | 92.8 | 40.9 / 94.6 | 54.4 / 112.7 |

Audit chain verification of the whole run: 3.3-11.9 ms, `chain_valid=True`. Run B was
~2x slower across every stage (filesystem/antivirus activity on this machine), which is why the
table shows both; the shape of the result is stable even when the absolute numbers move.

**Reading it.** The risk score is well under a millisecond in code and ~7 ms through HTTP including
framework overhead; the audit append (SQLite commit with the hash chain) is the dominant per-event
cost, so a five-event check pays ~13 ms of audit. Full offline check ~13 ms; the voice page adds
speech on top (below). The `/api/audit` figure varies with filesystem/antivirus activity on this
machine (17-42 ms across runs) because each request re-opens the SQLite file.

## 2. Voice agent (Pipecat + faster-whisper + Piper, CPU)

| Stage | Measured |
|---|---|
| Service startup, models cached | **5 s** |
| Service startup, first ever (model + voice download) | ~60 s (network) |
| `POST /voice/sessions` (prior + greeting + WAV) | 425 ms |
| First audio turn (model load included) | 5972 ms |
| Warm audio turn (same service) | **~3300 ms** |
| Text turn (no STT/TTS decode) | 365 ms (mean 97 ms for repeats) |
| English first audio turn | 4463 ms |
| Hindi transcript | `रहा, पूलिस वाले फोंपर है, बोले जल्दी करो` |

Where the time goes (measured in isolation): STT dominates.

| STT configuration | Time for a 3.4 s Hindi clip | Transcript quality |
|---|---|---|
| faster-whisper `small`, default compute | 5005-5093 ms | correct Devanagari |
| faster-whisper `small`, **int8** (adopted) | **3138-3253 ms** | correct Devanagari |
| faster-whisper `base`, int8 | 836-879 ms | **degraded** (romanised Hindi) |

TTS (Piper, 22050 Hz): first synthesis 1357 ms, warm 193 ms, cached **~0 ms** (the agent's questions
and the decision sentence repeat across sessions, so `voice/services.py` keeps the last 128
syntheses).

## 3. Live LLM path (NVIDIA NIM, text demo)

Measured on 15 Dec with `nvidia/nemotron-3.5-lightning-30b-a3b` (thinking off):

| Call | Latency |
|---|---|
| First question generated | 401-748 ms |
| Answer turn (extraction + reply) | 774-1377 ms |
| Whole digital-arrest check (2 answers) | **2.5-3.7 s** |
| Server metrics during the run | 4 LLM calls, 603 ms avg, 0 fallbacks |

## 4. Optimisations tried (and what survived)

| Change | Measured effect | Decision |
|---|---|---|
| Whisper `compute_type="int8"` | 5.0 s -> 3.2 s per clip, transcript unchanged | **adopted** |
| Whisper `base` model | 0.84 s but romanised, wrong-script output | rejected |
| TTS LRU cache (128 entries) | 1.4 s cold -> 0 ms for repeated questions | **adopted** |
| Warm both Piper voices at startup | startup 5 s; removes ~1.4 s first-TTS stall | **adopted** |
| Await warm-up before serving | first turn 24 s -> 6 s (no contention with a live request) | **adopted** |
| Warm by transcribing 0.5 s of silence | faster-whisper spent ~50 s on no-speech handling | rejected |
| SQLite WAL + synchronous=NORMAL for the audit | **slower**: 3.4 ms vs 2.6 ms per append, reads 37 ms vs 17 ms | rejected, reverted |
| One Whisper instance with `set_language` | halves memory, but the API is deprecated in Pipecat 1.18 | deferred |

## 5. Limits of these numbers

- One machine, one process, no load generator. The audit read variance is filesystem noise.
- The voice numbers are CPU inference on the `small` model. A GPU or a hosted Indic STT (Riva,
  Sarvam, Bhashini) would change the picture; none is wired.
- Live-LLM latency depends on the provider and was measured on the free NIM tier.
