# Open-source research register — Kavach

**Owner:** open-source research task (task-6) · **Written:** 16 December 2026 · **File scope:** this file only.
**Evidence cut-off:** every repository, licence and version below was fetched directly on **16 Dec 2026, 11:15–11:45 IST** (GitHub REST API, the repository's raw `LICENSE`, and the PyPI JSON API). Nothing here is quoted from memory.

**Labels used throughout**

- **VERIFIED** — I fetched the artefact in this session and read the value (licence file, `requires_python`, last push, version).
- **DOCUMENTED** — stated by the project's own docs/README, not independently reproduced by me.
- **ASSUMED** — reasoned from package metadata or from the repository's own claims, but not tested here.
- **UNKNOWN** — could not be established; do not quote as fact.

---

## 1. Decision summary

**Counts: 9 ADOPTED · 21 EVALUATE · 15 REJECTED across 45 candidates.** One decision per table row; the row is the unit, so a framework and its model can differ.

**What Kavach already reuses (all VERIFIED in this repository):**

| Component | What is in the repo | Licence of that dependency |
|---|---|---|
| Voice orchestration | `voice/services.py` builds Pipecat `WhisperSTTService` and `PiperTTSService` | Pipecat **BSD-2-Clause** |
| Speech-to-text | `faster-whisper` `small` + `int8`, pinned per session language | **MIT** |
| Text-to-speech | `piper-tts` with `hi_IN-priyamvada-medium` / `en_US-amy-medium` | **GPL-3.0-or-later** (see §5 — this is the one licence problem in the repo) |
| Explainable scoring | `kavach/risk.py` logistic regression, 11 features | scikit-learn **BSD-3-Clause** |
| Guardrail | `kavach/guardrail.py` G1–G7, deterministic, 12 safe templates | own code (no dependency) |
| Tamper-evident log | `kavach/audit.py` sha256 over canonical JSON in SQLite | own code + `hashlib`/`sqlite3` (PSF) |
| Scenario data | `kavach/risk.py` synthetic generator, 12,000 rows, seeded | own code |

**What it should adopt next, in priority order:**

1. **`fairlearn`** (MIT, Python ≥3.11) — the single highest-value adoption. The evaluation in `docs/EVAL_REPORT.md` already flags the honest weaknesses: priors saturate at 1.000, the biller rule was tuned in-sample, and every headline number is synthetic. A decision system that holds or blocks a payment needs **disaggregated error rates** (per language `hi`/`en`, per amount band, per typology) rather than one aggregate. `fairlearn` computes exactly that from the rows `eval/results.json` already contains, in pure Python, on the demo's Python 3.15.
2. **`jiwer`** (Apache-2.0) — makes the Hindi/English STT quality claim measurable instead of anecdotal. `voice/services.py` already records local timing experiments (`small+int8` 3.2 s vs 5.0 s default, VERIFIED in the docstring) but there is **no WER number anywhere in the repo**. `jiwer` plus a dozen hand-transcribed clips turns that into one.
3. **`presidio`** (MIT) — the PII scrubber for the audit log, deferred today (see §7) because data is synthetic and it needs Python <3.15.

**What it should NOT adopt before the pilot:**

- **`SDV`** — now **BUSL-1.1**, not open source (§12).
- **`rhasspy/piper`** — archived; the maintained `piper-tts` wheel is **GPL-3.0-or-later** (§5), which changes the licence story of the whole public repo.
- **`promptfoo`** — Node/TypeScript; this repo has no Node toolchain and does not need one for a 300-scenario offline run.
- **Any hosted moderation or guardrail API** — the guardrail must stay offline, deterministic and auditable; a network classifier in the safety path is the one thing the architecture forbids.

---

## 2. The Python version constraint, up front

The demo venv is **3.15.2**; the voice venv is **3.13** (`voice/README.md`, DOCUMENTED). This table is the `requires_python` from each package's PyPI metadata (VERIFIED) and it decides half the decisions below.

| Package | `requires_python` | Runs on the demo venv (3.15)? |
|---|---|---|
| `pipecat-ai` 1.18.0 | `>=3.11` | **UNKNOWN** — no upper bound published, but the repo deliberately uses a 3.13 venv, so 3.15 is untested by us |
| `faster-whisper` 1.2.1 | `>=3.9` | yes |
| `piper-tts` 1.9.2 | `>=3.9` | yes |
| `presidio-analyzer` 2.2.366 | `<3.15,>=3.11` | **no** |
| `nemoguardrails` 0.25.0 | `<3.14,>=3.11` | **no** |
| `guardrails-ai` 0.11.0 | `<3.14,>=3.10` | **no** |
| `deepeval` 4.3.7 | `<4.0,>=3.10` | yes |
| `shap` 0.54.1 | `>=3.12` | yes |
| `fairlearn` 0.15.0 | `>=3.11` | yes |
| `jiwer` 4.0.0 | `>=3.8` | yes |
| `kokoro` 0.9.4 | `<3.13,>=3.10` | **no** |
| `sdv` 2.2.0 | `<3.15,>=3.10` | **no** |
| `sigstore` 4.6.0 / `in-toto` 3.1.0 | `>=3.11` / `>=3.9` | yes |

---

## 3. Voice orchestration and WebRTC media

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| [pipecat-ai/pipecat](https://github.com/pipecat-ai/pipecat) — 17.8k★ | **BSD-2-Clause** (PyPI `license_expression`, VERIFIED) | v1.18.0, pushed 15 Dec 2026 | `>=3.11` | **ADOPTED** — already the orchestration layer in `voice/` |
| [livekit/agents](https://github.com/livekit/agents) — 15.6k★ | **Apache-2.0** | v1.9.3, pushed 16 Dec 2026 | `>=3.10,<3.16` | **EVALUATE** — the media layer for a real-time call, not needed for one-utterance-per-request |
| Daily / SmallWebRTC transports | per-vendor | — | — | **UNKNOWN** — not researched; Pipecat's own docs (DOCUMENTED) list them as transports |

**Fit:** Pipecat is transport-agnostic, so the same STT→agent→TTS processors can move from the current HTTP request transport to WebRTC without rewriting `kavach.agent`. That is the only reason the barge-in/VAD gap in `voice/README.md` is a roadmap item rather than a rewrite.
**Integration point:** `voice/services.py` (`_whisper()`, `_piper()`) is the single swap point; nothing in `kavach/` imports Pipecat.
**Limitation:** the local CPU pipeline is 3.2 s per Hindi clip end to end (VERIFIED in the `voice/services.py` docstring), already over the under-3-seconds target in `.paul/PROJECT.md`. LiveKit does not fix that; a hosted STT does.

## 4. Local speech-to-text

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) — 27.5k★ | **MIT** | v1.2.1, pushed 25 Nov 2026 | `>=3.9` | **ADOPTED** — `small` + `int8`, offline CPU |
| [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) — 56.1k★ | **MIT** | pushed 11 Dec 2026 | C++ (bindings) | **EVALUATE** — mobile/on-device path once the check moves onto the phone; not worth a binding today |
| [ai4bharat/indic-conformer-600m-multilingual](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual) | **MIT** (HF model card, VERIFIED) | last modified 8 Oct 2026, 191k downloads | — | **EVALUATE** — Indic-trained Conformer; the credible accuracy upgrade for Hindi, at ~600M params |
| [openai/whisper](https://github.com/openai/whisper) — 114.9k★ | **MIT** | pushed 31 Aug 2026 | `>=3.9` | **REJECTED** as a runtime dependency — reference implementation, slower than `faster-whisper` on CPU (DOCUMENTED upstream) |

**Why `faster-whisper` is the right current call:** it is the same weights with a CTranslate2 runtime, MIT throughout, and it installs on 3.15. The repo pins the recogniser to the session language because auto-detect answers short Hindi utterances in English (DOCUMENTED in `voice/services.py`), and passes an `initial_prompt` of scam vocabulary — a cheap, honest accuracy trick that costs nothing.
**Known gap:** there is **no WER measurement** for either language anywhere in the repository (§10).

## 5. Text-to-speech and Indic voices

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) — 6.6k★, the `piper-tts` wheel | **GPL-3.0-or-later** (PyPI `license`, homepage `piper1-gpl`, VERIFIED) | v1.9.2, pushed 15 Dec 2026 | `>=3.9` | **ADOPTED** with a licence caveat (below) |
| [rhasspy/piper](https://github.com/rhasspy/piper) — 11.3k★ | MIT | pushed 26 Aug 2025, **archived** | — | **REJECTED** — superseded; the repo is read-only |
| [hexgrad/kokoro](https://github.com/hexgrad/kokoro) + [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | **Apache-2.0** (model card) | repo pushed 6 Aug 2025; 14.0M downloads | `<3.13` | **REJECTED** — fast and small, but the Python package caps at 3.12 and the voices are English-first; no Hindi voice |
| [coqui-ai/TTS](https://github.com/coqui-ai/TTS) — 46.3k★ | **MPL-2.0** | pushed 16 Aug 2024, no release since | — | **REJECTED** — effectively unmaintained, no Indic voice quality story |
| [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) — 16.6k★ | **Apache-2.0** | v2.0.4, pushed 16 Dec 2026 | `>=3.7` | **EVALUATE** — the Apache-2.0 fallback if the Piper licence cannot be carried; on-device, has VITS/Piper-derived voices |
| Sarvam AI (hosted Indic STT/TTS) | **UNKNOWN** (commercial API) | — | — | **EVALUATE** — the production path named in `README.md`; needs a DPDP/residency review first |
| [Bhashini](https://bhashini.gov.in) (govt. ULCA platform) | **UNKNOWN** — the site is JavaScript-only and returned no licence text (VERIFIED: 773 bytes, "enable JavaScript") | — | — | **EVALUATE** — the sovereign option; onboarding and terms unreachable without an account |
| NVIDIA Riva (self-hosted ASR/TTS) | commercial, per-GPU licence, **UNKNOWN** text | — | — | **REJECTED** — heavyweight for a hackathon; named only as a swap target |

**The licence problem, stated plainly.** The `piper-tts` wheel installed by `voice/requirements.txt` resolves **GPL-3.0-or-later** from `piper1-gpl`. The MIT-era `rhasspy/piper` repository is archived (VERIFIED: `archived: true`, last push 26 Aug 2025). Kavach distributes the voice service in the same public repository, so this is a **distribution question, not a demo question**: GPL-3.0 obligations reach the code that imports it. Two clean routes — (a) keep Piper but state the GPL-3.0 terms for `voice/` in the README, or (b) move to `sherpa-onnx` (Apache-2.0) before any pilot ships the voice surface. **Do not** describe the repo as uniformly permissive until one of those is chosen.
**Voice-model licences:** each Piper voice (`hi_IN-priyamvada-medium`, `en_US-amy-medium`) carries its own card on Hugging Face, and I did **not** verify either one — **UNKNOWN**, flag for the pilot checklist.

## 6. Guardrails and moderation frameworks

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| **Kavach G1–G7** (`kavach/guardrail.py`) | own code | this repo | 3.15 | **ADOPTED** — deterministic, bilingual, 0 substitutions over 759 agent turns (MEASURED) |
| [NVIDIA-NeMo/Guardrails](https://github.com/NVIDIA-NeMo/Guardrails) — 7.7k★ | **Apache-2.0** (`LICENSE.md` SPDX header, VERIFIED) | v0.25.0, pushed 15 Dec 2026 | `>=3.11,<3.14` | **EVALUATE** — Colang dialogue rails are a real fit for "what the agent may say", but not on 3.15 |
| [guardrails-ai/guardrails](https://github.com/guardrails-ai/guardrails) — 7.7k★ | **Apache-2.0** | v0.11.0, pushed 15 Dec 2026 | `>=3.10,<3.14` | **EVALUATE** — validators are useful for output schemas; again blocked on 3.15 |
| OpenAI moderation (`omni-moderation`) | proprietary API | — | — | **REJECTED** — network call in the safety path, no Hindi/Hinglish guarantees, not auditable offline |
| [nvidia/llama-3.1-nemoguard-8b-content-safety](https://huggingface.co/nvidia/llama-3.1-nemoguard-8b-content-safety) | **`license: "other"`** — NVIDIA Open Model Licence tag, **not OSI** (VERIFIED) | last modified unknown, 265 downloads | — | **REJECTED** — a non-OSI model licence plus a GPU dependency for a rule set that currently costs microseconds |

**The comparison that matters:** a classifier guardrail answers "does this feel unsafe?" with a score; G1–G7 answers "did the agent promise a refund?" with a named rule and an evidence string. The second is the only kind an auditor can accept from a system that also holds money — and the eval proves the point: **33/33 unsafe blocked, 17/17 benign passed, 0 false alarms** (MEASURED, `docs/EVAL_REPORT.md` §6). The frameworks above are worth revisiting only for *dialogue-flow* enforcement, which G1–G7 does not attempt.

## 7. PII redaction for the audit log

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| [microsoft/presidio](https://github.com/microsoft/presidio) (now `data-privacy-stack/presidio`) — 12.3k★ | **MIT** | `presidio-analyzer` 2.2.366, pushed 13 Dec 2026 | `>=3.11,<3.15` | **EVALUATE** — the scrubber to add when the log holds real text; not installable on the demo venv |
| [fastino-ai/GLiNER2](https://github.com/fastino-ai/GLiNER2) — 2.5k★ | **Apache-2.0** | `gliner2` 2.2.0, pushed 11 Dec 2026 | `>=3.10` | **EVALUATE** — zero-shot PII spans, lighter than Presidio's spaCy stack |
| `gliner2-pii` (trialled here) | — | — | — | **REJECTED for now** — it returned **HTTP 422** during the build (`docs/SHIP_CHECKLIST.md` line 170, VERIFIED in-repo) and was never debugged |
| Regex/allow-list scrubbing (own) | own code | — | — | **EVALUATE** — for VPA, account numbers, phone numbers a 30-line pattern set is enough before the pilot |

**Why this is not urgent:** the audit log stores structured signals, not raw audio or free text (`docs/VOICE_API.md`, DOCUMENTED), and all data is synthetic. It becomes urgent the moment a real user's transcript is written — i.e. at the pilot gate, not at submission.

## 8. Explainable scoring and model-risk tooling

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| [scikit-learn](https://github.com/scikit-learn/scikit-learn) — logistic regression | **BSD-3-Clause** | 1.10.0 | `>=3.12` | **ADOPTED** — the model is chosen *because* its score decomposes per feature |
| [shap/shap](https://github.com/shap/shap) — 25.9k★ | **MIT** | 0.54.1, pushed 13 Dec 2026 | `>=3.12` | **EVALUATE** — for post-hoc attribution if the model ever moves off a linear form; redundant today |
| [interpretml/interpret](https://github.com/interpretml/interpret) — 7.0k★ | **MIT** | pushed 14 Dec 2026 | — | **EVALUATE** — EBM is the natural upgrade path if a non-linear model is ever needed and explanations must survive |
| [fairlearn/fairlearn](https://github.com/fairlearn/fairlearn) — 2.3k★ | **MIT** | 0.15.0, pushed 15 Dec 2026 | `>=3.11` | **EVALUATE → adopt next** — disaggregated error metrics and threshold sweeps over `eval/results.json` |

**Honest reading of the trade-off:** `kavach/risk.py` already gives one signed log-odds number per feature, which is more legible than SHAP values computed on top of an opaque model — adding SHAP now would be a second explanation of the same linear score, not a better one. `fairlearn` is different in kind: it answers a question the repo cannot currently answer at all — *does the false-release rate differ between Hindi and English users, or between ₹500 and ₹48,000 payments?* For a system whose harm is asymmetric (a missed scam costs the user money; a false block costs a conversion), a single aggregate 150/150 hides exactly the number a pilot needs.

## 9. Evaluation harnesses for the offline runs

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| Own harness (`eval/run_eval.py`) | own code | this repo | 3.15 | **ADOPTED** — 300 scenarios, 50 red-team cases, 2 determinism passes, 1,059 audit events (MEASURED) |
| [confident-ai/deepeval](https://github.com/confident-ai/deepeval) — 20.3k★ | **Apache-2.0** | v4.3.7, pushed 15 Dec 2026 | `<4.0,>=3.10` | **EVALUATE** — pytest-native assertions would suit the suite; the metrics are LLM-judged, which the offline run cannot use |
| [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) — 28.5k★ | **MIT** | pushed 16 Dec 2026 | Node/TS | **REJECTED** — a second language toolchain for a repo that has no build step |
| [vibrantlabsai/ragas](https://github.com/vibrantlabsai/ragas) — 16.6k★ | **Apache-2.0** | v0.4.4, pushed 14 Nov 2026 | `>=3.9` | **REJECTED** — retrieval/RAG metrics; Kavach has no retrieval step |

**Why the bespoke harness wins here:** the eval already asserts the things that matter on this product — action vs label, per-typology detection, guardrail precision/recall, determinism across two full passes, and a re-hashed audit chain. A generic harness would add a dependency and a Node toolchain without adding a single new assertion. If the team wants CI ergonomics later, `deepeval` is the cheapest path because it is pytest-shaped.

## 10. Speech and voice evaluation

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| [jiwer](https://pypi.org/project/jiwer/) | **Apache-2.0** (PyPI `license_expression`) | 4.0.0 | `>=3.8` | **EVALUATE → adopt next** — WER/CER in ~10 lines, the missing measurement (§4) |
| [AI4Bharat/IndicSUPERB](https://github.com/AI4Bharat/IndicSUPERB) | **Apache-2.0** | pushed 9 Apr 2025, 17★ | — | **EVALUATE** — the public Hindi/Indic benchmark to *report against*; a reference, never a dependency |
| `whisper-normalizer` (Indic text normalisation before WER) | **UNKNOWN** — no licence field in its PyPI metadata (VERIFIED absent) | 1.0.1, `>=3.11` | `>=3.11` | **EVALUATE only after its licence is confirmed** |
| Browser Web Speech API (`web/voice.js`) | vendor terms, not OSS | — | — | **ADOPTED as-is** for the text demo — zero install, but no WER and no offline guarantee |

**The gap this closes:** the pitch claims Hindi and English speech ("voice service verified with Hindi/English audio", VERIFIED by round trip), but no number states *how often the transcript is right*. Three columns would make it honest: clips, model, WER per language. Until then the claim should stay "verified round trip", not "accurate".

## 11. Audit and tamper-evidence

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| `kavach/audit.py` sha256 chain | own code | this repo | 3.15 | **ADOPTED** — `verify()` returns False on any edited row (tested), 1,059 events, 0 broken chains |
| [in-toto/in-toto](https://github.com/in-toto/in-toto) — 1.1k★ | **Apache-2.0** (`LICENSE` header, VERIFIED; GitHub reports NOASSERTION) | v3.1.0, pushed 27 Aug 2026 | `>=3.9` | **EVALUATE** — supply-chain attestations for the artefact, a different problem from an event log |
| [sigstore/sigstore-python](https://github.com/sigstore/sigstore-python) — 344★ | **Apache-2.0** (`LICENSE` full text, VERIFIED) | v4.6.0, pushed 11 Dec 2026 | `>=3.11` | **EVALUATE** — sign the release and the eval artefact; needs a network/fulcio trust root |
| [codenotary/immudb](https://github.com/codenotary/immudb) — 9.1k★ | **UNKNOWN** — GitHub reports NOASSERTION and the license file was not read | pushed 15 Dec 2026 | — | **REJECTED** — a second service to operate for a guarantee a 90-line chain already gives |
| [google/trillian](https://github.com/google/trillian) — 3.8k★ | **Apache-2.0** | pushed 8 Dec 2026 | Go | **REJECTED** — Merkle transparency logs are the right long-term answer for a bank, not for a two-week prototype |

**What the current chain does and does not prove:** any edit to an existing row breaks `verify()` (tested). It does **not** stop an attacker who can rewrite the whole database *and* the code that appends to it, because there is no external witness. The honest escalation path is: hash-chain now → periodic digest to an append-only external store → transparency log (Trillian/in-toto) when a PSP is the operator. Say that in the architecture doc rather than claiming immutability.

## 12. UPI/fraud domain references and synthetic data generators

| Candidate | Licence | Latest / last push | Python | Decision |
|---|---|---|---|---|
| `kavach/risk.py` generator (12k rows, 4 scam families, 1% label noise) | own code | this repo | 3.15 | **ADOPTED** — deterministic, seeded, honest about being synthetic |
| MuleHunter.ai (RBIH mule-account model) | **UNKNOWN / not open source** — `mulehunter.ai` did not resolve, `rbihub.in` returns a JavaScript shell with no text (VERIFIED both), and a GitHub search for "mulehunter" returns 10 repos, all unaffiliated hobby projects with **0★ and no licence** (VERIFIED) | — | — | **REJECTED** as a dependency; keep as a **reference design** in the pitch |
| [sdv-dev/SDV](https://github.com/sdv-dev/SDV) — 3.6k★ | **BUSL-1.1** (full `LICENSE` read, VERIFIED) — change licence MIT four years after each release; **not** an open-source licence today | v2.2.0, pushed 14 Dec 2026 | `<3.15,>=3.10` | **REJECTED** — a "no Synthetic Data Service" grant plus a Python cap is wrong for a public hackathon repo |
| [vanderschaarlab/synthcity](https://github.com/vanderschaarlab/synthcity) — 704★ | **Apache-2.0** | v0.2.12, pushed 21 Apr 2026 | `>=3.9` | **EVALUATE** — usable; low activity, but the only permissively licensed tabular generator checked |
| Public UPI/fraud datasets | **UNKNOWN** | — | — | **REJECTED as unavailable in this pass** — no dataset with a verifiable licence was located; do not cite one |
| RBI 1-hour hold discussion paper (Apr 2026) | public regulatory document | — | — | **DOCUMENTED** in `docs/CASE_STUDY.md` and independently checked in `docs/FACT_CHECK.md` |

**Why a synthetic generator is still the right answer for the deadline:** swapping in SDV or synthcity would produce *more realistic* columns but *less controlled* labels, and the eval's whole value is that the failure it analyses (the biller rule, §7.2 of the eval report) is reproducible. A held-out real set is the next test, not a better generator.

---

## 13. Licence hygiene — the four findings to act on

1. **`piper-tts` is GPL-3.0-or-later, not MIT.** The MIT `rhasspy/piper` repo is archived; the wheel that `voice/requirements.txt` installs points at `piper1-gpl` (VERIFIED: PyPI `license`, homepage). Decide before making the repo public as "permissive".
2. **`SDV` is BUSL-1.1**, despite its long MIT history. A line in a dependencies table would be a licence error.
3. **The NeMo Guard model is `license: other`** (NVIDIA Open Model Licence), not Apache-2.0 like the guardrails *framework* of the same name. Two different things, two different licences.
4. **Two candidates carry no verifiable licence at all**: `whisper-normalizer` (absent from PyPI metadata) and `immudb` (NOASSERTION). Neither should enter `requirements.txt` until read.

## 14. What I could not establish (UNKNOWN — do not quote)

- Licence and terms for **Bhashini/ULCA**, **Sarvam AI**, and **NVIDIA Riva** — all three are onboarding-gated; the Bhashini landing page served no text (773 bytes of a JavaScript app).
- The **licence of the two specific Piper voices** (`hi_IN-priyamvada-medium`, `en_US-amy-medium`) — per-voice cards not read.
- Whether **Pipecat 1.18.0 actually installs on Python 3.15** — the metadata allows it, the repo uses 3.13, and I installed nothing (task rule: no network installs).
- Any **official MuleHunter.ai** repository or paper — no source resolved from the official domains.
- **Release dates** beyond "last push" for repos whose release pages I did not read (whisper.cpp, interpret, synthcity, immudb).
- A **Hindi WER number** for any of the STT options — no measurement exists in this repo or in this research pass.

## 15. Next actions (small, dated, owner-agnostic)

| # | Action | Why | Effort |
|---|---|---|---|
| 1 | Add `fairlearn` to `eval/` and print per-language and per-amount-band release/block rates | Closes the biggest defensibility gap before the pilot | ~1 h |
| 2 | Add `jiwer` + 12 hand-transcribed clips, report WER `hi`/`en` in `docs/EVAL_REPORT.md` | Turns "verified round trip" into a number | ~2 h |
| 3 | Resolve the Piper GPL-3.0 question in `README.md` (state the terms) or swap to `sherpa-onnx` | The one licence problem in a public repo | decision, then ~2 h |
| 4 | Put `presidio` behind the pilot gate: redact VPA/phone/account from audit text once real transcripts exist | DPDP, not a demo issue | post-pilot |
| 5 | Note in `docs/ARCHITECTURE.md` that the chain has no external witness | Prevents an "immutable" overclaim | ~15 min |

*All repository metadata above is a snapshot taken on 16 Dec 2026 and will age; the decision columns, not the star counts, are the part worth keeping.*

## 16. Late addition (16 Dec 2026): OpenJarvis

Researched after the main register was written, because it was proposed as a possible voice/agent
stack. Metadata read directly from the GitHub API and the repository's `pyproject.toml`.

| Field | Value |
|---|---|
| Repository | https://github.com/open-jarvis/OpenJarvis |
| What it provides | A local-first personal-AI framework: 8 built-in agents (ReAct, CodeAct, orchestrator, scheduled/continuous), a skills catalog (agentskills.io, imports Hermes/OpenClaw skills), an evaluation harness that treats energy, FLOPs, latency and dollar cost as first-class, TTS digests, tool execution (shell/code/files), a local API server and a browser GUI |
| Licence | **Apache-2.0** (verified from the repo `LICENSE` / GitHub metadata) |
| Maintenance | Very active: 22,084 stars, 5,460 forks, 148 open issues, last push 16 Dec 2026; Stanford Hazy Research / Scaling Intelligence Lab; arXiv 2605.17172 |
| Python | **>=3.11,<3.14** (from `pyproject.toml`) - **incompatible with the demo's Python 3.15** |
| Dependency weight | Heavy: `datasets`, `pyarrow`, `python-telegram-bot`, `posthog`, `nvidia-ml-py`, `lxml`, `openai`, plus a **Rust extension** (maturin) and a **Node 22+ frontend** |
| Maturity | PyPI classifier **Development Status :: 3 - Alpha**; installed via its own uv/Ollama installer |
| Integration strategy considered | (a) replace Pipecat + our agent with OpenJarvis agents; (b) borrow only its eval harness; (c) borrow its skills catalog |
| Decision | **EVALUATE - do not integrate before the deadline.** |

**Why not integrate (a).** Kavach's core promise is that the LLM never decides: risk is a logistic
model, the decision is a table, the guardrail is code. OpenJarvis is an agent-loop framework
(ReAct/CodeAct with tool execution); adopting it would put a non-deterministic planning loop on the
critical path of a payment decision, and require Python <3.14 plus a Rust extension, Node and
Ollama in the demo environment. That is the opposite of the project's constraints.

**Why not (b) or (c) now.** Its evaluation harness measures energy/FLOPs/latency/cost, which is
genuinely interesting for choosing a model, but Kavach already records per-stage latency
(`docs/PERFORMANCE.md`) and has no model-selection search to run. Its skills catalog solves
tool discovery for general assistants; Kavach's tools are one audited API.

**What is worth borrowing.** (1) The local-first default matches Kavach's offline mode - same
principle, implemented independently. (2) Cost/energy as a first-class evaluation axis should appear
in a post-pilot GPU/hosted-STT comparison. (3) Its agent taxonomy is a useful reference if Kavach
ever grows a "talk to the bank" assistant beyond the fixed check.

**Revisit only if** Kavach becomes a general personal-finance assistant rather than a pre-payment
guardrail, and then on a Python 3.13 venv with the heavy dependencies isolated from the demo.
