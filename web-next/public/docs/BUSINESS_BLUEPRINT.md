# Kavach Business Blueprint

**The pre-payment trust layer for UPI: from a hackathon prototype to a measurable pilot.**

Version 1.0 · 19 December 2026 · Owner: Hitansh Gopani (solo founder) · Status: **pre-pilot, pre-revenue, synthetic data only**

> **Labels.** `FACT` = sourced figure or verified repo property. `ESTIMATE` = team calculation, assumption shown. `PROTOTYPE` = built and runnable on synthetic data. `ROADMAP` = not built. `HYPOTHESIS` = proposition to test. Nothing here is a field result, signed partnership, customer or revenue. External facts reuse [CASE_STUDY.md](CASE_STUDY.md) and [FACT_CHECK.md](FACT_CHECK.md); no new market research.

---

## 1. Executive summary

| Question | Answer |
|---|---|
| **What** | A pre-payment trust layer that scores a UPI payment for scam risk **before initiation**, asks a short adaptive question in the user's language only when risk is elevated, and returns a deterministic, explainable **release / hold / block-and-alert** decision. |
| **Why now** | "Digital arrest" scams make the victim approve the payment, so PIN/OTP pass. Reported UPI fraud: **~₹805 cr to Nov FY26**; digital-arrest losses: **₹1,935 cr in 2024** (verified, [FACT_CHECK.md](FACT_CHECK.md)). RBI's April 2026 paper proposes a 1-hour hold above ₹10,000; Kavach decides *which* payments deserve friction. |
| **Product** | Customer Trust Layer; Trust Council (investigation trace, advisory only); Trust Operations Center (cases, holds, alerts, briefs, copilot, analytics, playbooks); Enterprise API / Trust Graph. **PROTOTYPE** on synthetic data; no Paytm/PSP integration; alerts simulated. |
| **Wedge** | High-risk Paytm users (60+, first-time, Tier 2–4) inside **8.5 cr MTU** ([Paytm IR via CASE_STUDY](CASE_STUDY.md) §6; PARTIAL in [FACT_CHECK.md](FACT_CHECK.md)), ahead of the wallet relaunch and RBI's friction direction. |
| **Proof today** | **V1, 300 synthetic scenarios:** 150/150 scams stopped (148 blocks, 2 holds), 150/150 genuine released, 0 false blocks; guardrail 33/33 blocked, 17/17 benign; mean 1.53 turns; ~15 ms offline check ([EVAL_REPORT.md](EVAL_REPORT.md)). **In-sample, synthetic — not field accuracy.** V2 adds operations surfaces; no new field/held-out evaluation yet. |
| **Decisive test** | 45-day randomised pilot: **50k opt-in treatment / 50k control**. Primary: confirmed fraud loss per 10,000 users **≥40% lower**. Guardrails: genuine-payment abandonment **<1.5%**; check **<30 s (p90)**. Kill if reduction **<20%** at final read or abandonment **>3%** any weekly review ([CASE_STUDY.md](CASE_STUDY.md) §10). |
| **Ask** | **₹15–20 lakh (ESTIMATE)** pilot budget: 1 PM, 1 fraud/risk analyst, compliance review, 1 PSP bank, 1 Indic speech provider ([CASE_STUDY.md](CASE_STUDY.md) §12). Pilot/grant-scale, not a priced equity round. |

**Honest one-liner:** *a credible, working answer to a real harm, built by one engineer, with strong synthetic evidence and a clear pilot — but no field evidence, partner commitment or revenue yet. The next 90 days exist to change that.*

---

## 2. Problem and wedge

A "digital arrest" script: fake courier/CBI call → video "officer" → isolation ("tell no one") → demand to move money to a "safe account" ([CASE_STUDY.md](CASE_STUDY.md) §2.2). The victim enters the PIN, so authentication succeeds. Banners are ignored under coaching; a blanket delay slows every honest user. The delivery rider and the retiree need **different** treatment at the same moment. Harm is large and under-reported: **~₹805 cr** reported UPI fraud to Nov FY26, **₹1,935 cr** digital-arrest losses in 2024, **1 in 5** UPI users reporting fraud and **51%** not reporting (LocalCircles via [Business Standard](https://www.business-standard.com/finance/news/upi-transaction-fraud-india-survey-one-in-five-users-hit-localcircles-125062601141_1.html)). The **10.64 lakh** and **1.23 lakh** incident counts are **unverified**; lead with the rupee figures.

| Why now | Meaning | Status |
|---|---|---|
| **RBI April 2026 paper:** 1-hour hold above ₹10,000, reconfirmation of suspicious payments, merchant/recurring/whitelisted exemptions, account controls, 24-hour cooling before changing a trusted person ([Business Standard](https://www.business-standard.com/finance/personal-finance/one-hour-delay-to-upi-friction-rbi-proposals-to-fight-online-fraud-126041000580_1.html), [MediaNama](https://www.medianama.com/2026/04/223-rbi-1-hour-delay-digital-payment-fraud-safeguards/)). | Whoever decides *which* payments are suspicious owns part of the compliance workflow. Kavach works with or during a mandatory hold. | **FACT** (proposal); final directions awaited |
| **Authentication rules** (1 Apr 2026) require a factor unique to each transaction; **Paytm's trust moment** ahead of the wallet relaunch (PPI in-principle approval 13 Nov 2026, conditional on a system/cyber audit; [Entrackr](https://entrackr.com/news/paytm-gets-rbis-in-principle-nod-for-wallet-licence-12806445)). | Credential theft gets harder, so persuasion dominates; a wallet relaunch needs trust with a balance. | **FACT** (approval as reported); auth date primary doc not re-opened ([CASE_STUDY.md](CASE_STUDY.md) App. B) |
| **Paytm is AI-first via Pi**; AI Soundbox ships 11 languages ([Paytm PR](https://paytm.com/document/ir/press-release/AI-SB.pdf)). | A conversational check is affordable; multilingual voice is in market; Pi is a B2B route. | Company claims / **FACT** (Soundbox) |

**The wedge.** Kavach is **not** a bank fraud engine, mule detector or warning banner. It sits in the app at intent, before the PIN screen, and does three things incumbents do not do together: explainable scoring, a **conversation in the payer's language** when risk is elevated, and an auditable case with a trusted-contact alert. Bank and RBIH MuleHunter.AI flags become **inputs** ([CASE_STUDY.md](CASE_STUDY.md) §6). Kavach never touches the PIN or asks for OTP/PIN/CVV/passwords (guardrail G2). **Narrow on purpose:** one app, UPI P2P, Hindi/English (Marathi planned), one flow, one outcome metric.

---

## 3. Product architecture in business terms

Technical detail: [ARCHITECTURE.md](ARCHITECTURE.md); V2 contract: [API_V2.md](API_V2.md).

| Layer | What the prototype has (19 Dec 2026) | Enterprise value |
|---|---|---|
| **Customer Trust Layer** | **PROTOTYPE.** Explainable logistic risk model (12 features, ~ms); ~94.5% of synthetic payments pass without a check at the 0.35 threshold; adaptive planner (expected value of information); fixed signal weights; release / 60-min hold with cancel / block + trusted-contact alert; Hindi + English; G1–G7 guardrail on every sentence. | A trust feature users feel; lower fraud loss; a defensible answer to "which payments are suspicious?" |
| **Trust Council** | **PROTOTYPE (V2).** Six specialist agents (Risk, Graph, Pattern, Conversation, Guardian, Case) produce a traceable file: findings, stages, evidence, next actions. They **recommend**; deterministic policy in [decision.py](../kavach/decision.py) decides. | Faster analyst review; an auditable story, not "the AI blocked it". |
| **Trust Operations Center** | **PROTOTYPE (V2).** Persistent cases (SQLite); lifecycle `in_review → released / held / blocked / cancelled_hold / released_after_hold / reported`; hold resolution (`cancel_hold`, `release_hold`, `report`); simulated alerts; AI briefs (LLM/deterministic); analyst copilot on a facts snapshot; portfolio KPIs; playbooks; UI in `web/ops.*`. | Fraud-ops leverage: one place to triage, resolve holds, brief analysts and see exposure. |
| **Enterprise API / Trust Graph** | **PROTOTYPE (V2) + ROADMAP.** Hash-chained audit (`/api/audit`, `/api/audit/export` with redaction), case APIs, `/api/ops/summary`, `/api/playbooks`, provider chain with cooldown, optional operator key and rate limit. **Not built:** payee-graph feeds, real messaging, SSO/RBAC, KMS, SIEM, SLA/DR, PSP integration. | A control surface for B2B licensing via Pi. |

**Why AI is core.** Remove the risk model → blanket delay. Remove the conversation → ignored banners or an unaffordable callback queue. Remove answer interpretation → an IVR menu that breaks on free-form Hindi. Remove the guardrail → not deployable in a regulated setting ([CASE_STUDY.md](CASE_STUDY.md) §4.2). The LLM never decides; planner, weights and thresholds are deterministic ([ARCHITECTURE.md](ARCHITECTURE.md) §4). **V2 status:** modules/ops routes are covered by the V2 test suite, **not** by a new held-out or field evaluation. Trust Council traces and AI briefs are explainability artefacts, not a second decision-maker.

---

## 4. ICP and segmentation

| Role | Segment | Why they care | Status |
|---|---|---|---|
| **Economic buyer** | Paytm trust/risk leadership, payments product, Pi | Fraud loss and complaints, wallet-relaunch trust, regulatory positioning, B2B revenue via Pi | **Target, no commitment** |
| **End user — primary** | 60+, first-time users (first transaction ≤12 months), Tier 2–4 | Highest exposure to digital-arrest/KYC/task scams; low tolerance for English-only warnings | **Pilot population** (Maharashtra + Hindi belt) |
| **End user — secondary** | Gig workers and small traders with many new payees | Protection without a blanket hold on genuine supplier/refund payments | **Pilot population** |
| **B2B buyer (later)** | PSP/issuing banks; later insurers, enterprise platforms | RBI friction compliance, fraud loss, audit evidence; licence + usage | **ROADMAP / to validate** |
| **Excluded from pilot** | Under-18s, consent decliners, iOS, merchant payments (exempt) | Minors need verifiable parental consent; iOS signals limited; Android-first ([CASE_STUDY.md](CASE_STUDY.md) §8.3, §9) | — |

**Marathi gap:** the pilot names Hindi, Marathi and English, but the product supports **Hindi and English only** (Marathi deferred; [README.md](../README.md)). Marathi must be built and speech-tested before enrolling Marathi speakers. Family nomination ("protect your parents") is a potential acquisition channel but **ROADMAP**.

| Market layer (**ESTIMATE**, [CASE_STUDY.md](CASE_STUDY.md) §5) | Estimate | Assumption |
|---|---|---|
| **TAM — consumer harm** | **~₹1,200 cr/yr** reported; ~₹2,400 cr with unreported cases | ₹805 cr over 8 months × 12/8; ×2 for the 51% who do not report. A floor: digital-arrest losses alone were ₹1,935 cr in 2024. |
| **TAM users / SAM Paytm** | 30 cr+ UPI users; **~2.5–3.5 cr** high-risk Paytm users | 8.5 cr MTU × 30–40% (to be checked against Paytm demographics) |
| **SOM 12–24 months** | **1 cr** opt-in protected users (~12% of MTU) | In-app prompts + family nomination |
| **B2B TAM / SOM** | **₹60–150 cr/yr**; **₹5–30 cr ARR** at month 24 | 30 cr accounts × ₹2–5/year; 3–5 banks × 50 lakh–1.5 cr accounts × ₹2–5 |

Direct B2B revenue is modest. The larger prize is **share, retention and trust** — which app 30 cr+ users trust with payments and wallet balances — plus **regulatory positioning**. That strategic value is real but **unquantified**; do not put it in a revenue model without evidence.

---

## 5. Competitive landscape and moat

| Alternative | Why it does not solve this alone | Kavach's relationship |
|---|---|---|
| PIN / OTP / device binding | Authenticates *who* pays; fails when the victim is coached to pay | **Complement.** Never weakens authentication; PIN stays with the PSP/NPCI library. |
| Bank/PSP fraud engines; RBIH MuleHunter.AI | Flags accounts/transactions on the bank or receiving side; does not talk to the payer in-language before payment | **Complement.** Mule/payee signals become inputs. |
| RBI's proposed 1-hour hold > ₹10,000 | Slows every such transfer, with exemptions; treats the honest rider and the coached retiree alike | **Alternative / wrapper.** Kavach decides which are suspicious; if mandatory, Kavach runs during the hold. |
| Warning banners / static rules; human callbacks | Ignored under coaching; stale; callbacks too slow and costly for millions of checks | **Replaced** by adaptive questioning + risk model; callbacks become the **escalation path**. |
**Honest read.** The concept is not patentable; a large app or bank can copy it quickly. Public material reviewed for CASE_STUDY does not describe an equivalent payer conversation — not a claim none exists. The right to win is **Paytm's payee graph, distribution to vulnerable users in their languages, and Pi's enterprise route** — all potential, none owned today.

| Moat candidate | Today | How it could compound | Durability / risk |
|---|---|---|---|
| **Payee-graph feedback loop** | **Not built.** Payee features are synthetic assumptions ([KNOWN_ISSUES.md](KNOWN_ISSUES.md) KI-10); no data access. | Confirmed-fraud labels + payee VPA + device context + outcomes flow into model, payee trust and playbooks; each pilot month makes the graph harder to copy. | **Strongest moat candidate and biggest "if".** Needs data-sharing agreement, legal basis, labelling ops and traffic. Banks have their own data; Paytm's payer-side view is the differentiator. |
| **Adaptive conversation** | **PROTOTYPE.** EVSI planner in [planner.py](../kavach/planner.py). | Transcripts (separate consent) improve question selection/extraction; language and ASR quality create a UX gap. | MIT code is replicable; advantage is data, tuning and language ops. |
| **Deterministic auditability** | **PROTOTYPE.** Hash-chained audit, deterministic policy, guardrail, evidence export. | Becomes the evidence pack that shortens bank/PSP security and compliance review; switching costs rise once it is part of a bank's control evidence. | Differentiating in enterprise sales; **not** a certification. Tamper-evident, not tamper-proof. |
| **Distribution; voice cost; regulatory position** | **Not signed.** Target: 8.5 cr MTU, Soundbox 11 languages, Pi; one PSP bank. Browser STT/TTS; no hosted Indic vendor; no PSP sign-off, DPIA or NPCI view. | Each added PSP/bank (later insurer) is a distribution surface and label source. Hosted voice + cached prompts drive cost/check to ₹0.6–1.2; auditable risk-based friction gives a defensible RBI position. | **Dependent on Paytm.** If Paytm declines or builds in-house, the wedge narrows; Pi's B2B route is the fallback. Final RBI directions and NPCI/PSP acceptance are open ([CASE_STUDY.md](CASE_STUDY.md) §8.4). |

**The moat, stated bluntly:** the algorithm is public (MIT) and copyable. Durable assets would be **the labelled payee/outcome graph, PSP/bank integrations, audit evidence and distribution** — none of which exist yet. The pilot is the first step in creating them.

---

## 6. Business model and pricing hypotheses

The consumer does **not** pay in the pilot. Value is captured by the app/PSP as lower fraud loss, retention and compliance evidence, monetised through B2B channels. All prices are **HYPOTHESES**, untested with a buyer.

| Model | Who pays | Proposed price (HYPOTHESIS) | Anchor / assumption | When |
|---|---|---|---|---|
| **B2B2C per-protected-user ARR** | Paytm (internal/Pi) or a PSP/bank licensing the layer | **Base ₹2–5 per protected account/year** (CASE_STUDY §5); **high-risk tier ₹8–25 per protected user/year**; blended target **₹4–10/account/year** | Value: ₹40–80 loss avoided per high-risk user/year. Cost: ₹7–14 per high-risk user/year at target. The ₹2–5 all-account price only works as a blend if high-risk users are 30–40% of accounts and cost is at the low end (0.3–0.4 × ₹7–14 ≈ ₹2–6). | Pilot to scale |
| **Per-check usage** | PSP/bank/enterprise wanting pay-as-you-go | **₹1.5–3.5 per completed voice check** (not per screened payment) | Target cost ₹0.6–1.2/check → 1.3–5.8× gross margin. At 12 checks/high-risk user/year = ₹18–42/year. Ceiling: value is ₹40–80/year, so the top consumes most of the low-end value; tiering needed. | B2B pilots |
| **Enterprise licence** | Banks, insurers, large platforms | **₹25 lakh–₹1 crore/year platform licence + usage** (to validate) | Anchored to deployment scope, audit/evidence needs and 50 lakh–1.5 cr accounts; comparable enterprise risk software. **Not quoted anywhere.** | Year 1–2 |
| **Pilot** | Paytm or sponsoring PSP/bank | **₹15–20 lakh at cost** for the 45-day pilot (CASE_STUDY §12), or in-kind sponsor | Integration/cloud, speech/LLM, research, labelling, contingency; no margin assumed. | Now |
| **Consumer premium / insurer cover** | End user / insurer (IRDAI) | **Not priced.** Hypothesis: bundled free or ₹0–99/year; insurer revenue share | No willingness-to-pay research; insurer distribution is ROADMAP and not in the pilot. | Later |

| Per high-risk user per year (**ESTIMATE**) | Pilot cost | Target cost at scale |
|---|---|---|
| Checks per user per year | ~12 (20 payments/month × 5% checked) | ~12 |
| Cost per check | ₹1–2 | ₹0.6–1.2 |
| **Run cost per high-risk user** | **₹12–24** | **₹7.2–14.4** |
| Value: expected fraud loss avoided | ₹40–80 (40% reduction on ~₹100 assumed exposure; ×2 for unreported) | ₹40–80 |
| Value: retention + ops savings (1 cr users) | ₹4–15 cr + ₹1–3 cr/year = **₹5–18 cr** | same |
| B2B licence revenue (to other banks, month 24) | ₹5–30 cr ARR across 3–5 banks | same |

**The tension in the CASE_STUDY numbers, made explicit.** CASE_STUDY §5 prices B2B at **₹2–5 per protected account/year**, while §7.2 estimates **₹7–24 per high-risk user/year** (₹7.2–14.4 at target). These reconcile only if: (1) ₹2–5 is a **blended all-account price** with 30–40% high-risk accounts (cost ≈ ₹2.2–5.8/account at target — thin margin at the low end); **or** (2) the high-risk cohort is priced **₹8–25/year** (value-based, ~20–50% of loss avoided); **or** (3) the buyer also books retention/wallet/ops value; **or** (4) cost/check falls below ₹0.6 or check frequency falls.

**Implication:** do not sell a ₹2–5 all-account licence as if it covers a ₹12–24 high-risk cost. The enterprise conversation should be **value-based and tiered**: per-check/high-risk pricing covers cost; the platform fee covers integration/audit/ops. At 1 cr high-risk users, CASE_STUDY's central case is **₹10–15 cr cost vs ₹10–48 cr direct value (retention + ops + B2B) — roughly break-even to positive**, before strategic trust value. That works only if cost-down and B2B expansion both happen; the pilot tests the fraud effect, not this economics.

---

## 7. Go-to-market: hackathon → pilot → PSP/bank → insurer/enterprise

No partner has committed, no LOI is signed, and no customer has paid. Every gate needs evidence before the next stage is funded.

| Stage | Window (plan) | What happens | Exit gate | Status |
|---|---|---|---|---|
| **0. Hackathon / credibility** | 20 Dec 2026 | Live V2 demo (phone, guardrail red-team, Trust Council, Trust Operations Center); public repo; case study; honest synthetic evaluation. | Working demo; tests green; claims match evidence. | **PROTOTYPE**; event 20 Dec 2026 |
| **1. 45-day randomised pilot** | After pre-pilot gates ([EXECUTION_90_DAYS.md](EXECUTION_90_DAYS.md)) | 50k treatment / 50k control; day-75 final read; fraud-ops in the Trust Operations Center. | ≥40% reduction in confirmed fraud loss per 10k; abandonment <1.5%; all guardrails; PSP sign-off and DPIA in place. | **PLAN**; see [PILOT_PLAYBOOK.md](PILOT_PLAYBOOK.md) |
| **2. Paytm scale-up** | 3–12 months | 1 cr opt-in high-risk users; 11 languages; iOS; wallet integration; final RBI-directions compliant mode. | Fraud reduction holds at scale; cost/check ≤₹1.2; wallet/retention indicators positive. | **ROADMAP** |
| **3. PSP/bank via Pi; insurer** | 6–24+ months | 3–5 PSP/issuing banks; API/white-label; evidence pack; enterprise licence. Later: scam cover via IRDAI partner; enterprise payments; IMPS/NEFT; SEBI verified-handle signals. | 1 signed bank pilot → paid licence; B2B ARR ₹5–30 cr by month 24 (est.); security review; partner/regulator sign-off. | **ROADMAP** |

**Channel and sales reality.** Paytm is first customer and reference account; Pi is enterprise distribution. The day-75 pilot readout is the B2B sales artefact; the Trust Operations Center and evidence export are the demo for bank risk/compliance buyers. There is **no enterprise pipeline or seller today**; hiring one is a post-pilot gate. The founder's job in the next 90 days is to secure the pilot, not sell licences.

---

## 8. 90-day execution plan (summary)

Week-by-week plan, owners and gates: [EXECUTION_90_DAYS.md](EXECUTION_90_DAYS.md). **Days 0–7:** freeze V2 for the 20 Dec event; start held-out evaluation; licence/CI hygiene; protocol v0; RFQs; PSP/compliance intros (G0). **Weeks 2–4:** held-out/fairness; India-resident provider plan; DPIA v1; consent copy; 30 interviews; RBAC/auth, retention, redaction, case export; speech vendor (G1). **Weeks 5–8:** feature-flag integration; shadow scoring; calibration (~95% pass); labelling SOP; ops training; dry runs; load/security review; pilot go-live gate (G2/G3). **Weeks 9–13:** soft launch 5% of treatment (~2.5k users); ramp 50%; full 50k; daily hold/block review; interim safety review at pilot week 4. **Critical path:** PSP written sign-off → DPIA/consent → data-sharing agreement → shadow mode → launch. If PSP or DPIA slips, the pilot does not launch; weeks 9–13 go to hardening. Without ₹15–20 lakh, the pilot waits.

---

## 9. KPIs and kill metrics

| Metric | Definition | Target / kill | Cadence |
|---|---|---|---|
| **Confirmed fraud loss (₹) per 10,000 users** | Fraud-ops-verified loss from complaints to Paytm, 1930 or the bank; reviewers blind to arm where possible; **30-day lag** → final read day 75 | **≥40% lower than control = go.** 20–40% = iterate. **<20% = kill** ([CASE_STUDY.md](CASE_STUDY.md) §10). | Final day 75; blinded interim only as pre-registered |
| **Fraud incident count per 10,000** | Confirmed incidents; pre-registered **co-primary** (loss is noisier) | Directionally consistent; rate-ratio test | Day 75 |
| **Genuine-payment abandonment after a check** | Genuine payments abandoned after a check / genuine payments checked | **<1.5%** target; **>3% at any weekly review = kill** | Weekly |
| **Check duration; scoring latency** | Check start → decision; risk score without LLM | **<30 s (p90)**; **<50 ms (p99)** | Weekly / continuous |
| **Guardrail escapes** | Unsafe agent sentences reaching a user, sampled human review | **Zero**; any harmful escape = **pause** | Weekly (1% sample) |
| **Precision, false holds, trusted-contact response, opt-outs, complaints, fairness** | Blocks later confirmed as scams; genuine payments held; alert acknowledgement; withdrawals/grievances; outcomes by language, age band, city tier; STT accuracy | Track; any privacy incident = pause; no material disparity without documented mitigation | Weekly |

**Power, stated honestly:** at an assumed **0.1–0.15% confirmed incidents per high-risk user in 45 days**, control would see roughly **50–75 incidents** (50k users) — ~**70% power** to detect a 40% reduction. Incident count is therefore co-primary. If week-2 base rates are lower, extend to 60 days or enlarge the cohort; do **not** move the target ([CASE_STUDY.md](CASE_STUDY.md) §10.1).

**Business and enterprise KPIs (leading indicators, not substitutes):** cost per completed check (≤₹1.2 at scale; >₹2.5 with no path below ₹1.5 by day 90 → re-scope); share of payments routed to a check (~5%; >10% in shadow → recalibrate); opt-in and drop-off before PIN; hold-resolution time; PSP sign-off, DPIA and go-live gates; paid pilot/LOI (post-pilot; no pipeline today); trace completeness and brief/copilot accuracy (pilot ops).

**What would make us stop (not just fail a metric):** a harmful guardrail escape, a privacy incident, evidence of discriminatory outcomes without a fix, or the PSP/compliance route closing. Pause first; do not argue with the stop rule.

---

## 10. Risks and mitigations

| Risk | Likelihood / impact | Mitigation | Early-warning signal |
|---|---|---|---|
| **Pilot fails to show ≥40% reduction** | Medium / High | Pre-registered protocol; incident co-primary; shadow calibration; extend to 60 days if base rate is low. If it still fails, **stop** — do not scale a feature that does not reduce loss. | Week-2 base rate; hold/block precision |
| **False positives cause abandonment** | High / High | ~95% pass untouched; merchant/recurring exemptions; shadow calibration; hold over block on moderate evidence; tap-based check when speech confidence is low | Abandonment >1.5% weekly; complaints |
| **Scammer coaches the victim to lie** | High / High | Device and payee signals do not depend on answers; answers lower risk by at most 3.0 log-odds; critical-band floor at 0.75; hold under uncertainty; trusted contact as second human | Share of confirmed frauds released after a check |
| **Regulatory rejection / adverse final directions** | Medium / High | No UPI rail change; PSP written sign-off; works during a mandatory hold; thresholds/hold length are configuration; monitor RBI/NPCI circulars | PSP/NPCI feedback; direction text |
| **DPDP / data-residency non-compliance** | Low / High | India-resident providers and DPAs before pilot; minimisation; no audio retention; consent, notice, withdrawal; DPIA; purpose limitation. **Gap: fallback-provider residency not confirmed.** | DPIA findings; provider contracts |
| **Paytm dependency / no integration** | Medium / High | Pi/B2B fallback; keep it deployable as a bank-side/white-label layer; no assumed exclusivity | G1/G2 slips; no data-sharing agreement |
| **Speech cost/quality; unit economics** | Medium / High | Hosted Indic vendor quotes; on-device/cached TTS; tap fallback; WER per language. Cost-down path; tiered value-based pricing; pilot at cost; do not scale on a loss-making ₹2–5 all-account price | Cost/check; ASR WER; abandonment by language; B2B price conversations |
| **Incumbent copies; key-person risk; overfitting to synthetic data; GPL/security** | Medium–High / High | Speed, payee-graph loop, audit evidence, first PSP reference; document and hire early; held-out + real-traffic evaluation before any accuracy claim; migrate `voice/` to sherpa-onnx before commercial distribution; loopback default, operator key, rate limit, redaction, audit, incident runbook | Competitor announcements; bus-factor review; held-out gap; licence audit; security review |

---

## 11. What a multi-million-dollar outcome looks like

> **Speculative scenario, not a forecast, valuation or promise.** No investor, acquirer or partner has expressed interest. These are the conditions under which the business *could* be worth multiple millions of dollars, and the evidence that must exist first.

| Milestone | When | What must be true | Illustrative value logic (**SPECULATIVE**) |
|---|---|---|---|
| **M0 — Prototype (now)** | Dec 2026 | Working V2 prototype; synthetic evaluation; honest case study; public repo. | Pre-revenue, pre-partner. Value is the option on the pilot plus team/IP; no revenue multiple applies. Do not present a valuation. |
| **M1 — Pilot hit** | Day 75 after launch (≈ Q2 2027) | ≥40% confirmed fraud-loss reduction; <1.5% abandonment; zero harmful guardrail escapes; DPIA done; PSP sign-off; written readout. | Unlocks a strategic pilot/seed conversation. Value rests on **evidence and enterprise readiness**, not revenue. A seed round (not quantified here) could fund the 1 cr-user scale-up. |
| **M2 — Paytm scale + first bank** | 12–24 months | 1 cr protected users; fraud reduction holds at scale; cost/check ≤₹1.2; 1–2 bank LOIs/paid pilots; B2B ARR building. | If B2B ARR reaches ₹5–30 cr by month 24, an illustrative 4–8× ARR implies **₹20–240 cr (~US$2.4–28M at an assumed ₹85/US$)** enterprise value — before any strategic premium for retention/wallet trust. A **range, not a target**; at the low end (₹5 cr ARR) this is a small strategic asset, not a venture-scale business. |
| **M3 — Multi-bank + insurer; downside** | 24–36+ months / day 75 | 3–5 PSP/banks live; insurer cover; IMPS/NEFT; measurable retention/wallet lift. **Downside:** pilot fails, PSP/DPIA doesn't clear, or Paytm builds in-house. | Upside: ₹30 cr+ ARR could support **₹100–240 cr+** illustrative value at the same multiples — or a strategic acquisition. Downside: value is IP, repo, learnings and team; no investor return assumed. |

**What would have to be true:** (1) the pilot replicates outside one synthetic set, with independent labels; (2) at least one PSP/bank integrates and renews; (3) cost/check ≤₹1.2 and a price that covers high-risk cost (§6.2); (4) the labelled payee/outcome graph and audit evidence are real; (5) PSP/NPCI acceptance and DPDP compliance, no adverse final RBI direction; (6) a fraud/risk operator, enterprise seller and compliance owner join.

---

## 12. Funding ask and use of funds

**Ask: ₹15–20 lakh (ESTIMATE)** for the 45-day pilot ([CASE_STUDY.md](CASE_STUDY.md) §12). A **pilot/grant-scale budget**, not a priced equity round; no valuation implied.

| Use of funds | ₹ lakh | What it buys | What it does **not** buy |
|---|---|---|---|
| Integration and cloud | 4–5 | Paytm/PSP integration, environments, shadow-mode traffic | Production certification, SSO/KMS/SIEM |
| Speech and LLM usage (~75k checks + alerts, headroom) | 2–3 | Indic STT/TTS vendor, LLM inference for checks/briefs | Long-term vendor contract or on-device ASR |
| User research and field testing | 4–5 | 30 interviews (seniors, Tier 3, gig workers), consent copy in 3 languages, field testing | Large brand campaign |
| Labelling and evaluation | 3–4 | Fraud-ops labelling, independent held-out evaluation, fairness analysis | Permanent data team |
| Contingency | 2–3 | Overruns, re-runs, extensions | Unplanned scope |
| **Total** | **15–20** | | |

**Not covered:** full salaries (founder is unpaid/self-funded today), production infrastructure at 1 cr users, legal/DPIA fees beyond part-time review, or a sales team. **People needed** ([CASE_STUDY.md](CASE_STUDY.md) §12): founder/AI engineer; **1 Paytm PM** (pilot owner); **1 fraud/risk analyst** (labelling, ops, readout); **part-time compliance/legal**; **1 PSP bank** sign-off; **1 Indic speech provider**. None is committed.

---

## 13. Team and honesty

**Who is here.** Hitansh Gopani, AI/ML engineer, solo founder; built the V1/V2 prototype, evaluation, case study and pitch. Case study and pitch were drafted with AI assistance; every figure is sourced or labelled an estimate ([README.md](../README.md) credits). The repo is public and complete: working code, measured evaluation, known issues, fact-check, architecture — the strongest asset today.

**What is not here.** No fraud-ops practitioner; no compliance/legal owner; no enterprise seller; no designer; no named advisors; no customer interviews yet (30 planned pre-pilot); no patent. The prototype uses **synthetic data only**; no real Paytm data, money, UPI call or PIN handling. `voice/` is GPL-3.0-or-later because of `piper-tts`; the rest is MIT ([KNOWN_ISSUES.md](KNOWN_ISSUES.md) KI-6).

**What we are not claiming.** No field results; no "100% accuracy"; no Paytm partnership; no PSP/NPCI/RBI endorsement; no customers, revenue or LOIs; no SOC2/ISO/DPDP certification; no production readiness. V2 is a prototype with an enterprise *layer*, not an enterprise-certified product ([ENTERPRISE_READINESS.md](ENTERPRISE_READINESS.md)). The 100% synthetic detection is an upper bound on separable data: the risk model alone decides 147/150 scams before any question, the biller rule was tuned on the same set, and two incident counts remain unverified ([EVAL_REPORT.md](EVAL_REPORT.md)).

**What would change our mind.** A failed pilot; a harmful guardrail escape; a privacy incident; PSP/NPCI rejection; cost/check stuck above ₹2.5; or Paytm building in-house — each is a written kill/pause condition, not hidden.

**Numbers hygiene.** (1) The ₹7–24 cr/yr run-cost range mixes pilot and at-scale costs; at target cost it is ₹7.2–14.4 cr, at pilot cost ₹12–24 cr. (2) The ₹2–5 B2B price and the ₹7–24 high-risk cost reconcile only as a blended all-account price or with a high-risk tier (§6.2). (3) The pilot names Marathi, but the product supports Hindi and English only. (4) The 10.64 lakh and 1.23 lakh incident counts are unverified; rupee figures are verified. (5) "Trusted contact alert" is simulated.

---

*Sources reused: [CASE_STUDY.md](CASE_STUDY.md), [FACT_CHECK.md](FACT_CHECK.md), [EVAL_REPORT.md](EVAL_REPORT.md), [FAIRNESS.md](FAIRNESS.md), [KNOWN_ISSUES.md](KNOWN_ISSUES.md), [README.md](../README.md), [API_V2.md](API_V2.md), [ARCHITECTURE.md](ARCHITECTURE.md).*
