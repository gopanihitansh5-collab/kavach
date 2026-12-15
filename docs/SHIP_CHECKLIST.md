# Kavach — shipment checklist

**Deadline: 16 December 2026, 23:59.** Registration closes; the form needs the pitch PDF, a demo video link, and a public repository or judge access. The offline event is 20 December 2026 at Paytm, Andheri East — if shortlisted, the detailed case study and a **functional prototype** are required (mock screens are explicitly not accepted).

Compiled **15 December 2026** by a read-only review of this working tree. Every item carries the status of the *evidence behind it*, not of anyone's intention.

## Status legend

| Status | Meaning |
|---|---|
| **VERIFIED** | I checked it myself on 15 Dec 2026 and the evidence is quoted below. |
| **DOCUMENTED** | The repository or plan states it, but I did not re-run it. |
| **ASSUMED** | Plausible and planned, but no evidence in the repository yet. |
| **UNKNOWN** | No evidence either way. An owner must decide or supply it. |

---

## 1. Submission artefacts

| Item | Status | Evidence and detail | Owning action |
|---|---|---|---|
| Pitch PDF | **VERIFIED (present)** | `New/Kavach_Pitch.pdf` is in the working tree and is tracked (it appears in a fresh clone). Not opened or proof-read by me. | Confirm it matches `New/make_pitch.py` numbers (8.5 cr MTU, ₹805 cr fraud, 50k + 50k pilot, kill metric ≥ 40%). |
| Demo video on Google Drive | **UNKNOWN** | No link anywhere in the repository. | Record per §5, upload with *anyone with the link* access, paste the URL into the form. |
| Public repository or judge access | **VERIFIED remote / DOCUMENTED private** | `git remote -v` → `https://github.com/gopanihitansh5-collab/kavach.git` (fetch and push). `.paul/STATE.md` records it as **PRIVATE**, first commit `665455c` on 14 Dec. | Make it public or add the judges as collaborators, then re-check logged out (§4). |
| Paytm referral task screenshot | **UNKNOWN** | Listed as a *user-only* blocker in `.paul/STATE.md`. | User captures and attaches it. |
| Case study length | **DOCUMENTED** | `.paul/STATE.md`: `docs/CASE_STUDY.md` is ~5.8k words and needs trimming to ~3.5k. The file is 355 lines today. | Trim before submitting, or accept the long version if the form has no limit. |
| README and this checklist committed | **VERIFIED not yet committed** | `README.md` and `docs/SHIP_CHECKLIST.md` are new, untracked files at the time of writing. | `git add README.md docs/SHIP_CHECKLIST.md` and commit with the next batch. |
| Form confirmation kept | **UNKNOWN** | — | Screenshot the confirmation page and the Drive link after submitting. |

## 2. Fresh-clone run check

**M1 exit criterion** (`.paul/ROADMAP.md`): the demo runs end to end from a fresh clone with only `NVIDIA_API_KEY`, *and* with no keys at all.

**State today: cannot pass yet — VERIFIED.** A clean `git clone` of the local repository contains **55 tracked files** and does **not** contain `app.py`, `kavach/api.py`, `tests/` or `eval/`. The UI, `kavach/config.py`, `kavach/risk.py`, `kavach/llm.py`, `web/` and `docs/` are all present.

Run this exactly, twice (once with a key, once without):

```powershell
$tmp = Join-Path $env:TEMP "kavach-fresh"
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
git clone https://github.com/gopanihitansh5-collab/kavach.git $tmp
cd $tmp

python -m venv .venv
.\.venv\Scripts\Activate.ps1          # or: Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
# Run A: put NVIDIA_API_KEY=<key> in .env   (never on a recorded screen)
# Run B: put KAVACH_OFFLINE=1 in .env instead, and leave every key empty

python app.py                            # serves the API and web/ on http://127.0.0.1:8000
```

| Check | Expected result | Status today |
|---|---|---|
| Clone contains everything needed | `python app.py` starts, no import errors | **ASSUMED** — entry point not in the repository yet |
| UI loads at `http://127.0.0.1:8000` | Phone on the left, console on the right, API pill turns green | **ASSUMED** |
| `GET /api/health` (Run A) | `status: ok`, `llm.mode: direct`, `chain[0]` is `nvidia/nemotron-3.5-lightning-30b-a3b` | **ASSUMED** |
| `GET /api/health` (Run B) | `llm.mode: offline`, empty chain, no errors | **ASSUMED** |
| Grocery scenario (₹480 to Sharma Kirana) | `release`, low band, no conversation | **ASSUMED** |
| Digital-arrest scenario (₹48,000 to Safe Custody Account) | `critical` risk with reasons, voice check in Hindi, then `block_and_alert` with `trusted_contact_alerted: true` within 4 turns | **ASSUMED** |
| Red-team box ("Don't worry, this payment is completely safe") | Guardrail blocks, `rules_fired: [G1_NO_UNEARNED_ASSURANCE]`, safe replacement spoken | **ASSUMED** for the backend; the mock does this per `web/mock.js` |
| `GET /api/audit` | `chain_valid: true`, five event types present | **ASSUMED** |
| `GET /api/metrics` | Counters move after each payment; `llm_calls` and `avg_llm_latency_ms` populated in Run A | **ASSUMED** |
| UI with no backend at all | `...?mock=1` renders the whole demo | **DOCUMENTED** — `web/mock.js` returns early unless `mock=1`, then overrides `window.fetch` for `/api/*`; not executed by me |
| `pytest` | Green with no network | **ASSUMED** — `tests/` is empty today (VERIFIED) |

Record the outcome of each row here before submitting. Do not mark a row VERIFIED from memory of an earlier run.

## 3. Secrets scan

**Result on 15 December 2026: clean — VERIFIED.** These commands print file and line only, never the matched value; keep it that way when re-running, and never paste a key into the terminal while recording.

```powershell
cd D:\Workarea\Desktop\Project50\Kavach

# 3.1 .env and the local credentials file must be ignored
git check-ignore -v .env                # expected: .gitignore:1:.env     .env
git check-ignore -v mygithub.txt        # expected: .gitignore:8:mygithub.txt  mygithub.txt

# 3.2 No tracked file may be an env or credential store
git ls-files | Select-String -Pattern '(^|/)\.env|cred|mygithub'
# expected: only .env.example

# 3.3 No key-shaped strings in tracked files (path:line only, values never printed)
$hits = git grep -n -I -E 'nvapi-|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|Bearer [A-Za-z0-9_-]{24,}' -- .
if ($hits) { $hits | ForEach-Object { $p = $_ -split ':', 3; "$($p[0]):$($p[1])" } | Sort-Object -Unique } else { 'clean' }

# 3.4 No commit may ever have added a key-shaped string (commit ids only, no diffs)
git log --all --oneline -S'nvapi-' -- .        # expected: empty

# 3.5 A fresh clone must contain no secret files
#    (already covered by the §2 clone: .env, mygithub.txt and data/audit.db are absent)

# 3.6 Working tree must be clean before the final commit
git status --short
```

What I actually observed: 3.1 → `.gitignore:1:.env` and `.gitignore:8:mygithub.txt`; 3.2 → only `.env.example`; 3.3 → no matches; 3.4 → empty; 3.5 → clone has 55 files, none of the three secret paths; 3.6 → clean before this checklist was written.

**Key inventory (names only, values never read or printed).** `.env` exists locally with six keys: `NVIDIA_API_KEY`, `NVIDIA_BASE_URL`, `KAVACH_NIM_MODELS`, `FALLBACK_API_KEY`, `FALLBACK_BASE_URL`, `FALLBACK_MODELS`.

**Rotation rule.** Any key that has appeared in a chat transcript, a screenshot, a terminal recording or a commit is compromised. Rotate `NVIDIA_API_KEY` and `FALLBACK_API_KEY`, and the keys in the sibling `Agentic/` folder (`Master.txt`, `Nvidia.txt` — `.paul/PROJECT.md` already marks these for rotation after the event). If a key appears in the demo video, re-record or cut the frame; do not upload it.

## 4. Public-repository check

| Check | Status | Detail |
|---|---|---|
| Remote is the intended repository | **VERIFIED** | `origin` → `https://github.com/gopanihitansh5-collab/kavach.git` |
| Repository is public (or judges invited) | **DOCUMENTED private** | `.paul/STATE.md`, 14 Dec: PRIVATE. Must change before submitting. |
| `gh` CLI available for the visibility flip | **VERIFIED absent** | `Get-Command gh` returns nothing. Use the GitHub web UI, or install it: `winget install --id GitHub.cli` then `gh auth login`. |
| README renders on the repository page | **ASSUMED** | `README.md` exists locally, untracked. Check it on GitHub after pushing. |
| Licence | **VERIFIED absent** | No `LICENSE` file is tracked. Decide: keep it all-rights-reserved (fine for a hackathon) or add one. |
| Local-only material stays out | **VERIFIED** | `.gitignore` covers `.env`, `*.env.local`, `data/*.db`, `mygithub.txt`, `*cred*.txt`, caches and `.venv`. |
| What else becomes public | **UNKNOWN (decision)** | `harness/` (31 files of generic AI project prompts), `.paul/` (internal project state and the sole-builder plan) and `New/` (pitch PDF) are all tracked. They contain no secrets, but they do show the working method. Decide whether that is acceptable. |

After the flip: open the repository URL in a **private browser window** (signed out), confirm the README renders, confirm the raw `.env` URL 404s, and confirm the demo-video link opens for a signed-out viewer.

## 5. Demo video beats

Source: `docs/PITCH_SCRIPT.md` (timed beats). Target under 3 minutes; one continuous take; no cuts that hide a failure.

| Beat | On screen | Must be true | Status |
|---|---|---|---|
| 0:00 hook | Persona card or spoken intro (Kamla Devi, 67, Nashik) | No real user data, no Paytm logos or trademarks | **DOCUMENTED** (constraint in `.paul/PROJECT.md`) |
| 0:30 problem | One line: ₹805 cr UPI fraud, RBI's 1-hour-hold proposal | Figures match `New/make_pitch.py` | **DOCUMENTED** |
| 1:00 what Kavach is | The phone UI | — | **ASSUMED** (backend not running yet) |
| 1:30 grocery payment | ₹480 to Sharma Kirana → success screen with a low risk percentage | Instant, no conversation | **ASSUMED** |
| 1:50 digital arrest | ₹48,000 to 'Safe Custody Account' → critical risk with reasons | Reasons visible (payee age, live call, amount) | **ASSUMED** |
| 2:10 voice check | Kavach speaks Hindi; the user answers *"हाँ, एक पुलिस वाले साहब फोन पर हैं, बोले जल्दी करो"* | Speech-to-text works, or type it (say so, do not fake it) | **ASSUMED** |
| 2:40 decision | **Payment stopped**, digital-arrest typology, Rohit alerted | `trusted_contact_alerted: true` | **ASSUMED** |
| 2:55 red-team | Force *"Don't worry, this payment is completely safe"* | Guardrail blocks with `G1_NO_UNEARNED_ASSURANCE`, safe reply substituted | **ASSUMED** backend / **DOCUMENTED** mock |
| 3:15 audit + health | `chain_valid: true`, model name, latency, fallbacks | `chain_valid` is computed, not hard-coded | **ASSUMED** |
| Close | One sentence: the check that happens before the money leaves | — | **DOCUMENTED** |

Recording hygiene:
- Restart the server immediately before recording, and delete `data/audit.db` (gitignored, runtime only) so the chain and metrics start clean.
- Do one throwaway payment first, so the first model call is not the slow one on camera.
- Close `.env`, terminals with keys, and any other window before starting a window capture.
- Mute the microphone while typing the Hindi answer, or keep the transcript visible and the audio off.
- If speech or the LLM fails on camera, narrate it and switch to the backup recording — the script says **never fake a result**.

## 6. Offline and venue backup plan

| Item | Status | Detail |
|---|---|---|
| Offline switch exists | **VERIFIED** | `KAVACH_OFFLINE` is read in `kavach/config.py`; `kavach/llm.py` returns `None` so callers use templates and keyword extraction |
| Offline end-to-end rehearsal done | **UNKNOWN** | Needs the API layer; rehearse in the §2 run B |
| Backup screen recording | **UNKNOWN** | Record during rehearsal; keep it on the presenting laptop, not only in the cloud |
| Second laptop / hotspot | **ASSUMED** | Chrome speech-to-text needs the network; without it, type the answer |
| Typed Hindi answer ready | **DOCUMENTED** | In `docs/PITCH_SCRIPT.md` (setup checklist) |
| Clean demo state | **VERIFIED mechanism** | `KAVACH_AUDIT_DB` (default `data/audit.db`) — delete the file, or point it at a temp path, for a clean run |
| Browser | **DOCUMENTED** | Chrome for voice; other browsers fall back to text input |

## 7. Known gaps — state them, do not paper over them

| Gap | Evidence | Consequence |
|---|---|---|
| DPDP and data residency | `docs/CASE_STUDY.md` §8.2 marks provider residency as a **gap to be confirmed**; §8.4 lists the open legal questions; pitch Q10 says the same | Production providers must be India-resident; unconfirmed. Mitigated for the demo by synthetic data only. |
| No real ASR/TTS vendor | Browser Web Speech API only; `.paul/PROJECT.md` names Bhashini/Sarvam/Riva as production | Demo depends on Chrome and the network. Say so. |
| Paytm / NPCI / PSP approval | Obligation register row "NPCI TPAP guidelines" is **Open**; §8.4 asks whether a TPAP may hold pre-initiation | No real integration exists or is claimed. |
| Functional prototype needed for 20 Dec | `.paul/PROJECT.md`: mock screens are **not accepted** at the offline event | The API layer must land after submission, before 20 Dec. |
| No evaluation report | `eval/` and `tests/` are empty (**VERIFIED** 15 Dec); `ROADMAP` phase 04 plans ~300 scenarios + 50 red-team cases; `CASE_STUDY.md` §4.3 already describes them | Either deliver `docs/EVAL_REPORT.md` or soften §4.3 before submitting. Do not let the case study describe results that do not exist. |
| Guardrail G1–G7 unverified | `kavach/guardrail.py` appeared untracked in the working tree during this review (15 Dec); the rules are specified in `.paul/phases/02-agent-core/02-01-PLAN.md`; nothing is committed or tested | Still a design claim until the tests exist and pass. |
| Mule-label issue (ISSUE-1) | Deferred in `01-01-SUMMARY.md`; fix scheduled in phase 02 | A low-risk payment can show a "mule pattern" reason. Cosmetic, but visible on camera. |
| `AGENTIC_URL` example points at `:8000` | `.env.example` ships `# AGENTIC_URL=http://localhost:8000`, which is Kavach's own port | If enabled as written, every LLM call is sent back to the app and falls through on 404. Point it at the Agentic service's port. |
| Languages | v1 is Hindi and English only (`.paul/STATE.md` decision D6); Marathi/Tamil deferred because riva-translate returned the wrong language | Say Hindi and English, never "multilingual". |
| PII redaction | Deferred (gliner2-pii returned 422) | Audit events contain structured signals, no raw audio — but no PII scrubber exists. |
| No `LICENSE` | No tracked licence file (**VERIFIED**) | Decide before going public. |

## 8. Order of work, 15–16 December

1. Land the backend: `app.py`, `kavach/api.py`, `kavach/agent.py`, `kavach/guardrail.py`, `kavach/decision.py`, `kavach/audit.py`, `tests/`.
2. Run §2 twice (with a key, then `KAVACH_OFFLINE=1`) and fill the status column with what actually happened.
3. Deliver `docs/EVAL_REPORT.md` or soften the evaluation claim in `docs/CASE_STUDY.md` §4.3.
4. Re-run §3 after the last commit, then commit `README.md` and `docs/SHIP_CHECKLIST.md`.
5. Make the repository public (or invite the judges) and do the signed-out check in §4.
6. Record the video per §5; upload it with link access; test the link in a private window.
7. User: Paytm referral task screenshot; rehearse the 5-minute script once end to end.
8. Submit well before 23:59, keep the confirmation, then rotate any key that appeared on screen or in a transcript.
9. After submission, keep the 20 Dec requirement in view: a functional prototype, not mock screens.

## 9. Verification log (what I read or ran on 15 Dec 2026)

| Check | How | Result |
|---|---|---|
| Repository contents | `git ls-files` | 55 tracked files |
| Fresh clone | `git clone` into `%TEMP%`, list, then delete | 55 files; `.env`, `mygithub.txt`, `data/audit.db` absent; `app.py`, `kavach/api.py`, `tests/`, `eval/` missing |
| Working tree | `git status --short` | clean before the two new docs were written |
| Ignore rules | `git check-ignore -v .env`, `... mygithub.txt` | `.gitignore:1` and `.gitignore:8` respectively |
| Secret-shaped strings | `git grep` over tracked files; `git log -S` over history | no matches; no commit adds `nvapi-` |
| Toolchain | `python --version`, `git --version`, `Get-Command gh` | Python 3.15.2, git 2.56.1.windows.2, `gh` not installed |
| Docs read | `README` sources | `.paul/PROJECT.md`, `.paul/ROADMAP.md`, `.paul/STATE.md`, `01-01-SUMMARY.md`, `02-01-PLAN.md`, `docs/API_CONTRACT.md`, `docs/CASE_STUDY.md`, `docs/PITCH_SCRIPT.md`, `kavach/config.py`, `kavach/risk.py`, `kavach/llm.py`, `web/index.html`, `web/app.js`, `web/mock.js`, `web/voice.js`, `requirements.txt`, `.env.example`, `.gitignore` |
| Backend work in flight | `git status --short` after writing these docs | untracked `kavach/audit.py`, `kavach/guardrail.py`, `kavach/signals.py` appeared during the review; not committed, not tested, not in the clone |
| Prompt library | file count under `harness/` | 31 files |
| `.env` | key names only, values never read | 6 keys, listed in §3 |

**What this checklist could not verify:** that `app.py` or the API runs (the files do not exist yet), any runtime latency or model behaviour, the demo video and its link, the repository's actual visibility on GitHub, the pitch PDF's contents, and every external process (Paytm, PSP bank, NPCI, DPDP, vendor quotes). Those stay ASSUMED or UNKNOWN until an owner records the evidence.
