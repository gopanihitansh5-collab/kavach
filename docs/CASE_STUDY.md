# Kavach: Detailed Case Study

**AI that checks risky payments before the money leaves**

Paytm Build for India AI Hackathon, Mumbai (20 Dec 2026). Theme: Cross-Cutting Plays, "Trust as a product feature".
Team Kavach (solo): Hitansh Gopani, AI/ML engineer. Version 1.0, 14 Dec 2026.

> **How to read the numbers.** Figures with a source link are reported facts. **(est.)** means a team estimate, and its assumption is written next to it. **(unverified)** means the claim came from secondary reporting that we have not checked against the primary source. Nothing in this document is a measured result from a real deployment. The prototype has only been evaluated on synthetic scenarios.

---

## 1. Executive summary

| | |
|---|---|
| **Problem** | In scams like "digital arrest", the victim approves the payment personally, so PIN and OTP checks cannot stop them. UPI fraud reached ~₹805 cr and 10.64 lakh incidents up to Nov FY26. About half of victims never report. |
| **Regulatory moment** | RBI's Apr 2026 discussion paper proposes a **1-hour hold on transfers above ₹10,000**, plus reconfirmation for suspicious payments. That protects people by slowing everyone down. |
| **Kavach** | Kavach scores every UPI payment for scam risk **before it is initiated**. About 95% of payments pass with no friction. The risky few get a **short spoken check in the user's language**. An explainable model then decides one of three outcomes: **release**, **hold** (with a cancel window), or **block and alert a trusted contact**. A guardrail checks every sentence the agent says, and every decision is written to a hash-chained audit log. |
| **Why AI is core** | Take the AI out and only two options remain: blanket friction for everyone, or warning screens that users ignore. AI is what makes the friction **targeted**, **conversational** and **explainable**. |
| **Prize** | The segment is high-risk users (seniors, first-time and Tier 2–4 users) within Paytm's **8.5 cr monthly transacting users**. The 12–24 month capture target is **1 cr protected users, about 12% of MTU (est.)**, plus B2B licences to 3–5 PSP or issuing banks. |
| **Right to win** | Paytm has the payee and merchant graph, reaches vulnerable users in their own languages, has an AI-first strategy with an enterprise AI business (Pi), and needs a visible trust story ahead of its wallet relaunch. |
| **Route** | Kavach runs inside the Paytm app as a TPAP feature over Paytm's existing PSP banks, with **no change to UPI rails**. It follows the RBI paper's direction, and its consent design is built to the DPDP Act and Rules. |
| **Smallest test** | A 45-day randomised pilot with 50k opt-in high-risk users and 50k matched controls. **The one metric that decides go or kill is confirmed fraud loss per 10k users. Target: at least 40% lower than control.** Guardrails: under 1.5% of genuine payments abandoned, and checks under 30s. Kill if the reduction is under 20% or abandonment is over 3%. |
| **Ask** | About ₹15–20 lakh pilot budget (est.), 1 PM, 1 fraud/risk analyst, compliance review, 1 PSP bank and an Indic speech provider. |

---

## 2. Customer and problem

### 2.1 Who we protect

These personas are **illustrative composites** built from the public evidence in §2.3. They are not based on our own interviews, which are planned for pilot week −4 (§9).

| Persona | Context | How the scam reaches them | What protects them today, and where it fails |
|---|---|---|---|
| **Kamla Devi, 67, Nashik** (retired teacher, Hindi/Marathi) | Pension account; uses Paytm for groceries and to send money to grandchildren. Her son Rohit lives in Pune. | A "courier/CBI" call claims a parcel in her name holds drugs. She is kept on a video call for 40 minutes and told to tell nobody. | She is approving the payment herself, so PIN and OTP checks pass. She dismisses warning banners. Her son finds out only after the money has gone. |
| **Ramesh, 38, small trader, Tier-3 town in Marathwada** (first-time smartphone user since 2025) | Uses UPI mostly to receive payments; pays suppliers occasionally. | Fake "KYC expired" call, a "refund" collect request, or a screen-share app install. | He doesn't know the difference between *receive* and *pay*, and English-only warnings don't help him. |
| **Imran, 26, delivery rider, Mumbai** (gig worker, Hindi/English) | Pays and gets paid on the move, with many new payees. | A "task job" asks for a refundable deposit, or a fake fine or "account block" call comes in during a shift. | He is under time pressure and pays in seconds. A blanket 1-hour hold would hurt his genuine payments every day. |

Imran is the reason the system is **risk-based**. Kamla is the reason it **talks**.

### 2.2 Anatomy of a "digital arrest" scam, and where Kavach steps in

| # | Scam step | What the victim experiences | Kavach intervention |
|---|---|---|---|
| 1 | **Hook**: a "courier/telecom" call | Fear, confusion | None. This happens outside the app. |
| 2 | **Escalation**: call handed to a fake "CBI/police" officer, often on video | Authority, threat of arrest | None, but the app can see (with consent) that a long call is active. |
| 3 | **Isolation**: "Stay on the call, tell no one" | Secrecy and urgency | Kavach records consented context: on a call for 40 minutes, or a screen-share app open. |
| 4 | **Ask**: "Deposit ₹48,000 to an RBI safe account for verification" | Pays to clear her name | **Pre-payment score** (milliseconds): new payee, mule-like payee signals, amount far above her normal spending, note "verification", live call. Risk is **critical**. |
| 5 | **Pay**: opens Paytm, enters the VPA and amount | About to enter PIN | **Voice check** in Hindi, before the PIN step: *"Kamla ji, before this payment, is someone on the phone asking you to pay right now?"* Her answer ("yes, a police officer") becomes structured signals (authority claim, being instructed on a call, urgency). The posterior rises to about 0.98. |
| 6 | **Outcome** | | **Block and alert:** the payment is never initiated. Rohit gets an alert. Kamla hears a plain explanation: *"Police and RBI never ask for money over UPI."* Every step is logged. |
| 7 | **Retry or coaching** ("Say it's for your son") | | Device signals still hold the score up. Spoken answers have only a **limited ability to lower risk** (planned control, §8). An inconclusive check leads to a **hold**, never a release. |

### 2.3 Evidence

| Evidence | Figure | Source |
|---|---|---|
| UPI fraud, FY26 to November | ~₹805 cr; 10.64 lakh incidents | [Free Press Journal](https://www.freepressjournal.in/amp/tech/india-reports-805-crore-upi-fraud-till-nov-fy26-amid-rising-digital-payments) |
| UPI fraud, FY24 peak | 13.42 lakh incidents; ₹1,087 cr | same |
| Prevalence | 1 in 5 UPI users have faced fraud; 51% of victims did not report | [Business Standard / LocalCircles](https://www.business-standard.com/finance/news/upi-transaction-fraud-india-survey-one-in-five-users-hit-localcircles-125062601141_1.html) |
| Digital arrest scams, 2024 (all channels, not only UPI) | 1.23 lakh cases; ₹1,935 cr lost (MHA reply in Parliament) | [Inc42](https://inc42.com/buzz/indians-lost-inr-1935-cr-to-digital-arrest-scams-in-2024-govt) |
| Digital arrest trend | Reported 2025: ~58k complaints, ₹1,211 cr; Jan–Aug 2026: ~21.9k complaints, ₹647 cr **(unverified, secondary reporting)** | [ThePrint](https://theprint.in/india/governance/after-465-spike-in-2024-mha-data-shows-digital-arrest-scams-are-on-a-decline-in-india/2857002), [the420.in](https://the420.in/?p=103978) |

**What the evidence says.** Volumes fell from the FY24 peak, but losses remain very large and are under-reported. Scams also move: when one script is suppressed, another appears. That is why a static rule list goes stale and a model that learns new patterns is needed.

**Evidence gaps** (to close in the pilot):
- No Paytm-specific fraud base rate.
- No split of losses between UPI P2P and P2M payments.
- No measured abandonment cost of added friction.

---

## 3. Why now

1. **RBI is moving towards friction.** The Apr 2026 discussion paper ([Business Standard](https://www.business-standard.com/finance/personal-finance/one-hour-delay-to-upi-friction-rbi-proposals-to-fight-online-fraud-126041000580_1.html), [MediaNama](https://www.medianama.com/2026/04/223-rbi-1-hour-delay-digital-payment-fraud-safeguards/)) proposes:
   - a 1-hour hold on transfers above ₹10,000, with an option to cancel
   - reconfirmation of suspicious payments
   - exemptions for merchant, recurring and whitelisted payees
   - account-level controls and a kill switch
   - a 24-hour cooling period when the trusted person is changed

   Comments closed on 8 May 2026. Whatever the final directions say, apps will need **a defensible way to decide which payments are suspicious**. Kavach is that decision layer.
2. **Authentication rules changed on 1 Apr 2026.** Each transaction now needs one factor that is unique to it. This makes credential theft harder, so scammers shift further towards *persuading* victims, which authentication cannot stop.
3. **Paytm needs a trust story now.**
   - RBI cancelled the Paytm Payments Bank licence on 24 Apr 2026.
   - Paytm Payments Services Ltd received in-principle approval for a PPI (wallet) licence on 13 Nov 2026, conditional on a system and cyber audit within 6 months ([Entrackr](https://entrackr.com/news/paytm-gets-rbis-in-principle-nod-for-wallet-licence-12806445)).
   - A wallet relaunch only works if people trust it with a balance.
4. **Paytm is AI-first, and the economics work.** Paytm says it is AI-first and is commercialising in-house AI through **Pi** ([Outlook Business](https://www.outlookbusiness.com/corporate/from-losses-to-profits-to-ai-paytm-writes-new-playbook-for-indian-fintech), [YourStory](https://yourstory.com/2026/09/paytms-vijay-shekhar-sharma-predicts-ai-agents-will-eat-apps-by-2027)). Small, fast LLMs such as Nemotron on NVIDIA NIM bring the cost of a conversational check to around a rupee (§7.2).
5. **The market may open up.** NPCI's 30% UPI market-share cap for TPAPs is due on 31 Dec 2026, and a further extension is reported as likely (**unverified**; [Free Press Journal](https://freepressjournal.in/business/npci-likely-to-extend-30-upi-market-share-cap-deadline-again)). Either way, trust is a reason for users to switch apps that does not depend on regulation.

---

## 4. Solution, and why AI is core

### 4.1 How it works

```
Payment intent ──► [1] Risk model (explainable logistic, ms)
                        │ low (~95%+) ──► release, zero friction
                        ▼ medium/high/critical
                   [2] Voice check (LLM agent, user's language, ≤4 turns, <30s)
                        │ answers ──► [3] Signal extraction (LLM → structured signals)
                        ▼
                   [4] Log-odds update → posterior → release / hold (cancel window) / block + alert trusted contact
   Every agent utterance ──► [5] Guardrail (blocks unearned "safe", PIN/OTP asks, refund promises)
   Every event ──► [6] Hash-chained audit log + ops dashboard
```

**Design principle: the LLM talks, the explainable model decides.**
- The LLM never makes the release, hold or block decision. It asks questions and converts free-form answers into a fixed set of signals: authority claim, being instructed on a call, urgency, secrecy, whether the user knows the payee, and payment purpose.
- Each signal adds a stated amount of log-odds, so every decision can be explained in one line per factor.
- LLMs run on NVIDIA NIM (Nemotron). If the primary model fails, the founder's own model-routing service falls back to another provider automatically.

### 4.2 The "remove AI" test

| Take this AI component out | What is left | Does the idea survive? |
|---|---|---|
| Risk model | The same friction for everyone, i.e. RBI's blanket 1-hour hold. Imran's genuine payments get slowed down every day. | **No.** The product becomes a delay. |
| LLM voice agent | Static warning screens, which victims under a scammer's instruction ignore today, or human callbacks, which are too slow and too costly for millions of checks. | **No.** Nobody actually talks to the user at the moment of risk. |
| LLM answer interpretation | A rigid IVR menu ("Press 1 if…"). It can't follow free-form Hindi or Marathi, and scammers can coach victims through it easily. | **No.** The extra evidence that makes targeted friction safe is lost. |
| Guardrail (rules + classifier over LLM output) | An LLM that might say "this is safe", ask for an OTP, or promise a refund. | **No.** It cannot be deployed in a regulated setting. |

Without the AI, Kavach is just a delay. **The AI is what makes it work.**

### 4.3 What the prototype shows (built for the hackathon)
- A phone UI with four preset scenarios: a ₹480 genuine grocery payment, a ₹48,000 "digital arrest" payment to "Safe Custody Account", a ₹15,000 transfer to the son's new account, and a ₹9,999 "KYC refund" with screen sharing.
- Live risk scoring with the reasons shown.
- A Hindi or English voice check using browser text-to-speech and speech-to-text.
- A red-team step that pushes an unsafe agent reply into the conversation, so the audience sees the guardrail block it live.
- An ops dashboard showing the audit chain (`chain_valid`), metrics, the LLM model in use, latency and fallbacks.
- **Evaluation:** 300 synthetic scenarios (150 scams across four typologies, 150 genuine across five) plus 50 adversarial guardrail cases, run offline against the real modules. **Measured:** scam detection 150/150 (100%, 148 blocks + 2 holds), genuine payments released 150/150 (100%), false blocks 0/150, guardrail 33/33 blocked and 17/17 benign passed, mean 1.5 turns, ~15 ms per full check without network or speech. The risk model alone already decides 147/150 scams before any question, so 100% is an upper bound produced by separable synthetic data, not field accuracy, and the biller rule that removed the last false blocks was tuned on this same set. The "he is my son's friend" cover story is caught by a dedicated signal and ends in a 60-minute hold, not a block. Full turn-by-turn analysis: `docs/EVAL_REPORT.md`. **These are synthetic data and the results do not stand in for field performance.**

---

## 5. Market sizing and capture

**Method.** We size bottom-up from users and payments, not from fraud value alone. Every derived number is an estimate, and its assumption is shown.

| Layer | Definition | Estimate | Assumption |
|---|---|---|---|
| **TAM: consumer harm** | Annualised reported UPI fraud | **~₹1,200 cr/yr (est.)**; ~₹2,400 cr/yr counting unreported cases (est.) | ₹805 cr over 8 months × 12/8 ≈ ₹1,207 cr. The ×2 multiplier reflects the 51% who don't report (LocalCircles). UPI only, so it is a floor: digital arrest losses alone were ₹1,935 cr in 2024 across all channels. |
| **TAM: users** | UPI users choosing which app to trust | 30 cr+ users | Same figure as the submitted pitch |
| **SAM: Paytm** | High-risk users within Paytm MTU | **~2.5–3.5 cr users (est.)** | 8.5 cr MTU × 30–40% who are seniors, first-time or Tier 2–4 users (assumption, to be checked against Paytm's own demographic data) |
| **SOM: 12–24 months** | Opt-in protected users | **1 cr users (~12% of MTU) (est.)** | Opt-in with in-app prompts aimed at high-risk segments, plus family nomination ("protect your parents") |
| **B2B TAM** | Licensing to PSP and issuing banks for RBI-friction compliance | **₹60–150 cr/yr (est.)** | 30 cr UPI-active accounts × ₹2–5 per protected account per year |
| **B2B SOM: 24 months** | 3–5 banks, partial rollout | **₹5–30 cr ARR (est.)** | Each bank protects 50 lakh–1.5 cr accounts × ₹2–5 per account. Sold through Paytm's enterprise AI business (Pi). |

**Reading the sizes honestly:**
- Direct B2B revenue is modest.
- The bigger prize is **share and retention**: which app 30 cr+ users trust with payments and, soon, wallet balances.
- The other half of the prize is **regulatory positioning**. If risk-based friction is accepted in place of blanket holds, honest users avoid the delay.

---

## 6. Why Paytm (right to win)

| Asset | Why it matters for Kavach | Fact or claim |
|---|---|---|
| **Scale:** 8.5 cr MTU (Q2 FY27) | Enough payments to learn payee and mule patterns. Smaller apps don't see enough. | Fact ([Paytm IR](https://paytm.com/blog/investor-relations/paytm-q2-fy27-results-pat-225-crore-ebitda-rises-90-to-270-crore/)) |
| **Merchant graph** (QR and Soundbox merchants) | Known-good merchant VPAs pass straight through, which **lowers false positives**. RBI's paper exempts merchant payments as well. | Inference |
| **Multilingual voice already in market:** AI Soundbox, 11 languages (Oct 2025) | Paytm already has the speech user experience and vendor experience. | Fact ([Paytm PR](https://paytm.com/document/ir/press-release/AI-SB.pdf)) |
| **AI-first strategy; Pi enterprise AI business** | Paytm uses Kavach first, then sells it to banks, so the B2B route already exists. | Company claim |
| **Agentic interfaces** | Sharma says agentic interfaces convert 7–8× better. Kavach is an agent that earns trust instead of selling. | Company claim |
| **Brand need** | After the Payments Bank episode and before the wallet relaunch, "the app that stops scams" is the trust story Paytm needs. | Inference |
| **Financial capacity** | Q2 FY27 revenue ₹2,648 cr (+28%), PAT ₹225 cr. A ₹15–20 lakh pilot is a rounding error. | Fact ([exchange4media](https://www.exchange4media.com/marketing-news/paytm-q2-profit-jumps-over-10-fold-to-rs-225-crore-159534.html)) |

**Competitive note.** PhonePe and Google Pay lead UPI share. Banks have server-side fraud engines, and RBIH's MuleHunter.AI flags mule accounts at receiving banks ([Business Standard](https://www.business-standard.com/industry/banking/15-more-banks-to-adopt-rbi-s-mulehunter-fraud-detection-tool-by-october-125080101845_1.html)). **None of these talk to the payer, in the payer's language, before the payment.** Kavach complements mule detection: MuleHunter-style flags become one input to Kavach's payee score.

---

## 7. Business case

### 7.1 Value at 1 cr protected users, per year (est.)

| Value line | Estimate | Assumption |
|---|---|---|
| **User fraud loss avoided** | **₹40–80 cr/yr (est.)** | Average reported loss ≈ ₹1,200 cr ÷ 30 cr users ≈ ₹40 per user per year. We assume high-risk users carry 2.5× that (₹100) and apply the pilot target of 40% reduction, giving ₹40 per user. The ×2 upper bound accounts for unreported cases. |
| **Retention / LTV** | **₹4–15 cr/yr (est.)** | Revenue per MTU ≈ ₹2,648 cr ÷ 8.5 cr ≈ ₹311 per quarter, or ~₹1,250 per year. This is a crude ceiling because it includes merchant and lending revenue. We assume 30% contribution and that 1–4 percentage points less churn among 1 cr protected users keeps 1–4 lakh users. |
| **Fraud-ops and support savings** | **₹1–3 cr/yr (est.)** | 1% of high-risk users have an incident each year; 40% are avoided (40k cases); each handled complaint costs ₹250–750 (assumption) |
| **B2B licensing (month 24)** | **₹5–30 cr ARR (est.)** | §5 |
| **Wallet balance trust** | Not quantified | Tracked in the pilot as a leading indicator: wallet adds per user and balance held, protected vs control. |

### 7.2 Cost per check (transparent estimate)

| Component | Per check | Assumption |
|---|---|---|
| LLM: agent turns plus signal extraction | **~₹0.1–0.3 (est.)** | ≤4 turns, about 6.5k tokens in total (≈6k in, 0.5k out) on a small MoE model (Nemotron ~30B-A3B class). Blended price $0.10–0.40 per million tokens is an assumption; check NIM or self-hosted cost. |
| Speech: Indic speech-to-text and text-to-speech | **~₹0.5–1.5 (est.)** | About 30–45s of audio each way, priced at an assumed ₹0.5–1.5 per audio-minute bundle. This needs **vendor quotes** (Bhashini, Sarvam or others). |
| Infrastructure, logging, trusted-contact SMS or notification | **~₹0.2–0.4 (est.)** | SMS is used only when we alert someone, which is a small share of checks |
| **Total** | **~₹1–2 per check in the pilot; target ₹0.6–1.2 at scale (est.)** | At scale: on-device or cached text-to-speech for fixed prompts, and a tap-based check when confidence in the speech transcript is high |

**Volume.** If a high-risk user makes about 20 UPI payments a month and 5% are checked, that is about 1 check per user per month. At 1 cr users the run cost is **₹7–24 cr/yr (est.)**.

**Unit economics.**
- Per protected user per year: ₹7–24 of cost, against ₹40–80 of user loss avoided.
- The direct return to Paytm comes from retention, B2B revenue and ops savings. In the central case (₹10–15 cr cost vs ₹10–48 cr value) Paytm roughly breaks even to positive.
- **The strategic return is the point**: trust as the reason to choose Paytm, and a credible risk-based alternative to blanket holds.

---

## 8. Regulatory and partner route

### 8.1 Route

| Layer | Entity | Kavach's position |
|---|---|---|
| UPI rails | **NPCI** | **No change to UPI.** Kavach acts in the app **before initiation**. A "hold" defers sending the request to UPI. After the window, the user reconfirms with their UPI PIN, which matches RBI's reconfirmation idea. |
| Payment app | **One97 Communications (Paytm) as TPAP** | Kavach is a feature of the app. Paytm's PSP banks are Axis, HDFC, SBI and Yes Bank ([Business Standard](https://www.business-standard.com/companies/news/paytm-upi-volumes-pre-restriction-market-share-october-2025-125112001125_1.html)). Sharing risk signals and the pilot design need **sign-off from one PSP bank**. |
| Bank-side product | PSP and issuing banks (regulated by RBI) | A B2B version sold via Pi, running inside the bank's fraud stack. The bank remains the regulated entity and decision-maker. |
| Wallet | **Paytm Payments Services Ltd (PPI, in-principle approval)** | Kavach's audit trail and controls are offered as evidence for the conditional system and cyber audit (to be confirmed with PPSL compliance). |
| Insurance (later) | IRDAI-regulated insurer partner | Optional scam cover for Kavach-protected users, distributed under the partner's licence. Not part of the pilot. |
| Investment scams (later) | SEBI | Use SEBI's verified UPI handles for registered intermediaries as a payee trust signal **(unverified for this document; confirm the current SEBI circular)**. |

### 8.2 Obligation register (summary)

| Obligation or source | Type | Control in Kavach | Evidence | Status |
|---|---|---|---|---|
| RBI discussion paper, Apr 2026 (hold, reconfirmation, trusted person, 24h cooling) | Proposed, not yet binding | Hold with cancel window and reconfirmation; trusted contact; 24h cooling period before a trusted-contact change takes effect | Audit log events | Designed; final RBI directions awaited |
| RBI authentication directions (1 Apr 2026) | Binding | Kavach adds a check and **never replaces or weakens authentication**. The PIN is always entered in the PSP or NPCI library. | Architecture doc | Designed |
| RBI payment data storage directive (2018): payment data stored in India | Binding | Production LLM, speech and logs hosted in India (NIM in India or self-hosted). The fallback chain is **restricted to India-resident providers** in production. The prototype uses synthetic data only. | Vendor data-processing agreements; data flow map | **Gap: provider residency to be confirmed** |
| RBI FREE-AI framework (Aug 2025): 7 sutras, 26 recommendations ([RBI](https://rbi.org.in/Scripts/PublicationReportDetails.aspx?ID=1306)) | Guidance | Explainable decisions, human oversight, incident reporting, bias testing | Model card; fairness report | Planned |
| NPCI TPAP guidelines | Binding | Confirm with the PSP bank that deferred initiation and risk scoring are allowed. No changes to the PSP or NPCI library. | PSP bank written sign-off | **Open** |
| DPDP Act 2023 and DPDP Rules 2025 (Rule 4 Nov 2026; most obligations from **13 May 2027**) ([YourStory](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months)) | Binding (phased) | Built to the full Rules now; see §8.3 | Consent records; DPIA | Designed |
| Grievance redressal: DPDP grievance officer, RBI Integrated Ombudsman route | Binding | In-app "Why was my payment held?" with the explanation; escalation to Paytm's grievance officer; turnaround times published | Ticket logs | Planned |

### 8.3 DPDP consent design

| Element | Design |
|---|---|
| **Notice** | Short, plain-language, layered. Shown in the user's chosen language and **read aloud** for users who opt into voice. It lists each data item (call state, screen-share state, voice answers, trusted contact's number), why it's needed, how long it's kept, how to withdraw, and how to complain. |
| **Consent** | Separate opt-in for (a) device context signals, (b) recording or processing the voice check, and (c) nominating a trusted contact. **Kavach's basic payment scoring works without (a)**, so declining does not block payments. No pre-ticked boxes or dark patterns. |
| **Purpose limitation** | Signals are used **only** to assess scam risk on the current payment. They are contractually and technically barred from marketing, credit underwriting or profiling. Access is enforced by role. |
| **Data minimisation** | We record whether a call or screen-share is active and how long the call has lasted, **never call content or the other party's number**. Voice answers are turned into structured signals. |
| **Retention** | Raw audio is deleted within 24h unless the user raises a dispute or a fraud case is opened. Structured signals and the audit log are kept for the period required for payment records (to be confirmed with compliance, e.g. PMLA or RBI record rules). Transcripts are pseudonymised for model improvement **only with separate consent**. |
| **Trusted contact** | The contact is a data principal too. They receive a notice and must accept the nomination. A change takes effect only after a **24h cooling period** (RBI paper), so a scammer can't swap in their own number. |
| **Children** | Under-18s are **excluded from the pilot**. Any later version for minors needs verifiable parental consent under DPDP. |
| **Elderly users** | Elderly users are not a special category under DPDP, but we treat them as high-vulnerability: slower speech, read-back confirmation, an "ask my family" option, and family-assisted enrolment that **still needs the user's own consent**. |
| **Withdrawal** | One tap or a spoken "stop Kavach". Processing stops from that point and the data is deleted according to the retention rules. |
| **Significant data fiduciary** | If Paytm is classified as a significant data fiduciary, Kavach is covered by its annual DPIA and audit. **We assume that classification applies.** |

### 8.4 Open questions (need compliance and legal input; we do not give legal conclusions here)
1. Will NPCI and the PSP accept pre-initiation holds by a TPAP, and are there rules on how long a held intent can wait?
2. If final RBI directions make a blanket hold above ₹10k mandatory, can a risk-based exemption be granted for low-risk payments? If not, Kavach runs **during** the hold and uses it.
3. Can Paytm and partner banks share mule and payee signals (for example MuleHunter outputs) with a TPAP, and on what legal basis?
4. Who is liable if Kavach releases a payment that turns out to be a scam? The pilot copy must **never** imply a guarantee, which is why guardrail G1 exists.

---

## 9. Key risks and mitigations

| Risk | Likelihood / impact | Mitigation | Pilot signal |
|---|---|---|---|
| **False positives cause friction and drop-offs** | High / High | About 95% pass with no check; merchant and recurring payees are exempt; risk thresholds are calibrated per segment; checks are capped at 4 turns and 30s; "hold" is used instead of "block" when the evidence is moderate | Genuine-payment abandonment <1.5%; kill at >3% |
| **Scammer adapts by coaching the victim to lie** ("say no one is calling") | High / High | Consented device signals don't depend on what the user says; spoken answers have a **capped ability to lower risk** (planned rule: answers can't take a critical-band payment below the hold threshold); open, varied questions; contradictions raise risk; trusted contact as a second human | Share of confirmed frauds that were released after a check |
| **Voice spoofing or the scammer answering instead of the victim** | Medium / Medium | The voice check is **not authentication** and uses no voice biometrics. It only adds evidence. Device signals and the answer cap apply, and the PIN stays with the PSP. | Review of check transcripts |
| **Bias across languages, ages and accents** | Medium / High | Speech-to-text accuracy measured per language; if speech confidence is low, fall back to a tap-based check; false-positive and detection rates compared by language, age band and city tier; no protected attributes used as model features | Fairness report each week |
| **LLM hallucination or unsafe wording** | Medium / High | The LLM never decides. Guardrail rules (no unearned "safe", never ask for PIN or OTP, no refund promises) plus a safe template fallback. Blocked replies are logged. | Guardrail blocks per 1k turns; **zero** escapes in sampled human review |
| **LLM or provider outage** | Medium / Medium | Automatic multi-provider fallback; if every provider fails, offline template questions and the scoring model still work (fail-safe: hold, not release) | Fallback rate; p95 check latency |
| **iOS limits** | High / Medium | v1 is Android-first. On iOS we use whatever OS signals are allowed (to be checked) plus the voice check. | Not part of the pilot |
| **Regulatory change** (final RBI directions differ) | Medium / Medium | Policy settings (hold length, thresholds, exemptions) can be changed by configuration; Kavach works with or without a mandatory hold | Monitor RBI and NPCI circulars |
| **Privacy and data-residency breach** | Low / High | India-resident processing, minimisation, 24h audio deletion, hash-chained tamper-evident log, role-based access | DPIA before launch; audit |
| **Trusted-contact misuse** (abusive family member) | Low / Medium | The user picks the contact and can remove them; alerts give a scam reason only, not payment history; 24h cooling period | Complaints |

---

## 10. Pilot plan (45 days)

### 10.1 Design

| Item | Plan |
|---|---|
| **Hypothesis** | Risk-based voice checks cut confirmed fraud loss among high-risk users by at least 40% without unacceptable friction. |
| **Population** | Android Paytm users aged 18+ in high-risk segments: 60+, first transaction within the last 12 months, or Tier 2–4 towns. Languages: Hindi, Marathi and English. Pilot region: Maharashtra plus the Hindi belt. |
| **Cohort and randomisation** | About 100k users who opted in are **randomised 1:1** into 50k treatment and 50k control. Randomisation is stratified by age band, city tier, language and tenure, so the control is matched. Randomising *after* opt-in removes self-selection bias. |
| **Control** | Today's Paytm protections, the status quo, so nobody gets less protection than now. Consent for control users covers the context signals, logged in shadow mode so that we can compare. |
| **Kill / go metric** | **Confirmed fraud loss (₹) per 10,000 users**, treatment vs control. "Confirmed" means fraud ops verified it from a complaint to Paytm, 1930 or the bank, with reviewers blind to the user's arm where possible. Read after a **30-day reporting lag** (day 75). |
| **Target** | **At least 40% lower than control.** |
| **Guardrail metrics** | Genuine-payment abandonment after a check **<1.5%**; check duration **<30s (p90)**; scoring latency <50ms (p99); zero guardrail escapes. |
| **Stop rules** | **Kill** if the reduction is <20% at the final read, or abandonment is >3% at any weekly review. **Pause** on any guardrail escape that causes harm, or a privacy incident. |
| **Secondary metrics** | Fraud incident count per 10k; share of blocks later confirmed as scams (precision); false holds; trusted-contact response rate; opt-out rate; trust survey ("I feel safer paying with Paytm"); wallet top-ups and balance (directional); speech-to-text accuracy and false-positive rate by language and age. |

**Power, stated honestly.**
- Assume high-risk users have 0.1–0.15% confirmed incidents in 45 days (est.). That gives roughly 50–75 incidents in control.
- A 40% reduction is then detectable with about 70% power. Loss in rupees is noisier than incident counts.
- So incident count is **pre-registered as co-primary**, and the analysis is a pre-registered test of the rate ratio.
- If week-2 base rates come in lower, we **extend to 60 days or enlarge the cohort**. We will not change the target.

### 10.2 Timeline

| Week | Activities |
|---|---|
| −6 to −4 | PSP bank and compliance sign-off; DPIA; speech vendor contract; 30 user interviews (seniors, Tier 3, gig workers); consent copy tested in 3 languages |
| −3 to −1 | Integration behind a feature flag; shadow mode on live traffic (score only, no checks) to calibrate thresholds and confirm ~95% pass; fraud-ops labelling playbook; dashboards |
| 1 | Soft launch to 5% of the treatment arm (~2.5k users); daily review of every hold and block |
| 2 | Ramp to 50%; first base-rate and power check |
| 3 | Full 50k treatment; weekly fairness report |
| 4 | **Interim safety review** (abandonment, false positives, guardrail); kill or continue |
| 5–6 | Steady state; scammer-adaptation review (new scripts in the transcripts) |
| 7 (day 45) | Enrolment ends; checks continue for treatment users |
| +30 days (day 75) | Fraud-confirmation lag closes; **final read: go, iterate or kill**; written report to Paytm leadership and the PSP bank |

### 10.3 Instrumentation
- Every event is already written to the hash-chained audit log: `payment_assessed`, `check_started`, `answer_scored`, `guardrail_blocked`, `decision`.
- Each event carries the model version, reasons and log-odds contributions, LLM model and latency, fallback flag and guardrail rules fired.
- Fraud labels are joined from fraud ops and complaints by `payment_id`.
- The metrics API feeds the ops dashboard.
- A weekly 1% random sample of transcripts goes to human review.

---

## 11. Roadmap

| Horizon | Deliverables | Exit criterion |
|---|---|---|
| **0–3 months** | Pilot (§10) on Android; Hindi, Marathi and English; 1 PSP bank; shadow-mode calibration; DPIA | Kill metric met (at least 40%) within the guardrails |
| **3–12 months** | Scale to 1 cr opt-in users; the 11 languages used by Soundbox; iOS (within OS limits); wallet relaunch integration; a mode compliant with the final RBI directions; bank mule-signal feeds (where permitted); 1 B2B bank pilot via Pi | Fraud reduction holds at scale; check cost ≤₹1.2; B2B letter of intent |
| **12–24 months** | B2B for 3–5 PSP or issuing banks, covering IMPS and NEFT as well as UPI; insurer-partner scam cover (IRDAI route); SEBI verified-handle signals for investment scams; scam-pattern sharing across the industry (subject to law) | ₹5–30 cr ARR (est.); trust shown as a measurable reason to choose Paytm |

---

## 12. What we need

| Need | Detail |
|---|---|
| **People** | AI engineer (founder), 1 Paytm PM, 1 fraud/risk analyst, part-time compliance and legal review |
| **Data** | Anonymised transactions labelled fraud or genuine, mule and payee risk flags and past complaints, under a data-sharing agreement, inside Paytm's environment |
| **Partners** | 1 PSP bank for pilot sign-off; an Indic speech provider (e.g. Bhashini or Sarvam) |
| **Budget: about ₹15–20 lakh (est.)** | Integration and cloud ₹4–5L; speech and LLM usage (about 75k checks plus alerts, with headroom) ₹2–3L; user research and field testing ₹4–5L; labelling and evaluation ₹3–4L; contingency ₹2–3L |

---

## Appendix A: Sources (accessed Dec 2026)

1. Paytm Q2 FY27 results: [Paytm IR blog](https://paytm.com/blog/investor-relations/paytm-q2-fy27-results-pat-225-crore-ebitda-rises-90-to-270-crore/); [exchange4media](https://www.exchange4media.com/marketing-news/paytm-q2-profit-jumps-over-10-fold-to-rs-225-crore-159534.html)
2. PPI in-principle approval: [Entrackr](https://entrackr.com/news/paytm-gets-rbis-in-principle-nod-for-wallet-licence-12806445)
3. RBI discussion paper on digital payment safeguards: [Business Standard](https://www.business-standard.com/finance/personal-finance/one-hour-delay-to-upi-friction-rbi-proposals-to-fight-online-fraud-126041000580_1.html); [MediaNama](https://www.medianama.com/2026/04/223-rbi-1-hour-delay-digital-payment-fraud-safeguards/)
4. UPI fraud FY26: [Free Press Journal](https://www.freepressjournal.in/amp/tech/india-reports-805-crore-upi-fraud-till-nov-fy26-amid-rising-digital-payments)
5. LocalCircles survey: [Business Standard](https://www.business-standard.com/finance/news/upi-transaction-fraud-india-survey-one-in-five-users-hit-localcircles-125062601141_1.html)
6. Paytm AI strategy and Pi: [Outlook Business](https://www.outlookbusiness.com/corporate/from-losses-to-profits-to-ai-paytm-writes-new-playbook-for-indian-fintech); [YourStory](https://yourstory.com/2026/09/paytms-vijay-shekhar-sharma-predicts-ai-agents-will-eat-apps-by-2027)
7. Paytm AI Soundbox: [Paytm press release](https://paytm.com/document/ir/press-release/AI-SB.pdf)
8. Digital arrest losses in 2024 (MHA): [Inc42](https://inc42.com/buzz/indians-lost-inr-1935-cr-to-digital-arrest-scams-in-2024-govt); trend after 2024 (unverified): [ThePrint](https://theprint.in/india/governance/after-465-spike-in-2024-mha-data-shows-digital-arrest-scams-are-on-a-decline-in-india/2857002), [the420.in](https://the420.in/?p=103978)
9. MuleHunter.AI rollout: [Business Standard](https://www.business-standard.com/industry/banking/15-more-banks-to-adopt-rbi-s-mulehunter-fraud-detection-tool-by-october-125080101845_1.html)
10. DPDP Rules 2025 phasing: [YourStory](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months); [PIB](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)
11. RBI FREE-AI framework: [RBI](https://rbi.org.in/Scripts/PublicationReportDetails.aspx?ID=1306)
12. Paytm TPAP and PSP banks; UPI share: [Business Standard](https://www.business-standard.com/companies/news/paytm-upi-volumes-pre-restriction-market-share-october-2025-125112001125_1.html)
13. NPCI market-share cap: [Business Today](https://www.businesstoday.in/tech-today/news/story/npci-extends-30-upi-market-share-cap-deadline-on-3rd-party-apps-to-december-2026-459171-2024-12-31); further extension reported (unverified): [Free Press Journal](https://freepressjournal.in/business/npci-likely-to-extend-30-upi-market-share-cap-deadline-again)
14. International precedent:
    - UK PSR mandatory APP scam reimbursement, from 7 Oct 2024, capped at £85,000 and split 50:50 between sending and receiving firms: [PSR](https://www.psr.org.uk/information-for-consumers/app-fraud-reimbursement-protections)
    - Singapore 12-hour cooling-off periods for high-risk banking activities and Money Lock: [DBS](https://www.dbs.com.sg/personal/support/general-digibank-security-cooling-period.html); [OCBC](https://www.ocbc.com/personal-banking/security/secure-banking-ways/cooling-off-periods)
    - The lesson from both: regulators move liability towards payment firms. A firm that can show it applied *targeted* friction is better placed.

## Appendix B: Facts not independently verified for this document
- The RBI authentication directions date (1 Apr 2026), the Payments Bank cancellation date (24 Apr 2026), the DLG context and the 7–8× conversion figure come from the team brief or company claims. The primary documents were not re-opened.
- The SEBI verified UPI handle mechanism, the digital arrest figures after 2024, and any NPCI extension after Dec 2026 are unverified.
- All per-check costs, segment shares, base rates and revenue lines are **team estimates** that need vendor quotes and Paytm's internal data.

## Appendix C: Independent verification (15 December 2026)

An independent news search (Monid, used as a build-time research tool only) re-checked the external
figures. Full detail and links: `docs/FACT_CHECK.md`. Summary:

- **Confirmed by two or more named outlets with dates:** RBI's April 2026 proposal for a 1-hour hold
  on transfers above ₹10,000 (Reuters, Hindustan Times, Fortune India, India Today, MediaNama, Indian
  Express); UPI fraud of ₹805 crore up to November FY26 (Free Press Journal, YourStory, the420.in);
  digital-arrest losses of ₹1,935 crore in 2024 (Inc42); Paytm's Q2 FY27 PAT of ₹225 crore and 28%
  revenue growth (Economic Times BFSI, Business Standard, BW Disrupt); DPDP Rules fully operational
  on 13 May 2027 (Security Boulevard, Legal500, Reed Smith); NPCI's 30% cap deadline extension being
  reported as likely on 10 December 2026 (MoneyControl).
- **Still unverified:** the **1.23 lakh digital-arrest case count** and the **10.64 lakh UPI incident
  count**. The rupee figures that carry the argument are confirmed; if a judge presses on counts,
  quote the loss figures or re-check the MHA / Parliament reply first.
