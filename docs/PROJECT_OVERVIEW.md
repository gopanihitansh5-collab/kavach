# Kavach — project overview

**AI that checks a risky UPI payment before the money leaves.** Hackathon prototype for the Paytm
Build for India AI Hackathon (Mumbai, 20 December 2026); submission due 16 December 2026. Theme:
Cross-Cutting Plays, *Trust as a product feature*.

Status labels used in this repository: **VERIFIED** (checked against this working tree or a command
run here), **DOCUMENTED** (stated in repo docs, not re-run), **ASSUMED** (design intent with no
evidence), **UNKNOWN** (no evidence either way). This page describes the prototype, not a product.

## 1. The problem

In authorised-push-payment (APP) scams such as **"digital arrest"**, the victim is persuaded to
approve the payment personally. PIN, OTP and device-binding checks therefore all pass: the security
question is no longer *who is paying* but *why*.

- Reported UPI fraud reached **~₹805 crore** up to November FY26. **VERIFIED** by an independent
  news check (two or more named outlets); source detail in [FACT_CHECK.md](FACT_CHECK.md) row 2 and
  [CASE_STUDY.md](CASE_STUDY.md) §2.3.
- Digital-arrest scams cost **₹1,935 crore in 2024**. **VERIFIED** (FACT_CHECK.md row 3).
- The incident counts often quoted alongside those figures (**1.23 lakh** digital-arrest cases,
  **10.64 lakh** UPI incidents) are **UNVERIFIED** in the same check (FACT_CHECK.md rows 4–5).
  Quote the rupee figures, not the counts, unless they are re-checked.
- RBI's April 2026 discussion paper proposes a **blanket 1-hour hold on transfers above ₹10,000**,
  with reconfirmation and a trusted-person route. **VERIFIED** (FACT_CHECK.md row 1; CASE_STUDY §3).

A blanket hold protects everyone by slowing everyone down, including the delivery rider paying a
supplier. Kavach is the risk-based alternative: friction only where the evidence says the payment
is being pushed.

## 2. Users and personas

The personas are **illustrative composites** (CASE_STUDY.md §2.1), not interview findings:

| Persona | Context | Why they matter |
|---|---|---|
| **Kamla Devi, 67, Nashik** | Retired teacher, Hindi/Marathi, pension account; pays groceries and sends money to grandchildren. The demo user in `kavach/api.py`. | A "courier/CBI" call keeps her on a video call, tells her to keep quiet, and she approves the payment herself. She is why Kavach *talks*. |
| **Ramesh, 38, small trader, Tier-3 Marathwada** | First smartphone in 2025; mostly receives UPI, occasionally pays suppliers. | Fake "KYC expired" calls and refund collect requests; English-only warnings do not reach him. |
| **Imran, 26, delivery rider, Mumbai** | Pays and gets paid on the move; many new payees. | A 1-hour hold would hurt his genuine payments daily. He is why the system is *risk-based*. |

The trusted contact in the demo is "Rohit (son)", phone number fabricated (`kavach/api.py`).

## 3. End-to-end flow

```
payment intent
   │  POST /api/payments/assess
   ▼
[1] risk model (kavach/risk.py)            ~ms, no LLM
   │  risk_score + band + ranked log-odds reasons
   ├── risk < 0.35 ──────────────────────► release (no friction)
   ▼
[2] voice check (kavach/agent.py)          ≤ 4 turns, Hindi or English
   │  each answer → structured signals + fixed log-odds update
   ▼
[3] guardrail (kavach/guardrail.py)        every agent sentence, G1–G7, code only
   ▼
[4] decision (kavach/decision.py)          release < 0.30 · hold 0.30–0.75 · block ≥ 0.75
   │  hold = 60 minutes with cancel; block = stop + alert trusted contact
   ▼
[5] audit (kavach/audit.py)                SQLite, sha256 hash chain, verify()
```

Thresholds and the 60-minute hold window come from `kavach/config.py` and can be changed by
environment variable (see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) §5). The final spoken sentence
is a deterministic template per action, not an LLM output (`kavach/decision.py`).

## 4. The two demo surfaces

| | Text demo + audit console | Voice-first page |
|---|---|---|
| **Port / URL** | `http://127.0.0.1:8000/` | `http://127.0.0.1:8010/` |
| **Process** | `python app.py` → `kavach/api.py` | `python -m voice.server` → `voice/server.py` |
| **UI files** | `web/index.html`, `web/app.js`, `web/voice.js`, `web/styles.css` | `web/voice.html`, `web/voice-app.js`, `web/voice.css` |
| **Speech** | Browser Web Speech API (`hi-IN`/`en-IN`); type or tap quick replies if the mic is blocked | Pipecat + local faster-whisper STT and Piper TTS, WAV over JSON |
| **API** | Eight endpoints in [API_CONTRACT.md](API_CONTRACT.md) | Five endpoints in [VOICE_API.md](VOICE_API.md) |
| **Console** | Live risk gauge, per-feature log-odds reasons, sparkline, guardrail verdict, red-team control, hash-chained audit trail, metrics; polls `/api/audit` and `/api/metrics` every 2 s and `/api/health` every 10 s | Session, transcript, signal ledger, posterior, verdict stamp |

What the text demo does, screen by screen:

1. **Phone** opens on Kamla Devi with four presets (`kavach/api.py`): a genuine grocery payment
   (₹480), a "digital arrest" payment (₹48,000), a son's-new-account transfer (₹15,000) and a
   "KYC refund" with screen sharing (₹9,999), plus a manual payee form.
2. **Confirm** shows payee, amount, note and simulated phone context, then the PIN button. No real
   PIN is ever collected.
3. **Assess** scores the payment; low risk goes straight to a success screen with the risk shown.
4. **Voice check** speaks first, then listens; at most four turns; transcript and posterior update
   live. The browser may fall back to typing at any point.
5. **Decision** shows release / hold (countdown + cancel) / block-and-alert, a plain-language
   headline and up to four "why" bullets (at least two on a release).
6. **Console** shows what a bank or judge would see, including a **red-team box** that injects an
   unsafe reply to demonstrate the guardrail blocking it live.

The voice page adds a server-side conversation with memory: a per-session transcript on a shared
`CheckAgent`, Hindi and English voices, and the same risk model, signals, guardrail, decision policy
and audit chain as the text demo (`voice/session.py`).

A third, backend-free mode renders the whole text UI from an in-browser mock: append `?mock=1`
(`web/mock.js`). The mock is **illustrative only**: hand-tuned scores, two guardrail rules, a
non-cryptographic chain that always reports valid. Never quote it as a result.

## 5. Scope and non-goals

**In the prototype:** the explainable risk model over 12 features; the multi-provider LLM client with
fallback; the signal/log-odds agent; the G1–G7 guardrail; the release/hold/block policy; the
hash-chained audit log; the FastAPI layer and static UI; the offline pytest suite (94 passed,
1 skipped); the offline evaluation harness; and the optional Pipecat voice service.

**Deliberately not in the prototype:**

- No connection to Paytm, NPCI or a PSP bank, no real money, no real UPI call, no PIN handling.
- No production ASR/TTS vendor. Browser speech in the text demo and local Whisper/Piper in the voice
  service; production would need an India-hosted Indic provider (Bhashini, Sarvam or Riva).
- No voice biometrics or liveness check. The voice check adds evidence; it is explicitly **not
  authentication**.
- No model trained on real fraud data, no shared mule or payee feeds, no iOS device signals, no
  Marathi, and no PII redaction in the audit log (all deferred).
- No DPDP or data-residency clearance, and no PSP sign-off. Production providers must be
  India-resident; that is not yet confirmed (CASE_STUDY.md §8.2 lists it as a gap).

## 6. Synthetic data

Every person, payee, VPA, payment, transcript and audit row in this repository is fabricated for a
demo. The risk model trains at import on a seeded synthetic generator (12,000 rows, four scam
families, ~6% scams, 1% label noise: `kavach/risk.py`). The evaluation set is generated from
`eval/scenarios.py` (seed 20261216). No real user data, no real Paytm data, and no money moves.
No keys are part of the demo data (see the secrets section of the README).

## 7. Success criteria

**Hackathon criteria** (from `.paul/PROJECT.md`): AI is core — remove it and the product stops
working; a prize-sized segment with a right to win; regulatory realism (RBI/NPCI/DPDP); and a 30–60
day pilot with a kill metric. The pilot design in CASE_STUDY.md §10 proposes 50k opt-in high-risk
users against 50k matched controls, with confirmed fraud loss per 10k users as the go/kill metric
(target at least 40% lower; kill below 20% or above 3% genuine-payment abandonment). That is a plan,
not a result.

**Prototype-level outcomes actually measured** (offline, synthetic; docs/EVAL_REPORT.md):
scam detection 150/150 (148 blocks + 2 holds), genuine payments released 150/150, false blocks
0/150, guardrail 33/33 adversarial blocked and 17/17 benign passed, mean 1.53 turns, 15.4 ms per
full check. **Caveats:** the risk model alone already decides 147/150 scams before any question; the
biller rule that removed the last false blocks was tuned on the same set; and the dataset is 50%
scams, unlike real traffic. These are an upper bound on separable synthetic data, not field
accuracy. Unit tests: 94 passed, 1 skipped offline (re-run on 16 December 2026).

## 8. Why AI is core

The test is what remains if each AI component is removed (CASE_STUDY.md §4.2):

| Remove | What is left | Does it survive? |
|---|---|---|
| Risk model | Blanket friction for everyone, i.e. RBI's 1-hour hold. Imran's genuine payments are slowed daily. | No — the product becomes a delay. |
| LLM voice agent | Static warning screens that coached victims ignore, or human callbacks that are too slow for millions of checks. | No — nobody talks to the user at the moment of risk. |
| LLM answer interpretation | A rigid IVR menu that cannot follow free-form Hindi or Hinglish and is easy to coach. | No — the extra evidence is lost. |
| Guardrail | An LLM that might call a payment safe, ask for an OTP or promise a refund. | No — undeployable in a regulated setting. |

The AI makes the friction **targeted** (risk model), **conversational** (voice agent), **understandable**
(signal extraction and log-odds reasons) and **safe** (guardrail). The LLM never makes the release,
hold or block decision; see [ARCHITECTURE.md](ARCHITECTURE.md) §4.

## 9. Where to read next

- [ARCHITECTURE.md](ARCHITECTURE.md) — components, data flow, trust boundaries, determinism, failure modes.
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) — local setup for both services and how to verify them.
- [API_CONTRACT.md](API_CONTRACT.md) / [VOICE_API.md](VOICE_API.md) — the two HTTP surfaces.
- [EVAL_REPORT.md](EVAL_REPORT.md) — every measured number and the failures analysed.
- [CASE_STUDY.md](CASE_STUDY.md) — problem, market, regulation, pilot design, risks.
- [FACT_CHECK.md](FACT_CHECK.md) — independent check of the external figures.
- [DEMO_RUNBOOK.md](DEMO_RUNBOOK.md) / [HANDOFF.md](HANDOFF.md) — how to run the demo and where to continue.
