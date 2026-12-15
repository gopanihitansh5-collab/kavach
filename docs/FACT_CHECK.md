# Fact check: the numbers in the pitch and case study

**Checked 15 December 2026** with an independent news search (Monid, the tool gateway used as a
*research* tool during the build; it is not a dependency of the Kavach runtime). For each claim:
the exact figure used in `docs/CASE_STUDY.md` / `docs/PITCH_SCRIPT.md`, what the search found,
and a status.

Status definitions: **VERIFIED** = at least two independent outlets report the same fact with a
date; **PARTIAL** = one outlet, or a related fact that supports the claim but not the exact figure;
**UNVERIFIED** = no independent hit in this check. Absence here is not proof the claim is wrong;
it means these specific searches did not confirm it.

| # | Claim as used | Where it appears | What the check found | Status |
|---|---|---|---|---|
| 1 | RBI's April 2026 discussion paper proposes a **1-hour hold on transfers above ₹10,000**, with a kill switch and reconfirmation | Case study §3, pitch 0:30, all judge answers | Reuters (9 Apr 2026), Hindustan Times, Fortune India, India Today, MediaNama, Indian Express (10–13 Apr 2026) all report the draft proposal, the ₹10,000 threshold and the 1-hour delay | **VERIFIED** |
| 2 | UPI fraud reached **~₹805 crore** in FY26 up to November | Case study §1 and §2.3, README | Free Press Journal (16 Dec 2025), YourStory (15 Dec 2025), the420.in, Madhyamamonline: "₹805 crore so far in FY26", government data | **VERIFIED** |
| 3 | Digital arrest scams cost **₹1,935 crore in 2024** | Case study §2.3 | Inc42 (14 Mar 2025): "Indians lost INR 1,935 cr to digital arrest scams in 2024: Govt" | **VERIFIED** |
| 4 | Digital arrest scams: **1.23 lakh cases** in 2024 | Case study §2.3 | No independent hit for the case count in this check; the ₹1,935 cr figure is confirmed separately | **UNVERIFIED** (the loss figure is verified) |
| 5 | UPI fraud: **10.64 lakh incidents** up to Nov FY26 | Case study §2.3, README | Search returned the ₹805 cr figure but not the incident count in the snippets read | **UNVERIFIED in this check** |
| 6 | Paytm Q2 FY27: **PAT ₹225 crore** (up ~10x), **revenue ₹2,648 crore** (+28%) | Case study §6 | Economic Times BFSI, Business Standard, BW Disrupt, Kotak Neo (26–27 Oct 2026) all report ₹225 cr profit and 28% revenue growth | **VERIFIED** |
| 7 | Paytm **8.5 crore monthly transacting users (Q2 FY27)** | Case study §1, §5, §6, pitch | The Q2 FY27 result coverage confirms profit and revenue; the 8.5 cr MTU figure was not in the snippets read | **PARTIAL** (from Paytm IR per the case study; re-check the IR page before quoting) |
| 8 | DPDP Rules 2025: most obligations from **13 May 2027** | Case study §8.2 | Security Boulevard (25 Sep 2026): "DPDP is fully operational from May 13, 2027"; Legal500 and Reed Smith analyses agree | **VERIFIED** |
| 9 | NPCI's 30% UPI market-share cap deadline is **31 Dec 2026**, with a further extension reported as likely | Case study §3 | MoneyControl (10 Dec 2026): "NPCI likely to extend UPI market cap deadline again"; MediaNama (24 Oct 2026) on the share split | **VERIFIED as reported** (the extension was still "likely", not confirmed) |
| 10 | "About half of victims never report" | Case study §1, §2.3 | LocalCircles survey via Business Standard, already cited in the case study; not re-searched here | **DOCUMENTED** (one survey, not an official count) |

## What this changes

- Nothing is removed: the two unverified items are **counts of incidents** (1.23 lakh digital-arrest
  cases, 10.64 lakh UPI incidents), not the money figures or the regulatory direction. Before a
  judge asks, either re-check them against the MHA / Parliament reply or drop the count and keep the
  rupee figure, which is verified.
- The **₹805 crore** and **₹1,935 crore** figures, the **RBI 1-hour-hold proposal**, **Paytm's Q2
  numbers** and the **DPDP May-2027 date** are all independently confirmed by named outlets with
  dates.
- The case study's own honesty labels already mark estimates and secondary reporting; this file adds
  an independent check rather than replacing those labels.

## Method and limits

- Tool: Monid `search1api` news search (paid per call), queries run on 15 Dec 2026: "RBI one hour
  hold UPI transfers…", "UPI fraud 805 crore…", "digital arrest 1,935 crore…", "Paytm Q2 FY27…",
  "DPDP Rules 2025 13 May 2027", "NPCI 30% UPI cap deadline".
- Only headlines, dates, outlets and snippets were read; no paywalled full text. A "no hit" can mean
  the outlet is not in the news index, not that the claim is false.
- This is a build-time research note. It is not medical, legal or financial advice, and it does not
  change any figure used in the product demo (all product data is synthetic).
