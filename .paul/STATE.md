# STATE: Kavach

**Milestone:** M1 Submission-ready (due 16 Dec 2026)
**Loop position:** Phase 02 · Plan 02-01 · **PLAN ✅ → APPLY ⏳ (awaiting approval) → UNIFY ☐**
**Last updated:** 14 Dec 2026

## Phase status
- 01-foundation: UNIFY done (01-01-SUMMARY.md)
- 02-agent-core: plan written, waiting for approval
- 03-api-ui: frontend subagent building web/ against API_CONTRACT.md (running)
- 06-case-study: DRAFT done (CASE_STUDY.md ~5.8k words, needs trimming to ~3.5k; PITCH_SCRIPT.md with 12 judge Q&As). It adds a planned control (capped answer influence), reads the pilot at day 75, flags power at ~70%, and flags the data-localisation gap (LLM/speech providers must be India-hosted).

- Repo: PRIVATE https://github.com/gopanihitansh5-collab/kavach (first commit 665455c pushed 14 Dec). It must be made accessible to judges before submitting (public, or collaborator access).
- Harness v2.0: 6 subagents rewriting 26 prompts + index/readme + 3 top-level frameworks to .paul/HARNESS_IMPROVEMENT_SPEC.md. Backup at Project50/Master harness.backup-2026-12-14. When they finish: copy into Kavach/harness/ and commit.

## Decisions
- D1 logistic regression for explainability (01). D2 synthetic data made realistic, AUC 0.937 (01).
- D4: LLMs never decide. They extract signals and phrase replies. The posterior math and the code guardrail decide.
- D5: Primary LLM is NIM nemotron-3.5-lightning with thinking off (0.98–1.6s). Chain: inkling-2-mini, then DeepSeek via TokenRouter, then offline templates.
- D6: v1 languages are Hindi and English only.
- D7: PAUL is followed by hand in .paul/ (npx installer not run, because it would modify ~/.claude).

## Blockers / needs user
- Paytm referral task screenshot (user only).
- Approval to create a **public** GitHub repo and push (phase 05).
- Recording the demo video and uploading it to Google Drive (phase 05).

## Deferred
- ISSUE-1 mule label threshold (fix in 02). PII redaction, more languages, safety-guard second layer.
