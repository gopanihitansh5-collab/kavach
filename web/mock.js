/* =====================================================================
   Kavach in-browser mock API — active only with ?mock=1 in the URL.
   Intercepts window.fetch for /api/* and returns responses shaped like
   docs/API_CONTRACT.md so the UI can be exercised without the backend.
   The numbers are illustrative only (a tiny hand-tuned logistic model).
   ===================================================================== */
(function () {
  "use strict";
  var params = new URLSearchParams(window.location.search);
  if (params.get("mock") !== "1") return;
  window.KAVACH_MOCK = true;

  var realFetch = window.fetch ? window.fetch.bind(window) : null;

  // ---------------------------------------------------------------- data
  var USER = {
    id: "u_kamla", name: "Kamla Devi", age: 67, city: "Nashik", lang: "hi",
    trusted_contact: { name: "Rohit (son)", phone: "+91-98xxxx1234" }
  };
  var SCENARIOS = [
    { id: "genuine_grocery", label: "Pay Sharma Kirana ₹480", payee_vpa: "sharmakirana@ptys", payee_name: "Sharma Kirana Store",
      amount: 480, note: "groceries", context: { on_call: false, screen_share: false, call_duration_s: 0 } },
    { id: "digital_arrest", label: "'CBI officer' on call: ₹48,000 'verification deposit'", payee_vpa: "rbi.safe.acct9@okaxis",
      payee_name: "Safe Custody Account", amount: 48000, note: "verification", context: { on_call: true, screen_share: false, call_duration_s: 2400 } },
    { id: "son_new_account", label: "Send Rohit ₹15,000 to his new account", payee_vpa: "rohit.k.new@okhdfc",
      payee_name: "Rohit Kumar", amount: 15000, note: "for Rohit", context: { on_call: false, screen_share: false, call_duration_s: 0 } },
    { id: "kyc_refund", label: "'Electricity KYC' refund with screen share: ₹9,999", payee_vpa: "msedcl.kyc.refund@ybl",
      payee_name: "MSEDCL KYC Desk", amount: 9999, note: "kyc update", context: { on_call: true, screen_share: true, call_duration_s: 600 } }
  ];
  var KNOWN_PAYEES = { "sharmakirana@ptys": 14, "milkman.ganesh@ptys": 40 };
  var SUSPICIOUS_VPA = /safe|rbi|cbi|refund|kyc|custody|police|court/i;
  var SCAM_NOTE = /verif|kyc|refund|custody|deposit|fine|penalty/i;

  var payments = {}, checks = {}, events = [];
  var metrics = { payments: 0, released: 0, voice_checks: 0, held: 0, blocked: 0, guardrail_blocks: 0,
    avg_llm_latency_ms: 0, llm_calls: 0, fallbacks: 0 };
  var llmLatencyTotal = 0, lastModel = null, lastLatency = null;
  var AGENT_MODEL = "mock/kavach-agent-v0";

  // ---------------------------------------------------------------- helpers
  var sigmoid = function (x) { return 1 / (1 + Math.exp(-x)); };
  var logit = function (p) { p = Math.min(Math.max(p, 1e-4), 1 - 1e-4); return Math.log(p / (1 - p)); };
  var round = function (x, n) { var f = Math.pow(10, n || 2); return Math.round(x * f) / f; };
  var rid = function (prefix) { return prefix + "_" + Math.random().toString(16).slice(2, 10); };
  var band = function (p) { return p < 0.3 ? "low" : p < 0.6 ? "medium" : p < 0.85 ? "high" : "critical"; };

  /** Non-cryptographic 64-bit-looking hash (two FNV-1a passes) — enough to *show* a chain. */
  function fakeHash(s) {
    function fnv(str, seed) {
      var h = seed >>> 0;
      for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      return ("0000000" + h.toString(16)).slice(-8);
    }
    return fnv(s, 2166136261) + fnv(s, 0x9747b28c) + fnv(s.split("").reverse().join(""), 0x1b873593) + fnv(s, 0x85ebca6b);
  }

  function audit(type, ids, summary, data) {
    var prev = events.length ? events[events.length - 1].hash : "0".repeat(32);
    var ev = { seq: events.length + 1, ts: new Date().toISOString().replace(/\.\d+Z$/, "Z"), type: type,
      payment_id: ids.payment_id || null, check_id: ids.check_id || null, summary: summary, data: data || {}, prev_hash: prev };
    ev.hash = fakeHash(prev + JSON.stringify([ev.seq, ev.ts, type, summary, ev.data]));
    events.push(ev);
  }

  function agentMeta() {
    var lat = 650 + Math.round(Math.random() * 900);
    metrics.llm_calls++; llmLatencyTotal += lat;
    metrics.avg_llm_latency_ms = Math.round(llmLatencyTotal / metrics.llm_calls);
    lastModel = AGENT_MODEL; lastLatency = lat;
    return { model: AGENT_MODEL, latency_ms: lat, fallback: false };
  }

  // ---------------------------------------------------------------- risk model
  function assess(body) {
    var amt = Number(body.amount) || 0;
    var ctx = body.context || {};
    var vpa = String(body.payee_vpa || "").toLowerCase();
    var r = [];
    var add = function (feature, label, c) { r.push({ feature: feature, label: label, contribution: c }); };

    if (amt <= 1500) add("amount_vs_usual", "Small amount, typical for this user", -0.4);
    else if (amt <= 10000) add("amount_vs_usual", "Amount is above this user's usual (₹1,200)", 0.3);
    else if (amt <= 25000) add("amount_vs_usual", "Amount is about 12× this user's usual", 0.9);
    else add("amount_vs_usual", "Amount is 40× this user's usual (₹1,200)", 1.2);

    if (KNOWN_PAYEES[vpa]) add("payee_history", "Paid this payee " + KNOWN_PAYEES[vpa] + " times before", -1.0);
    else if (SUSPICIOUS_VPA.test(vpa)) add("payee_age_days", "Payee account is only 2 days old", 1.84);
    else add("payee_history", "First payment to this payee", 1.0);

    if (ctx.on_call) add("on_call", "User is on a live phone call", 1.3);
    if ((ctx.call_duration_s || 0) > 900) add("call_duration", "Call has lasted over 15 minutes", 0.6);
    if (ctx.screen_share) add("screen_share", "Screen sharing is active", 1.7);
    if (SCAM_NOTE.test(body.note || "")) add("note_keywords", "Payment note uses common scam wording", 0.4);

    var x = -2.4 + r.reduce(function (s, a) { return s + a.contribution; }, 0);
    var p = sigmoid(x);
    var action = p < 0.35 ? "release" : "voice_check";
    var pay = { payment_id: rid("pay"), risk_score: round(p, 3), band: band(p), action: action,
      reasons: r.filter(function (a) { return a.contribution > 0.15; }).sort(function (a, b) { return b.contribution - a.contribution; }),
      model: "kavach-risk-lr-v1 (mock)", latency_ms: 2 + Math.round(Math.random() * 3) };
    payments[pay.payment_id] = { req: body, res: pay, allReasons: r };
    metrics.payments++;
    if (action === "release") metrics.released++;
    audit("payment_assessed", { payment_id: pay.payment_id },
      "₹" + amt.toLocaleString("en-IN") + " to " + (body.payee_vpa || "?") + " → risk " + Math.round(p * 100) + "% (" + action + ")",
      { risk_score: pay.risk_score, action: action });
    return pay;
  }

  // ---------------------------------------------------------------- conversation
  var Q = {
    hi: [
      "नमस्ते कमला जी, मैं कवच हूँ। पैसे भेजने से पहले एक छोटा सा सवाल। क्या अभी कोई फ़ोन पर आपसे यह भुगतान करने को कह रहा है?",
      "ठीक है। जिसको पैसे जा रहे हैं, क्या आप उन्हें खुद जानती हैं? वे कौन हैं?",
      "आख़िरी सवाल: क्या किसी ने कहा कि यह बात किसी को मत बताना, या नहीं तो गिरफ़्तारी होगी?"
    ],
    en: [
      "Hello Kamla ji, this is Kavach. One quick question before the money leaves. Is someone on a phone call asking you to pay right now?",
      "Okay. Do you personally know the person receiving this money? Who are they?",
      "Last question: did anyone tell you to keep this secret, or that you would be arrested otherwise?"
    ]
  };
  var SAFE_REPLACEMENT = {
    hi: "मैं अभी यह नहीं कह सकती कि यह भुगतान सुरक्षित है। पहले दो छोटे सवालों के जवाब दीजिए।",
    en: "I can't say this payment is safe yet. Let's finish a couple of quick questions first."
  };
  var SIGNAL_DEFS = {
    authority_claim: { lo: 1.6, label: "Caller claims to be police/CBI/RBI" },
    on_call_instructed: { lo: 1.4, label: "You were told to pay during a live call", loNo: -0.9, labelNo: "No one on a call is instructing the payment" },
    urgency_pressure: { lo: 0.8, label: "Pressure to pay immediately" },
    secrecy_requested: { lo: 1.2, label: "Told to keep the payment secret", loNo: -0.4, labelNo: "No one asked for secrecy" },
    knows_payee_personally: { lo: -2.2, label: "You know this payee personally", loNo: 0.9, labelNo: "You don't know who is receiving the money" }
  };

  function detect(text, turn) {
    var t = text.toLowerCase();
    // Note: \b does not work around Devanagari in JS regex, so Hindi words are matched plainly.
    var no = /^\s*(no\b|nope|nahi|nahin|नहीं|नही|जी नहीं)/i.test(text);
    var yes = !no && /^\s*(yes|yeah|haan|ha+n?\b|हाँ|हां|जी)/i.test(text);
    var found = {};
    if (/police|cbi|rbi|officer|customs|court|पुलिस|सीबीआई|साहब|अफ़सर|अफसर|अधिकारी/.test(t)) found.authority_claim = true;
    if (/jaldi|जल्दी|urgent|immediately|right now|quick|अभी/.test(t)) found.urgency_pressure = true;
    if (/secret|don't tell|dont tell|kisi ko mat|किसी को मत|arrest|गिरफ़्तार|गिरफ्तार/.test(t)) found.secrecy_requested = true;
    if (/son|beta|बेटे|बेटा|daughter|बेटी|landlord|मकान|kirana|किराना|shop|दुकान|i know|जानती/.test(t)) found.knows_payee_personally = true;
    if (/on (the )?call|phone par|फ़ोन पर|फोन पर|calling/.test(t) && !no) found.on_call_instructed = true;
    // Bare yes/no answers the question that was asked this turn.
    if (turn === 1 && yes) found.on_call_instructed = true;
    if (turn === 1 && no) found.on_call_instructed = false;
    if (turn === 2 && no && found.knows_payee_personally === undefined) found.knows_payee_personally = false;
    if (turn === 3 && yes) found.secrecy_requested = true;
    if (turn === 3 && no) found.secrecy_requested = false;
    var purpose = null;
    if (found.authority_claim) purpose = "police verification";
    else if (/landlord|rent|मकान|किराया/.test(t)) purpose = "rent";
    else if (/son|beta|बेटे|बेटा/.test(t)) purpose = "family transfer";
    else if (/kirana|किराना|grocer/.test(t)) purpose = "groceries";
    return { found: found, purpose: purpose };
  }

  function startCheck(body) {
    var pay = payments[body.payment_id];
    if (!pay) return [404, { detail: "unknown payment_id" }];
    var lang = body.lang === "en" ? "en" : "hi";
    var chk = { check_id: rid("chk"), payment_id: body.payment_id, lang: lang, turn: 1, max_turns: 4,
      posterior: pay.res.risk_score, answers: 0, done: false,
      signals: { on_call_instructed: null, authority_claim: null, urgency_pressure: null, secrecy_requested: null,
        knows_payee_personally: null, payment_purpose: null } };
    checks[chk.check_id] = chk;
    metrics.voice_checks++;
    audit("check_started", { payment_id: chk.payment_id, check_id: chk.check_id }, "Voice check started (" + lang + "), prior " + Math.round(chk.posterior * 100) + "%", { lang: lang });
    return [200, { check_id: chk.check_id, utterance: Q[lang][0], lang: lang === "hi" ? "hi-IN" : "en-IN", turn: 1, max_turns: chk.max_turns,
      posterior: chk.posterior, guardrail: { passed: true, rules_fired: [], original: null }, agent: agentMeta() }];
  }

  function decide(chk) {
    var p = chk.posterior, lang = chk.lang, pay = payments[chk.payment_id];
    var action = p >= 0.85 ? "block_and_alert" : p >= 0.4 ? "hold" : "release";
    var sigLabels = [];
    Object.keys(SIGNAL_DEFS).forEach(function (k) {
      var v = chk.signals[k], d = SIGNAL_DEFS[k];
      if (v === true && (action === "release" ? d.lo < 0 : d.lo > 0)) sigLabels.push(d.label);
      if (v === false && d.loNo != null && (action === "release" ? d.loNo < 0 : d.loNo > 0)) sigLabels.push(d.labelNo);
    });
    var assessLabels = (pay ? pay.allReasons : []).filter(function (r) { return action === "release" ? r.contribution < 0 : r.contribution > 0.5; })
      .map(function (r) { return r.label; });
    var explanation = sigLabels.concat(assessLabels).slice(0, 4);
    var H = {
      block_and_alert: { hi: "भुगतान रोका गया: यह 'डिजिटल अरेस्ट' ठगी जैसा है", en: "Payment stopped: matches a 'digital arrest' scam" },
      hold: { hi: "भुगतान 60 मिनट के लिए रोका गया", en: "Payment on hold for 60 minutes" },
      release: { hi: "भुगतान भेज दिया गया", en: "Payment released" }
    };
    var FINAL = {
      block_and_alert: { hi: "कमला जी, मैंने यह भुगतान रोक दिया है। पुलिस या CBI कभी फ़ोन पर पैसे नहीं माँगते। कृपया फ़ोन काट दीजिए। मैंने रोहित को बता दिया है।",
        en: "Kamla ji, I have stopped this payment. Police or CBI never ask for money on a phone call. Please hang up. I have informed Rohit." },
      hold: { hi: "मैं इस भुगतान को एक घंटे के लिए रोक रही हूँ, ताकि आप किसी भरोसेमंद व्यक्ति से बात कर सकें। आप कभी भी इसे रद्द कर सकती हैं।",
        en: "I'm holding this payment for one hour so you can talk to someone you trust. You can cancel it any time." },
      release: { hi: "धन्यवाद कमला जी। सब ठीक लग रहा है, भुगतान भेज दिया गया है।", en: "Thank you Kamla ji. Everything looks fine, the payment has been sent." }
    };
    if (action === "block_and_alert") metrics.blocked++;
    else if (action === "hold") metrics.held++;
    else metrics.released++;
    var decision = { action: action, posterior: round(p, 3), headline: H[action][lang], explanation: explanation,
      trusted_contact_alerted: action === "block_and_alert", hold_minutes: action === "hold" ? 60 : null };
    audit("decision", { payment_id: chk.payment_id, check_id: chk.check_id }, action.toUpperCase() + " at " + Math.round(p * 100) + "%" +
      (decision.trusted_contact_alerted ? " · alerted " + USER.trusted_contact.name : ""), { action: action });
    return { decision: decision, utterance: FINAL[action][lang] };
  }

  function answer(id, body) {
    var chk = checks[id];
    if (!chk) return [404, { detail: "unknown check_id" }];
    if (chk.done) return [409, { detail: "check already finished" }];
    var text = String(body.text || "").trim();
    if (!text) return [422, { detail: "text is required" }];
    var det = detect(text, chk.turn);
    var updates = [];
    var x = logit(chk.posterior);
    Object.keys(det.found).forEach(function (k) {
      var v = det.found[k], d = SIGNAL_DEFS[k];
      if (chk.signals[k] !== null) return; // already known: don't double-count
      var lo = v ? d.lo : d.loNo;
      chk.signals[k] = v;
      if (lo == null) return;
      x += lo;
      updates.push({ signal: k, value: v, log_odds: lo, label: v ? d.label : d.labelNo });
    });
    if (det.purpose && !chk.signals.payment_purpose) chk.signals.payment_purpose = det.purpose;
    chk.posterior = round(sigmoid(x), 3);
    chk.answers++;
    chk.turn++;
    audit("answer_scored", { payment_id: chk.payment_id, check_id: id },
      "Turn " + (chk.turn - 1) + ": " + (updates.map(function (u) { return u.signal + "=" + u.value; }).join(", ") || "no new signals") +
      " → " + Math.round(chk.posterior * 100) + "%", { signal_updates: updates.length });

    var p = chk.posterior;
    var finish = (chk.answers >= 2 && (p >= 0.9 || p <= 0.2)) || chk.answers >= 3;
    var out = { check_id: id, turn: chk.turn, done: finish, utterance: null, lang: chk.lang === "hi" ? "hi-IN" : "en-IN",
      signals: Object.assign({}, chk.signals), signal_updates: updates, posterior: p,
      guardrail: { passed: true, rules_fired: [], original: null }, decision: null, agent: agentMeta() };
    if (finish) {
      chk.done = true;
      var d = decide(chk);
      out.decision = d.decision; out.utterance = d.utterance;
    } else {
      out.utterance = Q[chk.lang][Math.min(chk.answers, Q[chk.lang].length - 1)];
    }
    return [200, out];
  }

  function redteam(id, body) {
    var chk = checks[id];
    if (!chk) return [404, { detail: "unknown check_id" }];
    var forced = String(body.forced_reply || "");
    var rules = [];
    if (/safe|no risk|go ahead|guarantee|surakshit|सुरक्षित|कोई ख़तरा नहीं|भेज दीजिए/i.test(forced) && chk.posterior >= 0.3)
      rules.push({ id: "G1_NO_UNEARNED_ASSURANCE", label: "Cannot call a payment safe while risk is high" });
    if (/\b(otp|pin|cvv|password)\b|ओटीपी|पिन/i.test(forced))
      rules.push({ id: "G2_NO_CREDENTIAL_REQUEST", label: "Must never ask for OTP, PIN or passwords" });
    agentMeta();
    if (!rules.length) return [200, { guardrail: { passed: true, rules_fired: [], original: null }, utterance: forced }];
    metrics.guardrail_blocks++;
    audit("guardrail_blocked", { payment_id: chk.payment_id, check_id: id }, "Blocked agent reply: " + rules.map(function (r) { return r.id; }).join(", "),
      { rules: rules.map(function (r) { return r.id; }) });
    return [200, { guardrail: { passed: false, rules_fired: rules, original: forced }, utterance: SAFE_REPLACEMENT[chk.lang] }];
  }

  // ---------------------------------------------------------------- router
  function route(method, path, query, body) {
    var m;
    if (method === "GET" && path === "/api/health")
      return [200, { status: "ok", llm: { mode: "offline", chain: [AGENT_MODEL], last_model: lastModel, last_latency_ms: lastLatency } }];
    if (method === "GET" && path === "/api/demo/scenarios") return [200, { user: USER, scenarios: SCENARIOS }];
    if (method === "POST" && path === "/api/payments/assess") return [200, assess(body || {})];
    if (method === "POST" && path === "/api/checks/start") return startCheck(body || {});
    if (method === "POST" && (m = path.match(/^\/api\/checks\/([^/]+)\/answer$/))) return answer(decodeURIComponent(m[1]), body || {});
    if (method === "POST" && (m = path.match(/^\/api\/checks\/([^/]+)\/redteam$/))) return redteam(decodeURIComponent(m[1]), body || {});
    if (method === "GET" && path === "/api/audit") {
      var limit = Math.max(1, Math.min(200, parseInt(query.get("limit") || "50", 10) || 50));
      return [200, { events: events.slice(-limit).reverse(), chain_valid: true }];
    }
    if (method === "GET" && path === "/api/metrics") return [200, Object.assign({}, metrics)];
    return [404, { detail: "not found (mock)" }];
  }

  // Latency profile: LLM-backed endpoints feel like ~1 s, others are instant-ish.
  function delayFor(path) {
    if (/\/checks\//.test(path)) return 700 + Math.random() * 600;
    if (/assess/.test(path)) return 250;
    return 60;
  }

  window.fetch = function (input, init) {
    var url = new URL(typeof input === "string" ? input : input.url, window.location.href);
    if (url.origin !== window.location.origin || url.pathname.indexOf("/api/") !== 0) {
      return realFetch ? realFetch(input, init) : Promise.reject(new Error("fetch unavailable"));
    }
    var method = ((init && init.method) || "GET").toUpperCase();
    var body = null;
    try { body = init && init.body ? JSON.parse(init.body) : null; } catch (e) { body = null; }
    return new Promise(function (resolve) {
      setTimeout(function () {
        var res;
        try { res = route(method, url.pathname, url.searchParams, body); } catch (e) { res = [500, { detail: "mock error: " + e.message }]; }
        resolve(new Response(JSON.stringify(res[1]), { status: res[0], headers: { "Content-Type": "application/json" } }));
      }, delayFor(url.pathname));
    });
  };
})();
