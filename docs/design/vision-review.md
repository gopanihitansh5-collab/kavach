# Visual QA notes (NVIDIA vision + local LLaVA)

Date: 19 December 2026.

## What was attempted

1. **NVIDIA NIM vision models** were called through the configured NVIDIA API key against the Stitch reference and the local Trust Operations screenshot:
   - `nvidia/nemotron-3.5-super-vl-120b-a12b` → HTTP 503, "content safety screening is temporarily unavailable" (twice).
   - `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` → HTTP 503, same provider-side safety screening error.
   - `google/gemma-3-12b-it` and `nvidia/cosmos-reason2-8b` → HTTP 404 on this account ("Function not found").
   No image-review output was returned by the provider; the failure is recorded rather than fabricated.
2. **Local LLaVA 1.5 7B llamafile** was downloaded from `mozilla-ai/llava-v1.5-7b-llamafile` (4.57 GB, SHA-256 checked after download) along with the repository's `lemurs.jpg` sample. The model file is stored under `.models/` (gitignored, not shipped). The llamafile server did not start on this Windows host in the time available; no LLaVA review is claimed.
3. **Actual visual QA used:** real Chrome via Playwright at 1440×900 and 1440×1000, DOM/overflow assertions, screenshot capture, console/page-error assertions, and manual review of the generated screenshots. Screenshots are committed under `docs/screenshots/v2-next-*.png`.

## What the screenshots show / known visual caveats

- Trust Operations, Customer check and Judge pages render at 1440px with no horizontal overflow and zero console/page errors in the E2E runs.
- Customer page defaults to English; optional हिंदी toggle is present.
- The Stitch-generated reference (`docs/design/stitch-0.png`, `.html`) was used as design direction; the shipped UI is a React/Next.js implementation, not the Stitch HTML.
- No vision-model findings are available from this run. Re-run with a working vision endpoint before quoting any model-based visual review.

## Next step

Point a stable vision model (or a running LLaVA server) at `docs/screenshots/v2-next-ops.png` and `v2-next-customer-*.png`; record the model, prompt and raw output alongside this note.
