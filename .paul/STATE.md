# STATE: Kavach

**Milestone:** M1 Submission-ready (due 16 Dec 2026)
**Loop position:** Phases 01-04 UNIFY done · 05 ship done except the user's video/form
**Last updated:** 15 Dec 2026

## Phase status
- 01-foundation: UNIFY done (01-01-SUMMARY.md).
- 02-agent-core: UNIFY done (02-01-SUMMARY.md). Guardrail G1-G7, signals, log-odds agent, decision
  policy, hash-chained audit, pytest suite. Live NIM check: 2.5-3.7 s end to end, block_and_alert.
- 03-api-ui: UNIFY done (03-01-SUMMARY.md). FastAPI serves all eight contract endpoints plus web/ on
  one origin; verified offline, on a live server and in a real (headless Chrome) browser walkthrough.
- 04-eval-qa: UNIFY done (04-01-SUMMARY.md). 89 passed / 1 skipped offline. Evaluation MEASURED:
  scam detection 150/150 (100%), genuine released 150/150 (100%), false blocks 0/150,
  guardrail 33/33 and 17/17 benign, 1.53 turns mean, 15 ms per offline check; biller fix is in-sample
  genuine release (unverified billers); docs/EVAL_REPORT.md analyses each failure turn by turn.
- 08-voice: optional Pipecat voice agent service (voice/, :8010) with local Whisper + Piper, a
  strict API (docs/VOICE_API.md) and a redesigned voice page (web/voice.html). Verified in a real
  browser and with Hindi/English audio round trips; see voice/README.md.
- 10-delivery: DONE. docs/DELIVERY_REPORT.md, docs/TEST_REPORT.md, docs/KNOWN_ISSUES.md,
  docs/PERFORMANCE.md, docs/FAIRNESS.md; fresh clone of the public repo verified (94 passed, block
  decision, valid chain); HEAD 324af87.
- 05-ship: IN PROGRESS (05-01-SUMMARY.md). README, SHIP_CHECKLIST, API contract notes, secrets scan,
  public repo, fresh-clone run and browser verification are done. The demo video, the Paytm
  screenshot and the submission form are the user's.
- 06-case-study: draft done (CASE_STUDY.md; §4.3 now carries the MEASURED numbers). Appendix C links
  the independent fact check.
- 07-hardening: not started (rehearsal x3, offline venue plan in docs/SHIP_CHECKLIST.md §6).

- Repo: **PUBLIC** https://github.com/gopanihitansh5-collab/kavach (flipped 15 Dec 2026; anonymous
  API returns private: false). Commits 0ec980c (backend) and 5b14f9e (eval + docs) pushed.
- Harness v2.0: byte-identical to Project50/Master harness (31 files, 789,858 bytes); an independent
  audit is in docs/HARNESS_AUDIT.md (23 of 29 prompts lack a stop condition per phase; fixes listed).

## Decisions
- D1 logistic regression for explainability (01). D2 synthetic data, AUC 0.937 (01).
- D4 LLMs never decide; they extract signals and phrase questions.
- D5 NIM nemotron-3.5-lightning (thinking off) -> inkling-2-mini -> DeepSeek/TokenRouter -> templates.
- D6 v1 languages Hindi + English. D7 PAUL followed by hand in .paul/.
- D8 fixed, explainable signal weights in one table.
- D9 the decision sentence is a deterministic table, not an LLM output.
- D10 an LLM question is only accepted if it is a real question, in the requested script, <= 45 words
  and does not start with a yes/no answer.
- D11 guardrail is clause-aware, distinguishes strong from weak negation and handles post-verbal
  Hindi negation.
- D12 httpx client follows the active event loop.
- D13 the "you know the payee" credit is x0.4 while a caller is instructing the payment (the
  "family friend" scam cover story).
- D14 a bare yes/no only answers topics whose question is a yes/no question.
- D15 risk reasons are returned in Hindi or English with the request's lang.
- D16 Monid was used only as a build-time research tool (fact check); the product has no dependency
  on it.

## Blockers / needs user
- Record the demo video and upload it to Google Drive with link access.
- Paytm referral task screenshot.
- Submit the form before 16 Dec 23:59 and keep the confirmation.
- Rehearse the 5-minute script at least twice, once with KAVACH_OFFLINE=1.

## Deferred
- Marathi/Tamil, PII redaction, the safety-guard second layer, real Indic ASR/TTS, a demo preset that
  ends in "hold", and a "third party claims to know your family" signal.
