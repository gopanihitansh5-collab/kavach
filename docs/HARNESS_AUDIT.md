# HARNESS AUDIT — v2.0 conformance of the AI Project Master Prompt library

Audit date: 2026-12-15 · Auditor: independent (harness-auditor) · Scope: `harness/` (31 `.txt` files, 771.3 KB) · Spec: `.paul/HARNESS_IMPROVEMENT_SPEC.md` (45 lines) · Method: mechanical parse of every file plus manual spot checks; no file outside `docs/HARNESS_AUDIT.md` was changed.

Evidence labels used below: **VERIFIED** = read at the cited line in the cited file; **DOCUMENTED** = asserted by the library; **ASSUMED** = an inference I did not confirm.

## 1. Verdict

The 26 numbered prompts are strongly conformant on structure, templates, gates, metrics, handoff and safety. The operating procedure is not finished: **23 of 29 prompt files fall short of one stop condition per phase, and 4 give none at all** (spec line 23 requires a stop condition per phase). The three long-form frameworks are outside the mandatory 18-heading contract (spec lines 3 and 12), while `00_INDEX.txt` and `00_README_How_to_Use.txt` claim universal conformance and never list them.

Per-file verdicts: **4 PASS**, **20 PASS with partials**, **5 FAIL** (12 API, 15 Cybersecurity, and the three long-form frameworks). Cell totals across 14 dimensions × 29 files: 369 PASS, 27 PARTIAL, 10 FAIL.

## 2. Scoreboard by dimension (29 prompt files)

| # | Dimension (spec line) | PASS | PARTIAL | FAIL | Note |
|---|-----------------------|------|---------|------|------|
| A | 18 sections, exact headings, in order (12–37) | 26 | 0 | 3 | long-form files have 0 of the 18 numbered headings |
| B | ROLE ≠ MISSION (19–20) | 29 | 0 | 0 | word-overlap 0.017–0.10; e.g. 10 lines 8 vs 14 |
| C | Numbered procedure with phases and steps (23) | 26 | 3 | 0 | 6–9 phases; 10–28 numbered steps |
| D | A stop condition for every phase (23) | 6 | 19 | 4 | **the main defect** — see §4 |
| E | At least 3 fill-in templates (25) | 29 | 0 | 0 | 5–12 templates per file |
| F | Given/When/Then gates + 10–15 checklist (26, 36) | 29 | 0 | 0 | 4–7 ACs; 12–15 boxes |
| G | Leading and lagging metrics (27) | 29 | 0 | 0 | both labelled in every file |
| H | At least 8 anti-patterns, each with a fix (28) | 29 | 0 | 0 | 10–12 per file |
| I | PAUL loop integration (31) | 29 | 0 | 0 | PROJECT/ROADMAP/STATE/PLAN/SUMMARY + UNIFY |
| J | Multi-agent usage, limits, verification (32) | 29 | 0 | 0 | delegate/keep/limits/verify present |
| K | Handoff contract naming package contents (30) | 29 | 0 | 0 | e.g. 10 lines 169–170 |
| L | Size 12–25 KB (42) | 24 | 5 | 0 | long-form exempt; 25 is 32.3 KB |
| M | Safety: no secrets, no approval bypass (45) | 29 | 0 | 0 | scan found none; see §7 |
| N | Plain text, `=====`/`-----` rules, numbered headings (44) | 26 | 0 | 3 | long-form use Markdown `#` headings |

Totals: 369 PASS / 27 PARTIAL / 10 FAIL. A file is FAIL if any dimension is FAIL; `PASS*` means PASS with at least one PARTIAL.

## 3. Per-file results

Legend: **P** = pass, **!** = partial, **F** = fail. `Proc` shows phases / numbered steps. `Stop` shows stop-condition statements / phases (spec line 23). `Tmpl` and `Anti` are counts (thresholds: ≥3, ≥8). `Gates` = Given/When/Then ACs in §8. `Size` in KB; `!` = outside the 12–25 KB band. File numbers 01–26 refer to `harness/AI_Project_Master_Prompts/NN_*.txt`; L1–L3 are the three `harness/*.txt` long-form frameworks.

| # | File | 18§ | R≠M | Proc | Stop | Tmpl | Gates | Met | Anti | PAUL | Multi | Hand | Size | Safe | Result |
|---|------|-----|-----|------|------|------|-------|-----|------|------|-------|------|------|------|--------|
| 01 | 01 Grand_Project_Blueprint | P | P | P 6/28 | P 6/6 | 12 | P 4 | P | 12 | P | P | P | ! 28.4 | P | PASS* |
| 02 | 02 System_Architecture | P | P | P 6/19 | P 6/6 | 9 | P 4 | P | 12 | P | P | P | ! 26.0 | P | PASS* |
| 03 | 03 Animated_Architecture | P | P | P 6/21 | P 6/6 | 6 | P 4 | P | 11 | P | P | P | P 24.3 | P | PASS |
| 04 | 04 Business_Intelligence | P | P | P 6/20 | P 6/7 | 8 | P 4 | P | 11 | P | P | P | P 23.6 | P | PASS |
| 05 | 05 Product_Management | P | P | P 6/21 | P 6/7 | 7 | P 5 | P | 12 | P | P | P | P 23.8 | P | PASS |
| 06 | 06 Business_Process | P | P | P 6/17 | P 6/6 | 8 | P 4 | P | 10 | P | P | P | P 19.5 | P | PASS |
| 07 | 07 Requirements_Engineering | P | P | P 6/22 | ! 2/6 | 8 | P 5 | P | 11 | P | P | P | P 24.7 | P | PASS* |
| 08 | 08 UI_UX_Experience | P | P | P 7/21 | ! 1/7 | 7 | P 4 | P | 12 | P | P | P | P 23.1 | P | PASS* |
| 09 | 09 Design_System | P | P | P 7/23 | ! 1/7 | 6 | P 4 | P | 12 | P | P | P | P 22.2 | P | PASS* |
| 10 | 10 Accessibility_Usability | P | P | P 6/13 | ! 1/6 | 5 | P 4 | P | 11 | P | P | P | P 16.8 | P | PASS* |
| 11 | 11 Software_Engineering | P | P | P 6/17 | ! 1/6 | 5 | P 4 | P | 12 | P | P | P | P 16.5 | P | PASS* |
| 12 | 12 API_Integration | P | P | P 7/16 | F 0/7 | 5 | P 4 | P | 12 | P | P | P | P 17.3 | P | FAIL |
| 13 | 13 Data_Engineering | P | P | P 6/20 | ! 3/6 | 9 | P 6 | P | 12 | P | P | P | P 24.9 | P | PASS* |
| 14 | 14 AI_ML_Automation | P | P | P 6/20 | ! 3/6 | 7 | P 5 | P | 12 | P | P | P | P 23.9 | P | PASS* |
| 15 | 15 Cybersecurity | P | P | P 6/22 | F 0/6 | 9 | P 5 | P | 12 | P | P | P | P 22.4 | P | FAIL |
| 16 | 16 Quality_Assurance | P | P | P 6/16 | ! 1/6 | 7 | P 5 | P | 12 | P | P | P | P 18.8 | P | PASS* |
| 17 | 17 DevOps_SRE | P | P | P 6/18 | ! 1/6 | 8 | P 5 | P | 12 | P | P | P | P 20.4 | P | PASS* |
| 18 | 18 Compliance_Audit | P | P | P 6/10 | ! 1/6 | 8 | P 5 | P | 10 | P | P | P | P 18.2 | P | PASS* |
| 19 | 19 PMO_Intelligence | P | P | P 7/18 | ! 3/7 | 8 | P 4 | P | 12 | P | P | P | P 22.9 | P | PASS* |
| 20 | 20 Release_Change | P | P | P 7/19 | ! 4/7 | 8 | P 4 | P | 12 | P | P | P | P 23.3 | P | PASS* |
| 21 | 21 BI_Analytics | P | P | P 7/18 | ! 1/7 | 8 | P 4 | P | 12 | P | P | P | P 22.4 | P | PASS* |
| 22 | 22 Training_Change | P | P | P 8/18 | ! 1/8 | 9 | P 4 | P | 12 | P | P | P | P 23.2 | P | PASS* |
| 23 | 23 FinOps_Cost | P | P | P 7/16 | ! 1/7 | 9 | P 4 | P | 12 | P | P | P | ! 25.8 | P | PASS* |
| 24 | 24 Agent_Orchestration | P | P | P 7/16 | ! 3/7 | 8 | P 5 | P | 12 | P | P | P | P 24.4 | P | PASS* |
| 25 | 25 Independent_Audit | P | P | P 8/24 | ! 2/8 | 8 | P 4 | P | 12 | P | P | P | ! 32.3 | P | PASS* |
| 26 | 26 Continuous_Improvement | P | P | P 9/25 | ! 1/9 | 7 | P 4 | P | 12 | P | P | P | ! 31.1 | P | PASS* |
| 27 | L1 Grand_Project_Blueprint (long form) | F | P | ! 10-step loop, no phases | F 0 | 12 | P 7 | P | 12 | P | P | P | P 59.1* | P | FAIL |
| 28 | L2 SystemDesign (long form) | F | P | ! 9 phases, unnumbered | F 0/9 | 5 | P 6 | P | 12 | P | P | P | P 46.4* | P | FAIL |
| 29 | L3 Universal_AI_System_Architecture (long form) | F | P | ! 9 phases, unnumbered | ! 1/9 | 8 | P 5 | P | 12 | P | P | P | P 43.6* | P | FAIL |

`*` in the Size column: the spec exempts "long top-level blueprints" from 12–25 KB (line 42), so these are not sized as failures.

## 4. The single most important defect: unbounded operating procedures

Spec line 23 requires the procedure to have "numbered phases ... each with concrete steps, decision rules and **stop conditions**". Measured across all 29 files:

- **Only 6 files meet it** — 01–06, each with one or more stop statements per phase (e.g. 02 lines 74–112: `PHASE A ... (stop: current-state inventory complete ...)`).
- **23 files do not**; the stop-state count is below the phase count. Two extreme cases:
  - `12_API_and_Integration_Engineering.txt`, §5 lines 42–70: 7 phases, 16 numbered steps, **0 stop conditions**. Nothing tells the agent when inventory/contract design is "done enough" to proceed.
  - `15_Cybersecurity_and_Threat_Intelligence.txt`, §5 lines 44–90: 6 phases, 22 steps, **0 stop conditions**. The nearest gate is line 49 ("No authorisation -> passive review only"), which is a boundary, not a phase stop.
- **4 files contain no stop condition at all**: 12, 15, L1, L2. L3 has one stop rule for nine phases (line 687). L2's only occurrence of the word is line 760, "Do not stop after producing a project analysis or a static architecture diagram" — an anti-quit instruction, not a gate.
- Long procedures with a single gate: 26 (9 phases; one stop at line 67), 22 (8 phases; one at line 90), 21 (7 phases; one at line 71), 08/09/10/11/16/17/18/23 (one each), L3 (9 phases; line 687).
- Contrast: 19 has 3 stop statements for 7 phases (lines 66, 92–93) and is the closest of the non-conformers.

Why this is the worst defect (VERIFIED impact, ASSUMED consequence): stop conditions are the only mechanism that tells an agent when evidence is sufficient, when to escalate, and when a handoff is legitimate. Without them a "procedure" degrades into a task list; the phase gates in §8 (Definition of Done) are whole-deliverable gates, not per-phase exits. This one omission touches every section downstream (quality gates, handoff, PAUL task boundaries) in 23 of 29 files.

## 5. Second defect: the three long-form frameworks are outside the contract and invisible to navigation

Spec line 3 says the spec "applies to every master prompt"; line 12 requires the 18 headings "in this order, with these exact headings". **VERIFIED**:

- `Grand Project Blueprint, Strategic Planning & Execution Framework.txt`: line 1 declares itself `MASTER PROMPT 01 — TOP-LEVEL FRAMEWORK (LONG FORM)`; structure is `# PART 0 — ROLE, MISSION, TRIGGERS & INPUTS` (line 17) through `# PART 28 — QUICK-START CHECKLIST` (line 1628), with `## ROLE` / `## MISSION` sub-headings (lines 19, 57). It has 12 templates (T1–T12), 12 anti-patterns and 15 checklist boxes, but **0 of the 18 required numbered headings** and no `5. OPERATING PROCEDURE` section.
- `SystemDesign.txt`: line 18 `## 0. ROLE, MISSION, TRIGGERS & INPUTS` merges required sections 1–4 into one; sections run 0–30 (e.g. `## 24. COLLABORATION & HANDOFFS`, line 1004); execution is `## 15. EXECUTION SEQUENCE` (line 728).
- `Universal AI System Architecture.txt`: line 15 `# 0. ROLE, MISSION, TRIGGERS & INPUTS`; sections 0–33; execution is `# 20. EXECUTION METHODOLOGY` (line 655).
- Format rule (line 44) also fails for these three: they use Markdown `#`/`##` headings rather than plain-text `=====`/`-----` rules.
- Duplicate identity: the long-form files reuse `MASTER PROMPT 01/02/03`, the same IDs as the compact files (01 line 1, 02 line 1, 03 line 1).
- Navigation contradicts the files: `00_INDEX.txt` line 5 states "Each prompt follows the standard 18-section v2.0 structure", yet its catalogue (lines 12–166) lists only 01–26 and never mentions the three long-form files. `00_README_How_to_Use.txt` line 5 says the archive "contains 26 ... master prompts" and line 62 says "Every prompt now has the same headings, in this order". Both statements are **false** for 3 of 29 prompt files.

Impact: 152,619 bytes (149.0 KB, 19.3% of the 771.3 KB library) is unindexed. A reader who browses `00_INDEX.txt` cannot discover the most substantial documents in the box, and a reader who trusts the README will expect a structure those files do not have.

## 6. Five worst offenders

| Rank | File / section | Defect | Evidence |
|------|----------------|--------|----------|
| 1 | `15_Cybersecurity_and_Threat_Intelligence.txt` §5 | 6 phases, 0 stop conditions — in a security prompt whose own subject is authorisation gates | lines 44–90; only boundary at 49 |
| 2 | `12_API_and_Integration_Engineering.txt` §5 | 7 phases, 16 numbered steps, 0 stop conditions | lines 42–70 |
| 3 | `SystemDesign.txt` whole file | 0 of 18 numbered headings; §1–4 collapsed into "0."; no stop conditions in 9 phases | lines 18, 728 |
| 4 | `Universal AI System Architecture.txt` whole file | 0 of 18 numbered headings; "0." merges §1–4; 1 stop condition for 9 phases | lines 15, 655, 687 |
| 5 | `Grand Project Blueprint ... Framework.txt` | 0 of 18 numbered headings (PART 0–28 instead); no operating-procedure section; duplicate ID 01; largest file at 59.1 KB | lines 1, 17, 1073, 1628 |

Honourable mentions (not top 5): 25 at 32.3 KB and 26 at 31.1 KB are 29% and 24% over the 25 KB ceiling; 18 gives its own discipline's risk section only 88 words (§11, line 139) — the thinnest §11 in the library (range 88–206 words).

## 7. What passed (so the fix list stays focused)

- **Structure:** 26/26 numbered files have all 18 headings, exact text, in order (e.g. 10 lines 6–238).
- **ROLE vs MISSION:** distinct everywhere; 10 uses role "you are an accessibility specialist..." (line 8) and mission "identify barriers and make the product operable..." (line 14); word-overlap 0.017–0.10.
- **Templates:** 5–12 fill-in templates per file (all ≥3), e.g. 13 has 9 (TEMPLATE 7.1–7.9, lines 105–154).
- **Anti-patterns:** 10–12 per file, every item carries a fix (e.g. 10 lines 139–149; 01 lines 1453–1464).
- **Gates:** 4–7 Given/When/Then ACs per file (§8 in the 26 numbered prompts) and 12–15 quick-start boxes, all within the 10–15 requirement.
- **Metrics:** every file labels both leading and lagging indicators (e.g. 10 lines 132–135).
- **PAUL / multi-agent / handoff:** present in all 29; §13 (or its long-form equivalent) always names PROJECT.md, ROADMAP.md, STATE.md, PLAN and SUMMARY and closes with UNIFY; the handoff section always names inputs, outputs and the package contents (e.g. 10 line 169).
- **Safety (line 45):** no credential-shaped string in any of the 31 files (scan for `sk-`, `AKIA`, `Bearer`, `api_key=`, `password=`; only placeholders such as `<DB_PASSWORD_FROM_SECRET_STORE>` at L3 line 867). Every "bypass/approval" hit is a prohibition, e.g. 24 line 331 "never bypass approvals"; 15 line 42 "never its value". No instruction to skip approvals, exfiltrate data or embed credentials was found.

## 8. Five concrete fixes

1. **Add one stop line per phase** in the 23 files that lack it, starting with 12 and 15, then 08–11, 16–18, 21–26. Pattern: `Stop condition: <evidence that closes the phase>; if absent, <hold and escalate to role X>.` This single edit converts 23 PARTIAL/FAIL rows into PASS and is testable by counting.
2. **Bring the three long-form frameworks under the contract.** Either insert the 18 required headings as a contract map that points into the PART/section structure, or restructure them. In the same edit, renumber them `01L/02L/03L` so no two files claim `MASTER PROMPT 01`.
3. **Correct the navigation claims.** Add a "Long-form frameworks" block to `00_INDEX.txt`; change `00_README` line 5 to "26 prompts + 3 long-form frameworks"; scope line 62 to the 26 numbered prompts; qualify `00_INDEX` line 5.
4. **Add a conformance check and run it before every release** (a ~50-line script is enough): 18 headings in order, ≥3 templates, ≥8 anti-patterns, one leading and one lagging metric, ≥4 Given/When/Then ACs, stop-condition count ≥ phase count, 10–15 checklist boxes, size band. Report PASS/PARTIAL/FAIL per file so the README claim is measured, not asserted.
5. **Trim the over-size files and finish §16 labels.** 25 (32.3 KB), 26 (31.1), 01 (28.4), 02 (26.0), 23 (25.8) are outside the 12–25 KB band; move repeated template bodies into a shared appendix. Add the literal label set `VERIFIED / DOCUMENTED / ASSUMED / UNKNOWN` to §16 of 14–18, which currently says only "label them" (e.g. 16 line 215) while §15 does name the four labels.

## 9. Method, reproducibility and limits

Checks were mechanical on the raw text: section headings were matched as `^N. TITLE` followed by a `-----` rule; stop conditions were counted as occurrences of `stop` inside §5 (or inside the execution section of the long-form files) and then screened by hand to remove non-gates (e.g. L2 line 760); anti-patterns as numbered items in §10; templates as `TEMPLATE`/`Tn` labels in §7; ACs as `Given`/When/Then sequences in §8; sizes from filesystem bytes. The long-form files were additionally scanned for the 18 heading texts (0 matches each) and for equivalent sections by name.

Limits (ASSUMED unless stated): mechanical counts do not judge whether prose is good, only whether the required element exists; "stop" detection is lexical, so a phase that gates with different wording could be undercounted — I read §5 of 12 and 15 in full and spot-checked the stop and zero-stop lines of 02, 19, 21, 22, 25 and 26 to confirm. The audit does not execute any prompt or test agent behaviour, and does not assess factual accuracy of domain examples. All numbers are as of 2026-12-15; file bytes were read directly. No secret value was printed, stored or copied during the audit.
