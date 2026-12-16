# Technical decisions

One line per decision with the alternative that was considered and why it lost. "MEASURED" means the
data is in `docs/EVAL_REPORT.md`, `docs/PERFORMANCE.md` or `docs/bench.json`.

| # | Decision | Alternatives considered | Why this one | Status |
|---|---|---|---|---|
| D1 | Logistic regression for the payment risk score | gradient boosting, random forest, rules | every score decomposes into per-feature log-odds, explainable to user/bank/auditor | shipped |
| D2 | Synthetic data generator (4 scam families, 1% label noise) | public fraud datasets, SDV/synthcity | no real data available; hand-built ranges keep the demo honest and small | shipped; SDV rejected (BUSL-1.1 licence) |
| D3 | Fixed log-odds weights per conversation signal | learned weights, LLM-judged risk | deterministic, auditable, works offline; no training data for conversation turns | shipped |
| D4 | LLMs extract signals and phrase questions, never decide | LLM decides release/hold/block | regulated setting; decisions must be reproducible and explainable | shipped |
| D5 | Deterministic decision sentence (table), not LLM | LLM writes the final sentence | the sentence is the most safety-critical output; a table cannot hallucinate | shipped |
| D6 | Deterministic guardrail G1-G7 in code | NeMo Guardrails, Guardrails AI, moderation model | <1 ms, offline, no extra dependency; frameworks need Python <3.14 and add latency | shipped; frameworks evaluated |
| D7 | sha256 hash-chained SQLite audit | Trillian, immudb, sigstore, in-toto | a demo needs tamper evidence, not a transparency log; zero infrastructure | shipped |
| D8 | SQLite rollback journal (default) | WAL + synchronous=NORMAL | WAL measured **slower** for one-event connections (3.4 ms vs 2.6 ms append) | rejected, reverted |
| D9 | FastAPI + one process serving API and static UI | separate frontend, React build | no build step, one command, works offline; judges can run it | shipped |
| D10 | Pipecat for the voice pipeline | LiveKit Agents, raw WebRTC, browser Web Speech | transport-agnostic, supports the same agents over HTTP/WebRTC later; Pure-Python | shipped (HTTP transport) |
| D11 | faster-whisper local STT | whisper.cpp, Riva, Sarvam, Bhashini | installed and verified in one command, Hindi works, offline for the venue | shipped; hosted providers documented |
| D12 | Whisper `small` with `compute_type=int8` | small default, base int8 | int8 5.0 s -> 3.2 s with the transcript unchanged; base 0.84 s but degraded to romanised Hindi | shipped, MEASURED |
| D13 | Pin STT to the session language | auto-detect | auto-detect translated short Hindi answers into English | shipped, MEASURED |
| D14 | Piper local TTS with an LRU cache | ElevenLabs/HeyGen via Monid, browser TTS | offline, ~0.2 s warm, cached repeats ~0 ms; hosted TTS needs a key and network | shipped; @piper-tts@ is GPL, so `voice/` is GPL |
| D15 | Serve voice page and API on :8010, same origin | cross-origin from :8000 | no CORS in the critical path; the demo can link the two pages | shipped |
| D16 | One utterance per HTTP turn, no WebRTC yet | SmallWebRTC/LiveKit transport with barge-in | deadline; HTTP is testable end-to-end without a media server. Documented as the next step | deferred |
| D17 | Third-party "family friend" signal (+1.2) | rely on the payee-credit gate alone | closed the last evaluated miss; 0/450 genuine answers triggered it | shipped, MEASURED |
| D18 | Payee credit ×0.4 while a caller is instructing the payment | no gate | a coached "he is my son's friend" cannot erase the call signal | shipped, MEASURED |
| D19 | Biller category: mule-payers feature ×0.25 + negative biller weight | do nothing, or add a biller feature only | cleared both false blocks; **tuned in-sample**, stated as such | shipped, MEASURED, caveated |
| D20 | Bare yes/no only answers yes/no questions | topic-based always | "Yes, I know them, they are our regular biller" was read as an authority claim | shipped, MEASURED |
| D21 | Monid used only as a build-time research tool | runtime dependency for search/scrape | no product need; key stays out of the repo; fact check is a one-off | documented |
| D22 | Google Stitch evaluated for UI generation | use it to generate the new UI | no way to verify designs visually at speed; hand-built redesign was faster and testable | rejected for now |
| D23 | MIT for the project, GPL-3.0-or-later for `voice/` | MIT everywhere, or swap piper | piper-tts resolves to GPL-3.0-or-later; the MIT piper repo is archived. Source is public, so GPL compliance is possible; sherpa-onnx (Apache-2.0) is the migration path | shipped |
| D24 | No pickled models / no auto-retraining at runtime | save trained model | training is deterministic at import (~3.6 s); a pickle would add a supply-chain risk for no gain | shipped |
| D25 | OpenJarvis evaluated, not integrated | replace Pipecat+agent with OpenJarvis; borrow its eval harness | Apache-2.0 and excellent, but it is an agent-loop framework (ReAct/CodeAct) requiring Python <3.14, a Rust extension, Node and Ollama; that conflicts with the deterministic-payment-decision constraint | evaluated |

## Open questions for the next phase

1. Swap Piper to **sherpa-onnx** (Apache-2.0) to return `voice/` to MIT, or keep GPL and state it?
2. Add **fairlearn** subgroup error rates and a **held-out** evaluation seed before any accuracy claim.
3. Add **WebRTC transport** (Pipecat + SmallWebRTC/LiveKit) for barge-in; measure first-turn latency.
4. Replace the biller regex with a merchant-category feed from the payee graph when real data exists.
5. Decide whether the audit log should be append-only outside the process (SQLite file permissions,
   external anchoring) for a real pilot.
