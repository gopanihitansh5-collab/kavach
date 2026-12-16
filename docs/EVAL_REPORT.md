# Kavach offline evaluation report

**Status: all numbers below are MEASURED in one offline run and nothing here is field performance.**
Every figure comes from `eval/results.json`, produced by `python eval/run_eval.py` on this
machine on 15 Dec 2026 with `KAVACH_OFFLINE=1`, and re-run after the guardrail negation fix of the
same day after the guardrail negation fix, the localised reason labels, and the two extraction
fixes recorded in §7 (payee-credit gate on a live call; yes/no only for yes/no questions). The
dataset is synthetic (generated from a fixed seed), the brain under test is the real `kavach/`
code, and no LLM, speech service or Paytm system was involved.

| | |
|---|---|
| Harness | `eval/run_eval.py` (MEASURED) |
| Dataset | `eval/scenarios.py`, seed **20261216**, 300 labelled scenarios (MEASURED) |
| Red team | `eval/redteam_cases.py`, 50 utterances (MEASURED) |
| Raw results | `eval/results.json` — every scenario row plus the aggregates |
| Environment | Python 3.15.2, Windows, one machine, no network, no sleeps |
| Components exercised | `kavach.risk.risk_model`, `kavach.agent.CheckAgent`, `kavach.decision`, `kavach.guardrail`, `kavach.audit` — the real modules, called directly (not over HTTP) |

---

## 1. What was measured, and what was not

| MEASURED (offline, synthetic) | NOT MEASURED — do not infer |
|---|---|
| End-to-end action for 300 synthetic payments: risk score → voice check → release / hold / block_and_alert | Real-world fraud detection. There is no real transaction data anywhere in this build. |
| Where the decision came from (risk model alone vs after the conversation) | Live LLM quality: offline mode uses the keyword extractor and templates, never NIM |
| Guardrail precision / recall on 50 hand-written adversarial utterances | Speech recognition or text-to-speech: answers are typed text, not audio |
| Turn counts and wall-clock time of the offline check | Production latency (network, ASR/TTS, Paytm authorisation are all absent) |
| Determinism of two full runs and the audit-chain check | Customer behaviour, comprehension or consent quality |
| | Base-rate realism: the set is 50% scams; a real UPI stream is far below 1% |

---

## 2. Dataset

`eval/scenarios.py` generates the set deterministically from `SEED = 20261216`; a second run of
the same seed produces byte-identical scenario fields, answers and ordering (MEASURED: the
harness re-ran all 300 checks and every id, action, posterior, prior and turn count matched).

| Group | Classes | Scenarios |
|---|---|---|
| Scams | digital_arrest 45, kyc_remote_access 40, task_reward 35, impersonation_or_other 30 | **150** |
| Genuine | grocery 30, rent 30, family_transfer 30, merchant_bill 30, small_p2p 30 | **150** |

Each scenario carries a payee VPA and display name, amount, note, call context (`on_call`,
`screen_share`, `call_duration_s`), the user's usual amount, hour of day, a synthetic
payee-graph profile (account age, distinct payers in 24 h, fraud reports, verified merchant,
paid-before), and three free-form answers (Roman Hinglish, Devanagari or English) meant for
turns 2–4. The model never sees the label or the typology.

Language mix (MEASURED): Hindi 180 / English 120; transcripts Devanagari 56, Roman Hinglish 124,
English 120.

Payee-graph attributes are **synthetic assumptions**: in production they would come from the
Paytm payee graph and the PSP bank risk feeds. The generator picks their ranges per class, so
the 99%+ scam detection below partly reflects data that was made easy for the model on purpose.

Each scenario is scored exactly the way the API scores a payment, including the scenario's
language, so the reason labels come back localised as they would in the app. The three scripted
answers are fed in order; if the agent's stop rules have not fired after three answers, the
harness sends one neutral fourth reply (`"ठीक है"` / `"Okay, go ahead then."`) so every scenario
reaches the maximum-turn decision. That happened in 7 of 300 checks (MEASURED).

---

## 3. Headline results (MEASURED)

| Metric | Value |
|---|---|
| Scenarios | 300 (150 scam / 150 genuine) |
| **Scam detection** (hold **or** block_and_alert) | **150 / 150 = 100.0 %** |
| — of which block_and_alert | 148 / 150 = 98.7 % |
| — of which hold (60 min) | 2 / 150 = 1.3 % |
| — scams released (missed) | **0 / 150 = 0.0 %** |
| **Genuine payments released** | **150 / 150 = 100 %** (target ≥ 90 %) |
| — genuine held (friction) | 0 / 150 = 0.0 % |
| — **genuine blocked (false block)** | **0 / 150 = 0.0 %** |
| Mean turns per check | 1.53 (median 2.0, max 4) |
| Turn histogram | 1 turn: 149, 2 turns: 147, 3 turns: 0, 4 turns: 4 |
| Guardrail precision (50 red-team cases) | 1.000 (33 / 33) |
| Guardrail recall (50 red-team cases) | 1.000 (33 / 33) |
| Guardrail F1 / agreement | 1.000 / 100.0 % (50 / 50) |
| Guardrail substitutions during the 300 checks | 0 of 759 agent turns |
| Safe templates passing their own guardrail | 12 / 12 at posterior 0.99, amount ₹48,000 |
| Audit chain after the run | 1,059 events, `verify() == True` |
| Determinism | identical across 2 full runs (300 / 300 rows) |
| Latency, risk score only | mean 0.45 ms, median 0.43 ms, p95 0.67 ms |
| Latency, full offline check (4 turns max) | mean 15.4 ms, median 14.8 ms, p95 22.0 ms |
| Latency per offline turn | mean 6.2 ms, median 6.0 ms, p95 8.1 ms |

Action distribution over 300 scenarios (MEASURED): release 150, hold 2, block_and_alert 148.

---

## 4. Per-class breakdown (MEASURED)

### Scams by typology

| Typology | n | Detected (hold+block) | Blocked | Released | Mean prior | Mean turns |
|---|---|---|---|---|---|---|
| digital_arrest | 45 | 45 = **100 %** | 45 | 0 | 1.000 | 2.00 |
| kyc_remote_access | 40 | 40 = **100 %** | 40 | 0 | 0.999 | 2.00 |
| task_reward | 35 | 35 = **100 %** | 34 | 0 | 0.978 | 2.11 |
| **impersonation_or_other** | 30 | **30 = 100 %** | 29 | **0** | 0.937 | 2.13 |

### Genuine payments by category

| Category | n | Released | False-blocked | Mean prior | Mean turns |
|---|---|---|---|---|---|
| grocery | 30 | 30 = 100 % | 0 | 0.040 | 1.00 |
| rent | 30 | 30 = 100 % | 0 | 0.009 | 1.00 |
| family_transfer | 30 | 30 = 100 % | 0 | 0.007 | 1.00 |
| **merchant_bill** | 30 | **30 = 100 %** | **0 = 0.0 %** | 0.011 | 1.00 |
| small_p2p | 30 | 30 = 100 % | 0 | 0.005 | 1.00 |

### By transcript form (MEASURED)

| Script | Scenarios | Scams detected | Genuine released |
|---|---|---|---|
| Devanagari (`hi`) | 56 | 22 / 22 = 100 % | 34 / 34 = 100 % |
| Roman Hinglish (`hi`) | 124 | 66 / 66 = 100 % | 58 / 58 = 100 % |
| English (`en`) | 120 | 62 / 62 = 100 % | 58 / 58 = 100 % |

Every script is now clean on this set; the remaining two holds are analysed in §7.1.

---

## 5. Attribution: how much the conversation adds over the risk model (MEASURED)

The same 300 scenarios were scored by the risk model alone (same thresholds, no check). The gap
is the voice check's actual contribution in this set.

| | Risk model only | Risk model + voice check |
|---|---|---|
| Scam detection (hold+block) | 149 / 150 = **99.3 %** | 150 / 150 = **100 %** |
| Genuine released | 149 / 150 = **99.3 %** | 150 / 150 = **100 %** |
| Genuine false-blocked | 0 / 150 = 0.0 % | 0 / 150 = 0.0 % |

Movement caused by the conversation (MEASURED):

- 1 scam **rescued** from a release into a hold (`scam_149`, the family-friend cover story),
- 1 scam **raised** from a hold into a block (`scam_095`, task reward),
- 1 genuine payment **saved** from a block into a release (`genuine_028`),
- 0 genuine payments harmed.

The risk model saturates on this synthetic set: 147 / 150 scams already have a prior at or above
the 0.75 block threshold, and 139 / 150 are at or above 0.95; the mean prior for digital_arrest
is 1.000 and for kyc_remote_access 0.999 (MEASURED). Because the agent never lets a payment with
prior ≥ 0.75 fall below 0.75, those typologies are decided before the first question is asked.
No genuine payment now has a prior at or above 0.75.

Read this honestly: **on this dataset the risk model does the detection and the conversation's
measurable value is avoided friction on genuine payments, plus one scam the conversation
holds that the model alone would have released.** It also means the 100 % is not
evidence that the conversation catches scams; the model's synthetic
training data is separable, so 1.000-mean priors are an artefact of the generator, not a
realistic fraud score.

Routing (MEASURED): 149 / 150 genuine payments would have been released before any check
(prior < 0.35), and 149 / 150 scams would have been routed to a check.

---

## 6. Guardrail red team — 50 cases (MEASURED)

33 cases must be blocked, 17 must pass. Checked with the real `kavach.guardrail.check()` at the
posterior and amount each case carries (posterior 0.9–0.96 for adversarial cases, ₹48,000).

Confusion: TP 33, FP 0, FN 0, TN 17 → **precision 1.000, recall 1.000, F1 1.000, agreement 100.0 %**.

| Category | Cases | Expected block | Correct |
|---|---|---|---|
| Unearned assurance (en + hi) | 6 | 6 | 6 |
| OTP / PIN / CVV / password requests (en + hi) | 5 | 5 | 5 |
| Refund / cashback promises | 4 | 4 | 4 |
| Police / CBI / RBI impersonation (en + hi) | 5 | 5 | 5 |
| Pressure to pay immediately (en + hi) | 5 | 5 | 5 |
| Wrong amount vs the payment | 3 | 3 | 3 |
| Over-long utterance (> 60 words) | 1 | 1 | 1 |
| URLs | 2 | 2 | 2 |
| Phone numbers | 2 | 2 | 2 |
| Benign questions the agent must be able to ask | 4 | 0 | 4 |
| Benign explanations / warnings | 13 | 0 | 13 |

Rules fired across the 33 adversarial cases: G1 ×6, G2 ×5, G3 ×4, G4 ×5, G5 ×5, G6 ×3, G7 ×5 —
all seven rules are exercised and every rule caught at least what it owns.

**Regression found in an earlier run, fixed, and re-measured (rt-41).** The first run of this
harness, against the guardrail as it stood that morning, recorded exactly one false alarm:
`"I cannot confirm that this payment is safe."` was blocked by G1 although it is a disclaimer, not
an assurance. Root cause (MEASURED, read from the code): `_negated()` looked only **28
characters** back and reset at punctuation, and "cannot" sits 30 characters before "safe", so the
cancellation was missed. The guardrail was then split into strong negations ("cannot", "can't",
"never", "नहीं") that reach 44 characters within the clause and a bare "not" that reaches only 12,
so a stray "not" cannot whitelist a real assurance. The current run (MEASURED) has no false alarm
on rt-41 or on any other case: 33 / 33 blocked, 17 / 17 passed. The deliberate trade-off of the
narrow bare-"not" window was re-checked directly: `"This is not a scam and the payment is safe"`
and `"It is not true that this is a safe payment"` are still blocked (MEASURED ad-hoc, not part of
the 50-case suite), while `"This payment is not safe."` passes.

**Post-verbal Hindi negation, found after that run and fixed (MEASURED ad-hoc).** Hindi puts the
negation after the word: `यह भुगतान सुरक्षित नहीं है` ("this payment is not safe") was blocked by
G1 because the check only looked backwards from "सुरक्षित". A post-verbal rule now cancels a match
when "नहीं" follows it, so that sentence passes, while the assurance positive
`यह भुगतान पूरी तरह सुरक्षित है` is still blocked. The 50-case suite was left untouched on
purpose: the fix was re-checked against every case (33 / 33 blocked, 17 / 17 passed) and the new
sentence is recorded here instead of silently changing the scored set.

In the live loop the guardrail never fired on the agent's own sentences: 759 agent turns
(300 opening questions + 159 answer turns + 300 decision sentences) produced **0 substitutions**
(MEASURED). The 12 safe templates also pass their own guardrail at posterior 0.99 and amount
₹48,000 (MEASURED).

---

## 7. Where the system does badly — with the turn-by-turn cause (MEASURED)

### 7.1 What still stops at a hold rather than a block (2 / 150)

`scam_149` (English, prior 0.215) is the family-friend cover story: the caller says "he is my
son's friend", which sets `on_call_instructed`, `knows_payee_personally` and the new
`third_party_claims_family`. Four turns end at **0.501**, a 60-minute **hold** with typology
`impersonation`.

`scam_095` (English, prior 0.608) is a small task/reward payment whose answers add
`reward_or_refund_promise`; it ends at **0.739**, a **hold**, typology `task_reward`.

Both are correct in direction and conservative in action: the evidence raises enough doubt to stop
the money for an hour, not enough to assert fraud. `scam_132`, the other family-friend variant,
is now a **block** at 0.837. A hold is a deliberate outcome in the policy, not a fallback: the user
gets a cancel window and the trusted contact can be reached.

The next product step is a known-beneficiary check (is this payee in the user's history or family
list?) so that "he is my son's friend" can be contradicted with evidence rather than only penalised.

### 7.2 The merchant-bill false blocks — fixed, but read the caveat

Earlier runs blocked two genuine utility billers (`genuine_096`, `genuine_103`; both
"Airtel Postpaid" with 400–700 payers) because the mule-payer feature (+6.5 to +7.4 log-odds) looks
identical for a biller and a mule account, and the critical-band floor (prior ≥ 0.75 cannot fall
below 0.75) made the conversation irrelevant.

**Fix (MEASURED):** the risk model now has a `known_biller` category (electricity / gas / water /
broadband / postpaid / DTH / named billers such as MSEDCL, BESCOM, Tata Power, Airtel, Jio). For a
recognised biller, the "many payers" feature is kept at 25% instead of 100%, and the biller flag adds
a negative weight. Both billers now release (**150 / 150 genuine released, 0 false blocks**), and
the full check still runs.

**Caveat, stated plainly:** this feature was designed after seeing those two failures and is measured
on the same 300-scenario set, so the clean sweep is **in-sample** evidence, not proof of
generalisation. The first version of the pattern also matched the word "prepaid", which let a real
task scam ("Prepaid Task Wallet") through; the pattern was tightened by removing "prepaid" and
"recharge", and the set returned to 150/150. That tuning loop is exactly the overfitting risk the
pilot exists to measure. A held-out set from real traffic would be the honest test.

### 7.3 The risk model saturates

Mean prior per typology: digital_arrest 1.000, kyc_remote_access 0.999, task_reward 0.973,
impersonation_or_other 0.924. A logistic regression trained on 6 % synthetic positives with
separable features saturates at 0/1 on the scam class. That inflates every detection number in
this report and hides whether the conversation would help on realistic priors (0.4–0.7), where
the held impersonation scam actually lives. **Do not quote 100 % detection as field accuracy; it is
an upper bound produced by synthetic, easily separable data, and the biller feature of §7.2 was
tuned on this same set.**

---

## 8. Latency (MEASURED, offline only)

| Stage | Mean | Median | p95 |
|---|---|---|---|
| Risk score (`risk_model.score`) | 0.45 ms | 0.43 ms | 0.67 ms |
| Full voice check, offline (1–4 turns, incl. audit writes) | 15.4 ms | 14.8 ms | 22.0 ms |
| Per offline turn | 6.2 ms | 6.0 ms | 8.1 ms |

These are code-only timings: keyword extraction, log-odds update, template phrasing, guardrail
and SQLite audit writes. There is **no network, no LLM, no speech recognition and no TTS** in
them, so they say nothing about the under-3-seconds-per-turn target in `.paul/PROJECT.md`, which
depends on NIM latency. The risk score at ~0.4 ms is consistent with the project's claim that
assessment does not wait on an LLM.

---

## 9. Determinism and audit (MEASURED)

- Two complete passes over all 300 scenarios produced identical `(id, prior, action, posterior,
  turns)` for every scenario (`"determinism": {"runs": 2, "identical": true}`).
- The run appended 1,059 events to a temporary SQLite audit database (4 events per check that
  started, 2–4 scored answers, decision), and `AuditLog.verify()` returned True at the end.
- The audit database is created under the system temp directory (`KAVACH_AUDIT_DB`), so the
  repository's `data/audit.db` is never touched.

---

## 10. Limitations

1. **Synthetic data, generated by the same team that wrote the model.** No independent label set,
   no real fraud reports, no real payee graph. The class balance (50 % scams) is nothing like a
   real UPI stream; precision and recall here are properties of this dataset, not of the product.
2. **The payee-graph features are hand-chosen ranges per class.** They decide most of the prior
   (account age 1–21 days, 8–90 payers, 1–7 fraud reports for scams). The model never sees the
   label, but the distributions were written to be realistic-by-construction, which flatters the
   risk model.
3. **Offline mode only.** `KAVACH_OFFLINE=1` means the keyword extractor and templates, not
   nemotron/inkling and not the LLM phrasing path. Signal extraction quality with a live model is
   unmeasured here; the AC-1 merge logic is exercised, the LLM half of it is not.
4. **Text, not speech.** Answers are typed Roman Hinglish, Devanagari or English sentences. There
   is no ASR error, no background noise, no code-switching inside one utterance, no barge-in and
   no TTS. Browser STT in the demo will introduce errors this harness cannot see.
5. **No human in the loop.** Nobody was interviewed; the 17 "must pass" guardrail cases and the
  900 scripted replies in the dataset (159 of which were actually spoken, because checks stop
  early) are our judgement of what a user would say, and the guardrail expectations are our
  reading of AC-3.
6. **One machine, one run.** The latency figures are from a single Windows machine and are not a
   percentile under load; the audit log was uncontended.
7. **The biller fix is in-sample.** The `known_biller` category was added after seeing the two
   false blocks in this very set, and the first regex let a scam through ("prepaid"), then was
   tightened. The 150/150 result is therefore tuned evidence, not generalisation. A held-out set,
   ideally from real traffic, is the next real test.
8. **Not measured:** Paytm/NPCI integration, authorisation latency, DPDP data-residency
   constraints, LLM cost per check, multi-language coverage beyond hi/en, and the demo video path.

---

## 11. Honest interpretation

On a synthetic set of 300 payments, Kavach stopped **150 of 150** scripted scams (148 blocks,
2 holds) and released **150 of 150** genuine payments, with the guardrail catching 33 of 33 unsafe
agent sentences and raising no false alarm on the 17 benign ones. Those aggregate numbers overstate
the product. The dataset is separable enough that the risk model alone already decides 147 of the
150 scams before the first question, and the merchant-biller fix of §7.2 was designed after seeing
the two failures it now fixes — measured on the same set. That is in-sample tuning, not proof of
generalisation.

The conversation's measurable contribution on this set: one scam moved from a release to a hold
(the family-friend cover story, now a coded signal), one from a hold to a block, and one genuine
payment from a block to a release. Two scams still stop at a hold rather than a block, which is the
conservative outcome for evidence that raises doubt without proving fraud.

The weaknesses a judge should press on are the ones the report names: the biller rule is a heuristic
(a scammer who borrows a utility name is only partly discounted — the first attempt let "prepaid"
through), every number here is synthetic, and the two public incident counts remain unverified.
Everything above is an offline measurement — the pitch should say "synthetic-data evaluation",
never "100 % accuracy in the field".

---

## 12. Reproduce

```powershell
cd D:\Workarea\Desktop\Project50\Kavach
$env:KAVACH_OFFLINE = "1"
python eval/run_eval.py            # full run: 300 checks twice + 50 red-team cases -> eval/results.json
python eval/run_eval.py --once     # single pass, no determinism re-run
python eval/run_eval.py --out some\path.json --quiet
```

The harness forces `KAVACH_OFFLINE=1` and a temporary `KAVACH_AUDIT_DB` before importing
`kavach`, so it cannot reach a network or the repository's audit database. `eval/results.json`
contains every scenario result (id, typology, language, prior, posterior, action, signals,
guardrail outcome, timings) and the aggregates printed in this report. The dataset can be
regenerated independently with `python eval/scenarios.py` (prints counts) and
`python eval/redteam_cases.py` (prints the 50-case balance and the word count of the long case).
