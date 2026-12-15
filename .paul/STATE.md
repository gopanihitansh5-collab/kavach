# STATE: Kavach

**Milestone:** M1 Submission-ready (due 16 Dec 2026)
**Loop position:** Phases 02 + 03 UNIFY done · 04 eval in progress · 05 ship in progress
**Last updated:** 15 Dec 2026

## Phase status
- 01-foundation: UNIFY done (01-01-SUMMARY.md).
- 02-agent-core: UNIFY done (02-01-SUMMARY.md). Guardrail G1-G7, signals, log-odds agent,
  decision policy, hash-chained audit and the pytest suite are in the tree; 89 passed, 1 skipped
  offline. Live NIM smoke test: a full digital-arrest check in 2.5-3.7 s ends in block_and_alert.
- 03-api-ui: UNIFY done (03-01-SUMMARY.md). FastAPI serves all eight contract endpoints plus
  web/ at "/"; verified offline and against a running live server on NIM.
- 04-eval-qa: pytest suite done (QA subagent). The 300-scenario + 50 red-team evaluation and
  docs/EVAL_REPORT.md are being written by the eval subagent (eval/scenarios.py landed).
- 05-ship: README.md and docs/SHIP_CHECKLIST.md delivered (they still describe phases 02-04 as
  "landing"; update once eval numbers exist). Secret scan + commit + push pending.
- 06-case-study: draft done (CASE_STUDY.md ~5.8k words, needs trimming to ~3.5k; PITCH_SCRIPT.md
  with 12 judge Q&As). It adds a planned control (capped answer influence), reads the pilot at
  day 75, flags power at ~70%, and flags the data-localisation gap.

- Repo: PRIVATE https://github.com/gopanihitansh5-collab/kavach. It must be made accessible to
  judges before submitting (public, or collaborator access). **Not flipped yet: this needs the
  user's explicit go-ahead because it publishes the full history.**
- Harness v2.0: verified byte-identical to Project50/Master harness (31 files, 789,858 bytes).

## Decisions
- D1 logistic regression for explainability (01). D2 synthetic data made realistic, AUC 0.937 (01).
- D4 LLMs never decide. They extract signals and phrase questions; the posterior math and the
  code guardrail decide.
- D5 Primary LLM is NIM nemotron-3.5-lightning with thinking off. Chain: inkling-2-mini, then
  DeepSeek via TokenRouter, then offline templates.
- D6 v1 languages are Hindi and English only.
- D7 PAUL is followed by hand in .paul/ (npx installer not run).
- D8-D12 (phase 02): fixed explainable signal weights; the decision sentence is deterministic;
  LLM questions are only accepted if they are real, in-script questions; guardrail is
  clause-aware; the httpx client follows the active event loop.

## Blockers / needs user
- Paytm referral task screenshot (user only).
- **Make the GitHub repo public (or add judges as collaborators)** before the 16 Dec deadline.
- Recording the demo video and uploading it to Google Drive (phase 05).
- Rehearsal x3 with the network on and with KAVACH_OFFLINE=1.

## Deferred
- Marathi/Tamil, PII redaction with gliner2-pii, the safety-guard second layer, real Indic
  ASR/TTS (Bhashini/Sarvam/Riva), and a demo preset that ends in "hold".
