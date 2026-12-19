# Kavach V2 — Credentials Map (masked)

**Probed:** 19 December 2026 (IST), from the Windows build machine, using `.venv` (Python 3.14.5) and Vercel CLI 65.16.0.
**Sources:** the sibling `Cred\` directory (`C:\Users\rcgop\Desktop\Hackthone!\Cred`) and the project `.env` (gitignored).
**Probe tool:** [`scripts/check_creds.py`](../scripts/check_creds.py) — read-only, masked, stdlib-only (+ optional `pg8000` for the Neon SQL check).

> **Secret handling.** No full key, token, password or connection string appears in this document. Identifiers are shown as
> **first 6 + `...` + last 4** characters. The `Cred\` directory is **outside the repository** and must never be copied into
> it. `.env` is gitignored and must never be committed, pasted into a chat, or included in a Vercel deployment bundle.
> Re-run the probe with `.venv\Scripts\python.exe scripts\check_creds.py` (add `--skip-chat` to skip the two tiny LLM calls).

## Summary

| # | Service | Source file | Masked identifier | Status | Used in Kavach V2? | Notes |
|---|---|---|---|---|---|---|
| 1 | NVIDIA NIM | `Nvidia.txt` + `.env` `NVIDIA_API_KEY` | `nvapi-...if8M` | **verified** | **Yes — primary LLM** | 33 models listed; chat verified; chain: `nvidia/nemotron-3.5-lightning-30b-a3b` → `thinkingmachines/inkling-2-mini` |
| 2 | TokenRouter | `Nvidia.txt` + `.env` `FALLBACK_API_KEY` | `sk-odq...JzgD` | **verified** | **Yes — fallback LLM** | Only `deepseek/deepseek-v4.1-flash-1214-free` works; free model is slow (6–16 s/call) |
| 3 | Hugging Face | `hugging face.txt` + `.env` `HF_TOKEN` | `hf_mjs...bviH` | **verified** | Optional — voice model downloads | `whoami-v2` 200, user `hitansh765i8ugyug` |
| 4 | GitHub (personal) | `github_cred_hitansh_persional.txt` (duplicate in repo-local, gitignored `mygithub.txt`) | `ghp_aq...CTm0` | **verified** | No — lead-only push/deploy | `GET /user` 200, login `gopanihitansh5-collab`; read-only probe |
| 5 | GitHub (Terracon) | `Terracon_Github.txt` | `ghp_2o...bWNp` | **verified** | No | `GET /user` 200, login `Terraecotech-alt` (Hitansh); separate org account |
| 6 | Vercel | `vercel.txt` | `vcp_5N...Hhih` | **verified** | **Yes — deployment auth** | API `/v2/user` 200 and `vercel whoami` → `terraecotech-alt`; CLI 65.16.0; **not deployed yet** |
| 7 | Vercel AI Gateway | `vercel.txt` | `vck_3K...dju5` | not-needed | No | Not probed (would spend AI credits); Kavach uses NVIDIA → TokenRouter → templates |
| 8 | Neon Postgres | `neon.txt` `DATABASE_URL` (pooled variant too) | `postgresql://neondb_owner:***@ep-wispy-frog-avqd3id4.c-11.us-east-1.aws.neon.tech/neondb` | **verified** | Optional — future durable store | TCP 5432 reachable in ~0.3 s; **`SELECT 1` OK**; not wired into the app yet (SQLite currently) |
| 9 | Neon S3 access key | `neon.txt` | `nak_li...a8d8` | not-needed | No | Not probed; unused |
| 10 | Neon S3 secret key | `neon.txt` | `nsk_li...1b1c` | not-needed | No | Not probed; unused |
| 11 | Neon Realtime secret | `neon.txt` | `nrt_li...V01U` | not-needed | No | Not probed; unused |
| 12 | Exa | `Nvidia.txt` | `8293f5...b452` | **verified** | No — optional research | `POST /search` `numResults=1` → 200 in 768 ms (one small paid call, ~cents) |
| 13 | OpenAlex | `apikeysresearch.txt` | `coXvEd...WXnh` | **verified** | No — research only | `GET /works?per-page=1` 200, count 314 |
| 14 | Semantic Scholar | `apikeysresearch.txt` | `s2k-Uv...WztD` | **verified** | No — research only | `GET /paper/search?limit=1` 200, total 538; 1 request/second limit |
| 15 | Kaggle | `kaggle.txt` | `KGAT_2...0c57` | **verified** | No | `GET /api/v1/datasets/list` 200 as Bearer token; Kavach uses synthetic data only |
| 16 | Google Stitch | `Stich_apikey.txt` | `AQ.Ab8...F6cw` | not-needed | No | Google Stitch MCP key; not probed (design tool); UI is hand-written `web/` |
| 17 | Terminal 3 (T3N) | `T3.txt` | `0x9881...e299` | not-needed | No | Testnet agent/TEE platform; file is mostly an onboarding prompt; not probed (no credits spent) |
| 18 | Planet.com | `planet.txt` + `neon.txt` | `PLAK4d...83cd`; OAuth client `e8fc7e...810e` | not-needed | No | Satellite-imagery account; not probed |
| 19 | Planet.com OAuth secret | `planet.txt` + `neon.txt` | `bRCcMC...Vr8n` | not-needed | No | Paired with #18; unused |
| 20 | PlantNet | `planet.txt` | `2b10I5...8UtR`, `2b10sB...fbqO` | not-needed | No | Plant-identification API keys; not probed |
| 21 | Monid | `monid.txt` | `monid_...EG85` | not-needed | No | monid.ai assistant key; not probed |
| 22 | Google OAuth client | `vercel.txt` | `892552...61sd` (+ client secret) | not-needed | No | Desktop OAuth client in `vercel.txt`; unused, not probed |
| 23 | DeepSeek direct API | `Nvidia.txt` | *(empty placeholder)* | not-needed | No | `DEEPSEEK_API_KEY=` is blank; TokenRouter is the only fallback |
| 24 | "masterallwaysuse" | `masterallwaysuse.txt` | — | not-needed | No | Agent prompt/directive notes, **not a credential** (no keys found) |
| 25 | Repo-local `mygithub.txt` | repo root (gitignored) | `ghp_aq...CTm0` | duplicate | No | Same personal GitHub PAT as #4; must stay untracked and out of any bundle |

Status legend: **verified** = an authenticated read-only/cheap probe returned success; **not-needed** = classified as
irrelevant to Kavach V2 and deliberately not called; **not-tested** = could not be tested (none of the required services).

## What was tested, and how

All checks were read-only or a single minimal request. GitHub probes are `GET /user` only — nothing was created, edited,
pushed, or deleted. Vercel was `GET /v2/user` plus `vercel whoami`. No deploy happened.

### 1. NVIDIA NIM — verified (primary)

- `GET https://integrate.api.nvidia.com/v1/models` → 200, **33 models**.
- `POST /chat/completions`, `"Reply with OK."`, `max_tokens` 12–32, temperature 0:
  - `nvidia/nemotron-3.5-lightning-30b-a3b` → **200**, ~0.5–1.3 s with `chat_template_kwargs.enable_thinking=false`
    (Kavach's client already sends that for `nemotron` models). Without thinking-off it burns the whole token budget on
    reasoning (245 reasoning chars in 64 tokens; empty content) — keep thinking off.
  - `thinkingmachines/inkling-2-mini` → **200**, ~0.43–0.71 s, content OK (it emits reasoning tokens, ignored by the client).
  - `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` → 200, ~0.47 s with thinking off (spare).
  - `thinkingmachines/inkling-2-small` → **529** "Service temporarily overloaded" (not used).
  - `nvidia/nemotron-3.5-bolt-e4b` → read timeout (not used).
  - `nvidia/nemotron-3.5-decision-8b` → **404** (not available despite being listed; not used).
- `.env` `KAVACH_NIM_MODELS=nvidia/nemotron-3.5-lightning-30b-a3b,thinkingmachines/inkling-2-mini` — only working
  models, primary then secondary.
- Live app evidence (port 8001, 19 Dec): `agent.model=nvidia/nemotron-3.5-lightning-30b-a3b`, `fallback=false`,
  start turn 2.85 s, answers 1.76 s / 2.01 s, decision `block_and_alert` (`digital_arrest`). See `docs/DEPLOYMENT_V2.md`.

### 2. TokenRouter — verified, slow (fallback only)

- `GET /v1/models` → 200, **2 models**: `deepseek/deepseek-v4.1-flash-1214-free` and
  `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`.
- `deepseek/deepseek-v4.1-flash-1214-free` → **200** (6.2 s, 13.4 s, 5.2 s, 15.8 s across probes; it emits reasoning tokens).
- `deepseek/deepseek-v4.1-flash-1017-free` → **404** "model does not exist or is not available to this API key".
  Confirmed **twice**; this is why `.env` now uses `...-1214-free`.
- `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` → **403** "Insufficient balance" (not used).
- **Fallback drill** (app on port 8011 with `KAVACH_NIM_MODELS=nvidia/does-not-exist`, `KAVACH_LLM_TIMEOUT_S=30`):
  - start turn: HTTP 200 in 15.9 s; `agent.model=fallback/deepseek/deepseek-v4.1-flash-1214-free`,
    `agent.fallback=true`, `latency_ms=15435`;
  - answer turn: HTTP 200 in 28.6 s; the reply call exceeded the 30 s timeout after the fallback target had already served
    the first call, so the turn ended on `offline-template` (deterministic), `latency_ms=0`;
  - provider stats: `calls=1, fallbacks=1, failures=2`, cooldown on `nvidia/does-not-exist` and TokenRouter.
  - **Conclusion:** the fallback chain works and preserves decision integrity, but TokenRouter free is too slow to rely on
    for multi-call turns. `.env` sets `KAVACH_LLM_TIMEOUT_S=30`; if the primary is down during a demo, expect the second
    call of a turn to fall back to the deterministic template. Keep NVIDIA healthy; do not build the demo around TokenRouter.

### 3. Hugging Face — verified

- `GET https://huggingface.co/api/whoami-v2` with `Bearer hf_mjs...bviH` → 200, user `hitansh765i8ugyug`.
- `HF_TOKEN` was added to `.env` (from `hugging face.txt`) so Whisper/Piper model downloads during voice warm-up are
  authenticated and not rate-limited as anonymous. The token is not needed by the main app.

### 4. GitHub — both PATs verified read-only

- Personal: `github_cred_hitansh_persional.txt` → login **gopanihitansh5-collab**. The repo-local `mygithub.txt` is a
  gitignored copy of the same credential.
- Terracon: `Terracon_Github.txt` → login **Terraecotech-alt** (display name Hitansh).
- Only `GET https://api.github.com/user` was called. No repo, branch, PR, issue or setting was modified.
- Kavach does not need GitHub at runtime. The lead owns any push/tag/release step; the personal account matches the
  existing public remote (`gopanihitansh5-collab/kavach`).

### 5. Vercel — verified (auth only; nothing deployed)

- `GET https://api.vercel.com/v2/user` with `Bearer vcp_5N...Hhih` → 200, user `terraecotech-alt`
  (id `j5g3DeT05IlJt2bGXyL91Pvm`).
- `vercel whoami` (with `VERCEL_TOKEN` supplied via environment, never printed) → exit 0, output
  `terraecotech-alt`, Vercel CLI **65.16.0**.
- Deployment config is prepared in [`vercel.json`](../vercel.json) and [`api/index.py`](../api/index.py); see
  [`docs/DEPLOYMENT_V2.md`](DEPLOYMENT_V2.md). **No deploy was run.** The lead must approve and execute deployment.
- Vercel AI Gateway key `vck_3K...dju5` was deliberately not probed (would spend AI Gateway credits) and is not used.
- The Google OAuth desktop client in `vercel.txt` is unrelated to Kavach; not probed.

### 6. Neon — verified with real SQL

- Parsed `DATABASE_URL` from `neon.txt`: host `ep-wispy-frog-avqd3id4.c-11.us-east-1.aws.neon.tech`, database
  `neondb`, user `neondb_owner` (password never printed; masked connection string above).
- TCP connect to port 5432: reachable in **275–307 ms**.
- `SELECT 1` through pure-Python `pg8000` with a default TLS context → **OK** (row `(1,)`). The probe installs
  `pg8000` into a scratch directory (`KAVACH_PG8000`) only; it is not a project dependency.
- Informational: unauthenticated `GET` on the Neon Auth URL returns 404 (expected; it is an auth service, not a health
  endpoint).
- **Not wired in yet.** The current app stores cases/audit in SQLite (`KAVACH_CASES_DB` / `KAVACH_AUDIT_DB`);
  `neon.txt` also contains S3 and Realtime helpers that Kavach does not use. On Vercel, SQLite is ephemeral (`/tmp`), so
  Neon is the natural upgrade path for durable cases — see `docs/DEPLOYMENT_V2.md` §4.

### 7. Research services — verified, not used at runtime

- **Exa** `8293f5...b452`: `POST /search` with `numResults=1` → 200 in 768 ms, 1 result. (An earlier probe sent a
  truncated key because of a regex bug in the probe; the regex was fixed and the full key verified 200.)
- **OpenAlex** `coXvEd...WXnh`: `GET /works?search=...&per-page=1` → 200, 1.7 s, count 314.
- **Semantic Scholar** `s2k-Uv...WztD`: `GET /graph/v1/paper/search?limit=1` → 200, 1.3 s, total 538
  (`x-api-key` header; 1 req/s rate limit).
- **Kaggle** `KGAT_2...0c57`: `GET /api/v1/datasets/list?user=kaggle&pageSize=1` with `Authorization: Bearer` → 200.
- These support research/case-study work only; no Kavach runtime code imports or calls them.

### 8. Classified as not needed (not called)

- **Google Stitch** `AQ.Ab8...F6cw` — Google Stitch MCP design key; UI is hand-written `web/` HTML/CSS/JS with no build.
- **Terminal 3 (T3N)** `0x9881...e299` — testnet agent/TEE onboarding; the file is mostly a setup prompt. No runtime use;
  not probed to avoid spending test credits.
- **Planet.com** `PLAK4d...83cd` and OAuth client `e8fc7e...810e` / secret `bRCcMC...Vr8n` — satellite imagery; no use.
- **PlantNet** `2b10I5...8UtR`, `2b10sB...fbqO` — plant identification; no use.
- **Monid** `monid_...EG85` — monid.ai assistant; no use.
- **Neon S3 / Realtime secrets** — not used; no calls.
- **Vercel AI Gateway** — not used; no calls.
- **DeepSeek direct** — empty in `Nvidia.txt`; not configured.

## Secret hygiene checklist

- [x] `.env` is gitignored (`.gitignore:1`); verified with `git check-ignore`.
- [x] `Cred\` lives outside the repo and is **not** copied in.
- [x] No secret in this document, `scripts/`, `vercel.json`, `api/index.py`, `docs/DEPLOYMENT_V2.md`, or any commit.
- [x] `mygithub.txt` remains untracked and gitignored.
- [x] Probe output is masked at source: the script never prints a full value and redacts known secrets from error text.
- [ ] **Before deploying:** ensure `.env` / `.venv*` / `Cred` / `*.db` are excluded from the Vercel upload (see
      `docs/DEPLOYMENT_V2.md` §3). Never set `KAVACH_OPERATOR_KEY` to a value that is committed.
- [ ] Any key that was ever pasted into a chat or transcript should be rotated before a real production launch.
