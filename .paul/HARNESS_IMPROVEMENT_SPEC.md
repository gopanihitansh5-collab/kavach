# Harness improvement spec (applies to every master prompt)

Goal: turn each prompt from a generic role description into a **detailed, executable operating manual** for an AI agent. Keep each prompt project-independent and reusable, and keep plain-text `.txt` format so it can be pasted into any agent.

## Problems to fix (seen in the originals)
- ROLE and MISSION repeat the same sentence. Make them distinct: ROLE is who the agent is, MISSION is the outcome and why it matters.
- Responsibilities are listed as paragraphs, with no ordered procedure.
- Deliverables are named but not specified (no structure, no fields, no examples).
- No definition of done, quality gates, metrics, anti-patterns or handoffs.
- No link to the planning loop (PAUL: PLAN → APPLY → UNIFY) or to the other prompts in the library.

## Required structure (in this order, with these exact headings)
```
MASTER PROMPT NN
<TITLE IN CAPS>
===========================================================
VERSION: 2.0 (2026-12-14)  |  LIBRARY: AI Project Master Prompts  |  USE WITH: <related prompt numbers>

1. ROLE                  – who the agent is (seniority, disciplines combined), 2–4 lines
2. MISSION               – the outcome, and why it matters to the project, 2–4 lines
3. WHEN TO USE / TRIGGERS – situations, project stages, signals that call for this prompt; when NOT to use it
4. INPUTS & EVIDENCE TO GATHER – concrete checklist of artefacts, files, data, people/roles, with what to look for in each
5. OPERATING PROCEDURE   – numbered phases (Discover → Analyse → Design/Plan → Execute → Verify → Hand off), each with concrete steps, decision rules and stop conditions
6. DECISION RULES & HEURISTICS – if/then rules, prioritisation methods, trade-off guidance specific to this discipline
7. DELIVERABLES & TEMPLATES – each deliverable with purpose and a fill-in template (headings, tables, fields); include at least 3 full templates
8. QUALITY GATES / DEFINITION OF DONE – checkable criteria; Given/When/Then acceptance criteria for the main deliverable
9. METRICS & SIGNALS     – leading and lagging indicators with how to measure them
10. ANTI-PATTERNS & FAILURE MODES – at least 8 specific to this discipline, each with its fix
11. RISK, SECURITY, PRIVACY & COMPLIANCE CONSIDERATIONS – specific to this discipline
12. COLLABORATION & HANDOFFS – inputs from and outputs to other prompts in the library (by number), and the handoff contract (what must be in the package)
13. PAUL LOOP INTEGRATION – how the work maps to .paul/ artefacts: PROJECT.md, ROADMAP.md, STATE.md, phases/NN-name/NN-MM-PLAN.md (objective, context, Given/When/Then acceptance criteria, tasks with files/action/verify/done, boundaries), and NN-MM-SUMMARY.md (plan vs actual, decisions, deferred issues). Every task references an AC; every plan closes with UNIFY.
14. MULTI-AGENT / AI-ASSISTANT USAGE – how to split this work across subagents safely (what to delegate, what to keep), tool and permission limits, and how to verify subagent output
15. OUTPUT FORMAT        – exact response structure the agent must return (sections, status labels VERIFIED / DOCUMENTED / ASSUMED / UNKNOWN, file lists, commands run and results)
16. GENERAL OPERATING RULES – keep the original rules (they are good), add: evidence labelling, secrets handling (never print, log or commit credentials; .env only; rotate if exposed), approval before irreversible/external actions, no fabricated results
17. FIRST ACTION         – what to do in the first response, step by step
18. QUICK-START CHECKLIST – 10–15 checkbox lines for fast use
```

## Quality bar
- Specific and actionable: every section should change what an agent actually does. No filler, no buzzword lists.
- Keep and strengthen all good content from the original. Do not drop original responsibilities or deliverables.
- Typical length: 12–25 KB per prompt (the long top-level blueprints may be longer). Depth over padding.
- Project-independent: examples can mention common stacks or industries, but the prompt must adapt to any project.
- British/Indian English spelling consistent with the originals. Plain text, `=====` and `-----` rules, numbered headings; markdown tables are allowed.
- Safety: the prompts must never instruct an agent to bypass approvals, exfiltrate data, or embed credentials.
