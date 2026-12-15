---
phase: 03-api-ui
plan: "01"
status: complete
---
# 03-01 SUMMARY: API and UI integration

## Delivered
- kavach/api.py - FastAPI app with the eight endpoints in docs/API_CONTRACT.md, in-memory
  payment/check state, live metrics, and the static web/ UI mounted at "/" (same origin).
- app.py - one-process entry point: "python app.py" (or uvicorn kavach.api:app).
- docs/API_CONTRACT.md - appended implementation notes for additive fields only.
- .env.example - documented server, policy and LLM switches; AGENTIC_URL example moved to
  port 8010 so it cannot loop back into Kavach's own :8000.

## Verification (15 Dec 2026)
- Offline TestClient run: GET /api/health -> mode "offline"; GET /api/demo/scenarios -> 4 presets;
  grocery Rs 480 -> release (risk 0.0015); digital arrest Rs 48,000 -> voice_check (1.0);
  KYC/screen-share Rs 9,999 -> voice_check (0.8836); son's new account Rs 15,000 -> voice_check
  (0.3912 after the demo payee was given a 4-day-old profile); full digital-arrest check ends
  block_and_alert; red-team "completely safe" blocked by G1; /api/audit chain_valid true;
  GET / serves web/index.html (200, text/html).
- Live server run ("python app.py --port 8123", NIM): health mode "direct"; the Hindi check asked
  a real question each turn on nvidia/nemotron-3.5-lightning-30b-a3b, blocked at turn 3 with the
  digital-arrest headline and trusted_contact_alerted true; audit chain valid after 15 events;
  metrics showed avg_llm_latency_ms 603 with 4 calls and 0 fallbacks.
- pytest tests/test_api.py: all routes green offline (part of the 89 passed suite).

## Notes
- All amounts are INR and all data is synthetic.
- CORS is not enabled on purpose: the UI is served by the same process.
- The only non-contract route is POST /api/demo/reset, a demo convenience between rehearsals.
