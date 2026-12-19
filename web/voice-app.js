/* Kavach voice page — talks to the strict voice API (docs/VOICE_API.md). */
(() => {
  "use strict";

  const API = location.port === "8010" ? "" : "http://127.0.0.1:8010";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const SCENARIOS = {
    digital_arrest: { name: "“CBI officer” on call", sub: "₹48,000 to a 2-day-old “safe custody” account", amount: 48000 },
    kyc_refund: { name: "KYC refund with screen share", sub: "₹9,999 to an electricity “KYC desk”", amount: 9999 },
    son_new_account: { name: "Son’s new account", sub: "₹15,000 to Rohit’s new account", amount: 15000 },
    genuine_grocery: { name: "Grocery payment", sub: "₹480 to Sharma Kirana", amount: 480 },
  };

  const state = {
    lang: "en",
    scenario: "digital_arrest",
    sessionId: null,
    done: false,
    busy: false,
    recorder: null,
    chunks: [],
    stream: null,
    audio: null,
    lastSnapshot: null,
  };

  const COPY = {
    hi: {
      ready: "तैयार", start: "जाँच शुरू करें", listening: "सुन रहा है…", speaking: "कवच बोल रहा है…",
      thinking: "सोच रहा है…", yourturn: "आपकी बारी: दबाकर बोलें या लिखें", talk: "दबाकर जवाब दें",
      stop: "भेजने के लिए छोड़ें", idle: "परिदृश्य चुनें, फिर जाँच शुरू करें।",
      noMic: "इस ब्राउज़र में माइक नहीं है — नीचे लिखकर जवाब दें।", noSpeech: "आवाज़ नहीं सुनाई दी। फिर बोलें या लिखें।",
      network: "वॉइस सेवा से संपर्क नहीं हुआ।", done: "जाँच पूरी हुई।", again: "नई जाँच",
    },
    en: {
      ready: "Ready", start: "Start the check", listening: "Listening…", speaking: "Kavach is speaking…",
      thinking: "Thinking…", yourturn: "Your turn: hold to talk or type", talk: "Hold to answer",
      stop: "Release to send", idle: "Pick a scenario, then start the check.",
      noMic: "No microphone here — type the answer below.", noSpeech: "Didn't catch that. Try again or type.",
      network: "Can't reach the voice service.", done: "Check complete.", again: "New check",
    },
  };
  // Dynamic copy: changing the language at runtime re-reads COPY[state.lang].
  const t = new Proxy({}, { get: (_target, key) => COPY[state.lang][key] });

  function setLang(lang) {
    state.lang = lang === "en" ? "en" : "hi";
    $$(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang)));
    document.documentElement.lang = state.lang;
    applyCopy();
  }

  function applyCopy() {
    $$("[data-copy]").forEach((el) => { const key = el.dataset.copy; if (t[key]) el.textContent = t[key]; });
    $("#talk-label").textContent = state.recorder ? t.stop : t.talk;
    if (!state.sessionId) $("#status").textContent = t.idle;
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.hidden = true; }, 5000);
  }

  function fetchJSON(path, opts = {}) {
    return fetch(API + path, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || ("HTTP " + res.status));
      return data;
    });
  }

  function play(audioB64, fmt) {
    if (!audioB64) return Promise.resolve();
    if (state.audio) { try { state.audio.pause(); } catch (e) {} }
    const audio = new Audio("data:audio/" + (fmt || "wav") + ";base64," + audioB64);
    state.audio = audio;
    return audio.play().catch(() => {});
  }

  function seal(stateName, label) {
    const el = $("#seal");
    el.dataset.state = stateName;
    if (label) $("#seal-label").textContent = label;
  }

  // ------------------------------------------------------------------ scenarios
  function renderScenarios() {
    const list = $("#scenario-list");
    list.replaceChildren(...Object.entries(SCENARIOS).map(([id, s]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scenario";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(id === state.scenario));
      btn.innerHTML = '<span class="name"></span><span class="sub"></span><span class="amt"></span>';
      $(".name", btn).textContent = s.name;
      $(".sub", btn).textContent = s.sub;
      $(".amt", btn).textContent = "₹" + s.amount.toLocaleString("en-IN");
      btn.addEventListener("click", () => {
        if (state.busy) return;
        state.scenario = id;
        $$(".scenario", list).forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
      });
      return btn;
    }));
  }

  // ------------------------------------------------------------------ transcript
  function addTurn(role, text) {
    const row = document.createElement("div");
    row.className = "turn " + role;
    const who = document.createElement("span");
    who.className = "who";
    who.textContent = role === "agent" ? "Kavach" : (state.lang === "hi" ? "आप" : "You");
    const what = document.createElement("span");
    what.className = "what";
    what.textContent = text;
    row.append(who, what);
    const box = $("#transcript");
    box.append(row);
    box.scrollTop = box.scrollHeight;
  }

  function renderSnapshot(snap) {
    state.lastSnapshot = snap;
    $("#turn").textContent = (snap.turn || 0) + " / " + (snap.max_turns || 4);
    $("#mem-turns").textContent = String((snap.transcript || []).length);
    $("#mem-purpose").textContent = snap.payment_purpose || "—";
    $("#mem-elapsed").textContent = (snap.elapsed_s || 0) + "s";

    const p = Number(snap.posterior ?? snap.prior ?? 0);
    $("#posterior").textContent = Math.round(p * 100) + "%";
    const band = p >= 0.75 ? "critical" : p >= 0.35 ? "high" : p >= 0.15 ? "medium" : "low";
    $("#band").textContent = band + " risk";
    const fill = $("#score-fill");
    fill.style.width = Math.max(2, p * 100).toFixed(1) + "%";
    fill.style.background = { low: "var(--mint)", medium: "var(--marigold)", high: "#c2410c", critical: "var(--vermilion)" }[band];

    const signals = Object.entries(snap.signals || {}).filter(([, v]) => v !== null && v !== undefined);
    const ul = $("#signals");
    if (!signals.length) {
      ul.innerHTML = '<li class="empty">Nothing heard yet.</li>';
    } else {
      const weights = {
        on_call_instructed: [0.9, -1.2], authority_claim: [1.6, 0], urgency_pressure: [0.8, -0.2],
        secrecy_requested: [1.2, -0.4], knows_payee_personally: [-2.0, 0.9],
        third_party_claims_family: [1.2, 0], reward_or_refund_promise: [0.9, 0], credential_or_app_request: [1.5, 0],
      };
      ul.replaceChildren(...signals.map(([k, v]) => {
        const w = weights[k] ? (v ? weights[k][0] : weights[k][1]) : 0;
        const li = document.createElement("li");
        li.className = "signal" + (w < 0 ? " down" : "");
        li.innerHTML = '<span class="label"></span><span class="odds"></span><span class="bar"><span></span></span>';
        $(".label", li).textContent = k.replaceAll("_", " ") + (v ? "" : " = no");
        $(".odds", li).textContent = (w >= 0 ? "+" : "−") + Math.abs(w).toFixed(1);
        $(".bar span", li).style.width = Math.min(100, Math.abs(w) / 2 * 100) + "%";
        return li;
      }));
    }

    if (snap.decision) showVerdict(snap.decision);
  }

  function showVerdict(d) {
    state.done = true;
    const box = $("#verdict");
    box.hidden = false;
    box.className = "verdict " + (d.action === "hold" ? "hold" : d.action === "release" ? "release" : "block");
    const stamp = { release: "Released", hold: "Held 60 min", block_and_alert: "Blocked · alert sent" }[d.action] || d.action;
    $("#verdict-stamp").textContent = stamp;
    $("#verdict-headline").textContent = d.headline || stamp;
    $("#verdict-sub").textContent = d.trusted_contact_alerted
      ? (state.lang === "hi" ? "भरोसेमंद व्यक्ति को सूचना भेजी गई।" : "Your trusted contact was alerted.")
      : (d.action === "hold" ? (state.lang === "hi" ? "60 मिनट के भीतर रद्द कर सकते हैं।" : "You can cancel within 60 minutes.") : "");
    $("#verdict-why").replaceChildren(...(d.explanation || []).map((x) => {
      const li = document.createElement("li");
      li.textContent = x;
      return li;
    }));
    $("#btn-start").textContent = t.again;
    $("#btn-start").disabled = false;
    $("#btn-talk").disabled = true;
    $("#btn-send").disabled = true;
    $("#typed").disabled = true;
    $("#status").textContent = t.done;
    seal("idle", t.done);
  }

  // ------------------------------------------------------------------ session flow
  async function start() {
    if (state.busy) return;
    if (state.sessionId) { // restart
      state.sessionId = null; state.done = false;
      $("#transcript").replaceChildren();
      $("#verdict").hidden = true;
      $("#signals").innerHTML = '<li class="empty">Nothing heard yet.</li>';
      $("#posterior").textContent = "—"; $("#band").textContent = "no check yet";
      $("#score-fill").style.width = "0"; $("#mem-turns").textContent = "0"; $("#mem-purpose").textContent = "—";
      $("#turn").textContent = "0 / 4";
    }
    state.busy = true;
    $("#btn-start").disabled = true;
    $("#status").textContent = t.thinking;
    seal("thinking", "…");
    try {
      const data = await fetchJSON("/voice/sessions", { method: "POST", body: JSON.stringify({ lang: state.lang, scenario: state.scenario }) });
      state.sessionId = data.session_id;
      $("#session-id").textContent = data.session_id;
      $("#prior").textContent = Math.round((data.prior || 0) * 100) + "%";
      addTurn("agent", data.greeting.text);
      renderSnapshot({ posterior: data.prior, prior: data.prior, turn: 1, max_turns: data.max_turns, signals: {}, transcript: [] });
      setControls(true);
      await play(data.greeting.audio_b64, data.greeting.audio_format);
      seal("idle", t.yourturn);
      $("#status").textContent = t.yourturn;
    } catch (e) {
      toast(t.network + " " + e.message);
      $("#btn-start").disabled = false;
      seal("idle", t.ready);
      $("#status").textContent = t.idle;
    } finally {
      state.busy = false;
    }
  }

  function setControls(on) {
    $("#btn-talk").disabled = !on || state.done;
    $("#typed").disabled = !on || state.done;
    $("#btn-send").disabled = !on || state.done;
  }

  async function send(text, audioB64) {
    if (!state.sessionId || state.done || state.busy) return;
    state.busy = true;
    setControls(false);
    $("#status").textContent = t.thinking;
    seal("thinking", "…");
    try {
      const body = { session_id: state.sessionId };
      if (audioB64) body.audio_b64 = audioB64; else body.text = text;
      const data = await fetchJSON("/voice/turns", { method: "POST", body: JSON.stringify(body) });
      addTurn("user", data.transcript);
      addTurn("agent", data.reply.text);
      $("#typed").value = "";
      await play(data.reply.audio_b64, data.reply.audio_format);
      const snap = await fetchJSON("/voice/sessions/" + encodeURIComponent(state.sessionId));
      renderSnapshot(snap);
      if (!snap.decision) {
        setControls(true);
        seal("idle", t.yourturn);
        $("#status").textContent = t.yourturn;
      }
    } catch (e) {
      toast(e.message || t.noSpeech);
      setControls(true);
      seal("idle", t.yourturn);
      $("#status").textContent = t.yourturn;
    } finally {
      state.busy = false;
    }
  }

  // ------------------------------------------------------------------ microphone
  async function startRecording() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast(t.noMic); return; }
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) { toast(t.noMic); return; }
    state.chunks = [];
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
    const rec = new MediaRecorder(state.stream, { mimeType: mime });
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) state.chunks.push(ev.data); };
    rec.onstop = async () => {
      state.stream.getTracks().forEach((tr) => tr.stop());
      const blob = new Blob(state.chunks, { type: mime });
      state.recorder = null;
      $("#btn-talk").setAttribute("aria-pressed", "false");
      $("#talk-label").textContent = t.talk;
      if (blob.size > 400) {
        const buf = await blob.arrayBuffer();
        const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
        await send(null, b64);
      } else {
        toast(t.noSpeech);
        setControls(true);
        seal("idle", t.yourturn);
      }
    };
    state.recorder = rec;
    rec.start();
    $("#btn-talk").setAttribute("aria-pressed", "true");
    $("#talk-label").textContent = t.stop;
    $("#status").textContent = t.listening;
    seal("listening", t.listening);
  }

  function stopRecording() {
    if (state.recorder && state.recorder.state === "recording") state.recorder.stop();
  }

  // ------------------------------------------------------------------ wire up
  function init() {
    renderScenarios();
    let stored = "en";
    try { stored = sessionStorage.getItem("kavach-voice-lang") || "hi"; } catch (e) {}
    setLang(stored);
    $("#btn-start").addEventListener("click", start);
    $("#btn-send").addEventListener("click", () => {
      const value = $("#typed").value.trim();
      if (value) send(value, null);
    });
    $("#typed").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#btn-send").click(); } });
    const talk = $("#btn-talk");
    talk.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!talk.disabled) startRecording(); });
    talk.addEventListener("pointerup", () => stopRecording());
    talk.addEventListener("pointerleave", () => stopRecording());
    talk.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !talk.disabled) { e.preventDefault(); startRecording(); } });
    talk.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") stopRecording(); });
    $$(".lang button").forEach((b) => b.addEventListener("click", () => {
      if (state.sessionId && !state.done) { toast(state.lang === "hi" ? "पहले यह जाँच पूरी करें।" : "Finish this check before changing language."); return; }
      try { sessionStorage.setItem("kavach-voice-lang", b.dataset.lang); } catch (e) {}
      location.reload();
    }));
    applyCopy();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
