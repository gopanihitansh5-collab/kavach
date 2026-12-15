---
phase: 05-ship
plan: "01"
status: in progress
---
# 05-01 SUMMARY: Ship (partial — the video and the form are the user's)

## Delivered
- README.md: what/why, quickstart, screen-by-screen demo, architecture, API table, configuration,
  secrets, repo layout, "what is real vs mock", measured test/eval evidence, honest limits.
- docs/SHIP_CHECKLIST.md: every submission item with VERIFIED / DOCUMENTED / ASSUMED / UNKNOWN,
  secret-scan commands, demo beats, offline plan, remaining work.
- docs/API_CONTRACT.md: implementation notes for additive fields only.
- .env.example: server and policy switches; AGENTIC_URL example moved to :8010 so it cannot loop
  back into Kavach's own :8000.
- requirements.txt: pytest-asyncio for the suite; pytest.ini for deterministic runs.

## Verification (15 Dec 2026)
- Secret scan: no key-shaped string in the working tree or in any of the 9 commits; .env and
  mygithub.txt are gitignored and never tracked.
- Public repository: GitHub API as an anonymous caller returns private: false, visibility: public;
  the raw README returns 200.
- Fresh clone of the public repo: python app.py boots in offline mode, serves the UI and all
  endpoints; pytest in the clone gives the same 89 passed, 1 skipped.
- Live run on NIM: health "direct"; Hindi questions written by nvidia/nemotron-3.5-lightning-30b-a3b;
  a full digital-arrest check in 2.5-3.7 s ends block_and_alert; the red-team sentence is blocked by
  G1; audit chain valid; 4 LLM calls, 603 ms average, 0 fallbacks.
- Browser walkthrough (headless Chrome via playwright-core, no dependency added to the repo):
  four scenarios render, pay -> voice check -> two chips -> decision screen with Hindi why-bullets,
  trusted-contact alert, chain valid, zero console errors.
- Fact check (docs/FACT_CHECK.md): independent news search confirms the ₹805 cr UPI fraud, ₹1,935 cr
  digital-arrest, RBI 1-hour-hold proposal, Paytm Q2 FY27 numbers and the DPDP May-2027 date; the
  two incident counts (1.23 lakh; 10.64 lakh) remain unverified.

## Still needs the user
- Record the demo video (under 3 minutes, one take) and upload it to Google Drive with link access.
- Paytm referral-task screenshot.
- Submit the form before 16 Dec 23:59 and keep the confirmation.
- Optional: re-check the two incident counts, or quote only the verified rupee figures.
