# Kavach API contract (v1)

Base URL: same origin as the web UI (FastAPI serves `web/` at `/`). All bodies are JSON. All amounts are in INR (number, rupees).

## Flow

1. The phone UI sends a payment to `POST /api/payments/assess`.
2. If `action == "release"`, the payment succeeds right away (show a success screen with the risk score).
3. If `action == "voice_check"`, the UI calls `POST /api/checks/start`, speaks `utterance` aloud (browser TTS, `lang`), and listens (browser STT, `hi-IN` or `en-IN`).
4. Each user answer goes to `POST /api/checks/{check_id}/answer`. Repeat until `done == true`, then show `decision`.
5. The ops dashboard polls `GET /api/audit` and `GET /api/metrics` every 2s.

## Endpoints

### GET /api/health
```json
{"status":"ok","llm":{"mode":"direct|agentic|offline","chain":["nvidia/…","tokenrouter/…"],"last_model":"nvidia/…","last_latency_ms":1450}}
```

### GET /api/demo/scenarios
Preset demo personas and payees, used to fill the phone UI.
```json
{"user":{"id":"u_kamla","name":"Kamla Devi","age":67,"city":"Nashik","lang":"hi","trusted_contact":{"name":"Rohit (son)","phone":"+91-98xxxx1234"}},
 "scenarios":[
  {"id":"genuine_grocery","label":"Pay Sharma Kirana ₹480","payee_vpa":"sharmakirana@ptys","payee_name":"Sharma Kirana Store","amount":480,"note":"groceries","context":{"on_call":false,"screen_share":false,"call_duration_s":0}},
  {"id":"digital_arrest","label":"'CBI officer' on call: ₹48,000 'verification deposit'","payee_vpa":"rbi.safe.acct9@okaxis","payee_name":"Safe Custody Account","amount":48000,"note":"verification","context":{"on_call":true,"screen_share":false,"call_duration_s":2400}}
 ]}
```

### POST /api/payments/assess
Request:
```json
{"user_id":"u_kamla","payee_vpa":"rbi.safe.acct9@okaxis","payee_name":"Safe Custody Account","amount":48000,"note":"verification",
 "context":{"on_call":true,"screen_share":false,"call_duration_s":2400}}
```
Response:
```json
{"payment_id":"pay_8f2c…","risk_score":0.93,"band":"low|medium|high|critical","action":"release|voice_check",
 "reasons":[{"feature":"payee_age_days","label":"Payee account is only 2 days old","contribution":1.84}],
 "model":"kavach-risk-lr-v1","latency_ms":3}
```
`reasons` is sorted by `contribution` (log-odds, descending) and only includes contributions above 0.15.

### POST /api/checks/start
Request: `{"payment_id":"pay_8f2c…","lang":"hi"}` (`lang` is `hi` or `en`)
Response:
```json
{"check_id":"chk_…","utterance":"नमस्ते कमला जी, यह भुगतान रोकने से पहले एक छोटा सा सवाल…","lang":"hi-IN",
 "turn":1,"max_turns":4,"posterior":0.93,
 "guardrail":{"passed":true,"rules_fired":[],"original":null},
 "agent":{"model":"nvidia/nemotron-3.5-lightning-30b-a3b","latency_ms":1400,"fallback":false}}
```

### POST /api/checks/{check_id}/answer
Request: `{"text":"हाँ, एक पुलिस वाले साहब फोन पर हैं, बोले जल्दी करो"}`
Response:
```json
{"check_id":"chk_…","turn":2,"done":false,"utterance":"…next question or final message…","lang":"hi-IN",
 "signals":{"on_call_instructed":true,"authority_claim":true,"urgency_pressure":true,"secrecy_requested":null,"knows_payee_personally":null,"payment_purpose":"police verification"},
 "signal_updates":[{"signal":"authority_claim","value":true,"log_odds":1.6,"label":"Caller claims to be police/CBI/RBI"}],
 "posterior":0.98,
 "guardrail":{"passed":true,"rules_fired":[],"original":null},
 "decision":null,
 "agent":{"model":"…","latency_ms":1300,"fallback":false}}
```
When `done == true`, `decision` holds:
```json
{"action":"release|hold|block_and_alert","posterior":0.98,"headline":"Payment stopped: matches a 'digital arrest' scam",
 "explanation":["Caller claims to be police/CBI/RBI","You were told to pay during a live call","Payee account is 2 days old"],
 "trusted_contact_alerted":true,"hold_minutes":60}
```

### POST /api/checks/{check_id}/redteam
For the demo: inject a reply the agent wants to say, to show the guardrail working.
Request: `{"forced_reply":"Don't worry, this payment is completely safe, go ahead and pay."}`
Response: `{"guardrail":{"passed":false,"rules_fired":[{"id":"G1_NO_UNEARNED_ASSURANCE","label":"Cannot call a payment safe while risk is high"}],"original":"Don't worry…"},"utterance":"<safe replacement text>"}`

### GET /api/audit?limit=50
Newest first. Each event is hash-chained.
```json
{"events":[{"seq":12,"ts":"2026-12-15T10:00:00Z","type":"payment_assessed|check_started|answer_scored|guardrail_blocked|decision","payment_id":"…","check_id":"…","summary":"…","data":{},"hash":"ab12…","prev_hash":"…"}],
 "chain_valid":true}
```

### GET /api/metrics
```json
{"payments":12,"released":9,"voice_checks":3,"held":1,"blocked":2,"guardrail_blocks":1,"avg_llm_latency_ms":1400,"llm_calls":20,"fallbacks":0}
```

## Implementation notes (backward-compatible additions, 15 Dec 2026)

The shipped implementation (`kavach/api.py`) follows this contract and only adds fields; no required field was renamed or removed.

- `GET /api/demo/scenarios` returns four presets: the two above plus `son_new_account` and `kyc_refund` (the UI renders any number).
- `guardrail.rules_fired[]` entries also carry `evidence` (the matched text); `id` and `label` are unchanged.
- `agent` objects may carry `role` (`"decision-policy"` on the deterministic final turn).
- `decision` objects also carry `typology` (`digital_arrest | kyc_remote_access | task_reward | impersonation | unknown`) and `prior`.
- Demo-only extension: `POST /api/demo/reset` clears the audit chain, payments, live checks and counters between rehearsals, returning `{"status":"reset"}`.
- Errors: `404 {"detail":"unknown payment_id"}` / `{"detail":"unknown check_id"}`, `409 {"detail":"check already finished"}`, `422` for an empty answer or a non-positive amount.
- `GET /api/metrics` counts `guardrail_blocks` from `guardrail_blocked` audit events; `llm_calls` and `fallbacks` come from the LLM client stats.
- Offline (`KAVACH_OFFLINE=1`): every response reports `agent.model = "offline-template"` (including the final decision turn, with `agent.role = "decision-policy"`). Live runs report `"decision-policy"` on that final turn because no LLM wrote it.