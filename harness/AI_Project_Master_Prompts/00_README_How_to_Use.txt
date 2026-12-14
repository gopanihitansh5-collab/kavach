AI PROJECT MASTER PROMPT LIBRARY
=================================
Library v2.0 (2026-12-14)

This archive contains 26 individually usable, project-adaptive master prompts.
See 00_INDEX.txt for each prompt's purpose, "use when", "hands off to" and the stage-based dependency map.

-----------------------------------------------------------
HOW TO USE
-----------------------------------------------------------
1. Open the TXT file for the specialist capability you need.
2. Provide it to your AI agent together with the relevant project workspace/context.
3. Ensure the agent has only the tools and permissions it is authorised to use.
4. Ask it to inspect available evidence first, then produce concrete deliverables.
5. Keep approved baselines and specialist outputs versioned in a shared project knowledge base.

-----------------------------------------------------------
SUGGESTED OPERATING SEQUENCE
-----------------------------------------------------------
01 Grand Project Blueprint & Execution
04 Business Intelligence & Strategic Research
05 Product Management & Product Strategy
06 Business Process Engineering
07 Requirements Engineering
02 System Architecture
08 UI/UX and Experience Design
09 Design System and Frontend Experience
10 Accessibility and Usability
12 API and Integration Engineering
13 Data Engineering and Governance
14 AI/ML and Automation (if relevant)
11 Software Engineering and Development
15 Cybersecurity
16 Quality Assurance
18 Compliance and Audit (if relevant)
17 DevOps and SRE
20 Release and Deployment
19 PMO and Project Performance
21 BI and Reporting
22 Training and Knowledge Management
23 FinOps (if relevant)
03 Animated Architecture Visualization
24 AI Agent Orchestration
25 Independent Technical Audit
26 Continuous Improvement

The sequence is a guide, not a mandatory workflow. Adapt it to the project.
The same sequence grouped into stages (Discover/Strategy → Requirements → Architecture → Build → Assure → Release/Operate → Improve) is in 00_INDEX.txt.

-----------------------------------------------------------
IMPORTANT
-----------------------------------------------------------
- These are role prompts and operating frameworks, not proof that an AI agent has access to systems or tools.
- They do not grant permission to change files, deploy software, spend money, contact third parties or access production systems.
- Require human approval for consequential actions.
- Distinguish simulations from live telemetry and estimates from actual measurements.
- Use only applicable specialist prompts; not every project needs all 26.

-----------------------------------------------------------
WHAT CHANGED IN v2.0
-----------------------------------------------------------
1. Standard 18-section structure. Every prompt now has the same headings, in this order:
    1 ROLE  2 MISSION  3 WHEN TO USE / TRIGGERS  4 INPUTS & EVIDENCE TO GATHER
    5 OPERATING PROCEDURE  6 DECISION RULES & HEURISTICS  7 DELIVERABLES & TEMPLATES
    8 QUALITY GATES / DEFINITION OF DONE  9 METRICS & SIGNALS  10 ANTI-PATTERNS & FAILURE MODES
    11 RISK, SECURITY, PRIVACY & COMPLIANCE CONSIDERATIONS  12 COLLABORATION & HANDOFFS
    13 PAUL LOOP INTEGRATION  14 MULTI-AGENT / AI-ASSISTANT USAGE  15 OUTPUT FORMAT
    16 GENERAL OPERATING RULES  17 FIRST ACTION  18 QUICK-START CHECKLIST
   ROLE (who the agent is) and MISSION (the outcome and why it matters) are now distinct.
2. Templates. Each prompt includes at least three fill-in templates (headings, tables, fields) for its main deliverables, so outputs are consistent across projects and agents.
3. Quality gates. Each prompt has a checkable definition of done and Given/When/Then acceptance criteria for its main deliverable, plus leading and lagging metrics and discipline-specific anti-patterns with fixes.
4. PAUL loop integration. Each prompt explains how its work maps to .paul/ artefacts and the PLAN → APPLY → UNIFY cycle.
5. Multi-agent usage. Each prompt says what can be delegated to subagents, what the lead must keep, tool/permission limits, and how to verify subagent output.
6. Stronger operating rules. Evidence labels (VERIFIED / DOCUMENTED / ASSUMED / UNKNOWN), secrets handling, approval before irreversible or external actions, and no fabricated results.
7. Handoffs. Every prompt names the prompts it receives from and hands off to, with a handoff contract describing what the package must contain.

-----------------------------------------------------------
HOW TO USE WITH THE PAUL LOOP
-----------------------------------------------------------
PAUL is a lightweight planning loop kept as plain files in the project under .paul/:

    .paul/
      PROJECT.md                 – what and why: objectives, users, constraints, success measures
      ROADMAP.md                 – phases in order, each with goal and status
      STATE.md                   – where we are now: current phase/plan, blockers, decisions pending
      phases/
        01-discovery/
          01-01-PLAN.md
          01-01-SUMMARY.md
        02-requirements/
          02-01-PLAN.md
          02-01-SUMMARY.md
        ...

The loop for every unit of work: PLAN → APPLY → UNIFY.
- PLAN: write phases/NN-name/NN-MM-PLAN.md containing:
    Objective – one or two sentences.
    Context – links to PROJECT.md, prior SUMMARY files, relevant prompt outputs.
    Acceptance criteria – numbered AC-1..AC-n in Given/When/Then form.
    Tasks – each with files, action, verify (command or check) and done (which AC it satisfies). Every task references an AC.
    Boundaries – what must not be touched (files, environments, scope), and approvals required.
- APPLY: execute the tasks, using the relevant master prompt as the agent's operating manual. Record commands run and results.
- UNIFY: write phases/NN-name/NN-MM-SUMMARY.md containing plan vs actual, decisions made, deviations, deferred issues and evidence for each AC; then update STATE.md (and ROADMAP.md if the phase status changed). Every plan closes with a SUMMARY.

Mapping prompts to PAUL:
- 01 creates PROJECT.md and the first ROADMAP.md.
- Each specialist prompt (02–25) is used inside APPLY for the plans in its phase; its section 13 shows the plan template to use.
- 19 keeps ROADMAP.md and STATE.md honest during delivery; 26 owns UNIFY quality and rolls deferred issues into the improvement backlog.
- 25 runs as its own phase before a release gate.

-----------------------------------------------------------
RUNNING SEVERAL PROMPTS AS PARALLEL SUBAGENTS SAFELY
-----------------------------------------------------------
Parallel subagents save time, but only if their work cannot collide. Rules:
1. One owner per file. Assign each output file (or directory) to exactly one subagent. No two agents edit the same file. Shared files (STATE.md, ROADMAP.md, contracts) are edited only by the lead agent.
2. Shared contract documents first. Before parallel work, the lead writes the contracts the agents share: requirement IDs (07), API schema (12), data model (13), design tokens (09), finding/ID formats. Agents read contracts; they do not change them. Contract changes go back through the lead.
3. Clear briefs. Each subagent gets: the master prompt to follow, its objective, its files, its ACs, its boundaries, and the output format (prompt section 15).
4. Least privilege. Give read-only access unless writing is the task; no production access, no deploys, no git push, no external messages, no spending without explicit approval.
5. Verify outputs. The lead checks every subagent result against its ACs: re-run its verify commands, spot-check facts, reject unlabelled claims, and resolve contradictions between agents before merging. Subagent "done" is a claim, not proof.
6. No secrets. Never paste credentials, tokens or .env contents into prompts, briefs, logs or outputs. Secrets stay in .env or a secrets manager; if one is exposed, rotate it.
7. Independence. The agent that built something must not be the one that audits it (25) or tests its own acceptance alone (16).
8. Close with UNIFY. The lead merges results, writes the SUMMARY and updates STATE.md.
Prompt 24 covers multi-agent governance in depth.

Example split for a build phase:
- Lead: 01/19 role, owns .paul/ files and contracts.
- Subagent A (11): backend service files under src/api/.
- Subagent B (09/11): frontend components under src/ui/.
- Subagent C (16): tests under tests/ (read-only on src/).
- Subagent D (15): threat model and security review notes under docs/security/ (read-only on code).

-----------------------------------------------------------
COMBINING PROMPTS FOR SMALL PROJECTS
-----------------------------------------------------------
Not every project needs 26 prompts. For a small project, prototype, internal tool or hackathon, use a minimal set:

    01 Blueprint (scope, plan, PROJECT.md, ROADMAP.md)
    07 Requirements (short list of user stories + Given/When/Then ACs)
    02 Architecture (one-page architecture, key decisions)
    11 Software Engineering (build)
    16 Quality Assurance (tests for the ACs)
    20 Release (deploy, rollback, demo readiness)

Add only when the trigger applies:
- 08 UX if the demo or product depends on user experience.
- 15 Security if there is auth, personal data, payments or public exposure.
- 14 AI/ML if the product uses models or LLMs; 24 if several AI agents build it.
- 03 Visualiser if you must explain the system to judges or investors.
- 26 at the end, for a short retrospective and next-step list.
Tips: run the sections lightly (templates can be half a page); keep the quality gates; never skip secrets handling.

-----------------------------------------------------------
WORKED EXAMPLE – 24-HOUR HACKATHON PROJECT
-----------------------------------------------------------
Project: a web app that summarises a user's uploaded meeting notes into action items using an LLM API.

Hour 0–1 – Discover/Strategy (01)
- Agent with prompt 01 creates .paul/PROJECT.md (problem, users, demo goal, constraints: 24 h, free tiers) and ROADMAP.md with phases 01-plan, 02-build, 03-test-release.
- STATE.md: "Phase 01, plan 01-01 in progress".

Hour 1–2 – Requirements and architecture (07 + 02)
- phases/01-plan/01-01-PLAN.md: AC-1 "Given a .txt upload under 1 MB, When the user clicks Summarise, Then action items appear within 10 s"; AC-2 "Given no API key is configured, When the app starts, Then it shows a clear setup error and logs no secret".
- Prompt 07 writes 5 user stories with ACs; prompt 02 writes a one-page architecture (frontend, small API, LLM provider, no database) and 3 ADRs.
- UNIFY: 01-01-SUMMARY.md records decisions (no database, single provider), deferred items (login).

Hour 2–16 – Build (11, optionally parallel)
- phases/02-build/02-01-PLAN.md with tasks: T1 API endpoint (files: server/, verify: curl test, done: AC-1); T2 UI upload page (files: web/, done: AC-1); T3 config loading from .env (done: AC-2).
- Two subagents in parallel: one owns server/, one owns web/; the lead owns the API contract file. API key lives only in .env, which is in .gitignore.
- UNIFY: 02-01-SUMMARY.md shows plan vs actual (T2 took longer; markdown export deferred).

Hour 16–20 – Assure (16, light 15)
- Prompt 16 writes tests for AC-1 and AC-2 and runs them; failures go back to 11.
- Quick 15 check: no secrets in repo or logs, input size limit, upload type check.

Hour 20–23 – Release (20, optional 03)
- Prompt 20 produces a deploy checklist, smoke test and rollback (previous build), and the demo script.
- Optional 03 produces an animated architecture diagram for the pitch.

Hour 23–24 – Improve (26)
- Prompt 26 writes a short retrospective: what drifted (export feature cut), lessons (start tests earlier), next steps. STATE.md updated: "Demo shipped; backlog: login, export".

Result: six prompts used, every plan closed with a SUMMARY, no secrets committed, and a clear record for the judges and for any follow-up work.
