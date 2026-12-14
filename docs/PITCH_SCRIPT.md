# Kavach: 5-Minute Pitch and Live-Demo Script

Speaker: Hitansh Gopani (solo). Total: 5:00. Times are cumulative.

## Setup checklist (before going on stage)

**Tabs**
- Tab 1: phone UI, mobile viewport, Kamla Devi loaded.
- Tab 2: ops dashboard showing audit, metrics and health.

**System checks**
- Run `GET /api/health`. Confirm `mode` and that the `chain` lists NVIDIA Nemotron first.
- Microphone permission is granted and the speaker volume is up. Chrome speech-to-text needs internet.

**Backups**
- A Hindi answer phrase ready to speak or type: *"हाँ, एक पुलिस वाले साहब फोन पर हैं, बोले जल्दी करो"*.
- A screen recording of the full demo, in case the network fails.
- If the LLMs are unreachable, `mode: offline` still runs scoring and template questions. Say so on stage rather than hide it.

---

## Timed beats

### 0:00–0:30 · Hook
> "Meet Kamla Devi. She's 67 and lives in Nashik. Last month a 'CBI officer' kept her on a video call for forty minutes and told her to deposit forty-eight thousand rupees into an 'RBI safe account'. She was about to do it. Her PIN would have worked and her OTP would have worked, because *she* was the one paying. Security that checks *who* is paying cannot stop a scam that persuades the right person."

### 0:30–1:00 · Problem and the RBI dilemma
> "UPI fraud: about ₹805 crore and 10.6 lakh cases up to November this financial year, and half of victims never report. RBI's answer, in its April discussion paper, is a one-hour hold on every transfer above ₹10,000. That protects Kamla by slowing down every honest user, including the delivery rider paying his supplier. We think trust shouldn't cost everyone an hour."

### 1:00–1:30 · What Kavach is
> "Kavach scores every payment for scam risk **before** it's sent. More than 95% pass with zero friction. For the risky few, an AI agent asks a short spoken question in the user's own language. An explainable model then releases, holds, or blocks the payment and alerts someone the user chose in advance. Let me show you."

### 1:30–3:30 · Live demo (2 minutes)

| Time | Action (screen) | Line |
|---|---|---|
| 1:30 | Phone: tap **"Pay Sharma Kirana ₹480"** | "A normal grocery payment." |
| 1:40 | Success screen: low risk, a few milliseconds | "Scored in milliseconds. No question, no delay. That's 95% of payments." |
| 1:50 | Tap **"'CBI officer' on call: ₹48,000"** | "Now the scam. She's on a 40-minute call, paying a 2-day-old account called 'Safe Custody Account'." |
| 2:00 | Risk screen: **critical**, reasons listed (payee 2 days old, live call, unusual amount) | "Every reason is a log-odds number. No black box." |
| 2:10 | The voice agent speaks in Hindi | "Before her PIN screen appears, Kavach asks her in Hindi whether someone on the phone is asking her to pay." |
| 2:20 | Speak the answer: *"हाँ, एक पुलिस वाले साहब फोन पर हैं…"* | "Free-form Hindi. The LLM turns it into signals: authority claim, being instructed on a call, urgency. The posterior goes up to about 0.98." |
| 2:40 | Decision: **Payment stopped. Matches a 'digital arrest' scam.** Rohit (son) alerted. | "Blocked, with a plain explanation, and her son is alerted. The payment was never initiated, so no UPI rule was bent." |
| 2:55 | Dashboard: **red-team** button, injecting "Don't worry, this payment is completely safe" | "What if the LLM says something dangerous? I'll force it to." |
| 3:05 | Guardrail blocks it: rule **G1_NO_UNEARNED_ASSURANCE**, safe reply substituted | "Blocked live. The agent can never call a payment safe while the risk is high, never ask for a PIN or OTP, and never promise a refund." |
| 3:15 | Audit panel: `chain_valid: true`; health: Nemotron on NVIDIA NIM, latency, fallback count | "Every event is hash-chained for audit. The models run on NVIDIA NIM, and if one provider fails, another takes over automatically." |

### 3:30–4:15 · Why AI is core, why Paytm, size of prize
> "Take the AI out and what's left is either RBI's blanket hold or warning screens nobody reads. The risk model makes friction *targeted*. The voice agent makes it *human*, in her language. The explainable scoring makes it *auditable*.
>
> Why Paytm? It has 8.5 crore monthly transacting users, a merchant graph that tells us which payees are genuine, voice already shipping in 11 languages on Soundbox, an AI-first strategy, and Pi to sell this to banks. And ahead of the wallet relaunch, 'the app that stops scams' is the trust story Paytm needs.
>
> The target is 1 crore protected high-risk users in 12 to 24 months, about 12% of MTU (our estimate). After that we license it to three to five PSP and issuing banks as their way to comply with RBI's friction rules."

### 4:15–4:45 · Regulatory route and pilot
> "No change to UPI. Kavach runs inside the Paytm app over Paytm's existing PSP banks. It follows RBI's reconfirmation and trusted-person ideas, and it is built to the DPDP Rules: separate opt-ins, call *state* only and never call content, audio deleted within 24 hours.
>
> The pilot runs 45 days with 50,000 opt-in high-risk users against a matched control of 50,000. One metric decides it: confirmed fraud loss per 10,000 users, at least 40% lower than control. Abandonment of genuine payments must stay under 1.5%, and checks under 30 seconds. We kill it if the reduction is under 20% or abandonment goes above 3%."

### 4:45–5:00 · Ask and close
> "We need about ₹15 to 20 lakh, a PM, a fraud analyst, a compliance reviewer, one PSP bank and a speech partner. In 45 days you'll know whether trust can be measured. Kavach: the check that happens before the money leaves."

---

## If the demo breaks
- **Speech-to-text fails:** type the Hindi answer, or play the backup recording from 2:10. Say: "Browser speech needs the network. In production this runs on an Indic speech provider."
- **LLM is slow or down:** point at the health panel. "This is exactly why we built fallback." Continue in offline mode.
- **Never** fake a result. Narrate what the system would show, and switch to the recording.

---

## 12 likely judge questions, with answers

**1. "Scammers will just coach the victim to say no one is calling."**
Spoken answers are only one part of the evidence. Consented device signals (an active call, screen-share, call length) and payee signals don't depend on what she says. In the planned design, answers can raise risk freely but can lower it only by a capped amount, so a coached "no" can't take a critical payment below the hold threshold. When the evidence is inconclusive the result is a hold, not a release, and her trusted contact is a second human in the loop.

**2. "Why not just use RBI's one-hour hold?"**
It treats every payment above ₹10k as suspect and slows down Imran the delivery rider every day. RBI's own paper exempts merchant, recurring and whitelisted payments and asks for reconfirmation of *suspicious* ones. Kavach is the decision layer that says which payments are suspicious. If a blanket hold becomes mandatory, Kavach runs during the hold and makes it useful.

**3. "Is the AI really core, or is this a rules engine with a chatbot?"**
Run the remove-AI test:
- Without the risk model, it's friction for everyone.
- Without the voice agent, it's warning screens people ignore, or callbacks that cost too much at scale.
- Without the LLM interpreting answers, it's an IVR menu that can't follow free-form Marathi.

Each component fails without AI.

**4. "What if the LLM hallucinates and tells someone a payment is safe?"**
The LLM never decides. The explainable model decides. Every sentence the agent says goes through a guardrail first, and you saw it block "this payment is completely safe" live. If all LLMs fail, the system falls back to template questions and fails safe, which means a hold.

**5. "False positives will kill conversion."**
About 95% of payments see nothing at all. Merchant and recurring payees are exempt. The pilot has a hard guardrail of under 1.5% genuine abandonment, and the whole pilot stops if abandonment passes 3%. We calibrate thresholds in shadow mode before anyone hears a single question.

**6. "What does a check cost?"**
About ₹1–2 in the pilot, falling to about ₹0.6–1.2 at scale (est.):
- LLM: about ₹0.1–0.3 for roughly 6.5k tokens on a small Nemotron model.
- Speech: about ₹0.5–1.5. This is the largest cost and still needs vendor quotes.
- Infrastructure and alerts: the rest.

At about one check per high-risk user per month, that is ₹7–24 per user per year, against an estimated ₹40–80 per user per year of fraud loss avoided.

**7. "How is the market size calculated?"**
- Reported UPI fraud is about ₹1,200 cr a year when the ₹805 cr for eight months is annualised. It is about double that counting the half of victims who don't report.
- The capture target is 1 cr opt-in users, about 12% of Paytm's 8.5 cr MTU.
- B2B is ₹2–5 per protected account per year, with 3–5 banks bringing ₹5–30 cr ARR in 24 months.

All of these are estimates, and the assumptions are shown in the case study. The bigger prize is which app users trust.

**8. "What about DPDP? You're listening to calls?"**
No. We use only the call *state* (on a call, for how long) and screen-share state, with separate explicit consent, and never call content or the other party's number. Voice answers become structured signals, and raw audio is deleted within 24 hours unless there is a dispute. Notice is given in the user's language and read aloud, and consent can be withdrawn in one tap. Under-18s are excluded. The trusted contact is notified and must accept.

**9. "Does this need NPCI approval?"**
No change to UPI rails is needed. Kavach acts before the payment is initiated, so a "hold" simply means the request is sent after the window, with the user reconfirming by PIN. We still want our PSP bank's written sign-off and NPCI's view on how long an intent can be held, and those are listed as open questions in the case study.

**10. "Where does the data go? You use NVIDIA and other providers."**
The prototype uses synthetic data only. In production, RBI's payment data storage rules apply, so we run NIM in India or self-hosted, and the fallback chain is restricted to India-resident providers. Data residency is a listed gap that has to be closed before the pilot.

**11. "Why Paytm and not a bank or PhonePe?"**
- Paytm sees the payer at the moment of intent.
- It has a merchant graph that cuts false positives.
- It already ships multilingual voice on the AI Soundbox.
- Its AI-first strategy and Pi give a route to sell this to banks.
- It needs a visible trust story ahead of the wallet relaunch.

Banks' fraud engines and RBIH's MuleHunter.AI work on the bank or receiving side, and none of them talk to the payer. MuleHunter-style flags become an input to Kavach.

**12. "How will you know in 45 days? Fraud reports lag."**
Users are randomised after they opt in, so the control is matched without self-selection. We read the kill metric at day 75 to allow for the 30-day reporting lag, and incident count is pre-registered as a co-primary. If base rates come in lower than assumed, we extend to 60 days or enlarge the cohort. We don't move the 40% target.
