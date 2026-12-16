# Kavach — architecture

**Labels:** VERIFIED (read here or exercised) · DOCUMENTED (stated, not re-run) · ASSUMED (no code evidence) · UNKNOWN (no evidence either way).

This describes the prototype in **this repository**, not a production deployment; every component named below exists in the tree.

## 1. Component map

```
                       ┌──────────────────────────── Browser (Chrome) ───────────────────────────┐
                       │  text demo :8000                      voice page :8010                  │
                       │  web/index.html + app.js + voice.js   web/voice.html + voice-app.js      │
                       └───────────────┬───────────────────────────────┬─────────────────────────┘
                        JSON /api/*    │                               │  JSON /voice/*  (WAV base64)
                                       ▼                               ▼
             ┌─────────────────────────────────┐     ┌───────────────────────────────────────────┐
             │ kavach/api.py  (FastAPI)        │     │ voice/server.py  (FastAPI, separate proc) │
             │ 8 endpoints + demo reset        │     │ 5 endpoints + serves web/ at :8010         │
             └───┬──────────┬──────────┬───────┘     └──────────────┬────────────────────────────┘
                 │          │          │                            │ voice/session.py
                 ▼          ▼          ▼                            ▼  VoiceRegistry
        kavach/risk.py  kavach/agent.py  kavach/audit.py      kavach/agent.py (same CheckAgent)
        risk_model      CheckAgent       AuditLog                  │
             │          │      │                                 │
             │          │      ├──► kavach/signals.py  (8 signals, fixed weights)
             │          │      ├──► kavach/guardrail.py (G1–G7, code only)
             │          │      ├──► kavach/decision.py  (thresholds, headline table)
             │          │      └──► kavach/llm.py ──► Agentic → NIM → fallback → None
             │          │                                          │
             └──────────┴──────────────► SQLite data/audit.db ◄────┘  (same file, both processes)
```

| Component | File | Responsibility |
|---|---|---|
| Entry point | `app.py` | `main()` parses `--host`/`--port`/`--reload` (defaults `KAVACH_HOST`, `KAVACH_PORT`, 127.0.0.1:8000) and runs `uvicorn.run("kavach.api:app")`. |
| HTTP API | `kavach/api.py` | Eight contract endpoints plus the demo-only reset, request models, demo user and four scenarios, in-memory `PAYMENTS`/`METRICS`, static `web/` mounted last. |
| Risk model | `kavach/risk.py` | 12 features; `synth_dataset()` trains `RiskModel` at import; `RiskModel.score()` returns score, band, reasons; `payee_profile()` directory; `risk_model` singleton. |
| LLM client | `kavach/llm.py` | Ordered provider chain, per-target cooldown, stats, `<think>` stripping, lenient JSON parsing; returns `None` rather than raising. |
| Signals | `kavach/signals.py` | Eight conversation signals with fixed bilingual weights and labels; `weight_for()`, `label_for()`. |
| Agent | `kavach/agent.py` | `CheckAgent.start()` / `.answer()` / `.redteam()`; keyword extractor, LLM extraction merge, log-odds update, question plan, stop rules; `agent` singleton. |
| Guardrail | `kavach/guardrail.py` | `RULES` (G1–G7), `check()`, `safe_replacement()`, import-time `self_check()`. |
| Decision | `kavach/decision.py` | `decide()` maps posterior to release/hold/block; `HEADLINES`, `FINAL` templates; `speech()`, `infer_typology()`. |
| Audit | `kavach/audit.py` | `AuditLog.append()` / `.events()` / `.verify()` / `.reset()`; sha256 over canonical JSON; `audit` singleton. |
| Config | `kavach/config.py` | Frozen `Settings` dataclass read from environment and optional `.env`; `settings` singleton. |
| Voice API | `voice/server.py` | Five `/voice/*` endpoints, 3 MB audio cap, CORS allowlist, mounts `web/`; `main()` binds 127.0.0.1:8010. |
| Voice sessions | `voice/session.py` | `VoiceSession`, `VoiceRegistry` (in memory, 30-minute TTL), voice scenarios, transcript. |
| Speech services | `voice/services.py`, `voice/audio.py` | Pipecat `WhisperSTTService` and `PiperTTSService` factories; `decode_to_pcm16()`, `pcm16_to_wav()`. |

The UI has no build step: plain HTML/CSS/JS served by the same FastAPI process on each port.

## 2. Data flow: assess → check → decision → audit

**2.1 Assess** (`POST /api/payments/assess`, `kavach/api.py`)
1. `payee_profile()` looks the VPA up in the demo directory; an unknown VPA gets a deterministic
   profile derived from its sha256.
2. `risk_model.score()` featurises amount, payee and phone context, standardises, and computes
   reasons as per-feature log-odds against the median **genuine** payment, not the dataset mean.
3. The endpoint stores the payment in memory, increments metrics, appends a `payment_assessed`
   audit event, and returns `risk_score`, `band`, `action` (`release` below the voice-check
   threshold of 0.35, otherwise `voice_check`), ranked `reasons`, model name and latency.

**2.2 Check** (`POST /api/checks/start`, then `/api/checks/{id}/answer`)
1. `CheckAgent.start()` seeds a `Check` from the payment's `risk_score` as the prior, writes
   `check_started`, picks the first topic (`on_call`) and asks it.
2. On each answer: `keyword_signals()` runs a deterministic Hindi/Hinglish/English regex pass;
   `_extract()` asks the LLM for a JSON signal object; `merge_signals()` keeps a keyword-certain
   signal and accepts an LLM `false` only for the topic actually asked.
3. `_update()` adds each newly known signal's fixed weight to the logit, caps total risk reduction
   at `MAX_NEGATIVE_LOG_ODDS = 3.0`, credits "knows payee" at 0.4× while a call is instructing the
   payment, and floors the posterior at the block threshold when the prior was already critical.
   The response carries `signals`, `signal_updates`, `posterior` and the next `utterance`.
4. Stop rules (`_finished()`): four answers; or two answers and posterior ≥ 0.95; or one answer and
   posterior ≤ 0.15. On stop, `decision.decide()` runs, `decision.speech()` produces the final
   sentence, the guardrail gates it, and a `decision` event is written.

**2.3 Decision** (`kavach/decision.py`)
`decide()` compares the posterior against `release_below` (0.30) and `block_above` (0.75); between
the two is a hold. It names a typology from the signals (authority, credentials, reward, family
impersonation, secrecy+call, else unknown), selects one bilingual headline, and builds an
explanation of up to four bullets from the raising signals and risk reasons (a release uses lowering
evidence and is padded to at least two lines).
`trusted_contact_alerted` is true only for a block; `hold_minutes` is set only for a hold.

**2.4 Audit** (`kavach/audit.py`)
Every event is appended in one transaction: `hash = sha256(canonical_json({seq, ts, type,
payment_id, check_id, summary, data, prev_hash}))` over sorted-key, compact JSON, with genesis
`"0"*64` (an empty `prev_hash` starts the chain). Five event types are written
in practice: `payment_assessed`, `check_started`, `answer_scored`, `guardrail_blocked`,
`decision`. `GET /api/audit` returns newest-first rows plus `chain_valid` from a full re-hash;
`.verify()` returns false if any row was edited, removed or re-ordered (tested in
`tests/test_audit.py`). `.reset()` clears the table and is exposed as the demo-only
`POST /api/demo/reset`.

## 3. Trust boundaries

| # | Boundary | What crosses it | Controls in the prototype |
|---|---|---|---|
| B1 | Browser ↔ FastAPI (both ports) | Payment fields, answers, forced red-team replies, audio, JSON responses | Loopback only; **no authentication or authorisation**; the voice service has a CORS allowlist for `127.0.0.1:8000`, `localhost:8000` and `127.0.0.1:8127`. Demo only; never expose these ports. |
| B2 | Server ↔ LLM provider | Prompt text: question goal, developer draft, the user's answer, amount, payee display name, the user's first name | Keys are read server-side from the environment (`kavach/config.py`) and never sent to the browser. The response is untrusted: parsed leniently, validated by `_valid_question()` for questions, and every sentence passes the guardrail before it is spoken. |
| B3 | Server ↔ audit database | Hash-chained event rows in `data/audit.db` | Same host and filesystem; the chain is **tamper-evident, not tamper-proof** — anyone with the file can delete it. `verify()` detects edits; `reset()` destroys evidence and is unauthenticated. |
| B4 | Voice service ↔ browser | Audio (base64 WAV/WebM), transcript, signals | Audio is decoded, transcribed and discarded; only the transcript and signals stay in memory (`voice/README.md`, confirmed in `voice/server.py`). No audio reaches the audit log. |
| B5 | Prototype ↔ real payment rails | Nothing | No Paytm/NPCI/PSP connection, no PIN handling, no money movement. The "trusted contact alert" is simulated in the decision object and log only. |

The browser never receives provider keys, the audit DB path or system prompts.

## 4. Determinism rules

1. **The LLM never decides.** It converts an answer into a fixed signal object and phrases a
   question. The posterior is `sigmoid(logit(prior) + Σ fixed weights)` in `kavach/agent.py`; the
   action is a threshold lookup in `kavach/decision.py`. Remove every provider and a check still
   ends in release, hold or block.
2. **The signal weights are one table.** `kavach/signals.py` holds every weight and bilingual label;
   the agent never invents a weight.
3. **The guardrail is code.** `kavach/guardrail.py` runs G1–G7 with clause-aware negation (strong
   vs weak, and post-verbal Hindi negation) and no model. `self_check()` at import fails the process
   if any safe template trips its own rules; the suite also asserts all 12 templates pass.
4. **The decision sentence is a table.** `HEADLINES` and `FINAL` in `kavach/decision.py` are chosen
   by action and typology; the final turn reports `agent.role = "decision-policy"` and never an LLM.
5. **Answers can raise risk more easily than lower it.** Total reduction is capped at 3.0 log-odds,
   the payee credit is 0.4× during a live call, and a critical-band prior keeps the posterior at or
   above 0.75, so a coached "no" cannot turn a critical payment into a release.
6. **Thresholds are configuration, not code edits.** `KAVACH_VOICE_THRESHOLD`, `KAVACH_RELEASE_BELOW`,
   `KAVACH_BLOCK_ABOVE`, `KAVACH_HOLD_MINUTES`, `KAVACH_MAX_TURNS` in `kavach/config.py`.
7. **Offline is deterministic and network-free.** `KAVACH_OFFLINE=1` makes `llm.complete()` return
   `None`, so the keyword extractor and templates are used; two eval runs produced identical
   decisions (docs/EVAL_REPORT.md §1).

## 5. Voice pipeline (Pipecat → Whisper → CheckAgent → Piper)

```
web/voice.html (MediaRecorder, WebM/Opus)
   │  POST /voice/turns  {session_id, audio_b64}   (or {session_id, text} for typed input)
   ▼
voice/server.py  ──► voice/audio.py: decode_to_pcm16() → 16 kHz mono PCM16 via PyAV/FFmpeg
   │                 (3 MB cap, base64 validated, 400 on failure)
   ▼
voice/services.py: transcribe() → Pipecat WhisperSTTService, faster-whisper "small",
   │                              language pinned to the session (hi or en)
   ▼
voice/session.py: VoiceRegistry.turn() ──► kavach.agent.CheckAgent.answer()
   │                                         (same risk/signals/guardrail/decision/audit code)
   ▼
voice/services.py: synthesize() → Pipecat PiperTTSService (hi_IN-priyamvada / en_US-amy)
   ▼
voice/audio.py: pcm16_to_wav() ──► {transcript, reply{text, audio_b64, sample_rate 22050},
                                     signals, signal_updates, posterior, turn, done, decision}
```

Sessions live in `VoiceRegistry.sessions`; a session is purged once 30 minutes have passed since it
was created, and the purge runs only when the next session is created (`voice/session.py`). There is
one `CheckAgent` per registry, and the same audit database as the text demo. `docs/VOICE_API.md` is the strict contract; error codes
are 400 (bad input/base64/size/scenario/empty text), 404 (unknown session), 409 (finished), 422 (no
speech recognised) and 500 (decoder/engine error). The service is HTTP-per-utterance: no WebRTC,
barge-in or continuous VAD in this build.

## 6. Module interfaces

| From → to | Interface | Shape |
|---|---|---|
| `kavach/api.py` → `kavach/risk.py` | `payee_profile(vpa, name)`, `risk_model.score(amount, payee, ctx, *, usual_amount, hour, note, lang)` | `PayeeProfile`, `{risk_score, logit, band, reasons[], model}` |
| `kavach/api.py` → `kavach/agent.py` | `await agent.start(payment, lang, user)`, `await agent.answer(check_id, text)`, `agent.redteam(check_id, forced_reply)` | Check response with `utterance`, `posterior`, `signals`, `guardrail`, optional `decision` |
| `kavach/agent.py` → `kavach/llm.py` | `await llm.complete(system, user, max_tokens=…)`, `await llm.complete_json(…)` | `LLMResult(text, model, provider, latency_ms, fallback)` or `None` |
| `kavach/agent.py` → `kavach/guardrail.py` | `guardrail.check(text, ctx)`, `safe_replacement(intent, lang)` | `{passed, rules_fired[{id,label,evidence}], original}` |
| `kavach/agent.py` → `kavach/decision.py` | `decide(posterior=…, prior=…, lang=…, signals=…, reasons=…)`, `speech(action, lang)` | `{action, posterior, headline, explanation[], trusted_contact_alerted, hold_minutes, typology, prior}` |
| All writers → `kavach/audit.py` | `audit.append(type, *, payment_id, check_id, summary, data)` | Event dict with `seq`, `ts`, `prev_hash`, `hash` |
| `voice/session.py` → `kavach/agent.py`, `kavach/risk.py` | Direct Python imports, no HTTP hop | Same responses as the text API |
| `web/app.js`, `web/voice-app.js` → APIs | `fetch` JSON; console polls audit/metrics every 2 s, health every 10 s | See API_CONTRACT.md, VOICE_API.md |

## 7. Failure modes and fallbacks

| Failure | Detection | Behaviour | Status |
|---|---|---|---|
| No provider key, or `KAVACH_OFFLINE=1` | `LLMClient.mode == "offline"` | `complete()` returns `None`; keyword extractor + templates; risk, posterior, decision and audit unaffected | VERIFIED offline suite/eval |
| One model fails (HTTP error, timeout, empty content) | `_openai_compat()` catch | Target put on cooldown `KAVACH_LLM_COOLDOWN_S` (60 s); next target tried; `fallback` flagged | VERIFIED by reading `kavach/llm.py`; live test DOCUMENTED |
| Every provider fails | chain exhausted | `None` → template question, keyword signals; the check still reaches a decision | VERIFIED offline |
| Malformed JSON from the extractor | `parse_json()` returns `None` | Keyword-only signals for that turn | VERIFIED by reading `kavach/llm.py` |
| LLM writes an answer, not a question, or the wrong script | `_valid_question()` | Draft template is used instead | VERIFIED by reading `kavach/agent.py` |
| Unsafe agent sentence | `guardrail.check()` fails | Safe template in the same language is spoken; `guardrail_blocked` audit event with rules and evidence | VERIFIED via red-team path |
| Guardrail templates unsafe after an edit | `self_check()` at import | Process refuses to start (fail-loud) | VERIFIED by reading `kavach/guardrail.py` |
| Unknown payment/check, empty answer, finished check | API guards | 404 / 409 / 422 as documented | 404 VERIFIED in `tests/test_api.py`; the 409/422 branches are implemented but have no HTTP test |
| Voice deps missing (e.g. Python 3.15) | lazy imports in `voice/services.py`, `voice/audio.py` | Text demo unaffected; the voice service answers `/voice/health` but fails on the first audio turn | ASSUMED from code; voice deps absent on this machine today |
| Audit DB unwritable or locked | `sqlite3` raises | No handler in `kavach/api.py`, so the request fails (500) — the audit log is on the critical path | ASSUMED from reading the code; not exercised |
| Two services write the same audit DB | SQLite locking | Serialised writes with `timeout=10`; a demo-only contention risk when both pages are used at once | ASSUMED; not load-tested |

The design intent in CASE_STUDY.md §9 is a fail-safe bias (hold, not release) when evidence is missing. In the shipped code the concrete protections are the critical-prior floor, the 3.0 cap on risk reduction, and the fact that provider failure removes evidence rather than adding reassurance.

## 8. Documentation drift observed while writing this page

These inconsistencies were found while writing this page and **fixed in the same session** (16 Dec 2026).
The current code and docs now agree on each row.

| Claim that was wrong | Where it appeared | Fix applied |
|---|---|---|
| "11 features" | `README.md` (architecture and "what is real") | README now says **12** (`known_biller` was added). |
| "seven signals" | `README.md` architecture diagram | README now says **eight** (`third_party_claims_family` is the newest). |
| "two preset scenarios" | `docs/CASE_STUDY.md` §4.3 | CASE_STUDY now lists all **four** scenarios (`kavach/api.py`). |
| "89 passed, 1 skipped" | `README.md`, `docs/SHIP_CHECKLIST.md` | Both now say **94 passed, 1 skipped** (95 collected). |
| Voice threshold hard-coded | `voice/session.py` line 103 used 0.35 | Now uses `settings.voice_check_threshold`, like the text API. |
| 409/422 branches had no HTTP test | `tests/test_api.py` | Two tests added: a finished check returns 409, invalid bodies return 422. |

`docs/PROJECT_OVERVIEW.md` and `docs/DEPLOYMENT_GUIDE.md` are the companion pages.
