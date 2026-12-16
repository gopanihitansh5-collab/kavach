# Fairness and speech-quality measurements

Two questions a judge or a compliance reviewer will ask, and what the repo can answer today.

## 1. Does the system behave differently by language or amount?

Computed from the 300-scenario run in `eval/results.json` (synthetic, in-sample):

| Group | Scams | Detected (hold+block) | Genuine | Released |
|---|---|---|---|---|
| Hindi (`hi`) | 88 | 88 = 100 % | 92 | 92 = 100 % |
| English (`en`) | 62 | 62 = 100 % | 58 | 58 = 100 % |
| Under ₹1,000 | 35 | 35 = 100 % | 49 | 49 = 100 % |
| ₹1,000-10,000 | 6 | 6 = 100 % | 87 | 87 = 100 % |
| ₹10,000-50,000 | 72 | 72 = 100 % | 14 | 14 = 100 % |
| ₹50,000+ | 37 | 37 = 100 % | 0 | n/a |

**Honest reading:** every cell is at the ceiling, so this run cannot show a disparity — it is not
evidence of fairness. The useful comparison needs failures to exist, i.e. a held-out or real set.
Two things a next run should add (both named in `docs/RESEARCH_REGISTER.md`):

1. **Disaggregated error rates on a non-saturated set** — per language, amount band, age band and
   city tier, with confidence intervals. The rows already carry everything `fairlearn` needs.
2. **A held-out scenario generator seed** — the current set was used to tune the biller rule, so its
   100 % numbers are in-sample (see `docs/EVAL_REPORT.md` §7.2 and §10).

## 2. How good is the speech recognition?

Word error rate of faster-whisper `small` (int8) on three TTS-generated clips, after lower-casing
and stripping punctuation (expected text is the sentence Piper was asked to speak):

| Clip | Language | WER | What went wrong |
|---|---|---|---|
| `hi1` ("हाँ, पुलिस वाले फ़ोन पर हैं, बोले जल्दी करो") | hi | **0.111** | leading "हाँ" dropped |
| `hi2` ("उन्होंने कहा किसी को मत बताना, वरना गिरफ्तार कर लेंगे") | hi | **0.400** | "उन्होंने" split, "गिरफ्तार" -> "गिर अवतार" |
| `en1` ("Yes, someone from CBI is on the call and told me to pay quickly") | en | **0.000** | exact |
| Mean (3 clips) | | **0.170** | |

**Honest reading:** n = 3, TTS audio, one speaker, no noise — this is a smoke test, not a WER
benchmark. It is enough to say the Hindi path works on clean audio and that compound words and
word-boundary errors are the weak spot. Real speech (telephone audio, elderly users, code-switching)
will be worse. `jiwer` plus a 50-clip human-recorded Hindi set is the next step; IndicSUPERB is the
reference benchmark for Indic ASR.

## 3. Mitigations already in the product

- The keyword extractor runs on the transcript, so a dropped sentence-initial particle ("हाँ") still
  leaves the content words ("पुलिस", "फ़ोन पर", "जल्दी") that carry the signals.
- The per-session language pin avoids the worse failure observed with auto-detect: Whisper
  translating a short Hindi answer into English.
- When nothing is recognised, the API returns **422** and the page asks the user to repeat or type —
  it never guesses a signal from an empty transcript.
- The guardrail is deterministic, so speech errors cannot make the agent say something unsafe.
