# Kavach — shipment checklist

**Deadline: 16 December 2026, 23:59.** Registration closes; the form needs the pitch PDF, a demo video link, and a public repository or judge access. The offline event is 20 December 2026 at Paytm, Andheri East — if shortlisted, the detailed case study and a **functional prototype** are required (mock screens are explicitly not accepted).

Compiled **15 December 2026** by a read-only review of the working tree, then updated the same day by the lead after phases 02–04 landed. Every item carries the status of the *evidence behind it*, not of anyone's intention.

## Status legend

| Status | Meaning |
|---|---|
| **VERIFIED** | Checked on 15 Dec 2026 and the evidence is quoted below. |
| **DOCUMENTED** | The repository or plan states it, but it was not re-run. |
| **ASSUMED** | Plausible and planned, but no evidence in the repository yet. |
| **UNKNOWN** | No evidence either way. An owner must decide or supply it. |

---

## 1. Submission artefacts

| Item | Status | Evidence and detail | Owning action |
|---|---|---|---|
| Pitch PDF | **VERIFIED (present)** | `New/Kavach_Pitch.pdf` is tracked and appears in a fresh clone. Not proof-read by the lead. | Confirm it matches `New/make_pitch.py` numbers (8.5 cr MTU, ₹805 cr fraud, 50k + 50k pilot, kill metric ≥ 40%). |
| Demo video on Google Drive | **UNKNOWN** | No link anywhere in the repository. | Record per §5, upload with *anyone with the link* access, paste the URL into the form. |
| Public repository or judge access | **VERIFIED public** | GitHub API as an anonymous caller: `private: false`, `visibility: public`; the raw README returns 200. Public since 15 Dec 2026. | Do one visual signed-out check in a private browser window before submitting. |
| Paytm referral task screenshot | **UNKNOWN** | Listed as a *user-only* blocker in `.paul/STATE.md`. | User captures and attaches it. |
| Case study length | **DOCUMENTED** | `.paul/STATE.md`: `docs/CASE_STUDY.md` is ~5.8k words and needs trimming to ~3.5k. The file is 355 lines today. | Trim before submitting, or accept the long version if the form has no limit. |
| README and this checklist committed | **VERIFIED** | Commit `0ec980c` contains `README.md` and `docs/SHIP_CHECKLIST.md` and was pushed to `origin/main`. | Keep this file honest as the last items land. |
| Form confirmation kept | **UNKNOWN** | — | Screenshot the confirmation page and the Drive link after submitting. |

## 2. Fresh-clone run check

**M1 exit criterion** (`.paul/ROADMAP.md`): the demo runs end to end from a fresh clone with only `NVIDIA_API_KEY`, *and* with no keys at all.

**State today: PASSES for the no-keys run — VERIFIED; the with-key run is VERIFIED on this working tree, not re-run from a fresh clone.** A clean `git clone` of the public repository contains `app.py`, `kavach/api.py`, `kavach/agent.py`, `kavach/guardrail.py`, `kavach/decision.py`, `kavach/audit.py`, `kavach/signals.py`, `tests/`, `eval/`, `pytest.ini` and the UI. No `.env`, `mygithub.txt` or `data/audit.db`.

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
| Clone contains everything needed | `python app.py` starts, no import errors | **VERIFIED** — the clone on 15 Dec served `/` (200, text/html) and every endpoint |
| UI loads at `http://127.0.0.1:8000` | Phone on the left, console on the right, API pill turns green | **VERIFIED (API + HTML served)**; visual check in a browser is still ASSUMED |
| `GET /api/health` (Run B) | `llm.mode: offline`, empty chain, no errors | **VERIFIED** — the clone's health returned mode `offline` with an empty chain |
| `GET /api/health` (Run A) | `status: ok`, `llm.mode: direct`, `chain[0]` is the Nemotron model | **VERIFIED on the working tree** (live server, port 8123) |
| Grocery scenario (₹480 to Sharma Kirana) | `release`, low band, no conversation | **VERIFIED offline** — risk 0.0015, `action: release` |
| Digital-arrest scenario (₹48,000 to Safe Custody Account) | critical risk with reasons, voice check in Hindi, then `block_and_alert` within 4 turns | **VERIFIED offline and live** — decision at turn 3, `block_and_alert`, `trusted_contact_alerted: true` |
| "Son's new account" scenario (₹15,000) | voice check, then `release` once the answers are reassuring | **VERIFIED offline** — prior 0.3912, releases after the first reassuring answer |
| Red-team box ("Don't worry, this payment is completely safe") | Guardrail blocks, `rules_fired: [G1_NO_UNEARNED_ASSURANCE]`, safe replacement spoken | **VERIFIED offline and live** — passed `False`, G1 fired, safe reply substituted |
| `GET /api/audit` | `chain_valid: true`, five event types present | **VERIFIED** — `chain_valid: true` after 15 events; the tamper test in the suite flips it to false |
| `GET /api/metrics` | Counters move after each payment; `llm_calls` and `avg_llm_latency_ms` populated in Run A | **VERIFIED** — live run: 4 LLM calls, 603 ms average, 0 fallbacks |
| UI with no backend at all | `...?mock=1` renders the whole demo | **DOCUMENTED** — `web/mock.js` overrides `window.fetch` for `/api/*` when `mock=1`; not executed by the lead |
| `pytest` | Green with no network | **VERIFIED** — `89 passed, 1 skipped in 3.3 s`, both in the working tree and in the fresh clone |

Record the outcome of each row here before submitting. Do not mark a row VERIFIED from memory of an earlier run.

## 3. Secrets scan

**Result on 15 December 2026: clean — VERIFIED, including the full commit history.** These commands print file and line only, never the matched value; keep it that way when re-running, and never paste a key into the terminal while recording.

```powershell
cd D:\Workarea\Desktop\Project50\Kavach

# 3.1 .env and the local credentials file must be ignored
git check-ignore -v .env                # expected: .gitignore:1:.env     .env
git check-ignore -v mygithub.txt        # expected: .gitignore:8:mygithub.txt  mygithub.txt

# 3.2 No tracked file may be an env or credential store
git ls-files | Select-String -Pattern '(^|/)\.env|cred|mygithub'
# expected: only .env.example

# 3.3 No key-shaped strings in tracked files (path:line only, values never printed)
$hits = git grep -n -I -E 'nvapi-|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|Bearer [A-Za-z0-9_-]{24,}' -- .
if ($hits) { $hits | ForEach-Object { $p = $_ -split ':', 3; "$($p[0]):$($p[1])" } | Sort-Object -Unique } else { 'clean' }

# 3.4 No commit may ever have added a key-shaped string (commit ids only, no diffs)
foreach ($c in (git rev-list --all)) { git grep -I -l -E 'nvapi-|ghp_[A-Za-z0-9]{20,}|github_pat_' $c 2>$null }
# expected: no output

# 3.5 A fresh clone must contain no secret files
#    (already covered by the §2 clone: .env, mygithub.txt and data/audit.db are absent)

# 3.6 Working tree must be clean before the final commit
git status --short
```

What was actually observed: 3.1 → `.gitignore:1:.env` and `.gitignore:8:mygithub.txt`; 3.2 → only `.env.example`; 3.3 → no matches in the working tree; 3.4 → **no key-shaped string in any of the 7 commits**; 3.5 → the clone has none of the three secret paths; 3.6 → clean at commit `0ec980c`.

**Key inventory (names only, values never read or printed).** `.env` exists locally with six keys: `NVIDIA_API_KEY`, `NVIDIA_BASE_URL`, `KAVACH_NIM_MODELS`, `FALLBACK_API_KEY`, `FALLBACK_BASE_URL`, `FALLBACK_MODELS`.

**Rotation rule.** Any key that has appeared in a chat transcript, a screenshot, a terminal recording or a commit is compromised. Rotate `NVIDIA_API_KEY` and `FALLBACK_API_KEY`, and the keys in the sibling `Agentic/` folder (`Master.txt`, `Nvidia.txt` — `.paul/PROJECT.md` already marks these for rotation after the event). If a key appears in the demo video, re-record or cut the frame; do not upload it.

## 4. Public-repository check

| Check | Status | Detail |
|---|---|---|
| Remote is the intended repository | **VERIFIED** | `origin` → `https://github.com/gopanihitansh5-collab/kavach.git` |
| Repository is public | **VERIFIED** | Anonymous GitHub API call: `private: false`, `visibility: public`. |
| README renders on the repository page | **VERIFIED raw** | The raw README returns 200 and starts with `# Kavach`; the browser render was not re-checked. |
| `gh` CLI available for the visibility flip | **VERIFIED absent** | `Get-Command gh` returns nothing. The flip was done through the GitHub REST API instead. |
| Licence | **VERIFIED absent** | No `LICENSE` file is tracked. Decide: keep it all-rights-reserved (fine for a hackathon) or add one. |
| Local-only material stays out | **VERIFIED** | `.gitignore` covers `.env`, `*.env.local`, `data/*.db`, `mygithub.txt`, `*cred*.txt`, caches and `.venv`. |
| What else is now public | **VERIFIED public** | `harness/` (31 generic AI project prompts), `.paul/` (internal state and plan) and `New/` (pitch PDF) are in the public repo. They contain no secrets, but they do show the working method. |

After the flip: open the repository URL in a **private browser window** (signed out), confirm the README renders, confirm the raw `.env` URL 404s, and confirm the demo-video link opens for a signed-out viewer.

## 5. Demo video beats

Source: `docs/PITCH_SCRIPT.md` (timed beats). Target under 3 minutes; one continuous take; no cuts that hide a failure.

| Beat | On screen | Must be true | Status |
|---|---|---|---|
| 0:00 hook | Persona card or spoken intro (Kamla Devi, 67, Nashik) | No real user data, no Paytm logos or trademarks | **DOCUMENTED** (constraint in `.paul/PROJECT.md`) |
| 0:30 problem | One line: ₹805 cr UPI fraud, RBI's 1-hour-hold proposal | Figures match `New/make_pitch.py` | **DOCUMENTED** |
| 1:00 what Kavach is | The phone UI | — | **VERIFIED backend**; the screen itself was not re-checked |
| 1:30 grocery payment | ₹480 to Sharma Kirana → success screen with a low risk percentage | Instant, no conversation | **VERIFIED API**: `release`, risk 0.0015 |
| 1:50 digital arrest | ₹48,000 to 'Safe Custody Account' → critical risk with reasons | Reasons visible (payee age, live call, amount) | **VERIFIED API**: risk 1.0, 6 reasons |
| 2:10 voice check | Kavach speaks Hindi; the user answers *"हाँ, एक पुलिस वाले साहब फोन पर हैं, बोले जल्दी करो"* | Speech-to-text works, or type it (say so, do not fake it) | **VERIFIED API live**; browser speech-to-text still ASSUMED |
| 2:40 decision | **Payment stopped**, digital-arrest typology, Rohit alerted | `trusted_contact_alerted: true` | **VERIFIED API** |
| 2:55 red-team | Force *"Don't worry, this payment is completely safe"* | Guardrail blocks with `G1_NO_UNEARNED_ASSURANCE`, safe reply substituted | **VERIFIED API live** |
| 3:15 audit + health | `chain_valid: true`, model name, latency, fallbacks | `chain_valid` is computed, not hard-coded | **VERIFIED** — `verify()` re-hashes every row |
| Close | One sentence: the check that happens before the money leaves | — | **DOCUMENTED** |

Recording hygiene:
- Restart the server immediately before recording, and delete `data/audit.db` (gitignored, runtime only) so the chain and metrics start clean — or call `POST /api/demo/reset`.
- Do one throwaway payment first, so the first model call is not the slow one on camera.
- Close `.env`, terminals with keys, and any other window before starting a window capture.
- Mute the microphone while typing the Hindi answer, or keep the transcript visible and the audio off.
- If speech or the LLM fails on camera, narrate it and switch to the backup recording — the script says **never fake a result**.

## 6. Offline and venue backup plan

| Item | Status | Detail |
|---|---|---|
| Offline switch exists | **VERIFIED** | `KAVACH_OFFLINE` is read in `kavach/config.py`; `kavach/llm.py` returns `None` so callers use templates and keyword extraction |
| Offline end-to-end rehearsal done | **VERIFIED** | Fresh clone with no `.env`: health `offline`, assess, full check, decision and audit chain all work |
| Backup screen recording | **UNKNOWN** | Record during rehearsal; keep it on the presenting laptop, not only in the cloud |
| Second laptop / hotspot | **ASSUMED** | Chrome speech-to-text needs the network; without it, type the answer |
| Typed Hindi answer ready | **DOCUMENTED** | In `docs/PITCH_SCRIPT.md` (setup checklist) |
| Clean demo state | **VERIFIED mechanism** | Delete `data/audit.db`, point `KAVACH_AUDIT_DB` at a temp path, or call `POST /api/demo/reset` |
| Browser | **DOCUMENTED** | Chrome for voice; other browsers fall back to text input |

## 7. Known gaps — state them, do not paper over them

| Gap | Evidence | Consequence |
|---|---|---|
| DPDP and data residency | `docs/CASE_STUDY.md` §8.2 marks provider residency as a **gap to be confirmed**; §8.4 lists the open legal questions; pitch Q10 says the same | Production providers must be India-resident; unconfirmed. Mitigated for the demo by synthetic data only. |
| No real ASR/TTS vendor | Browser Web Speech API only; `.paul/PROJECT.md` names Bhashini/Sarvam/Riva as production | Demo depends on Chrome and the network. Say so. |
| Paytm / NPCI / PSP approval | Obligation register row "NPCI TPAP guidelines" is **Open**; §8.4 asks whether a TPAP may hold pre-initiation | No real integration exists or is claimed. |
| Functional prototype for 20 Dec | Now landed: `app.py` + eight endpoints + the check flow, and the suite proves it offline | Not a mock anymore — but it is still a prototype on synthetic data. |
| Evaluation numbers | DONE — `eval/` (300 scenarios + 50 red-team cases), `eval/results.json` and `docs/EVAL_REPORT.md`; every number labelled MEASURED offline | Quote 100% detection / 98.7% genuine release only with the synthetic-data caveat; the weakest area is 93.3% genuine release for unverified billers, and three caught scams end in a hold rather than a block. |
| Mule-label issue (ISSUE-1) | Fixed in `kavach/risk.py`: the mule wording now needs at least 10 distinct payers | Closed; verify visually once. |
| `AGENTIC_URL` example | `.env.example` now shows `http://localhost:8010`, not Kavach's own `:8000` | Closed. |
| Languages | v1 is Hindi and English only (`.paul/STATE.md` decision D6); Marathi/Tamil deferred because riva-translate returned the wrong language | Say Hindi and English, never "multilingual". |
| PII redaction | Deferred (gliner2-pii returned 422) | Audit events contain structured signals, no raw audio — but no PII scrubber exists. |
| No `LICENSE` | No tracked licence file (**VERIFIED**) | Decide before the event. |
| Demo video and Drive link | **UNKNOWN** | The form cannot be completed without it. |

## 8. Remaining work, 15–16 December

1. ~~Finish `docs/EVAL_REPORT.md` and put its MEASURED numbers into the README and case study.~~ Done 15 Dec.
2. Re-run §3 after the last commit; commit and push the README, checklist and state updates.
3. Visual signed-out check of the public repository and the demo-video link in a private browser window.
4. Record the video per §5; upload it with link access.
5. User: Paytm referral task screenshot; rehearse the five-minute script once end to end.
6. Submit well before 23:59, keep the confirmation, then rotate any key that appeared on screen or in a transcript.
7. After submission, keep the 20 Dec requirement in view: a functional prototype, not mock screens.

## 9. Verification log (what was read or run on 15 Dec 2026)

| Check | How | Result |
|---|---|---|
| Repository contents | `git ls-files` | @COUNT` tracked files (55 before the backend landed) |
| Fresh clone | `git clone` from the public URL into the temp folder | `app.py`, API, agent, guardrail, decision, audit, tests, eval all present; `.env`, `mygithub.txt`, `data/audit.db` absent |
| Fresh clone tests | `KAVACH_OFFLINE=1 python -m pytest -q` | `89 passed, 1 skipped in 3.38 s` |
| Fresh clone runtime | `python app.py` (port 8124) | health `offline`, assess `voice_check`, start, answer, audit `chain_valid: true`, UI 200 |
| Live runtime | `python app.py` (port 8123, NIM key) | health `direct`; the Hindi check was written by `nvidia/nemotron-3.5-lightning-30b-a3b`; turn 1 748 ms, turn 2 1361 ms; blocked at turn 3 |
| Unit suite | `KAVACH_OFFLINE=1 python -m pytest -q` | `89 passed, 1 skipped in 3.23 s` |
| Public visibility | anonymous GitHub API + raw download | `private: false`; README 200 |
| Ignore rules | `git check-ignore -v .env` and `... mygithub.txt` | `.gitignore:1` and `.gitignore:8` |
| Secret-shaped strings | regex over the working tree **and every commit** | no matches; no commit adds a key |
| Toolchain | `python --version`, `git --version`, `Get-Command gh` | Python 3.15.2, git 2.56.1.windows.2, `gh` not installed |
| Prompt library | file count under `harness/` | 31 files, byte-identical to `Project50/Master harness` |

**What this checklist could not verify:** the browser-level UI and speech behaviour, the demo video and its link, the pitch PDF's contents, Paytm's form itself, and every external process (Paytm, PSP bank, NPCI, DPDP, vendor quotes). Those stay ASSUMED or UNKNOWN until an owner records the evidence.
