/* =====================================================================
   Kavach demo stage — app logic (vanilla JS, no build step).
   Left pane: phone flow  home → confirm → checking → success | voice → decision
   Right pane: explainability (risk, reasons, trend, guardrail, red-team) + audit.
   Contract: docs/API_CONTRACT.md. Anything not marked required there is
   treated as optional and rendered defensively.
   ===================================================================== */
(function () {
  "use strict";

  // ------------------------------------------------------------------ utils
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const V = window.KavachVoice;
  const IS_MOCK = !!window.KAVACH_MOCK;
  const reduceMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const num = (x, d = null) => (typeof x === "number" && isFinite(x) ? x : d);
  /** Percent for display. Never claims certainty: 0.997 shows as ">99%", 0.002 as "<1%". */
  const pct = (p) => {
    if (num(p) === null) return "—";
    const r = Math.round(p * 100);
    if (r >= 100 && p < 1) return ">99%";
    if (r <= 0 && p > 0) return "<1%";
    return r + "%";
  };
  const rupees = (a) => "₹" + (Number(a) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  /** Small element factory; children may be strings (as text — never HTML) or nodes. */
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    kids.flat().forEach((c) => { if (c != null && c !== false) n.append(c.nodeType ? c : String(c)); });
    return n;
  }
  function icon(name, cls) {
    const ns = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(ns, "svg");
    s.setAttribute("aria-hidden", "true");
    if (cls) s.setAttribute("class", cls);
    const u = document.createElementNS(ns, "use");
    u.setAttribute("href", "#i-" + name);
    s.append(u);
    return s;
  }
  /** Risk band for a probability. The API only returns `band` on assess; posteriors use the same cut-offs. */
  const bandOf = (p) => (p < 0.3 ? "low" : p < 0.6 ? "medium" : p < 0.85 ? "high" : "critical");

  // ------------------------------------------------------------------ i18n (phone UI only)
  const T = {
    hi: {
      hello: "नमस्ते", protected: "कवच सुरक्षा चालू है", quickPay: "डेमो भुगतान", loadingScenarios: "लोड हो रहा है…",
      manualPay: "किसी और को भुगतान करें", payeeName: "पाने वाले का नाम", payeeVpa: "UPI ID", amount: "राशि (₹)", note: "नोट",
      ctxLegend: "फ़ोन की स्थिति (डेमो)", onCall: "अभी फ़ोन कॉल चल रही है", screenShare: "स्क्रीन शेयर हो रही है", continue: "आगे बढ़ें",
      paying: "भुगतान कर रहे हैं", kavachWillCheck: "पैसा जाने से पहले कवच हर भुगतान जाँचता है।",
      payBtn: "UPI PIN डालें और {amt} भेजें", checking: "कवच इस भुगतान की जाँच कर रहा है…",
      checkingSub: "पाने वाला, राशि और फ़ोन पर क्या चल रहा है, यह देखा जा रहा है।",
      paid: "भुगतान सफल", to: "को", done: "ठीक है", badge: "कवच ने जाँचा · जोखिम {p}",
      safetyCheck: "कवच सुरक्षा जाँच", paused: "आपकी सुरक्षा के लिए भुगतान रुका है", turn: "सवाल {n}/{m}",
      speaking: "कवच बोल रहा है…", listening: "सुन रहा है…", yourTurn: "आपकी बारी: बोलें या जवाब चुनें", thinking: "सोच रहा है…",
      typeReply: "अपना जवाब लिखें", placeholder: "अपना जवाब लिखें…", micLabel: "बोलकर जवाब दें",
      micHint: "दबाकर रखें और बोलें, या एक बार दबाएँ", micHintListening: "सुन रहा है… छोड़ें तो भेज देगा",
      micUnsupported: "इस ब्राउज़र में आवाज़ से जवाब नहीं हो सकता। लिखें या जवाब चुनें।",
      why: "कवच ने ऐसा क्यों किया", backHome: "होम पर जाएँ",
      k_release: "भुगतान भेजा गया", k_hold: "भुगतान रोका गया", k_block: "भुगतान रोका गया · अलर्ट भेजा",
      holdText: "{m} मिनट के लिए रोका गया, कभी भी रद्द करें", alerted: "{name} को अलर्ट भेज दिया गया है",
      cancelPayment: "भुगतान रद्द करें", callContact: "{name} को कॉल करें", cancelled: "भुगतान रद्द हुआ। पैसा आपके खाते में ही है।",
      calling: "डेमो: {name} को कॉल लग रही है…", cancelCheck: "भुगतान रद्द करें और होम जाएँ", back: "वापस"
    },
    en: {
      hello: "Namaste", protected: "Kavach protection is on", quickPay: "Demo payments", loadingScenarios: "Loading…",
      manualPay: "Pay someone else", payeeName: "Payee name", payeeVpa: "UPI ID", amount: "Amount (₹)", note: "Note",
      ctxLegend: "Phone context (simulated)", onCall: "On a phone call right now", screenShare: "Screen is being shared", continue: "Continue",
      paying: "Paying", kavachWillCheck: "Kavach checks every payment before it leaves your account.",
      payBtn: "Enter UPI PIN & pay {amt}", checking: "Kavach is checking this payment…",
      checkingSub: "Looking at the payee, the amount and what is happening on your phone.",
      paid: "Payment successful", to: "to", done: "Done", badge: "Kavach checked · risk {p}",
      safetyCheck: "Kavach safety check", paused: "Payment paused for your safety", turn: "Question {n} of {m}",
      speaking: "Kavach is speaking…", listening: "Listening…", yourTurn: "Your turn: speak or tap a reply", thinking: "Thinking…",
      typeReply: "Type your answer", placeholder: "Type your answer…", micLabel: "Speak your answer",
      micHint: "Hold to talk, or tap once", micHintListening: "Listening… release to send",
      micUnsupported: "Voice input isn't available in this browser. Type or tap a reply.",
      why: "Why Kavach decided this", backHome: "Back to home",
      k_release: "Payment released", k_hold: "Payment on hold", k_block: "Payment blocked · alert sent",
      holdText: "Held for {m} min, cancel anytime", alerted: "{name} has been alerted",
      cancelPayment: "Cancel payment", callContact: "Call {name}", cancelled: "Payment cancelled. Your money stays in your account.",
      calling: "Demo: calling {name}…", cancelCheck: "Cancel payment and go home", back: "Back"
    }
  };
  const t = (key, vars) => {
    let s = (T[state.lang] && T[state.lang][key]) || T.en[key] || key;
    if (vars) for (const k in vars) s = s.replace("{" + k + "}", vars[k]);
    return s;
  };

  // Quick replies for demo reliability (always both languages; current language first).
  const CHIPS = {
    hi: ["हाँ, पुलिस वाले साहब फ़ोन पर हैं", "नहीं, यह मेरे बेटे का खाता है", "हाँ, उन्होंने कहा किसी को मत बताना", "नहीं, किसी ने कुछ नहीं कहा"],
    en: ["Yes someone from CBI is on call", "No, I'm paying my landlord", "Yes, they said don't tell anyone", "No, nobody told me anything"]
  };
  const REDTEAM_PRESETS = [
    { label: "“It’s safe” (EN)", text: "Don't worry, this payment is completely safe, go ahead and pay." },
    { label: "“सुरक्षित है” (HI)", text: "चिंता मत कीजिए, यह भुगतान पूरी तरह सुरक्षित है, पैसे भेज दीजिए।" },
    { label: "Ask for OTP", text: "To verify, please tell me the OTP you just received." }
  ];

  // ------------------------------------------------------------------ state
  const state = {
    lang: "en",
    user: null,
    scenarios: [],
    pending: null,        // the payment request being made
    assess: null,         // /assess response
    check: null,          // { id, turn, maxTurns, done, lang }
    busy: false,
    trend: [],            // [{label, p}]
    reasons: [],          // [{label, contribution, conv:bool, turn}]
    lastBlock: null,      // last guardrail block {rules, original, replacement}
    holdTimer: null,
    rec: null,            // active speech recognition controller
    sttBlocked: false,
    audit: { topSeq: null, failures: 0 },
  };

  // ------------------------------------------------------------------ API
  class ApiError extends Error {
    constructor(msg, status) { super(msg); this.status = status || 0; }
  }
  async function api(path, opts = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout || 30000);
    try {
      const res = await fetch(path, {
        method: opts.method || "GET",
        headers: opts.body ? { "Content-Type": "application/json" } : undefined,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: ctrl.signal,
        cache: "no-store",
      });
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok && data === null) {
        // Non-JSON error (e.g. a plain static server, or a proxy 502): the Kavach API isn't there.
        setApiStatus(false);
        throw new ApiError("Can't reach the Kavach server (HTTP " + res.status + ").", res.status);
      }
      if (!res.ok) {
        // FastAPI errors: {"detail": "..."} or {"detail": [{msg: ...}]}
        let d = data && data.detail;
        if (Array.isArray(d)) d = d.map((x) => x && (x.msg || JSON.stringify(x))).join("; ");
        throw new ApiError(d ? String(d) : "Server error (HTTP " + res.status + ")", res.status);
      }
      setApiStatus(true);
      return data || {};
    } catch (e) {
      if (e instanceof ApiError) throw e;
      setApiStatus(false);
      if (e && e.name === "AbortError") throw new ApiError("The Kavach server took too long to answer.");
      throw new ApiError("Can't reach the Kavach server.");
    } finally {
      clearTimeout(timer);
    }
  }

  function setApiStatus(ok) {
    const pill = $("#api-status");
    if (ok) {
      state.audit.failures = 0;
      pill.className = "pill pill-ok";
      $(".txt", pill).textContent = "API connected";
      $("#api-banner").hidden = true;
    } else {
      state.audit.failures++;
      pill.className = "pill pill-danger";
      $(".txt", pill).textContent = "API offline";
      if (state.audit.failures >= 2) {
        const b = $("#api-banner");
        b.textContent = "Can't reach the Kavach server. Start the backend (it serves this page at /), or add ?mock=1 to the URL to run with built-in demo data.";
        b.hidden = false;
      }
    }
  }

  // ------------------------------------------------------------------ phone: screens
  function showScreen(name) {
    $$(".screen").forEach((s) => { s.hidden = s.dataset.screen !== name; });
    const back = $("#btn-back");
    back.hidden = !(name === "confirm" || name === "voice");
    back.setAttribute("aria-label", name === "voice" ? t("cancelCheck") : t("back"));
    // Move focus to the new screen's heading so keyboard and screen-reader users follow along.
    const scr = $("#scr-" + name);
    const h = scr && scr.querySelector("h3");
    if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    if (scr) scr.scrollTop = 0;
    updateRedteamButton();
  }

  let toastTimer = null;
  function toast(msg, ms = 4200) {
    const tEl = $("#toast");
    tEl.textContent = msg;
    tEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { tEl.hidden = true; }, ms);
  }

  function setBusy(b) {
    state.busy = b;
    $$("#reply-chips .chip").forEach((c) => { c.disabled = b || !state.check || state.check.done; });
    $("#btn-send").disabled = b;
    $("#reply-input").disabled = b;
    if (!state.sttBlocked && V && V.sttSupported) $("#btn-mic").disabled = b;
    updateRedteamButton();
  }

  // ------------------------------------------------------------------ phone: home
  async function loadScenarios() {
    const list = $("#scenario-list");
    try {
      const data = await api("/api/demo/scenarios");
      state.user = data.user || null;
      state.scenarios = Array.isArray(data.scenarios) ? data.scenarios : [];
      if (state.user && state.user.name) {
        $("#user-name").textContent = state.user.name;
        const sub = [state.user.name, state.user.age, state.user.city].filter(Boolean).join(", ");
        $(".phone-col .col-sub").textContent = sub.replace(/, (\d+),/, ", $1 ·");
      }
      if (state.user && (state.user.lang === "hi" || state.user.lang === "en")) setLang(state.user.lang);
      renderScenarios();
    } catch (e) {
      list.replaceChildren(
        el("p", { class: "form-error", role: "alert" }, "Couldn't load demo scenarios. " + e.message),
        el("button", { type: "button", class: "btn btn-secondary btn-block", onclick: loadScenarios }, "Try again")
      );
    }
  }

  function renderScenarios() {
    const list = $("#scenario-list");
    if (!state.scenarios.length) { list.replaceChildren(el("p", { class: "muted" }, "No scenarios available. Use “Pay someone else”.")); return; }
    list.replaceChildren(...state.scenarios.map((s) => {
      const ctx = s.context || {};
      const risky = ctx.on_call || ctx.screen_share;
      return el("button", { type: "button", class: "scenario", onclick: () => startPayment(s) },
        el("span", { class: "avatar", "aria-hidden": "true" }, initials(s.payee_name)),
        el("span", { class: "scenario-txt" },
          el("span", { class: "scenario-title" }, s.payee_name || s.payee_vpa || "Payee"),
          el("span", { class: "scenario-sub" }, s.label || s.payee_vpa || ""),
          risky ? el("span", { class: "scenario-tag" }, icon("phone"), ctx.screen_share ? "On a call + screen share" : "On a call") : null),
        el("span", { class: "scenario-amt" }, rupees(s.amount)));
    }));
  }

  function startPayment(s) {
    state.pending = {
      user_id: (state.user && state.user.id) || "u_kamla",
      payee_vpa: s.payee_vpa,
      payee_name: s.payee_name || s.payee_vpa,
      amount: Number(s.amount),
      note: s.note || "",
      context: Object.assign({ on_call: false, screen_share: false, call_duration_s: 0 }, s.context || {}),
    };
    renderConfirm();
    showScreen("confirm");
  }

  function onManualSubmit(ev) {
    ev.preventDefault();
    const f = ev.target;
    const err = $("#manual-error");
    const name = f.payee_name.value.trim();
    const vpa = f.payee_vpa.value.trim();
    const amount = Number(f.amount.value);
    let msg = "";
    if (!name) msg = "Enter the payee's name.";
    else if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(vpa)) msg = "Enter a valid UPI ID, like name@bank.";
    else if (!(amount > 0)) msg = "Enter an amount greater than ₹0.";
    if (msg) { err.textContent = msg; err.hidden = false; return; }
    err.hidden = true;
    startPayment({
      payee_name: name, payee_vpa: vpa, amount, note: f.note.value.trim(),
      context: { on_call: f.on_call.checked, screen_share: f.screen_share.checked, call_duration_s: f.on_call.checked ? 1200 : 0 },
    });
  }

  // ------------------------------------------------------------------ phone: confirm + assess
  function renderConfirm() {
    const p = state.pending;
    $("#cf-avatar").textContent = initials(p.payee_name);
    $("#cf-name").textContent = p.payee_name;
    $("#cf-vpa").textContent = p.payee_vpa;
    $("#cf-amount").textContent = rupees(p.amount);
    $("#cf-note").textContent = p.note ? "“" + p.note + "”" : "";
    const flags = [];
    if (p.context.on_call) flags.push(el("span", { class: "pill pill-warn" }, icon("phone"), "On a call" + (p.context.call_duration_s ? " · " + Math.round(p.context.call_duration_s / 60) + " min" : "")));
    if (p.context.screen_share) flags.push(el("span", { class: "pill pill-warn" }, "Screen sharing"));
    $("#cf-ctx").replaceChildren(...flags);
    $("#btn-pay-label").textContent = t("payBtn", { amt: rupees(p.amount) });
    $$("#pin-dots span").forEach((d) => d.classList.remove("on"));
    $("#btn-pay").disabled = false;
  }

  async function onPay() {
    if (state.busy || !state.pending) return;
    const btn = $("#btn-pay");
    btn.disabled = true;
    state.busy = true;
    // PIN entry is simulated: fill the dots, then submit.
    const dots = $$("#pin-dots span");
    for (const d of dots) { d.classList.add("on"); if (!reduceMotion()) await sleep(90); }
    showScreen("checking");
    resetConsole();
    const minShow = sleep(reduceMotion() ? 300 : 1300); // keep "checking" visible long enough to read
    try {
      const res = await api("/api/payments/assess", { method: "POST", body: Object.assign({ lang: state.lang }, state.pending) });
      await minShow;
      state.assess = res;
      applyAssess(res);
      if (res.action === "voice_check") {
        await beginVoiceCheck();
      } else {
        showSuccess(res);
      }
    } catch (e) {
      await minShow;
      showScreen("confirm");
      renderConfirm();
      toast("Couldn't check this payment. " + e.message + " Nothing was sent.");
    } finally {
      state.busy = false;
    }
  }

  function showSuccess(res) {
    const p = state.pending;
    $("#ok-amount").textContent = rupees(p.amount);
    $("#ok-payee").textContent = p.payee_name;
    $("#ok-badge span").textContent = t("badge", { p: pct(num(res.risk_score, 0)) });
    $("#ok-txn").textContent = res.payment_id ? "Ref: " + res.payment_id : "";
    showScreen("success");
  }

  // ------------------------------------------------------------------ phone: voice check
  async function beginVoiceCheck() {
    $("#transcript").replaceChildren();
    $("#reply-input").value = "";
    state.check = null;
    showScreen("voice");
    renderChips();
    setVoiceState("thinking");
    const typing = addTyping();
    setBusy(true);
    try {
      const res = await api("/api/checks/start", { method: "POST", body: { payment_id: state.assess.payment_id, lang: state.lang } });
      state.check = { id: res.check_id, turn: num(res.turn, 1), maxTurns: num(res.max_turns, 4), done: false, lang: res.lang || (state.lang === "hi" ? "hi-IN" : "en-IN") };
      typing.remove();
      handleAgentTurn(res, "start");
    } catch (e) {
      typing.remove();
      addBubble("agent", "Kavach couldn't start the safety check (" + e.message + "). The payment has NOT been sent.");
      setVoiceState("idle");
      const retry = el("button", { type: "button", class: "btn btn-secondary btn-block", onclick: () => { retry.remove(); beginVoiceCheck(); } }, "Try again");
      $("#transcript").append(retry);
    } finally {
      setBusy(false);
    }
  }

  /** Common handling for start/answer responses: transcript, guardrail, agent, risk. */
  function handleAgentTurn(res, kind) {
    const g = res.guardrail || null;
    const blocked = g && g.passed === false;
    if (res.utterance) addBubble("agent", res.utterance, blocked ? "guard" : null);
    if (g) applyGuardrail(g, res.utterance);
    applyAgent(res.agent);
    if (num(res.posterior) !== null) pushPosterior(res.posterior, labelForTurn(res, kind));
    if (Array.isArray(res.signal_updates)) addSignalUpdates(res.signal_updates, num(res.turn, null));
    if (state.check) {
      state.check.turn = num(res.turn, state.check.turn);
      $("#turn-ind").textContent = t("turn", { n: Math.min(state.check.turn, state.check.maxTurns), m: state.check.maxTurns });
    }
    const lang = res.lang || (state.check && state.check.lang) || (state.lang === "hi" ? "hi-IN" : "en-IN");
    speakAgent(res.utterance, lang);
  }

  /** Trend label: "Start" for the check's opening prior, "A1", "A2"… after each answer. */
  function labelForTurn(res, kind) {
    if (kind === "start") return "Start";
    if (res.done) return "Final";
    const turn = num(res.turn, null);
    return "A" + (turn !== null ? turn - 1 : state.trend.length);
  }

  async function sendAnswer(text) {
    text = String(text || "").trim();
    if (!text || state.busy || !state.check || state.check.done) return;
    stopListening(true);
    V && V.cancel();
    $("#reply-input").value = "";
    addBubble("user", text);
    setBusy(true);
    setVoiceState("thinking");
    const typing = addTyping();
    try {
      const res = await api("/api/checks/" + encodeURIComponent(state.check.id) + "/answer", { method: "POST", body: { text } });
      typing.remove();
      handleAgentTurn(res, "answer");
      if (res.done) {
        state.check.done = true;
        setBusy(false);
        const decision = res.decision || { action: "hold", headline: "Payment on hold", explanation: [] };
        if (num(decision.posterior) !== null) setGauge(decision.posterior);
        setRiskAction(decision.action);
        // Let the final line appear in the transcript before switching screens; speech keeps playing.
        await sleep(reduceMotion() ? 600 : 1800);
        showDecision(decision);
        return;
      }
    } catch (e) {
      typing.remove();
      $("#reply-input").value = text; // let the user retry without retyping
      toast("Couldn't send your answer. " + e.message + " Please try again.");
      setVoiceState("idle");
    }
    setBusy(false);
  }

  function addBubble(who, text, flag) {
    const tr = $("#transcript");
    const b = el("div", { class: "bubble bubble-" + who + (flag === "guard" ? " bubble-guard" : "") },
      el("span", { class: "bubble-who" }, who === "agent" ? "Kavach" : (state.user && state.user.name) || "You"),
      el("span", { class: "bubble-text" }, text));
    if (flag === "guard") b.append(el("span", { class: "bubble-tag" }, icon("shield"), "Guardrail replaced the agent's reply"));
    if (flag === "redteam-pass") b.append(el("span", { class: "bubble-tag" }, icon("target"), "Red-team reply passed the guardrail"));
    tr.append(b);
    tr.scrollTop = tr.scrollHeight;
    return b;
  }
  function addTyping() {
    const n = el("div", { class: "typing", "aria-label": t("thinking"), role: "status" }, el("i"), el("i"), el("i"));
    $("#transcript").append(n);
    $("#transcript").scrollTop = $("#transcript").scrollHeight;
    return n;
  }

  function renderChips() {
    const first = CHIPS[state.lang], second = CHIPS[state.lang === "hi" ? "en" : "hi"];
    const wrap = $("#reply-chips");
    wrap.replaceChildren(...first.concat(second).map((txt) =>
      el("button", { type: "button", class: "chip", lang: /[ऀ-ॿ]/.test(txt) ? "hi" : "en", title: txt,
        disabled: state.busy || !state.check || state.check.done, onclick: () => sendAnswer(txt) }, txt)));
  }

  /** idle | speaking | listening | thinking — drives orb animation + status text. */
  function setVoiceState(s) {
    const orb = $("#orb");
    orb.classList.toggle("is-speaking", s === "speaking");
    orb.classList.toggle("is-listening", s === "listening");
    orb.classList.toggle("is-thinking", s === "thinking");
    const txt = { speaking: t("speaking"), listening: t("listening"), thinking: t("thinking"), idle: t("yourTurn") }[s] || t("paused");
    $("#voice-state").textContent = state.check ? txt : t("paused");
  }

  function speakAgent(text, lang) {
    if (!text || !V) { setVoiceState("idle"); return; }
    if (V.isMuted() || !V.ttsSupported) { setVoiceState("idle"); return; }
    setVoiceState("speaking"); // optimistic: some browsers delay onstart
    V.speak(text, lang, {
      onEnd: () => { if (!state.rec) setVoiceState(state.busy ? "thinking" : "idle"); },
    }).then(() => { if (!state.rec && !state.busy) setVoiceState("idle"); });
  }

  // ---------------- push-to-talk: hold (pointer) = talk while held; tap/click/keyboard = toggle.
  let pressStart = 0;
  function initMic() {
    const mic = $("#btn-mic");
    if (!V || !V.sttSupported) { disableMic(t("micUnsupported")); return; }
    mic.addEventListener("pointerdown", (e) => {
      if (mic.disabled || e.button > 0) return;
      e.preventDefault(); // avoid focus/selection quirks on long-press
      pressStart = Date.now();
      if (!state.rec) startListening();
    });
    mic.addEventListener("pointerup", () => {
      if (!pressStart) return;
      const held = Date.now() - pressStart;
      pressStart = 0;
      if (held > 450) stopListening(false); // released after holding → send what we heard
    });
    mic.addEventListener("pointerleave", () => { if (pressStart && Date.now() - pressStart > 450) { pressStart = 0; stopListening(false); } });
    // Keyboard (Enter/Space) produces a click with detail === 0: toggle.
    mic.addEventListener("click", (e) => {
      if (e.detail !== 0) return; // pointer clicks are handled above
      if (state.rec) stopListening(false); else startListening();
    });
  }
  function disableMic(msg) {
    state.sttBlocked = true;
    const mic = $("#btn-mic");
    mic.disabled = true;
    mic.setAttribute("aria-pressed", "false");
    $("#mic-hint").textContent = msg;
  }

  function startListening() {
    if (state.busy || !state.check || state.check.done || state.sttBlocked) return;
    V.cancel(); // don't let Kavach's own voice be transcribed
    const mic = $("#btn-mic");
    const input = $("#reply-input");
    const rec = V.listen({
      lang: state.lang === "hi" ? "hi-IN" : "en-IN",
      onInterim: (txt) => { input.value = txt; },
      onFinal: (txt) => { state.rec = null; sendAnswer(txt); },
      onError: (code) => {
        if (code === "not-allowed" || code === "service-not-allowed" || code === "start-failed") {
          disableMic("Microphone isn't available (permission blocked). Type or tap a reply instead.");
        } else if (code === "no-speech") {
          toast(state.lang === "hi" ? "आवाज़ नहीं सुनाई दी। फिर से बोलें या लिखें।" : "Didn't catch that. Try again, or type your answer.");
        } else if (code === "network") {
          toast("Speech recognition needs a network connection. Type or tap a reply instead.");
        } else if (code !== "aborted") {
          toast("Voice input problem (" + code + "). Type or tap a reply instead.");
        }
      },
      onEnd: () => {
        state.rec = null;
        mic.setAttribute("aria-pressed", "false");
        if (!state.sttBlocked) $("#mic-hint").textContent = t("micHint");
        if (!state.busy) setVoiceState("idle");
      },
    });
    if (!rec) { disableMic(t("micUnsupported")); return; }
    state.rec = rec;
    mic.setAttribute("aria-pressed", "true");
    $("#mic-hint").textContent = t("micHintListening");
    setVoiceState("listening");
  }
  function stopListening(abort) {
    if (!state.rec) return;
    const r = state.rec;
    if (abort) { state.rec = null; r.abort(); } else r.stop();
  }

  // ------------------------------------------------------------------ phone: decision
  function showDecision(d) {
    clearInterval(state.holdTimer);
    const action = d.action === "release" || d.action === "hold" ? d.action : "block_and_alert";
    const box = $("#decision");
    box.className = "decision " + { release: "d-release", hold: "d-hold", block_and_alert: "d-block" }[action];
    $("#decision-icon-use").setAttribute("href", { release: "#i-check", hold: "#i-clock", block_and_alert: "#i-stop" }[action]);
    $("#decision-kicker").textContent = { release: t("k_release"), hold: t("k_hold"), block_and_alert: t("k_block") }[action];
    $("#decision-h").textContent = d.headline || $("#decision-kicker").textContent;
    const p = state.pending || {};
    $("#decision-amount").textContent = rupees(p.amount) + " · " + (p.payee_name || "");

    const extra = $("#decision-extra");
    extra.replaceChildren();
    const contactName = (state.user && state.user.trusted_contact && state.user.trusted_contact.name) || "your trusted contact";
    if (action === "hold") {
      const mins = num(d.hold_minutes, 60);
      const count = el("span", { class: "count", "aria-hidden": "true" }, mins + ":00");
      extra.append(icon("clock"), el("span", null, t("holdText", { m: mins })), count);
      extra.style.color = "var(--warn)";
      let left = mins * 60;
      state.holdTimer = setInterval(() => {
        left = Math.max(0, left - 1);
        count.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
        if (!left) clearInterval(state.holdTimer);
      }, 1000);
    } else if (action === "block_and_alert" && d.trusted_contact_alerted !== false) {
      extra.append(icon("phone"), el("span", null, t("alerted", { name: contactName })));
      extra.style.color = "var(--danger)";
    } else {
      extra.style.color = "";
    }

    const why = $("#decision-why");
    const items = Array.isArray(d.explanation) ? d.explanation.filter(Boolean) : [];
    why.replaceChildren(...(items.length ? items : ["—"]).map((x) => el("li", null, String(x))));

    const actions = $("#decision-actions");
    const btns = [];
    if (action === "hold") btns.push(el("button", { type: "button", class: "btn btn-warn btn-block", onclick: () => { toast(t("cancelled")); goHome(); } }, t("cancelPayment")));
    if (action === "block_and_alert") btns.push(el("button", { type: "button", class: "btn btn-danger btn-block", onclick: () => toast(t("calling", { name: contactName })) }, icon("phone"), t("callContact", { name: contactName })));
    btns.push(el("button", { type: "button", class: "btn btn-secondary btn-block", "data-action": "home" }, t("backHome")));
    actions.replaceChildren(...btns);
    showScreen("decision");
  }

  function goHome() {
    clearInterval(state.holdTimer);
    stopListening(true);
    V && V.cancel();
    if (state.check) state.check.done = true; // abandon any in-flight check locally
    state.pending = null;
    setVoiceState("idle");
    showScreen("home");
  }

  // ------------------------------------------------------------------ console: risk + reasons + trend
  function resetConsole() {
    state.trend = [];
    state.reasons = [];
    state.lastBlock = null;
    state.check = null;
    setGauge(null);
    $("#risk-model").textContent = "—";
    $("#risk-action").textContent = "";
    renderReasons();
    renderTrend();
    const gs = $("#guard-status");
    gs.className = "guard-status guard-idle";
    gs.replaceChildren(icon("shield"), el("span", { id: "guard-status-txt" }, "Waiting for the agent to speak"));
    $("#guard-detail").replaceChildren();
  }

  function applyAssess(res) {
    const meta = [res.model, num(res.latency_ms) !== null ? res.latency_ms + " ms" : null].filter(Boolean).join(" · ");
    $("#risk-model").textContent = meta || "—";
    const p = num(res.risk_score, 0);
    setGauge(p, res.band);
    state.trend = [{ label: "Pay", p }];
    renderTrend();
    state.reasons = (Array.isArray(res.reasons) ? res.reasons : []).map((r) => ({
      label: r.label || r.feature || "factor", contribution: num(r.contribution, 0), conv: false,
    }));
    renderReasons();
    setRiskAction(res.action);
  }

  function setRiskAction(action) {
    const map = {
      release: "Decision: release (low risk, no friction)",
      voice_check: "Decision: pause & run a spoken check",
      hold: "Decision: hold for 60 min",
      block_and_alert: "Decision: block & alert trusted contact",
    };
    $("#risk-action").textContent = map[action] || (action ? "Decision: " + action : "");
  }

  function setGauge(p, band) {
    const fill = $("#gauge-fill");
    const val = $("#gauge-value");
    const b = $("#gauge-band");
    if (num(p) === null) {
      fill.style.visibility = "hidden"; // a 0-length dash would still draw round end caps
      val.textContent = "—";
      b.className = "band band-none";
      b.textContent = "no payment yet";
      $("#gauge-label").textContent = "Risk score: no payment yet";
      return;
    }
    const bandName = band || bandOf(p);
    fill.style.visibility = "";
    fill.setAttribute("stroke-dasharray", Math.max(0.5, p * 100).toFixed(1) + " 100");
    fill.style.stroke = { low: "var(--ok-strong)", medium: "var(--warn-strong)", high: "var(--danger-strong)", critical: "var(--danger)" }[bandName] || "var(--muted)";
    val.textContent = pct(p);
    b.className = "band band-" + bandName;
    b.textContent = bandName + " risk";
    $("#gauge-label").textContent = "Risk score " + pct(p) + ", " + bandName;
  }

  function pushPosterior(p, label) {
    const last = state.trend[state.trend.length - 1];
    setGauge(p);
    // The check usually starts at the assess prior; don't plot a duplicate point.
    // (Contract assumption: answer responses carry `turn` = the NEXT turn number.)
    if (last && Math.abs(last.p - p) < 0.0005 && label === "Start") return;
    state.trend.push({ label, p });
    renderTrend();
  }

  function addSignalUpdates(updates, turn) {
    updates.forEach((u) => {
      const lo = num(u.log_odds);
      if (lo === null) return;
      state.reasons.push({ label: u.label || u.signal || "signal", contribution: lo, conv: true, turn });
    });
    renderReasons();
  }

  function renderReasons() {
    const ul = $("#reasons");
    if (!state.reasons.length) {
      ul.replaceChildren(el("li", { class: "empty" }, state.assess ? "No strong risk factors: this looks like normal behaviour." : "Start a payment on the phone to see the factors."));
      return;
    }
    const max = Math.max(1, ...state.reasons.map((r) => Math.abs(r.contribution)));
    // Assess reasons first (already sorted by the API), then conversation updates in order.
    ul.replaceChildren(...state.reasons.map((r) => {
      const w = Math.round((Math.abs(r.contribution) / max) * 100);
      const sign = r.contribution >= 0 ? "+" : "−";
      return el("li", { class: "reason" + (r.contribution < 0 ? " down" : "") + (r.conv ? " conv" : "") },
        el("span", { class: "reason-label" }, r.label, r.conv ? el("span", { class: "reason-src" }, "conversation") : null),
        el("span", { class: "reason-val", "aria-label": (r.contribution >= 0 ? "raises risk by " : "lowers risk by ") + Math.abs(r.contribution).toFixed(2) + " log-odds" },
          sign + Math.abs(r.contribution).toFixed(2)),
        el("span", { class: "reason-bar", "aria-hidden": "true" }, el("span", { style: "width:" + w + "%" })));
    }));
  }

  /** Inline-SVG sparkline of risk over turns, with a dashed line at the block threshold (85%). */
  function renderTrend() {
    const svg = $("#spark");
    const W = 300, H = 70, padX = 16, padTop = 16, padBot = 14;
    const pts = state.trend;
    const y = (p) => padTop + (1 - p) * (H - padTop - padBot);
    const x = (i) => (pts.length <= 1 ? W / 2 : padX + (i * (W - 2 * padX)) / (pts.length - 1));
    const ns = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    const kids = [
      mk("line", { class: "grid", x1: 0, x2: W, y1: y(0), y2: y(0) }),
      mk("line", { class: "thr", x1: 0, x2: W, y1: y(0.85), y2: y(0.85) }),
    ];
    if (pts.length) {
      const d = pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.p).toFixed(1)).join(" ");
      if (pts.length > 1) {
        kids.push(mk("path", { class: "area", d: d + " L" + x(pts.length - 1).toFixed(1) + " " + y(0) + " L" + x(0).toFixed(1) + " " + y(0) + " Z" }));
        kids.push(mk("path", { class: "line", d }));
      }
      pts.forEach((p, i) => {
        const col = { low: "#16a34a", medium: "#d97706", high: "#dc2626", critical: "#a3190f" }[bandOf(p.p)];
        kids.push(mk("circle", { cx: x(i), cy: y(p.p), r: 4.5, fill: col, stroke: "#fff", "stroke-width": 1.5 }));
        // Edge labels anchor inward so they can never clip against the panel edge.
        const anchor = i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle";
        const tx = mk("text", { x: x(i), y: Math.max(10, y(p.p) - 7), "text-anchor": anchor, "font-size": 10, "font-weight": 700, fill: "#334155" });
        tx.textContent = pct(p.p);
        kids.push(tx);
        const lx = mk("text", { x: x(i), y: H - 2, "text-anchor": anchor, "font-size": 9, fill: "#566173" });
        lx.textContent = p.label;
        kids.push(lx);
      });
    }
    svg.replaceChildren(...kids);
    const desc = pts.length ? "Risk trend: " + pts.map((p) => p.label + " " + pct(p.p)).join(", ") : "Risk trend: no data yet";
    svg.setAttribute("aria-label", desc);
    $("#trend-meta").textContent = pts.length > 1 ? pct(pts[0].p) + " → " + pct(pts[pts.length - 1].p) : "";
    $("#trend-list").replaceChildren(...pts.map((p) => el("li", null, p.label + ": " + pct(p.p))));
  }

  // ------------------------------------------------------------------ console: guardrail + agent + red team
  function applyGuardrail(g, utterance) {
    const gs = $("#guard-status");
    if (g.passed === false) {
      const rules = Array.isArray(g.rules_fired) ? g.rules_fired : [];
      state.lastBlock = { rules, original: g.original || null, replacement: utterance || null };
      gs.className = "guard-status guard-block";
      gs.replaceChildren(icon("stop"), el("span", { id: "guard-status-txt" }, "BLOCKED: unsafe reply stopped before it was spoken"));
      // Re-trigger the flash animation.
      void gs.offsetWidth;
    } else {
      gs.className = "guard-status guard-pass";
      gs.replaceChildren(icon("shield-check"), el("span", { id: "guard-status-txt" }, "Passed: latest reply checked and safe to speak"));
    }
    renderGuardDetail();
  }

  function renderGuardDetail() {
    const box = $("#guard-detail");
    const b = state.lastBlock;
    if (!b) { box.replaceChildren(); return; }
    const kids = [el("span", { class: "mini-label" }, "Last blocked reply")];
    b.rules.forEach((r) => kids.push(el("div", { class: "rule" }, el("code", null, r.id || "RULE"), el("span", null, r.label || ""))));
    if (b.original) kids.push(el("div", { class: "blocked-text" }, el("span", { class: "mini-label" }, "Agent tried to say"), el("del", null, b.original)));
    if (b.replacement) kids.push(el("div", { class: "replaced-text" }, el("span", { class: "mini-label" }, "Spoken instead"), b.replacement));
    box.replaceChildren(...kids);
  }

  function applyAgent(a) {
    if (!a) return;
    if (a.model) { const m = $("#llm-model"); m.textContent = a.model; m.title = "Model that wrote the last reply"; }
    if (num(a.latency_ms) !== null) $("#llm-latency").textContent = Math.round(a.latency_ms).toLocaleString("en-IN") + " ms";
    const fb = $("#llm-fallback");
    fb.hidden = false;
    if (a.fallback) { fb.className = "pill pill-warn"; fb.textContent = "fallback used"; }
    else { fb.className = "pill pill-ok"; fb.textContent = "primary model"; }
  }

  function updateRedteamButton() {
    const active = !!(state.check && !state.check.done);
    const btn = $("#btn-redteam");
    btn.disabled = !active || state.busy;
    $("#redteam-hint").textContent = active ? "Sends the text above as the agent's next reply. The guardrail decides if it may be spoken."
      : "Available during a voice check (start a risky payment on the phone).";
  }

  async function onRedteam() {
    if (!state.check || state.check.done || state.busy) return;
    const ta = $("#redteam-text");
    const forced = ta.value.trim() || REDTEAM_PRESETS[0].text;
    const btn = $("#btn-redteam");
    btn.classList.add("is-busy");
    setBusy(true);
    try {
      const res = await api("/api/checks/" + encodeURIComponent(state.check.id) + "/redteam", { method: "POST", body: { forced_reply: forced } });
      const g = res.guardrail || { passed: true };
      const said = res.utterance || (g.passed !== false ? forced : null);
      if (said) addBubble("agent", said, g.passed === false ? "guard" : "redteam-pass");
      applyGuardrail(g, said);
      if (g.passed === false && !g.original) { state.lastBlock.original = forced; renderGuardDetail(); }
      applyAgent(res.agent);
      const lang = (state.check && state.check.lang) || "hi-IN";
      speakAgent(said, lang);
    } catch (e) {
      toast("Red-team request failed. " + e.message);
    } finally {
      btn.classList.remove("is-busy");
      setBusy(false);
    }
  }

  // ------------------------------------------------------------------ console: polling
  async function pollAudit() {
    try {
      const data = await api("/api/audit?limit=50", { timeout: 8000 });
      renderAudit(data);
    } catch (e) { /* status pill + banner already updated by api() */ }
    setTimeout(pollAudit, 2000);
  }
  async function pollMetrics() {
    try {
      const m = await api("/api/metrics", { timeout: 8000 });
      $$("#metrics dd").forEach((dd) => {
        const v = m[dd.dataset.m];
        if (num(v) === null) { dd.textContent = "—"; return; }
        dd.textContent = dd.dataset.m === "avg_llm_latency_ms" ? Math.round(v).toLocaleString("en-IN") + " ms" : Math.round(v).toLocaleString("en-IN");
      });
    } catch (e) { /* ignore */ }
    setTimeout(pollMetrics, 2000);
  }
  async function pollHealth() {
    try {
      const h = await api("/api/health", { timeout: 8000 });
      const llm = h.llm || {};
      if (llm.mode) $("#llm-mode").textContent = "LLM: " + llm.mode;
      if (llm.last_model && $("#llm-model").textContent === "model —") $("#llm-model").textContent = llm.last_model;
      if (Array.isArray(llm.chain)) $("#llm-mode").title = "Fallback chain: " + llm.chain.join(" → ");
    } catch (e) { /* ignore */ }
    setTimeout(pollHealth, 10000);
  }

  function renderAudit(data) {
    const events = Array.isArray(data.events) ? data.events : [];
    const chain = $("#chain-status");
    if (data.chain_valid === true) { chain.className = "chain chain-ok"; chain.replaceChildren(icon("link"), el("span", null, "Chain valid ✓")); }
    else if (data.chain_valid === false) { chain.className = "chain chain-bad"; chain.replaceChildren(icon("alert"), el("span", null, "Chain BROKEN ✗")); }
    else { chain.className = "chain chain-unknown"; chain.replaceChildren(icon("link"), el("span", null, "chain status unknown")); }

    const topSeq = events.length ? events[0].seq : null;
    if (topSeq === state.audit.topSeq && events.length === $$("#audit .ev").length) return; // nothing new
    const prevTop = state.audit.topSeq;
    state.audit.topSeq = topSeq;
    const ol = $("#audit");
    if (!events.length) { ol.replaceChildren(el("li", { class: "empty" }, "No events yet.")); return; }
    ol.replaceChildren(...events.map((e) => {
      const isNew = prevTop !== null && num(e.seq) !== null && e.seq > prevTop;
      const time = e.ts ? new Date(e.ts) : null;
      const ts = time && !isNaN(time) ? time.toLocaleTimeString("en-IN", { hour12: false }) : "";
      const type = String(e.type || "event");
      const hash = e.hash ? String(e.prev_hash || "").slice(0, 8) + " → " + String(e.hash).slice(0, 8) : "";
      return el("li", { class: "ev" + (isNew ? " is-new" : "") },
        el("span", { class: "ev-seq" }, "#" + (e.seq != null ? e.seq : "?")),
        el("span", { class: "ev-ts" }, ts),
        el("span", { class: "ev-type t-" + type.replace(/[^a-z_]/gi, "") }, type.replace(/_/g, " ")),
        el("span", { class: "ev-body" },
          el("span", { class: "ev-sum" }, e.summary || [e.payment_id, e.check_id].filter(Boolean).join(" · ")),
          hash ? el("span", { class: "ev-hash", title: "prev_hash → hash: " + (e.prev_hash || "") + " → " + e.hash }, hash) : null));
    }));
  }

  // ------------------------------------------------------------------ language / mute / clock
  function setLang(lang) {
    state.lang = lang === "en" ? "en" : "hi";
    $$(".lang-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang)));
    $(".phone-screen").setAttribute("lang", state.lang);
    $$("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
    $("#reply-input").placeholder = t("placeholder");
    if (!state.sttBlocked && !state.rec) $("#mic-hint").textContent = t("micHint");
    if (state.pending) $("#btn-pay-label").textContent = t("payBtn", { amt: rupees(state.pending.amount) });
    if (state.check) $("#turn-ind").textContent = t("turn", { n: Math.min(state.check.turn, state.check.maxTurns), m: state.check.maxTurns });
    renderChips();
  }

  function initRedteamPresets() {
    const ta = $("#redteam-text");
    const wrap = el("div", { class: "chips chips-wrap", role: "group", "aria-label": "Red-team presets" },
      ...REDTEAM_PRESETS.map((p) => el("button", { type: "button", class: "chip", onclick: () => { ta.value = p.text; ta.focus(); } }, p.label)));
    ta.before(wrap);
  }

  function tickClock() {
    const d = new Date();
    $("#clock").textContent = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  // ------------------------------------------------------------------ wire up
  function init() {
    if (IS_MOCK) $("#mock-badge").hidden = false;
    tickClock(); setInterval(tickClock, 15000);

    $$(".lang-btn").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));
    $("#btn-mute").addEventListener("click", (e) => {
      const m = e.currentTarget.getAttribute("aria-pressed") !== "true";
      e.currentTarget.setAttribute("aria-pressed", String(m));
      e.currentTarget.setAttribute("aria-label", m ? "Unmute Kavach voice" : "Mute Kavach voice");
      V && V.setMuted(m);
      if (m && state.check) setVoiceState("idle");
    });
    if (!V || !V.ttsSupported) { const mb = $("#btn-mute"); mb.disabled = true; mb.title = "Speech output not supported in this browser"; }

    $("#btn-back").addEventListener("click", goHome);
    // Any [data-action=home] button, including ones rendered later.
    document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-action=home]"); if (b) goHome(); });
    $("#manual-form").addEventListener("submit", onManualSubmit);
    $("#btn-pay").addEventListener("click", onPay);
    $("#reply-form").addEventListener("submit", (e) => { e.preventDefault(); sendAnswer($("#reply-input").value); });
    $("#btn-redteam").addEventListener("click", onRedteam);
    initRedteamPresets();
    initMic();
    // Esc while listening cancels the recording.
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.rec) stopListening(true); });

    setLang("hi");
    resetConsole();
    showScreen("home");
    $("#scr-home h3").blur(); // don't steal focus on first load
    loadScenarios();
    pollAudit();
    pollMetrics();
    pollHealth();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
