# Known issues

Severity: **S1** blocks the demo / submission, **S2** material risk or wrong claim, **S3** polish or
deferred engineering. Reviewed 16 December 2026.

| ID | Sev | Issue | Impact | Mitigation / next step |
|---|---|---|---|---|
| KI-1 | S2 | The biller rule that cleared the last two false blocks was tuned on the same 300-scenario set | 100 % precision/recall is in-sample evidence, not generalisation | Stated in EVAL_REPORT §7.2/§10, HANDOFF and FAIRNESS. Next: held-out seed and a red-team case that names a scam like a utility |
| KI-2 | S3 | Two caught scams end in a **hold**, not a block (`scam_095` 0.739, `scam_149` 0.501) | weaker demo moment than "blocked" for the family-friend story | Next: known-beneficiary list and an explicit "third party claims your family" question |
| KI-3 | S2 | Voice STT on CPU takes ~3.2 s per clip (Whisper small int8) | audio turn ~3.3 s warm, 6 s on the first turn; text turn is 0.1-0.4 s | Acceptable for the demo; hosted Indic STT (Riva/Sarvam/Bhashini) or a GPU is the production path |
| KI-4 | S3 | No WebRTC transport; one audio utterance per HTTP request | no barge-in, no continuous VAD, no interruption | Pipecat supports SmallWebRTC/LiveKit; wire it after the deadline |
| KI-5 | S2 | The two public incident counts (1.23 lakh digital-arrest cases, 10.64 lakh UPI incidents) are not independently confirmed | a judge could challenge them | Quote the verified rupee figures (₹805 cr, ₹1,935 cr) or re-check MHA/Parliament; docs/FACT_CHECK.md |
| KI-6 | S2 | `voice/` is GPL-3.0-or-later because piper-tts resolves to the GPL fork | redistribution must comply; the rest of the repo is MIT | LICENSE split + voice/LICENSE + README licence note. Migration: sherpa-onnx (Apache-2.0) |
| KI-7 | S3 | Audit append is ~2.8 ms because every event opens a short-lived SQLite connection | a five-event check pays ~13 ms | WAL measured slower and was reverted; batch writes or one connection per worker is the next experiment |
| KI-8 | S3 | First voice run downloads ~460 MB Whisper + ~60 MB per Piper voice | not usable without network on a fresh machine | Pre-download during setup; documented in DEPLOYMENT_GUIDE and DEMO_RUNBOOK |
| KI-9 | S3 | No hosted Indic speech provider wired | quality/latency depends on local CPU models | `voice/services.py` factory is the single swap point |
| KI-10 | S3 | No model trained on real fraud data; payee-graph features are synthetic assumptions | accuracy claims cannot exceed the synthetic set | Shadow-mode calibration in the pilot is the plan (CASE_STUDY §10) |
| KI-11 | S2 | The demo video, Paytm referral screenshot and form submission are user-owned and still outstanding | submission can miss the 23:59 deadline | User action; docs/DEMO_RUNBOOK.md has the beats and commands |
| KI-12 | S3 | The text demo and voice page are separate processes (:8000, :8010) | two commands to start | `docs/DEMO_RUNBOOK.md` documents both; a combined launcher is a nice-to-have |
| KI-13 | S3 | No CI pipeline | regressions are caught only when the suite is run | Next: GitHub Actions running pytest + security_check + eval (all offline) |
