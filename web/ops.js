/* =====================================================================
   Kavach · Trust Operations Center — ops.js
   Vanilla JS, no build step, no external dependencies. Contract: docs/API_V2.md.
   Data is live from /api/* only — loading, empty and error states are explicit,
   and nothing here invents a case, a KPI or an answer.
   ===================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ tiny DOM helpers */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const SVG_NS = "http://www.w3.org/2000/svg";
  const reduceMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function append(parent, kids) {
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false || kid === "") continue;
      parent.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
  }
  /** Element factory. Text always goes in as text nodes (never innerHTML). */
  function el(tag, attrs) {
    const n = document.createElement(tag);
    const a = attrs || {};
    for (const k in a) {
      const v = a[k];
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "style" && typeof v === "object") Object.assign(n.style, v);
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, "");
      else n.setAttribute(k, String(v));
    }
    append(n, Array.prototype.slice.call(arguments, 2));
    return n;
  }
  function clear(node) { if (node) node.replaceChildren(); return node; }
  function icon(name, cls) {
    const s = document.createElementNS(SVG_NS, "svg");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("focusable", "false");
    if (cls) s.setAttribute("class", cls);
    const u = document.createElementNS(SVG_NS, "use");
    u.setAttribute("href", "#i-" + name);
    s.append(u);
    return s;
  }
  function svgCircle(attrs) {
    const c = document.createElementNS(SVG_NS, "circle");
    for (const k in attrs) c.setAttribute(k, String(attrs[k]));
    return c;
  }

  /* ------------------------------------------------------------------ format helpers */
  const pad2 = (n) => String(n).padStart(2, "0");
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function num(x, d) {
    const v = typeof x === "number" ? x : (typeof x === "string" && x.trim() !== "" ? Number(x) : NaN);
    return isFinite(v) ? v : (d === undefined ? null : d);
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function trimNum(n, digits) { return String(parseFloat(Number(n).toFixed(digits == null ? 2 : digits))); }
  function parseTs(v) {
    if (v == null || v === "") return null;
    if (v instanceof Date) return isFinite(v.getTime()) ? v.getTime() : null;
    if (typeof v === "number") return isFinite(v) ? v : null;
    const t = Date.parse(String(v));
    return isFinite(t) ? t : null;
  }
  function toDate(v) { const t = parseTs(v); return t == null ? null : new Date(t); }
  function fmtClock(v) { const d = toDate(v); return d ? pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : "—"; }
  function fmtClockSec(d) {
    if (!(d instanceof Date) || !isFinite(d.getTime())) return "—";
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }
  function fmtDateTime(v) {
    const d = toDate(v);
    return d ? d.getDate() + " " + MONTHS[d.getMonth()] + ", " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : "—";
  }
  function relAge(v) {
    const t = parseTs(v);
    if (t == null) return "—";
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 45) return "just now";
    if (s < 90) return "1m ago";
    const m = Math.floor(s / 60);
    if (m < 60) return m + "m ago";
    const h = Math.floor(m / 60);
    if (h < 24) return h + "h ago";
    const days = Math.floor(h / 24);
    return days + "d ago";
  }
  function inr(a) {
    const n = num(a, null);
    if (n == null) return "—";
    try { return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 }); } catch (e) { return "₹" + String(n); }
  }
  function inrCompact(a) {
    const n = num(a, null);
    if (n == null) return "—";
    const abs = Math.abs(n);
    if (abs >= 1e7) return "₹" + trimNum(n / 1e7, 2) + " Cr";
    if (abs >= 1e5) return "₹" + trimNum(n / 1e5, 2) + " L";
    return "₹" + Math.round(n).toLocaleString("en-IN");
  }
  /** Percent from a 0..1 probability (values already > 1 are treated as percent). */
  function pct(p) {
    const n = num(p, null);
    if (n == null) return "—";
    const v = n <= 1 ? n * 100 : n;
    const r = Math.round(v);
    if (r >= 100 && v < 100) return ">99%";
    if (r <= 0 && v > 0) return "<1%";
    return clamp(r, 0, 100) + "%";
  }
  function fmtMs(ms) {
    const n = num(ms, null);
    if (n == null || n < 0) return "—";
    if (n < 10) return trimNum(n, 1) + " ms";
    if (n < 1000) return Math.round(n) + " ms";
    if (n < 60000) return trimNum(n / 1000, 2) + " s";
    return trimNum(n / 60000, 1) + " min";
  }
  function pretty(v) {
    const s = String(v == null ? "" : v).replace(/[_-]+/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").trim();
    if (!s) return "—";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function splitParagraphs(text) {
    const s = String(text == null ? "" : text).replace(/\r\n/g, "\n").trim();
    if (!s) return [];
    return s.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  }
  function fmtDuration(seconds) {
    const s = num(seconds, 0);
    if (s == null || s <= 0) return "";
    if (s < 60) return Math.round(s) + " sec";
    const m = Math.floor(s / 60);
    if (m < 60) return m + " min" + (s % 60 ? " " + Math.round(s % 60) + " sec" : "");
    return Math.floor(m / 60) + "h " + pad2(m % 60) + "m";
  }
  function fmtCountdown(ms) {
    let s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0 ? h + ":" + pad2(m) + ":" + pad2(sec) : pad2(m) + ":" + pad2(sec);
  }
  /** "pill" → "Hold SLA · 58:12 left"; "compact" → "58:12 left"; "short" → "58:12" */
  function holdText(atMs, format, now) {
    const diff = atMs - (now == null ? Date.now() : now);
    const expired = diff <= 0;
    const cd = fmtCountdown(diff);
    if (format === "pill") return expired ? "Hold SLA · window elapsed" : "Hold SLA · " + cd + " left";
    if (format === "compact") return expired ? "window elapsed" : cd + " left";
    return expired ? "elapsed" : cd;
  }

  /* ------------------------------------------------------------------ domain labels */
  const STATUS = {
    in_review: { label: "In review", cls: "review" },
    held: { label: "Held", cls: "held" },
    blocked: { label: "Blocked", cls: "blocked" },
    released: { label: "Released", cls: "released" },
    released_after_hold: { label: "Released after hold", cls: "released" },
    cancelled_hold: { label: "Hold cancelled", cls: "cancelled" },
    reported: { label: "Reported", cls: "reported" },
    failed: { label: "Failed", cls: "failed" }
  };
  const FILTER_GROUPS = {
    all: null,
    open: ["in_review", "held"],
    blocked: ["blocked"],
    released: ["released", "released_after_hold"],
    reported: ["reported"],
    cancelled: ["cancelled_hold"]
  };
  const BAND_LABEL = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };
  function bandOf(p) {
    const n = num(p, 0);
    return n < 0.3 ? "low" : n < 0.6 ? "medium" : n < 0.85 ? "high" : "critical";
  }
  const SHORT_TYPO = {
    digital_arrest: "Digital arrest",
    kyc_remote_access: "Fake KYC / remote access",
    task_reward: "Task / reward scam",
    investment: "Investment / job scam",
    impersonation: "Family / friend impersonation",
    biller_spoof: "Utility / biller impersonation",
    unknown: "No strong playbook match"
  };
  const SIGNAL_LABELS = {
    authority_claim: "Authority claim",
    on_call_instructed: "Instructed to stay on call",
    secrecy_request: "Secrecy requested",
    secrecy_requested: "Secrecy requested",
    urgency_pressure: "Urgency / pressure",
    remote_access_requested: "Remote access requested",
    screen_share: "Screen sharing",
    remote_access: "Remote access",
    urgency: "Urgency / pressure",
    payment_purpose: "Payment purpose",
    known_beneficiary: "Known beneficiary",
    new_account: "New / unknown account",
    fear_threat: "Threat or fear",
    isolation: "Isolation from family",
    safe_account: "‘Safe account’ claim",
    refund_kyc: "Refund / KYC pretext",
    job_task_reward: "Task / reward offer"
  };
  const GRAPH_SIGNAL_LABELS = {
    payer_diversity: "Many unrelated payers",
    new_account: "New account",
    prior_reports: "Prior fraud reports",
    verified_merchant: "Verified merchant",
    repeat_beneficiary: "Repeat beneficiary"
  };
  const ACTION_LABEL = {
    block_and_alert: "Block & alert",
    hold: "Hold for review",
    release: "Release",
    cancel_hold: "Hold cancelled",
    release_hold: "Hold released",
    report: "Reported",
    voice_check: "Voice check"
  };
  const EVENT_LABEL = {
    payment_assessed: "Payment assessed",
    check_started: "Adaptive check started",
    answer_scored: "Answer scored",
    decision: "Policy decision recorded",
    case_created: "Case opened",
    case_resolved: "Case resolved",
    trusted_contact_alerted: "Trusted contact alerted",
    case_brief_generated: "AI brief generated",
    guardrail_blocked: "Guardrail block",
    hold_placed: "Hold placed",
    report_filed: "Report filed",
    voice_check_completed: "Voice check completed"
  };
  const AGENT_ICONS = {
    risk: "graph", graph: "link", pattern: "flag", conversation: "chat",
    guardian: "shield-check", case: "doc", policy: "scale", planner: "eye", brief: "doc"
  };
  const DEFAULT_QUESTIONS = [
    "What is our biggest exposure right now?",
    "Which cases need an analyst decision right now?",
    "How is the risk model performing on this portfolio?"
  ];
  const RESOLVE_FALLBACK = {
    cancel_hold: "Hold cancelled. The money stays in the account.",
    release_hold: "Hold released. The payment will be released.",
    report: "Case reported for investigation."
  };
  const ACTION_VERB = {
    cancel_hold: "cancel the hold",
    release_hold: "release the hold",
    report: "report the case",
    alert: "send the alert",
    brief: "generate the brief"
  };
  const ACTION_NOTE = {
    held: "Held — cancel keeps the money in the account, release lets the payment through, and report escalates.",
    blocked: "Blocked — report escalates the case for investigation; hold actions don't apply to a blocked payment.",
    released: "Released — no open hold. You can still report this payment if new fraud evidence appears.",
    released_after_hold: "Released after hold — reporting is still available if new evidence appears.",
    reported: "Reported — the case is closed for lifecycle actions; alert and brief remain available.",
    cancelled_hold: "Hold cancelled — the money stayed in the account; the case is closed for lifecycle actions.",
    in_review: "Still in review — lifecycle actions unlock once the adaptive check concludes.",
    failed: "Provider failure — no lifecycle action is available for this case."
  };

  function typologyLabel(t) {
    if (!t) return "Unclassified";
    if (Array.isArray(state.playbooks)) {
      const p = state.playbooks.find((x) => x && x.id === t);
      if (p && p.name) return p.name;
    }
    return SHORT_TYPO[t] || pretty(t);
  }
  function typologyRowLabel(t) {
    if (!t) return "Unclassified";
    return SHORT_TYPO[t] || typologyLabel(t);
  }
  function statusLabel(st) { return (STATUS[st] && STATUS[st].label) || pretty(st || "unknown"); }
  function statusBadge(st, id, extraClass) {
    const info = (STATUS[st] && STATUS[st]) || { label: pretty(st || "unknown"), cls: "cancelled" };
    return el("span", { class: "status-badge status-" + info.cls + (extraClass ? " " + extraClass : ""), id: id || null, "data-status": st || "" },
      el("span", { class: "badge-dot", "aria-hidden": "true" }), info.label);
  }
  function decisionClass(action) {
    return (action === "block_and_alert" || action === "hold" || action === "release") ? action : "other";
  }
  function decisionIcon(action) {
    if (action === "release") return "shield-check";
    if (action === "hold") return "clock";
    if (action === "block_and_alert") return "shield-alert";
    return "scale";
  }
  function agentStatusInfo(status) {
    const s = String(status == null ? "" : status).toLowerCase();
    if (/complete|done|finished|pass|ok\b/.test(s)) return { label: "Complete", cls: "is-ok", icon: "check" };
    if (/block|fail|error|reject|deny|halt/.test(s)) return { label: pretty(s), cls: "is-danger", icon: "x" };
    if (/flag|warn|review|caution|partial/.test(s)) return { label: pretty(s), cls: "is-warn", icon: "alert" };
    if (/run|active|pending|thinking|queued/.test(s)) return { label: pretty(s), cls: "is-conv", icon: "clock" };
    return { label: s ? pretty(s) : "Recorded", cls: "is-neutral", icon: "check" };
  }
  function trustLevelInfo(level) {
    const l = String(level == null ? "" : level).toLowerCase();
    if (!l || l === "unknown" || l === "unrated") return { label: "Unknown", cls: "is-neutral" };
    if (/trusted|known|verified|safe|low|good/.test(l)) return { label: pretty(l), cls: "is-ok" };
    if (/risky|high|danger|mule|fraud|blocked/.test(l)) return { label: pretty(l), cls: "is-danger" };
    if (/medium|moderate|caution|watch|new|unverified/.test(l)) return { label: pretty(l), cls: "is-warn" };
    return { label: pretty(l), cls: "is-neutral" };
  }
  function alertStatusInfo(status) {
    const s = String(status == null ? "" : status).toLowerCase();
    if (/simulat/.test(s)) return { label: "Simulated", cls: "is-sim" };
    if (/sent|deliver|ok|success/.test(s)) return { label: pretty(s), cls: "is-ok" };
    if (/fail|error|bounce/.test(s)) return { label: pretty(s), cls: "is-danger" };
    return { label: s ? pretty(s) : "Recorded", cls: "is-neutral" };
  }
  function typologyForCase(c) {
    return (c && c.playbook && c.playbook.name) || typologyLabel(c && c.typology);
  }
  function seqLabel(seqs) {
    const nums = (Array.isArray(seqs) ? seqs : []).map((x) => Number(x)).filter((x) => isFinite(x)).sort((a, b) => a - b);
    if (!nums.length) return "—";
    const uniq = Array.from(new Set(nums));
    const contiguous = uniq.every((v, i) => i === 0 || v === uniq[i - 1] + 1);
    if (uniq.length >= 3 && contiguous) return "seq " + uniq[0] + "–" + uniq[uniq.length - 1] + " (" + uniq.length + " events)";
    return "seq " + uniq.slice(0, 8).join(", ") + (uniq.length > 8 ? " …" : "");
  }
  function snippet(s, n) {
    const str = String(s == null ? "" : s);
    return str.length > n ? str.slice(0, n - 1).trimEnd() + "…" : str;
  }

  /* ------------------------------------------------------------------ state */
  const state = {
    initialLoaded: false,
    health: null, healthOk: false,
    summary: null, summaryOk: false,
    cases: [], counts: {}, total: 0, casesOk: false,
    lastRefresh: null, connError: null,
    selectedId: null, caseData: null, detailSeq: 0, detailLoading: true, detailError: null, selectedRowSig: null,
    filter: "all", search: "",
    refreshing: false, autoSeedAttempted: false, demoLoaded: false, autoSeeding: false, seeding: false, resetting: false,
    busyAction: null, dialogOpen: false,
    playbooks: null, playbooksLoading: false, playbooksError: null, playbooksVersion: "",
    copilot: {
      loading: false, useCase: true, chips: DEFAULT_QUESTIONS.slice(), result: null, error: null,
      lastQuestion: "", lastCaseId: null
    }
  };

  /* ------------------------------------------------------------------ API layer */
  class ApiError extends Error {
    constructor(message, status) { super(message); this.name = "ApiError"; this.status = status || 0; }
  }
  async function api(path, opts) {
    const o = opts || {};
    const method = o.method || "GET";
    const timeout = o.timeout || 30000;
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, timeout);
    try {
      let res;
      try {
        res = await fetch(path, {
          method,
          headers: o.body !== undefined ? { "Content-Type": "application/json", "Accept": "application/json" } : { "Accept": "application/json" },
          body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
          signal: ctrl.signal,
          cache: "no-store",
          credentials: "same-origin"
        });
      } catch (e) {
        if (e && e.name === "AbortError") throw new ApiError("The Kavach API took too long to answer.", 0);
        throw new ApiError("Can't reach the Kavach API.", 0);
      }
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok) {
        let d = data && data.detail;
        if (Array.isArray(d)) d = d.map((x) => (x && (x.msg || (typeof x === "string" ? x : JSON.stringify(x)))) || "").filter(Boolean).join("; ");
        else if (d && typeof d === "object") d = d.message || JSON.stringify(d);
        let msg = d ? String(d) : (res.status === 404 ? "Not found." : res.status === 409 ? "That action isn't available right now." : "Request failed (HTTP " + res.status + ").");
        throw new ApiError(msg, res.status);
      }
      if (data == null) throw new ApiError("The API returned an empty response.", res.status || 0);
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ------------------------------------------------------------------ header / banner / KPI */
  function healthParts() {
    const h = state.health || {};
    const llm = h.llm && typeof h.llm === "object" ? h.llm : {};
    const prov = h.provider && typeof h.provider === "object" ? h.provider : {};
    const modeRaw = h.mode != null ? h.mode : (llm.mode != null ? llm.mode : (prov.mode != null ? prov.mode : ""));
    const mode = String(modeRaw || "");
    const lastModel = h.last_model != null ? h.last_model : (llm.last_model != null ? llm.last_model : (prov.last_model != null ? prov.last_model : ""));
    let chain = [];
    if (Array.isArray(llm.chain)) chain = llm.chain;
    else if (Array.isArray(prov.chain)) chain = prov.chain;
    else if (Array.isArray(h.providers && h.providers.chain)) chain = h.providers.chain;
    return { mode: mode, lastModel: lastModel ? String(lastModel) : "", chain: chain.map(String), status: h.status ? String(h.status) : "" };
  }
  function renderHealth() {
    const pill = $("#health-pill"), text = $("#health-text"), model = $("#health-model");
    if (!pill || !text || !model) return;
    const base = "health-pill";
    if (state.connError) {
      pill.className = base + " is-offline";
      text.textContent = "API offline";
      model.hidden = true; model.textContent = "";
      pill.title = "Can't reach the Kavach API. " + (state.connError.message || "Retrying automatically every 5 seconds.");
      return;
    }
    if (!state.healthOk) {
      pill.className = base + " is-warn";
      text.textContent = "Status unavailable";
      model.hidden = true; model.textContent = "";
      pill.title = "The health endpoint is unavailable; portfolio data may still be live.";
      return;
    }
    const hp = healthParts();
    const degraded = hp.status && hp.status !== "ok";
    const off = /offline|determin|template|mock|disabled/i.test(hp.mode);
    let label = degraded ? "Degraded" : "Live";
    text.textContent = label + " · " + (hp.mode ? (off ? "LLM " + hp.mode : hp.mode) : "connected");
    if (hp.lastModel) {
      model.hidden = false;
      model.textContent = hp.lastModel;
      model.title = "Last model: " + hp.lastModel + (hp.chain.length ? " · chain: " + hp.chain.join(" → ") : "");
    } else {
      model.hidden = false;
      model.textContent = "no model call yet";
      model.title = "No LLM call has been recorded yet.";
    }
    pill.className = base + (degraded ? " is-warn" : " is-live");
    pill.title = "Provider mode: " + (hp.mode || "—") + " · last model: " + (hp.lastModel || "none yet") + (hp.chain.length ? " · chain: " + hp.chain.join(" → ") : "");
  }
  function renderHeaderMeta() {
    const t = $("#last-refreshed"), meta = $("#refresh-meta");
    if (t) {
      if (state.lastRefresh instanceof Date && isFinite(state.lastRefresh.getTime())) {
        t.textContent = fmtClockSec(state.lastRefresh);
        t.setAttribute("datetime", state.lastRefresh.toISOString());
        t.title = "Last successful refresh: " + fmtDateTime(state.lastRefresh.toISOString());
      } else {
        t.textContent = "—";
        t.removeAttribute("datetime");
        t.title = "No successful refresh yet";
      }
    }
    if (meta) meta.classList.toggle("is-stale", !!state.connError || (!state.lastRefresh && state.initialLoaded));
    const badge = $("#demo-badge");
    if (badge) badge.hidden = !state.demoLoaded;
    const busyAny = !!state.busyAction || state.seeding || state.resetting;
    const seed = $("#seed-btn");
    if (seed) {
      seed.disabled = busyAny;
      seed.classList.toggle("is-busy", state.seeding);
      seed.setAttribute("aria-busy", state.seeding ? "true" : "false");
    }
    const reset = $("#reset-btn");
    if (reset) {
      reset.disabled = busyAny;
      reset.classList.toggle("is-busy", state.resetting);
      reset.setAttribute("aria-busy", state.resetting ? "true" : "false");
    }
    const retry = $("#retry-btn");
    if (retry) {
      retry.disabled = state.refreshing;
      retry.classList.toggle("is-busy", state.refreshing);
    }
  }
  function renderConnBanner() {
    const b = $("#connection-banner"), txt = $("#connection-text");
    if (!b || !txt) return;
    if (!state.connError) { b.hidden = true; return; }
    const e = state.connError;
    let msg;
    if (e.status === 0) {
      const suffix = state.lastRefresh ? " Showing the last data received at " + fmtClockSec(state.lastRefresh) + "." : " No portfolio data has loaded yet.";
      msg = "Can't reach the Kavach API. " + suffix + " Retrying automatically every 5 seconds.";
    } else {
      msg = "A live refresh failed (" + (e.message || "server error") + "). " + (state.lastRefresh ? "Showing the last data received at " + fmtClockSec(state.lastRefresh) + "." : "No portfolio data has loaded yet.");
    }
    if (txt.textContent !== msg) txt.textContent = msg;
    b.hidden = false;
  }
  function setKpi(id, value, title) {
    const n = $("#kpi-" + id);
    if (!n) return;
    n.textContent = value;
    n.title = title || "";
    const card = n.closest(".kpi");
    if (card) card.dataset.empty = value === "—" ? "true" : "false";
  }
  const KPI_IDS = ["payments_screened", "value_protected", "threats_detected", "active_holds", "avg_decision_ms", "guardrail_blocks"];
  function renderSummary() {
    const s = state.summary;
    const pm = $("#pulse-meta");
    if (!s || typeof s !== "object") {
      KPI_IDS.forEach((id) => setKpi(id, "—"));
      const ac = $("#kpi-active_holds"); if (ac) ac.classList.remove("is-warn");
      if (pm) pm.textContent = !state.initialLoaded ? "Loading portfolio…" : (state.connError ? "Summary unavailable — see connection notice." : "Summary unavailable.");
      return;
    }
    const k = (s.kpis && typeof s.kpis === "object") ? s.kpis : {};
    const screened = num(k.payments_screened, null);
    setKpi("payments_screened", screened == null ? "—" : screened.toLocaleString("en-IN"), "Payments assessed by the risk graph and policy in this demo session");
    const protectedV = num(k.value_protected, null);
    setKpi("value_protected", protectedV == null ? "—" : inrCompact(protectedV), protectedV == null ? "" : "Value protected: " + inr(protectedV) + " — blocked, cancelled-hold and reported cases (demo definition)");
    let threats = num(k.threats_detected, null);
    if (threats == null) {
      const parts = [num(k.blocked, null), num(k.held, null), num(k.cancelled_hold, null)].filter((x) => x != null);
      threats = parts.length ? parts.reduce((a, b) => a + b, 0) : null;
    }
    setKpi("threats_detected", threats == null ? "—" : threats.toLocaleString("en-IN"), "Payments flagged by the risk model and held or blocked before release (demo)");
    const holds = num(k.active_holds, null);
    setKpi("active_holds", holds == null ? "—" : holds.toLocaleString("en-IN"), "Cases currently on hold, waiting for an analyst decision");
    const holdN = $("#kpi-active_holds");
    if (holdN) holdN.classList.toggle("is-warn", holds != null && holds > 0);
    const ms = num(k.avg_decision_ms, null);
    setKpi("avg_decision_ms", ms == null ? "—" : fmtMs(ms), ms == null ? "" : "Average decision time: " + fmtMs(ms) + " (risk + policy, excluding optional LLM narrative calls)");
    const gb = num(k.guardrail_blocks, null);
    setKpi("guardrail_blocks", gb == null ? "—" : gb.toLocaleString("en-IN"), "Unsafe LLM lines withheld by the deterministic guardrail");
    const policy = (s.policy && typeof s.policy === "object") ? s.policy : {};
    const holdMin = num(policy.hold_minutes, null);
    const cap = $("#kpi-active-holds-cap");
    if (cap) cap.textContent = holdMin ? "Cases on hold, waiting for an analyst decision (" + holdMin + "-min hold window)." : "Cases on hold, waiting for an analyst decision.";
    if (pm) pm.textContent = s.generated_at ? "Summary generated " + fmtClock(s.generated_at) : "Live read";
  }

  /* ------------------------------------------------------------------ intelligence */
  function intelEmptyNode(message, iconName) {
    return el("p", { class: "intel-empty" }, icon(iconName || "shield-check"), el("span", {}, message));
  }
  function renderIntelligence() {
    const s = state.summary;
    const im = $("#intel-meta");
    if (im) im.textContent = s && s.generated_at ? "Generated " + fmtClock(s.generated_at) : (!state.initialLoaded ? "Loading…" : "");
    renderTypologies(s);
    renderFunnel(s);
    renderOutcomes(s);
    renderHolds(s);
  }
  function renderTypologies(s) {
    const box = $("#typology-bars"), meta = $("#typo-meta");
    if (!box) return;
    if (!s || typeof s !== "object") {
      clear(box).append(intelEmptyNode(state.initialLoaded ? "Typology distribution is unavailable until the portfolio summary loads." : "Loading typology distribution…", "graph"));
      if (meta) meta.textContent = "—";
      return;
    }
    const list = (Array.isArray(s.typologies) ? s.typologies : []).filter((t) => t && num(t.count, 0) > 0);
    clear(box);
    if (!list.length) {
      box.append(intelEmptyNode("No typologies have been flagged yet — seed the demo portfolio to see the mix.", "graph"));
      if (meta) meta.textContent = "0 flagged";
      return;
    }
    const max = Math.max.apply(null, list.map((t) => num(t.count, 0)).concat([1]));
    const total = list.reduce((a, t) => a + (num(t.count, 0) || 0), 0);
    list.forEach((t) => {
      const label = t.label || typologyLabel(t.typology);
      const count = num(t.count, 0);
      const val = num(t.value, null);
      const w = clamp((count / max) * 100, 5, 100);
      box.append(el("div", { class: "t-row" },
        el("div", { class: "t-top" },
          el("span", { class: "t-label", title: label }, label),
          el("span", { class: "t-nums" },
            el("span", { class: "t-count", title: count + " case(s)" }, String(count)),
            val != null ? el("span", { class: "t-val", title: "Amount at stake: " + inr(val) }, inrCompact(val)) : null)),
        el("div", { class: "t-bar", "aria-hidden": "true" }, el("span", { style: { width: w.toFixed(1) + "%" } }))));
    });
    box.append(el("p", { class: "intel-fine" }, "Case count per typology; value is the amount at stake in those cases."));
    if (meta) meta.textContent = total + (total === 1 ? " flagged" : " flagged");
  }
  function funnelClass(stage) {
    const s = String(stage || "").toLowerCase();
    if (s.indexOf("block") !== -1) return "is-blocked";
    if (s.indexOf("held") !== -1 || s.indexOf("hold") !== -1) return "is-held";
    if (s.indexOf("check") !== -1) return "is-checked";
    return "";
  }
  function renderFunnel(s) {
    const box = $("#funnel-bars");
    if (!box) return;
    if (!s || typeof s !== "object") {
      clear(box).append(intelEmptyNode(state.initialLoaded ? "Funnel unavailable until the portfolio summary loads." : "Loading funnel…", "scale"));
      return;
    }
    const list = (Array.isArray(s.funnel) ? s.funnel : []).filter((f) => f && f.stage != null);
    clear(box);
    if (!list.length) {
      box.append(intelEmptyNode("No screening activity yet — the funnel fills as payments are assessed.", "scale"));
      return;
    }
    const max = Math.max.apply(null, list.map((f) => num(f.count, 0)).concat([1]));
    list.forEach((f) => {
      const count = num(f.count, 0);
      const w = clamp((count / max) * 100, 4, 100);
      const cls = funnelClass(f.stage);
      box.append(el("div", { class: "f-row" },
        el("div", { class: "f-top" },
          el("span", { class: "f-label" }, String(f.stage)),
          el("span", { class: "f-count", title: count + " case(s)" }, String(count))),
        el("div", { class: "f-bar", "aria-hidden": "true" }, el("span", { class: cls, style: { width: w.toFixed(1) + "%" } }))));
    });
    box.append(el("p", { class: "intel-fine" }, "Held and blocked are outcomes inside checked payments — stages overlap, so counts are not additive."));
  }
  const OUTCOME_COLOR = {
    blocked: "var(--danger-strong)", reported: "#8a2a14", failed: "#8a2a14",
    held: "var(--warn-strong)", in_review: "var(--conv)",
    released: "var(--ok-strong)", released_after_hold: "var(--ok-strong)",
    cancelled_hold: "#8a7a5e"
  };
  function renderOutcomes(s) {
    const box = $("#outcome-bars"), meta = $("#outcomes-meta");
    if (!box) return;
    if (!s || typeof s !== "object") {
      clear(box).append(intelEmptyNode(state.initialLoaded ? "Outcomes unavailable until the portfolio summary loads." : "Loading outcomes…", "flag"));
      if (meta) meta.textContent = "—";
      return;
    }
    const list = (Array.isArray(s.outcomes) ? s.outcomes : []).filter((o) => o && o.status != null && (num(o.count, 0) > 0 || num(o.value, 0) > 0));
    clear(box);
    if (!list.length) {
      box.append(intelEmptyNode("No lifecycle outcomes yet — seed the demo portfolio to see where cases land.", "flag"));
      if (meta) meta.textContent = "0 cases";
      return;
    }
    const max = Math.max.apply(null, list.map((o) => num(o.count, 0)).concat([1]));
    const totalCases = list.reduce((a, o) => a + (num(o.count, 0) || 0), 0);
    list.forEach((o) => {
      const count = num(o.count, 0);
      const val = num(o.value, null);
      const color = OUTCOME_COLOR[o.status] || "var(--indigo)";
      const w = clamp((count / max) * 100, 4, 100);
      box.append(el("div", { class: "o-row" },
        el("div", { class: "o-top" },
          el("span", { class: "o-label" }, el("span", { class: "o-dot", style: { background: color }, "aria-hidden": "true" }), statusLabel(o.status)),
          el("span", { class: "o-nums" },
            el("span", { class: "o-count", title: count + " case(s)" }, String(count)),
            val != null ? el("span", { class: "o-val", title: "Amount across these cases: " + inr(val) }, inrCompact(val)) : null)),
        el("div", { class: "o-bar", "aria-hidden": "true" }, el("span", { style: { width: w.toFixed(1) + "%", background: color } }))));
    });
    if (meta) meta.textContent = totalCases + (totalCases === 1 ? " case" : " cases");
  }
  function holdDeadline(c) {
    if (!c || c.status !== "held") return null;
    let ms = parseTs(c.hold_expires_at);
    let estimated = false;
    if (ms == null) {
      const base = parseTs(c.created_at);
      const mins = num(c.decision && c.decision.hold_minutes, num(state.summary && state.summary.policy && state.summary.policy.hold_minutes, null));
      if (base != null && mins != null && mins > 0) { ms = base + mins * 60000; estimated = true; }
    }
    return ms == null ? null : { ms: ms, iso: new Date(ms).toISOString(), estimated: estimated };
  }
  function holdAtAttrs(hold, format, wrapSel) {
    return { "data-hold-at": hold.iso, "data-hold-format": format, "data-hold-wrap": wrapSel };
  }
  function renderHolds(s) {
    const body = $("#active-holds-body"), meta = $("#holds-meta");
    if (!body) return;
    const k = (s && s.kpis && typeof s.kpis === "object") ? s.kpis : {};
    const held = state.cases.filter((c) => c && c.status === "held");
    const inReview = state.cases.filter((c) => c && c.status === "in_review");
    const activeCount = num(k.active_holds, null);
    const count = activeCount != null ? activeCount : held.length;
    const heldValue = held.reduce((a, c) => a + (num(c.amount, 0) || 0), 0);
    const holdMin = num(s && s.policy && s.policy.hold_minutes, null);
    if (meta) {
      clear(meta);
      if (holdMin != null) meta.append(el("span", { class: "hold-pill" }, "Hold window ", el("strong", {}, holdMin + " min")));
      if (num(k.open_cases, null) != null) meta.append(el("span", { class: "hold-pill" }, "Open cases ", el("strong", {}, String(num(k.open_cases, 0)))));
      if (num(k.active_alerts, null) != null) meta.append(el("span", { class: "hold-pill" }, "Active alerts ", el("strong", {}, String(num(k.active_alerts, 0)))));
    }
    clear(body);
    if (!state.casesOk && !state.cases.length) {
      body.append(intelEmptyNode(state.initialLoaded ? "Active holds are unavailable until the case list loads." : "Loading active holds…", "clock"));
      return;
    }
    body.append(el("div", { class: "holds-summary" },
      el("span", { class: "holds-big" + (count > 0 ? " has-holds" : "") }, String(count)),
      el("span", { class: "holds-text" },
        el("strong", {}, count === 1 ? "hold open" : "holds open"),
        held.length ? " · " + inrCompact(heldValue) + " held" : "",
        count > 0 && !held.length ? " in the summary; none in the loaded list window" : "")));
    if (held.length) {
      const rows = el("div", { class: "hold-rows" });
      held.forEach((c) => {
        const hd = holdDeadline(c);
        const payee = c.payee_name || c.payee_vpa || "Unknown payee";
        const subParts = [c.user_name, typologyRowLabel(c.typology)].filter(Boolean);
        const cd = hd
          ? el("span", { class: "hold-cd" }, icon("clock"), el("span", Object.assign({ id: "hold-cd-" + c.case_id, title: "Hold window expires " + fmtDateTime(hd.iso) }, holdAtAttrs(hd, "compact", ".hold-cd")), holdText(hd.ms, "compact")))
          : el("span", { class: "hold-cd" }, icon("clock"), el("span", {}, "Hold open"));
        rows.append(el("div", { class: "hold-row" },
          el("div", { class: "hold-who" },
            el("span", { class: "hold-payee", title: payee }, payee),
            el("span", { class: "hold-sub", title: subParts.join(" · ") }, subParts.join(" · ") || "Held case")),
          cd,
          el("span", { class: "hold-amt" }, inr(c.amount)),
          el("button", { type: "button", class: "btn btn-outline btn-sm", "data-open-case": c.case_id, "data-testid": "hold-open-case", "aria-label": "Open case for " + payee, onclick: () => openCaseFromIntel(c.case_id) }, "Open case")));
      });
      body.append(rows);
    } else if (count === 0) {
      body.append(el("div", { class: "empty-inline" }, icon("shield-check"), el("span", {}, inReview.length ? "No holds on the clock — " + inReview.length + " case" + (inReview.length === 1 ? " is" : "s are") + " still in review." : "No active holds — nothing is waiting on an analyst.")));
    }
    if (count > 0 && held.length < count) {
      body.append(el("p", { class: "holds-note" }, "Showing the " + held.length + " held case" + (held.length === 1 ? "" : "s") + " loaded in the current list window; the summary reports " + count + " active hold" + (count === 1 ? "" : "s") + "."));
    }
    if (held.length) body.append(el("p", { class: "holds-note" }, "Releasing a hold asks for confirmation; cancelling a hold keeps the money in the account. Both are audit-logged."));
  }

  /* ------------------------------------------------------------------ pipeline */
  function rowSig(row) {
    if (!row) return "";
    return [row.case_id || "", row.status || "", row.updated_at || "", row.alerts_count == null ? "" : row.alerts_count, row.resolution ? JSON.stringify(row.resolution) : "", row.headline || "", row.amount == null ? "" : row.amount, row.risk_score == null ? "" : row.risk_score, row.action || ""].join("|");
  }
  function rowSigFromCase(c) {
    if (!c) return "";
    return [c.case_id || "", c.status || "", c.updated_at || "", Array.isArray(c.alerts) ? c.alerts.length : "", c.resolution ? JSON.stringify(c.resolution) : "", c.headline || "", c.amount == null ? "" : c.amount, c.risk_score == null ? "" : c.risk_score, c.action || ""].join("|");
  }
  function filteredCases() {
    const group = FILTER_GROUPS[state.filter];
    const raw = state.search.trim().toLowerCase();
    const terms = raw ? raw.split(/\s+/).filter(Boolean) : [];
    return state.cases.filter((c) => {
      if (!c) return false;
      if (group && group.indexOf(c.status) === -1) return false;
      if (!terms.length) return true;
      const hay = [c.payee_name, c.payee_vpa, c.user_name, c.case_id, c.payment_id, c.typology, typologyRowLabel(c.typology), c.headline, c.action, c.band, c.status, c.status ? statusLabel(c.status) : "", String(c.amount == null ? "" : c.amount), inr(c.amount)].join(" ").toLowerCase();
      return terms.every((t) => hay.indexOf(t) !== -1);
    });
  }
  function updateFilterCounts() {
    const counts = { all: state.cases.length, open: 0, blocked: 0, released: 0, reported: 0, cancelled: 0 };
    state.cases.forEach((c) => {
      if (!c) return;
      ["open", "blocked", "released", "reported", "cancelled"].forEach((key) => {
        if (FILTER_GROUPS[key].indexOf(c.status) !== -1) counts[key]++;
      });
    });
    const chips = $$("#case-filters .filter-chip");
    chips.forEach((chip) => {
      const f = chip.dataset.filter;
      const span = chip.querySelector(".chip-count");
      if (span) span.textContent = counts[f] == null ? "–" : String(counts[f]);
      if (f === "cancelled") chip.hidden = counts.cancelled === 0;
    });
    if (state.filter === "cancelled" && counts.cancelled === 0) state.filter = "all";
    if (!Object.prototype.hasOwnProperty.call(counts, state.filter)) state.filter = "all";
    chips.forEach((chip) => {
      const on = chip.dataset.filter === state.filter;
      chip.classList.toggle("is-active", on);
      chip.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function renderCaseCount(shown) {
    const n = $("#case-count");
    if (!n) return;
    const total = state.cases.length;
    let text;
    if (!state.initialLoaded || (state.autoSeeding && !total)) text = "…";
    else if (!total) text = state.casesOk === false ? "—" : "0";
    else text = shown === total ? total + (total === 1 ? " case" : " cases") : shown + " of " + total;
    if (n.textContent !== text) n.textContent = text;
    n.setAttribute("aria-label", text === "…" ? "Loading cases" : (total ? (shown === total ? total + " cases" : shown + " of " + total + " cases shown") : "No cases"));
  }
  function skeletonRows(note) {
    const out = [];
    if (note) out.push(el("div", { class: "list-loading" }, el("span", { class: "spinner", "aria-hidden": "true" }), el("span", {}, note)));
    for (let i = 0; i < 3; i++) {
      out.push(el("div", { class: "skel-case", "aria-hidden": "true" },
        el("span", { class: "skel skel-rail" }),
        el("div", { class: "skel-case-body" },
          el("span", { class: "skel skel-line " + ["w60", "w70", "w55"][i] }),
          el("span", { class: "skel skel-line " + ["w40", "w50", "w35"][i] }),
          el("span", { class: "skel skel-line " + ["w80", "w65", "w75"][i] }))));
    }
    return out;
  }
  function caseRow(c) {
    const st = c.status || "unknown";
    const score = num(c.risk_score, null);
    const band = c.band || (score != null ? bandOf(score) : "medium");
    const typo = typologyRowLabel(c.typology);
    const payee = c.payee_name || c.payee_vpa || "Unknown payee";
    const selected = c.case_id === state.selectedId;
    const age = relAge(c.created_at);
    const label = payee + " — " + inr(c.amount) + ", risk " + (score != null ? pct(score) : "unknown") + ", " + statusLabel(st) + ", " + typo + ", " + age + ". " + (selected ? "Currently open. " : "") + "Open case file.";
    return el("button", {
      type: "button", class: "case-row" + (selected ? " is-selected" : ""),
      "data-case-id": c.case_id || "", "data-status": st, "data-band": band, "data-testid": "case-row",
      "aria-label": label, "aria-current": selected ? "true" : null,
      title: c.headline || payee
    },
      el("span", { class: "row-rail", "aria-hidden": "true" }),
      el("span", { class: "row-main" },
        el("span", { class: "row-top" },
          el("span", { class: "row-payee" }, payee),
          el("span", { class: "row-amount" }, inr(c.amount))),
        el("span", { class: "row-mid" },
          el("span", { class: "row-typo", title: typo }, typo),
          el("span", { class: "row-risk", title: "Risk score" }, el("span", { class: "risk-dot", "aria-hidden": "true" }), score != null ? pct(score) + " risk" : "risk —")),
        el("span", { class: "row-bot" },
          el("span", { class: "row-user", title: c.user_name || "" }, c.user_name || "Unknown payer"),
          el("span", { class: "row-dot-sep", "aria-hidden": "true" }),
          el("span", { class: "row-age", "data-created-at": c.created_at || "", title: c.created_at ? "Created " + fmtDateTime(c.created_at) : "" }, age),
          statusBadge(st))));
  }
  function listErrorNode(title, detail) {
    return el("div", { class: "list-error", role: "alert" },
      el("span", { class: "list-error-mark", "aria-hidden": "true" }, icon("alert")),
      el("h3", {}, title),
      el("p", {}, detail || "The Kavach API didn't answer. Check the connection and retry."),
      el("button", { type: "button", class: "btn btn-outline btn-sm", id: "pipeline-retry", "data-testid": "pipeline-retry", onclick: retryPortfolio }, icon("refresh"), "Retry"));
  }
  function listEmptyNode() {
    return el("div", { class: "list-empty", id: "pipeline-empty" },
      el("span", { class: "list-empty-mark", "aria-hidden": "true" }, icon("shield-check")),
      el("h3", {}, "The desk is clear."),
      el("p", {}, "No payments have been screened in this session. Seed the six-case demo portfolio to walk the full trust flow."),
      el("button", { type: "button", class: "btn btn-gold btn-sm", id: "seed-btn-empty", "data-testid": "seed-btn-empty", onclick: () => seedPortfolio({ auto: false }) }, icon("spark"), "Seed demo portfolio"));
  }
  function listNoMatchNode() {
    return el("div", { class: "list-empty", id: "pipeline-nomatch" },
      el("span", { class: "list-empty-mark", "aria-hidden": "true" }, icon("search")),
      el("h3", {}, "No cases match."),
      el("p", {}, "Try a different payee, VPA or typology — or clear the search and filters."),
      el("button", { type: "button", class: "btn btn-outline btn-sm", id: "clear-filters-btn", "data-testid": "clear-filters-btn", onclick: clearFilters }, icon("x"), "Clear search & filters"));
  }
  function renderCaseList() {
    const listEl = $("#case-list");
    if (!listEl) return;
    const active = document.activeElement;
    const focusCase = active && listEl.contains(active) && active.classList && active.classList.contains("case-row") ? active.getAttribute("data-case-id") : null;
    updateFilterCounts();
    const filtered = filteredCases();
    renderCaseCount(filtered.length);
    const loading = !state.initialLoaded || (state.autoSeeding && !state.cases.length);
    listEl.setAttribute("aria-busy", loading ? "true" : "false");
    clear(listEl);
    if (loading) {
      append(listEl, skeletonRows(state.autoSeeding ? "Loading the demo portfolio…" : null));
    } else if (!state.cases.length) {
      if (state.casesOk === false) listEl.append(listErrorNode("Couldn't load the case pipeline.", state.connError && state.connError.message ? state.connError.message : null));
      else listEl.append(listEmptyNode());
    } else if (!filtered.length) {
      listEl.append(listNoMatchNode());
    } else {
      filtered.forEach((c) => listEl.append(caseRow(c)));
    }
    if (focusCase) {
      const again = Array.from(listEl.querySelectorAll(".case-row")).find((b) => b.getAttribute("data-case-id") === focusCase);
      if (again) { try { again.focus({ preventScroll: true }); } catch (e) {} }
    }
    tickAges();
  }
  function clearFilters() {
    state.filter = "all";
    state.search = "";
    const inp = $("#case-search");
    if (inp) inp.value = "";
    renderCaseList();
    if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ------------------------------------------------------------------ detail: empty / error / skeleton */
  function detailSkeleton(note) {
    const wrap = el("div", { class: "detail-skeleton", "aria-hidden": note ? null : "true" });
    if (note) {
      wrap.append(el("div", { class: "list-loading", style: { padding: "0 2px 2px" } }, el("span", { class: "spinner", "aria-hidden": "true" }), el("span", {}, note)));
    }
    wrap.append(el("div", { class: "skel skel-hero" }),
      el("div", { class: "skel-row" }, el("div", { class: "skel skel-card" }), el("div", { class: "skel skel-card" })),
      el("div", { class: "skel skel-card skel-tall" }));
    return wrap;
  }
  function emptyDeskNode() {
    return el("div", { class: "empty-desk panel", id: "empty-desk" },
      el("span", { class: "empty-mark", "aria-hidden": "true" }, icon("shield-check")),
      el("p", { class: "eyebrow" }, "The desk is clear"),
      el("h3", {}, "No case files open."),
      el("p", {}, "Seed the six-case demo portfolio to see the full trust flow — risk graph, adaptive check, Trust Council trace, policy decision and the audit trail. Every case is scored by the real pipeline."),
      el("div", { class: "empty-actions" },
        el("button", { type: "button", class: "btn btn-gold", id: "empty-seed-btn", "data-testid": "empty-seed-btn", onclick: () => seedPortfolio({ auto: false }) }, icon("spark"), "Seed demo portfolio"),
        el("a", { class: "btn btn-outline", href: "/" }, "Run a payment in the customer demo", icon("arrow-up-right"))),
      el("p", { class: "empty-fine" }, "Synthetic payments only · alerts are simulated · no real money moves"));
  }
  function detailErrorNode(err) {
    const msg = err && err.message ? err.message : "The API didn't answer.";
    return el("div", { class: "empty-desk panel is-error", id: "detail-error" },
      el("span", { class: "empty-mark", "aria-hidden": "true" }, icon("alert")),
      el("p", { class: "eyebrow" }, state.connError ? "Connection trouble" : "Case file unavailable"),
      el("h3", {}, state.selectedId ? "We couldn't open this case file." : "We can't open the case desk."),
      el("p", {}, state.selectedId ? "The case may be temporarily unavailable. " + msg + " Your selection is kept — retry to load it again." : "Couldn't reach the Kavach API to load the portfolio. Check that the server is running on this origin, then retry."),
      el("div", { class: "empty-actions" },
        el("button", { type: "button", class: "btn btn-ink", id: "detail-retry-btn", "data-testid": "detail-retry-btn", onclick: retryDetail }, icon("refresh"), "Retry")),
      el("p", { class: "empty-fine" }, "No placeholder data is shown — the desk only displays live case records."));
  }
  function retryDetail() {
    if (state.selectedId) { state.detailLoading = true; state.detailError = null; state.caseData = null; renderDetail(); loadCase(state.selectedId, { silent: false, userInitiated: true }); }
    else refreshPortfolio({});
  }
  function tickHoldCountdowns() {
    const now = Date.now();
    $$("[data-hold-at]").forEach((node) => {
      const at = parseTs(node.getAttribute("data-hold-at"));
      if (at == null) return;
      const format = node.getAttribute("data-hold-format") || "short";
      const txt = holdText(at, format, now);
      if (node.textContent !== txt) node.textContent = txt;
      const sel = node.getAttribute("data-hold-wrap");
      let wrap = null;
      if (sel) { try { wrap = node.closest(sel); } catch (e) { wrap = null; } }
      if (wrap) {
        const diff = at - now;
        const expired = diff <= 0;
        wrap.classList.toggle("is-expired", expired);
        wrap.classList.toggle("is-soon", !expired && diff <= 300000);
        wrap.title = expired ? "Hold window elapsed " + fmtDateTime(at) : "Hold window expires " + fmtDateTime(at) + " (" + fmtCountdown(diff) + " left)";
      }
    });
  }
  function tickAges() {
    $$("[data-created-at]").forEach((node) => {
      const iso = node.getAttribute("data-created-at");
      if (!iso) return;
      const txt = relAge(iso);
      if (node.textContent !== txt) node.textContent = txt;
      if (!node.title) node.title = "Created " + fmtDateTime(iso);
    });
  }

  /* ------------------------------------------------------------------ detail: hero */
  function riskDial(score, band) {
    const r = 31;
    const c = 2 * Math.PI * r;
    const s = clamp(num(score, 0), 0, 1);
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 72 72");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.append(
      svgCircle({ cx: 36, cy: 36, r: r, class: "dial-track" }),
      svgCircle({ cx: 36, cy: 36, r: r, class: "dial-fill", "stroke-dasharray": c.toFixed(2) + " " + c.toFixed(2), "stroke-dashoffset": (c * (1 - s)).toFixed(2) }));
    return el("div", { class: "risk-dial", role: "img", "aria-label": "Risk score " + pct(score) + ", " + (BAND_LABEL[band] || band) + " band" },
      svg,
      el("div", { class: "risk-dial-text", "aria-hidden": "true" },
        el("span", { class: "risk-dial-value" }, pct(score)),
        el("span", { class: "risk-dial-label" }, "risk")));
  }
  function buildHero(c) {
    const risk = (c.risk && typeof c.risk === "object") ? c.risk : {};
    const score = num(risk.score, num(c.risk_score, 0));
    const band = risk.band || c.band || bandOf(score);
    const bandKey = ["low", "medium", "high", "critical"].indexOf(String(band).toLowerCase()) !== -1 ? String(band).toLowerCase() : bandOf(score);
    const payee = c.payee_name || c.payee_vpa || "Unknown payee";
    const user = (c.user && c.user.name) || c.user_name || "Unknown payer";
    const typo = typologyForCase(c);
    const st = c.status || "unknown";
    const hd = holdDeadline(c);
    const created = c.created_at;
    const hero = el("article", { class: "case-hero", id: "case-hero", "data-band": bandKey, "data-status": st, "data-testid": "case-hero", "aria-label": "Case file for " + payee });
    const badges = el("div", { class: "hero-badges" }, statusBadge(st, "case-status-badge", "hero-status"));
    if (st === "held") {
      if (hd) {
        badges.append(el("span", { class: "sla-pill", id: "hold-sla" }, icon("clock"),
          el("span", Object.assign({ id: "hold-sla-text", title: "Hold window expires " + fmtDateTime(hd.iso) + (hd.estimated ? " (estimated from the hold window)" : "") }, holdAtAttrs(hd, "pill", ".sla-pill")), holdText(hd.ms, "pill"))));
      } else {
        badges.append(el("span", { class: "sla-pill", id: "hold-sla", title: "This hold has no expiry timestamp; it stays open until an analyst decides." }, icon("clock"), el("span", { id: "hold-sla-text" }, "Hold open · awaiting analyst")));
      }
    }
    const tags = el("div", { class: "hero-tags" },
      el("span", { class: "hero-tag" }, icon("user"), "Payer · " + user),
      typo ? el("span", { class: "hero-tag" }, icon("flag"), typo) : null,
      created ? el("span", { class: "hero-tag", title: fmtDateTime(created) }, icon("clock"), "Opened " + fmtClock(created)) : null);

    const pb = (c.playbook && typeof c.playbook === "object") ? c.playbook : null;
    const pbName = pb && (pb.name || (pb.id ? typologyLabel(pb.id) : "")) || "";
    const pbScore = pb ? num(pb.match_score, null) : null;
    const footLeft = el("div", { class: "playbook-match" },
      el("span", { class: "playbook-match-label" }, icon("flag"), "Matched playbook"),
      pbName ? el("strong", {}, pbName) : el("span", {}, "No single playbook matched"),
      pbScore != null ? el("span", { class: "match-score", title: "Playbook match score" }, pct(pbScore) + " match") : null);
    const metaParts = [];
    if (c.payment_id) metaParts.push(el("span", { title: "Payment ID" }, "payment " + c.payment_id));
    if (c.check_id) metaParts.push(el("span", { title: "Check ID" }, "check " + c.check_id));
    if (c.updated_at) metaParts.push(el("span", { title: "Last updated " + fmtDateTime(c.updated_at) }, "updated " + fmtClock(c.updated_at)));
    const foot = el("div", { class: "hero-foot" }, footLeft, metaParts.length ? el("div", { class: "hero-meta" }, metaParts) : null);

    const main = el("div", { class: "hero-main" },
      el("div", { class: "hero-identity" },
        el("p", { class: "hero-label" }, "Payee"),
        el("h2", { class: "hero-payee", id: "case-payee" }, payee),
        c.payee_vpa ? el("p", { class: "hero-vpa" }, c.payee_vpa) : null,
        tags),
      el("div", { class: "hero-side" },
        el("div", { class: "hero-amount-block" },
          el("span", { class: "hero-amount-label" }, "Amount at stake"),
          el("span", { class: "hero-amount", id: "case-amount" }, inr(c.amount)),
          el("span", { class: "hero-amount-note" }, "INR · payment value")),
        el("div", { class: "hero-risk" },
          riskDial(score, bandKey),
          el("div", { class: "risk-copy" },
            el("span", { class: "risk-band", "data-band": bandKey }, (BAND_LABEL[bandKey] || pretty(bandKey)) + " risk"),
            el("span", { class: "risk-model", title: "Risk model" }, risk.model || (c.risk_model && c.risk_model.name) || "kavach-risk-lr-v1")))));

    hero.append(
      el("div", { class: "hero-top" },
        el("div", { class: "hero-file" },
          el("span", { class: "hero-crumb" }, "Case file"),
          el("span", { class: "hero-id", title: "Case ID" }, c.case_id || "—")),
        badges),
      main, foot);
    return hero;
  }

  /* ------------------------------------------------------------------ detail: why / trust / signals / playbook */
  function buildReasonsPanel(c) {
    const risk = (c.risk && typeof c.risk === "object") ? c.risk : {};
    const reasons = (Array.isArray(risk.reasons) ? risk.reasons : []).filter((r) => r && (r.label || r.feature));
    const score = num(risk.score, num(c.risk_score, null));
    const band = risk.band || c.band || (score != null ? bandOf(score) : "");
    const model = risk.model || (c.risk_model && c.risk_model.name) || "";
    const metaBits = [];
    if (model) metaBits.push(el("span", { class: "meta-mono", title: "Risk model" }, model));
    if (score != null) metaBits.push(el("span", { class: "meta-mono", title: "Risk score and band" }, pct(score) + " · " + (BAND_LABEL[band] || pretty(band))));
    const body = el("div", { class: "panel-body" });
    if (!reasons.length) {
      body.append(el("div", { class: "empty-inline" }, icon("shield"), el("span", {}, "No risk factors were recorded for this case file.")));
      return el("section", { class: "panel", "aria-labelledby": "why-title" },
        el("header", { class: "panel-head" },
          el("div", {}, el("p", { class: "eyebrow" }, "Explainable risk"), el("h3", { class: "panel-title", id: "why-title" }, "Why this was flagged")),
          metaBits.length ? el("div", { class: "panel-head-meta" }, metaBits) : null),
        body);
    }
    const maxAbs = Math.max.apply(null, reasons.map((r) => Math.abs(num(r.contribution, 0))).concat([0.0001]));
    const list = el("ul", { class: "reasons-list", "aria-label": "Risk factors, log-odds contribution" });
    reasons.forEach((r) => {
      const contrib = num(r.contribution, 0);
      const up = contrib >= 0;
      const label = r.label || pretty(r.feature);
      const feat = r.feature && String(r.feature) !== String(label).toLowerCase().replace(/\s+/g, "_") ? String(r.feature) : "";
      const w = clamp((Math.abs(contrib) / maxAbs) * 100, 4, 100);
      const val = (up ? "+" : "−") + Math.abs(contrib).toFixed(2);
      list.append(el("li", { class: "reason" },
        el("div", { class: "reason-head" },
          el("span", { class: "reason-label" }, label, feat ? el("code", { class: "reason-code", title: "Model feature" }, feat) : null),
          el("span", { class: "reason-val " + (up ? "is-up" : "is-down"), title: (up ? "Raises" : "Lowers") + " risk by " + Math.abs(contrib).toFixed(2) + " log-odds" }, val)),
        el("div", { class: "reason-bar", "aria-hidden": "true" }, el("span", { class: up ? "is-up" : "is-down", style: { width: w.toFixed(1) + "%" } }))));
    });
    body.append(list, el("p", { class: "reason-legend" },
      el("span", {}, el("span", { class: "swatch swatch-up", "aria-hidden": "true" }), "raises risk (log-odds)"),
      el("span", {}, el("span", { class: "swatch swatch-down", "aria-hidden": "true" }), "lowers risk"),
      el("span", {}, "Bars are scaled to the largest factor.")));
    return el("section", { class: "panel", id: "reasons-panel", "aria-labelledby": "why-title" },
      el("header", { class: "panel-head" },
        el("div", {}, el("p", { class: "eyebrow" }, "Explainable risk"), el("h3", { class: "panel-title", id: "why-title" }, "Why this was flagged")),
        metaBits.length ? el("div", { class: "panel-head-meta" }, metaBits) : null),
      body);
  }
  function factNode(label, value, stateName, iconName, titleText) {
    return el("div", { class: "trust-fact" },
      el("dt", {}, label),
      el("dd", { class: stateName, title: titleText || "" }, icon(iconName), value));
  }
  function buildTrustPanel(c) {
    const trust = (c.trust && typeof c.trust === "object") ? c.trust : {};
    const ben = (trust.beneficiary && typeof trust.beneficiary === "object") ? trust.beneficiary : null;
    const graph = (trust.graph && typeof trust.graph === "object") ? trust.graph : null;
    const body = el("div", { class: "panel-body" });
    const headMeta = el("div", { class: "panel-head-meta" });
    if (ben && ben.trust_level != null) {
      const ti = trustLevelInfo(ben.trust_level);
      headMeta.append(el("span", { class: "trust-level " + ti.cls, title: "Beneficiary trust level" }, ti.label));
    }
    headMeta.append(el("span", { class: "meta-mono" }, "Graph + history"));
    if (!ben && !graph) {
      body.append(el("div", { class: "empty-inline" }, icon("link"), el("span", {}, "No beneficiary trust or graph data was recorded for this case.")));
    } else {
      if (ben) {
        if (ben.summary) body.append(el("p", { class: "trust-summary" }, ben.summary));
        const facts = el("dl", { class: "trust-facts" });
        const known = ben.known;
        facts.append(factNode("Payee on file", known === true ? "On file" : known === false ? "Not on file" : "Not reported", known === true ? "is-neutral" : known === false ? "is-no" : "is-neutral", known === true ? "doc" : known === false ? "x" : "alert", "Whether this VPA exists in the payee directory — it does not mean the customer knows them"));
        const paid = ben.paid_before;
        facts.append(factNode("Paid before", paid === true ? "Yes, paid before" : paid === false ? "No, first payment" : "Not reported", paid === true ? "is-yes" : paid === false ? "is-no" : "is-neutral", paid === true ? "check" : paid === false ? "x" : "alert"));
        body.append(facts);
        const bReasons = (Array.isArray(ben.reasons) ? ben.reasons : []).filter(Boolean).map(String);
        if (bReasons.length) {
          body.append(el("div", { class: "signal-block", style: { marginBottom: "11px" } },
            el("div", { class: "trust-signals-label" }, "Beneficiary signals"),
            el("div", { class: "chips-wrap" }, bReasons.map((r) => el("span", { class: "chip-static is-signal" }, el("span", { class: "chip-dot", "aria-hidden": "true" }), r)))));
        }
      }
      if (graph) {
        const ms = num(graph.mule_score, null);
        if (ms != null) {
          const cls = ms < 0.35 ? "is-low" : ms < 0.65 ? "is-mid" : "";
          const w = clamp(ms * 100, 4, 100);
          body.append(el("div", { class: "mule-row" },
            el("div", { class: "mule-head" },
              el("span", { class: "mule-label" }, "Mule-network score"),
              el("span", { class: "mule-val " + cls, title: "Graph estimate of mule-account likelihood" }, pct(ms))),
            el("div", { class: "mule-track", "aria-hidden": "true" }, el("span", { class: cls, style: { width: w.toFixed(1) + "%" } })),
            el("span", { class: "mule-sub" }, "Graph estimate of mule-account likelihood · 0 clean, 100 high risk")));
        }
        const gs = (Array.isArray(graph.signals) ? graph.signals : []).filter(Boolean).map(String);
        if (gs.length) {
          body.append(el("div", { class: "signal-block" },
            el("div", { class: "trust-signals-label" }, "Graph signals"),
            el("div", { class: "chips-wrap" }, gs.map((g) => el("span", { class: "chip-static is-signal" }, el("span", { class: "chip-dot", "aria-hidden": "true" }), GRAPH_SIGNAL_LABELS[g] || pretty(g))))));
        }
      }
    }
    return el("section", { class: "panel", id: "trust-panel", "aria-labelledby": "trust-title" },
      el("header", { class: "panel-head" },
        el("div", {}, el("p", { class: "eyebrow" }, "Beneficiary intelligence"), el("h3", { class: "panel-title", id: "trust-title" }, "Beneficiary trust")),
        headMeta),
      body);
  }
  function signalText(key, value) {
    const label = SIGNAL_LABELS[key] || pretty(key);
    if (value === true) return { label: label, value: "" };
    if (typeof value === "string" || typeof value === "number") return { label: label, value: String(value) };
    if (Array.isArray(value)) return { label: label, value: value.map(String).join(", ") };
    return { label: label, value: "" };
  }
  function buildSignalsPanel(c) {
    const signals = (c.signals && typeof c.signals === "object") ? c.signals : {};
    const ctx = (c.context && typeof c.context === "object") ? c.context : {};
    const active = Object.keys(signals).filter((k) => {
      const v = signals[k];
      return v === true || (typeof v === "string" && v.trim() !== "") || (typeof v === "number" && isFinite(v)) || (Array.isArray(v) && v.length);
    });
    const contextChips = [];
    if (ctx.on_call === true) {
      const dur = fmtDuration(num(ctx.call_duration_s, 0));
      contextChips.push("On a call" + (dur ? " · " + dur : ""));
    }
    if (ctx.screen_share === true) contextChips.push("Screen sharing on");
    if (c.note) contextChips.push("Note: " + String(c.note));
    const body = el("div", { class: "panel-body" });
    if (!active.length && !contextChips.length) {
      body.append(el("div", { class: "empty-inline" }, icon("chat"), el("span", {}, "No conversation signals or call context were recorded for this case.")));
    } else {
      if (active.length) {
        body.append(el("div", { class: "signal-block" },
          el("div", { class: "section-label" }, icon("chat"), active.length + " active signal" + (active.length === 1 ? "" : "s")),
          el("div", { class: "chips-wrap" }, active.map((k) => {
            const t = signalText(k, signals[k]);
            return el("span", { class: "chip-static is-signal" }, el("span", { class: "chip-dot", "aria-hidden": "true" }), t.value ? el("span", {}, t.label + ": ", el("strong", {}, t.value)) : t.label);
          }))));
      }
      if (contextChips.length) {
        body.append(el("div", { class: "signal-block" },
          el("div", { class: "section-label" }, icon("eye"), "Call context"),
          el("div", { class: "chips-wrap" }, contextChips.map((t) => el("span", { class: "chip-static is-context" }, el("span", { class: "chip-dot", "aria-hidden": "true" }), t)))));
      }
    }
    return el("section", { class: "panel", id: "signals-panel", "aria-labelledby": "signals-title" },
      el("header", { class: "panel-head" },
        el("div", {}, el("p", { class: "eyebrow" }, "Conversation & context"), el("h3", { class: "panel-title", id: "signals-title" }, "Signals on the record")),
        el("div", { class: "panel-head-meta" }, el("span", { class: "meta-mono" }, active.length ? active.length + " active" : "no active signals"))),
      body);
  }
  function buildPlaybookPanel(c) {
    const pb = (c.playbook && typeof c.playbook === "object") ? c.playbook : null;
    if (!pb) return null;
    const advice = pb.advice ? String(pb.advice) : "";
    const flags = (Array.isArray(pb.red_flags) ? pb.red_flags : []).filter(Boolean).map(String);
    if (!advice && !flags.length) return null;
    const name = pb.name || typologyLabel(pb.id);
    const score = num(pb.match_score, null);
    const body = el("div", { class: "panel-body" });
    if (flags.length) {
      body.append(el("div", { class: "guidance-flags" },
        el("div", { class: "section-label" }, icon("flag"), "Red flags in this pattern"),
        el("ul", { class: "flag-list" }, flags.map((f) => el("li", {}, f)))));
    }
    if (advice) body.append(el("div", { class: "advice-box" }, el("span", { class: "advice-label" }, "Advice for the customer"), advice));
    return el("section", { class: "panel", id: "playbook-guidance", "aria-labelledby": "guidance-title" },
      el("header", { class: "panel-head" },
        el("div", {}, el("p", { class: "eyebrow" }, "Playbook guidance"), el("h3", { class: "panel-title", id: "guidance-title" }, name || "Matched playbook")),
        el("div", { class: "panel-head-meta" }, score != null ? el("span", { class: "meta-mono", title: "Playbook match score" }, pct(score) + " match") : null, el("a", { class: "meta-mono", href: "#playbooks", style: { textDecoration: "none" } }, "Library ↗"))),
      body);
  }
  function buildWhy(c) {
    const left = el("div", { class: "why-col" }, buildReasonsPanel(c));
    const guidance = buildPlaybookPanel(c);
    if (guidance) left.append(guidance);
    const right = el("div", { class: "why-col" }, buildTrustPanel(c), buildSignalsPanel(c));
    return el("div", { class: "why-grid" }, left, right);
  }

  /* ------------------------------------------------------------------ detail: decision + actions */
  function actionsFor(status) {
    const s = status || "";
    return {
      cancel_hold: s === "held",
      release_hold: s === "held",
      report: ["held", "blocked", "released", "released_after_hold"].indexOf(s) !== -1,
      alert: true,
      brief: true
    };
  }
  function actionTitle(action, status, enabled) {
    if (enabled) return "";
    if (action === "cancel_hold" || action === "release_hold") return "Only held cases can be cancelled or released.";
    if (action === "report") {
      if (status === "reported") return "This case has already been reported.";
      if (status === "cancelled_hold") return "The hold was cancelled and the money kept; no report action is available for this status.";
      if (status === "in_review") return "This case is still in review.";
      if (status === "failed") return "This case failed before a lifecycle action could be taken.";
      return "Reporting isn't available for this status.";
    }
    return "";
  }
  function buildActions(c) {
    const status = c.status || "";
    const can = actionsFor(status);
    const busy = !!state.busyAction;
    const zone = el("div", { class: "action-zone", id: "case-actions" });
    const mk = (opts) => {
      const enabled = !!opts.enabled && !busy;
      const b = el("button", {
        type: "button", id: opts.id, "data-testid": opts.testid, "data-action": opts.action,
        class: "btn " + opts.cls,
        disabled: !enabled,
        title: opts.title || actionTitle(opts.action, status, !!opts.enabled) || opts.label,
        "aria-describedby": "actions-note"
      });
      if (opts.icon) b.append(icon(opts.icon));
      b.append(el("span", {}, opts.label));
      return b;
    };
    const cancelBtn = mk({ id: "btn-cancel-hold", testid: "cancel-hold-btn", action: "cancel_hold", cls: "btn-ok", icon: "shield-check", label: "Cancel hold", enabled: can.cancel_hold });
    const releaseBtn = mk({ id: "btn-release-hold", testid: "release-hold-btn", action: "release_hold", cls: "btn-warn", icon: "arrow-right", label: "Release hold", enabled: can.release_hold });
    const reportBtn = mk({ id: "btn-report", testid: "report-btn", action: "report", cls: status === "blocked" ? "btn-danger" : "btn-outline-danger", icon: "flag", label: "Report", enabled: can.report });
    const alertBtn = mk({ id: "btn-alert", testid: "alert-btn", action: "alert", cls: "btn-outline", icon: "bell", label: "Alert trusted contact", enabled: true });
    const briefBtn = mk({ id: "btn-brief", testid: "brief-btn", action: "brief", cls: "btn-ai", icon: "spark", label: hasBriefContent(c.brief) ? "Refresh AI brief" : "Generate AI brief", enabled: true });
    cancelBtn.addEventListener("click", () => runAction("cancel_hold", cancelBtn));
    releaseBtn.addEventListener("click", () => confirmRelease());
    reportBtn.addEventListener("click", () => runAction("report", reportBtn));
    alertBtn.addEventListener("click", () => confirmAlert());
    briefBtn.addEventListener("click", () => runAction("brief", briefBtn));

    zone.append(el("div", { class: "action-bar" },
      el("div", { class: "action-group" },
        el("span", { class: "action-label" }, "Case actions"),
        el("div", { class: "action-buttons" }, cancelBtn, releaseBtn, reportBtn)),
      el("div", { class: "action-group" },
        el("span", { class: "action-label" }, "Analyst tools"),
        el("div", { class: "action-buttons" }, alertBtn, briefBtn))));
    const note = (ACTION_NOTE[status] || "Lifecycle actions depend on the current case status.") + " Release and alert ask for confirmation first; every action is appended to the hash-chained audit trail.";
    zone.append(el("p", { class: "actions-note", id: "actions-note" }, icon("lock"), el("span", {}, el("strong", {}, "Every action is logged. "), note)));
    return zone;
  }
  function buildDecision(c) {
    const d = (c.decision && typeof c.decision === "object") ? c.decision : {};
    const action = d.action || c.action || "";
    const accent = decisionClass(action);
    const status = c.status || "";
    const risk = (c.risk && typeof c.risk === "object") ? c.risk : {};
    const prior = num(d.prior, num(risk.score, num(c.risk_score, null)));
    const posterior = num(d.posterior, null);
    const confidence = num(d.confidence, null);
    const headline = d.headline || c.headline || "Decision recorded";
    let explanation = [];
    if (Array.isArray(d.explanation)) explanation = d.explanation.filter((x) => typeof x === "string" && x.trim());
    else if (typeof d.explanation === "string" && d.explanation.trim()) explanation = [d.explanation];
    const hd = holdDeadline(c);
    const policy = (state.summary && state.summary.policy && typeof state.summary.policy === "object") ? state.summary.policy : {};
    const holdMin = num(d.hold_minutes, num(policy.hold_minutes, null));
    const card = el("section", { class: "panel decision-card", id: "decision-card", "data-action": accent, "data-status": status, "aria-labelledby": "decision-title" });

    const top = el("div", { class: "decision-top" },
      el("div", { class: "decision-stamp" },
        el("span", { class: "stamp-icon", "aria-hidden": "true" }, icon(decisionIcon(action))),
        el("div", {},
          el("p", { class: "eyebrow" }, "Policy decision"),
          el("h3", { class: "decision-headline", id: "decision-title" }, headline))),
      el("span", { class: "action-chip", title: "Deterministic policy action" }, (ACTION_LABEL[action] || (action ? pretty(action) : "Recorded"))));
    card.append(top);

    const body = el("div", { class: "decision-body" });
    if (explanation.length) {
      body.append(el("ul", { class: "decision-why", "aria-label": "Why policy decided this" }, explanation.map((x) => el("li", {}, x))));
    }
    const stats = el("div", { class: "decision-stats" });
    if (prior != null) stats.append(el("div", { class: "stat" }, el("span", { class: "stat-label" }, "Prior"), el("span", { class: "stat-value", title: "Risk-graph score before the conversation" }, pct(prior)), el("span", { class: "stat-sub" }, "Risk graph score")));
    if (posterior != null) stats.append(el("div", { class: "stat" }, el("span", { class: "stat-label" }, "Posterior"), el("span", { class: "stat-value", title: "Risk after the adaptive check" }, pct(posterior)), el("span", { class: "stat-sub" }, posterior === prior ? "Unchanged after check" : "After adaptive check")));
    if (confidence != null) stats.append(el("div", { class: "stat" }, el("span", { class: "stat-label" }, "Confidence"), el("span", { class: "stat-value" }, pct(confidence)), el("span", { class: "stat-sub" }, "Decision confidence")));
    if (status === "held" || hd) {
      if (hd) {
        stats.append(el("div", { class: "stat", id: "hold-stat", title: hd.estimated ? "Estimated from the hold window — the server returned no exact expiry." : "Hold window countdown" },
          el("span", { class: "stat-label" }, "Hold remaining"),
          el("span", { class: "stat-value" }, el("span", Object.assign({ id: "hold-remaining", "data-has-hold": "1" }, holdAtAttrs(hd, "short", ".stat")), holdText(hd.ms, "short"))),
          el("span", { class: "stat-sub" }, (status === "held" ? "Hold expires " + fmtClock(hd.iso) : "Hold window ended " + fmtClock(hd.iso)) + (hd.estimated ? " · estimated" : ""))));
      } else {
        stats.append(el("div", { class: "stat", id: "hold-stat" },
          el("span", { class: "stat-label" }, "Hold remaining"),
          el("span", { class: "stat-value" }, "Open"),
          el("span", { class: "stat-sub" }, "No expiry set; awaiting analyst")));
      }
    }
    if (stats.childNodes.length) body.append(stats);

    const res = (c.resolution && typeof c.resolution === "object" && (c.resolution.action || c.resolution.resolved_at || c.resolution.actor)) ? c.resolution : null;
    if (res) {
      let cls = "";
      if (res.action === "release_hold") cls = " is-release";
      else if (res.action === "report") cls = " is-report";
      const line = el("div", { class: "resolution-strip" + cls, id: "resolution-strip", role: "status" });
      line.append(icon(res.action === "report" ? "flag" : "check"));
      const parts = [];
      parts.push(el("strong", {}, "Resolved · " + (ACTION_LABEL[res.action] || pretty(res.action || "updated"))));
      const metaBits = [];
      if (res.actor) metaBits.push("by " + res.actor);
      if (res.resolved_at) metaBits.push(fmtDateTime(res.resolved_at));
      parts.push(el("span", { class: "res-meta" }, " " + metaBits.join(" · ") + (res.note ? " — " + res.note : "")));
      line.append(el("span", {}, parts));
      body.append(line);
    }
    body.append(buildActions(c));
    card.append(body);
    return card;
  }

  /* ------------------------------------------------------------------ detail: AI brief */
  const BRIEF_TITLES = { situation: "Situation", why: "Why it was flagged", next_best_action: "Next best action" };
  function briefSectionValue(value) {
    if (Array.isArray(value)) {
      const items = value.filter((v) => v != null && String(v).trim() !== "");
      if (!items.length) return null;
      return el("ul", {}, items.map((v) => el("li", {}, typeof v === "string" ? v : String(v))));
    }
    if (value && typeof value === "object") return el("p", {}, JSON.stringify(value));
    const s = String(value == null ? "" : value).trim();
    return s ? el("p", {}, s) : null;
  }
  function hasBriefContent(b) {
    if (!b) return false;
    if (typeof b === "string") return !!b.trim();
    if (typeof b !== "object") return false;
    if (b.text && String(b.text).trim()) return true;
    if (b.sections && typeof b.sections === "object") {
      return Object.keys(b.sections).some((k) => {
        const v = b.sections[k];
        if (Array.isArray(v)) return v.some((x) => x != null && String(x).trim() !== "");
        return v != null && String(v).trim() !== "";
      });
    }
    return false;
  }
  function buildBrief(c) {
    let b = c.brief;
    if (!hasBriefContent(b)) return null;
    if (typeof b === "string") b = { text: b };
    if (typeof b !== "object") return null;
    const sections = (b.sections && typeof b.sections === "object") ? b.sections : null;
    const text = b.text ? String(b.text) : "";
    const nodes = [];
    if (sections) {
      const order = ["situation", "why", "next_best_action"];
      const keys = order.filter((k) => sections[k] != null).concat(Object.keys(sections).filter((k) => order.indexOf(k) === -1 && sections[k] != null));
      keys.forEach((k) => {
        const v = briefSectionValue(sections[k]);
        if (!v) return;
        nodes.push(el("div", { class: "brief-section" }, el("h4", {}, BRIEF_TITLES[k] || pretty(k)), v));
      });
    }
    if (!nodes.length && text) {
      splitParagraphs(text).forEach((p) => nodes.push(el("div", { class: "brief-section" }, el("p", {}, p))));
    }
    if (!nodes.length) return null;
    const sourceRaw = String(b.source == null ? "" : b.source).toLowerCase();
    const isLLM = /llm|model|ai\b/.test(sourceRaw) && sourceRaw !== "deterministic";
    const sourceLabel = isLLM ? "LLM-assisted" : "Deterministic template";
    const model = b.model ? String(b.model) : "";
    const when = b.generated_at ? fmtDateTime(b.generated_at) : "";
    const card = el("article", { class: "panel brief-card", id: "brief-card", "aria-labelledby": "brief-title", "data-testid": "brief-card", "data-source": isLLM ? "llm" : "deterministic" },
      el("header", { class: "panel-head" },
        el("div", {},
          el("p", { class: "eyebrow" }, "Analyst narrative"),
          el("h3", { class: "panel-title", id: "brief-title" }, "AI case brief"),
          el("p", { class: "panel-sub" }, "A narrative draft for the analyst. It never changes the policy decision.")),
        el("div", { class: "brief-meta" },
          el("span", { class: "src-badge " + (isLLM ? "is-llm" : "is-det"), id: "brief-source", title: "Where this brief came from" }, icon(isLLM ? "spark" : "shield-check"), sourceLabel),
          model ? el("span", { class: "brief-model", id: "brief-model", title: "Model: " + model }, model) : null,
          when ? el("span", { class: "brief-time", id: "brief-time", title: "Generated " + fmtDateTime(b.generated_at) }, when) : null)),
      el("div", { class: "brief-body", id: "brief-body" }, nodes),
      el("footer", { class: "brief-foot" },
        el("span", {}, el("strong", {}, "Source: "), sourceLabel),
        model ? el("span", { class: "dotsep", "aria-hidden": "true" }, "·") : null,
        model ? el("span", {}, el("strong", {}, "Model: "), model) : null,
        when ? el("span", { class: "dotsep", "aria-hidden": "true" }, "·") : null,
        when ? el("span", {}, "Generated ", when) : null,
        el("span", { class: "dotsep", "aria-hidden": "true" }, "·"),
        el("span", {}, el("strong", {}, "Decision unchanged. "), "Draft narrative only — the deterministic policy decision is authoritative.")));
    return card;
  }

  /* ------------------------------------------------------------------ detail: trust council */
  function buildAgentCard(a, idx) {
    const st = agentStatusInfo(a.status);
    const id = String(a.id || "").toLowerCase();
    const conf = num(a.confidence, null);
    const lat = num(a.latency_ms, null);
    const findings = (Array.isArray(a.findings) ? a.findings : []).filter((f) => f != null && String(f).trim() !== "").map(String);
    const card = el("article", { class: "agent", "data-agent-id": a.id || String(idx), "data-testid": "agent-card" });
    card.append(el("header", { class: "agent-head" },
      el("span", { class: "agent-avatar", "aria-hidden": "true" }, icon(AGENT_ICONS[id] || "bot")),
      el("div", { class: "agent-id" },
        el("h4", { class: "agent-name" }, a.name || pretty(a.id || "Agent")),
        a.role ? el("p", { class: "agent-role" }, a.role) : null),
      el("span", { class: "agent-status " + st.cls, title: "Agent status" }, icon(st.icon), st.label)));
    if (a.summary) card.append(el("p", { class: "agent-summary" }, String(a.summary)));
    if (findings.length) card.append(el("ul", { class: "agent-findings", "aria-label": "Findings" }, findings.map((f) => el("li", {}, f))));
    if (conf != null || lat != null) {
      const foot = el("div", { class: "agent-foot" });
      if (conf != null) {
        foot.append(el("span", { class: "agent-conf", title: "Agent confidence" },
          el("span", { class: "agent-conf-label" }, "Confidence"),
          el("span", { class: "mini-track", "aria-hidden": "true" }, el("span", { style: { width: clamp(conf * 100, 3, 100).toFixed(0) + "%" } })),
          el("strong", {}, pct(conf))));
      }
      if (lat != null) foot.append(el("span", { class: "agent-lat", title: "Agent latency" }, icon("clock"), fmtMs(lat)));
      card.append(foot);
    }
    return card;
  }
  function buildCouncil(c) {
    const inv = (c.investigation && typeof c.investigation === "object") ? c.investigation : null;
    const agents = inv && Array.isArray(inv.agents) ? inv.agents.filter(Boolean) : [];
    const stages = inv && Array.isArray(inv.stages) ? inv.stages.filter(Boolean) : [];
    let nextActions = inv && Array.isArray(inv.next_actions) ? inv.next_actions.filter(Boolean).map(String) : [];
    if (!nextActions.length && Array.isArray(c.next_actions)) nextActions = c.next_actions.filter(Boolean).map(String);
    if (!inv || (!agents.length && !stages.length && !inv.summary)) {
      return el("section", { class: "panel", id: "council", "aria-labelledby": "council-title" },
        el("header", { class: "panel-head" },
          el("div", {}, el("p", { class: "eyebrow" }, "Investigation trace"), el("h3", { class: "panel-title", id: "council-title" }, "Trust Council"))),
        el("div", { class: "panel-empty" }, icon("users"), el("span", {}, "No Trust Council investigation trace is attached to this case file. Older cases created before the council was enabled may not include one.")));
    }
    const invStatus = agentStatusInfo(inv.status || "complete");
    const invConf = num(inv.confidence, null);
    const meta = el("div", { class: "council-head-meta" });
    if (inv.run_id) meta.append(el("span", { class: "run-pill", title: "Investigation run ID: " + inv.run_id }, String(inv.run_id)));
    if (inv.status) meta.append(el("span", { class: "agent-status " + invStatus.cls }, icon(invStatus.icon), invStatus.label));
    if (invConf != null) meta.append(el("span", { class: "hold-pill" }, "Confidence ", el("strong", {}, pct(invConf))));
    const body = el("div", { class: "council-body" });
    if (agents.length) {
      body.append(el("div", { class: "agents", id: "agents", "data-testid": "agents" }, agents.map((a, i) => buildAgentCard(a, i))));
    }
    if (stages.length) {
      const trace = el("ol", { class: "trace", id: "trace", "aria-label": "Ordered investigation stages" });
      stages.forEach((st, i) => {
        const step = st.step != null ? st.step : i + 1;
        const li = el("li", { class: "trace-step", "data-testid": "trace-step" });
        li.append(el("span", { class: "trace-num", "aria-hidden": "true" }, String(step)));
        const tb = el("div", { class: "trace-body" });
        tb.append(el("div", { class: "trace-head" },
          el("strong", { class: "trace-actor" }, st.actor || "Council"),
          st.tool ? el("span", { class: "trace-tool", title: "Tool" }, String(st.tool)) : null));
        if (st.observation) tb.append(el("p", { class: "trace-obs" }, String(st.observation)));
        if (st.evidence) tb.append(el("p", { class: "trace-ev" }, el("b", {}, "Evidence"), el("span", {}, String(st.evidence))));
        li.append(tb);
        trace.append(li);
      });
      body.append(el("div", { class: "trace-block" },
        el("div", { class: "trace-block-head" },
          el("span", { class: "trace-block-title" }, "How the council got there"),
          el("span", { class: "trace-block-sub" }, "Ordered stages · actor → tool → observation")),
        trace));
    } else {
      body.append(el("div", { class: "empty-inline", style: { marginTop: "10px" } }, icon("users"), el("span", {}, "No ordered stage trace was recorded for this investigation.")));
    }
    if (nextActions.length) {
      body.append(el("div", { class: "next-actions" },
        el("span", { class: "next-actions-label" }, "Recommended next actions"),
        el("ul", { class: "next-actions-list" }, nextActions.map((x) => el("li", {}, icon("arrow-right"), el("span", {}, x))))));
    }
    return el("section", { class: "panel", id: "council", "aria-labelledby": "council-title", "data-testid": "council" },
      el("header", { class: "panel-head" },
        el("div", {},
          el("p", { class: "eyebrow" }, "Investigation trace"),
          el("h3", { class: "panel-title", id: "council-title" }, "Trust Council"),
          el("p", { class: "panel-sub" }, "Specialists investigate and recommend. Deterministic policy decides.")),
        meta),
      body);
  }

  /* ------------------------------------------------------------------ detail: timeline / alerts / evidence */
  function buildTimeline(c) {
    const events = (Array.isArray(c.timeline) ? c.timeline : []).filter(Boolean).slice();
    events.sort((a, b) => {
      const ta = parseTs(a.ts), tb = parseTs(b.ts);
      if (ta == null || tb == null) return 0;
      return ta - tb;
    });
    const body = el("div", { class: "panel-body", style: { padding: "0" } });
    const head = el("header", { class: "panel-head" },
      el("div", {}, el("p", { class: "eyebrow" }, "Chronology"), el("h3", { class: "panel-title", id: "timeline-title" }, "Case timeline")),
      el("span", { class: "panel-meta" }, events.length + (events.length === 1 ? " event" : " events")));
    const panel = el("section", { class: "panel", id: "timeline-panel", "aria-labelledby": "timeline-title" }, head);
    if (!events.length) {
      panel.append(el("div", { class: "panel-empty" }, icon("clock"), el("span", {}, "No timeline events have been recorded for this case yet.")));
      return panel;
    }
    const ol = el("ol", { class: "timeline", id: "timeline", "aria-label": "Case events in chronological order" });
    events.forEach((ev, i) => {
      const label = EVENT_LABEL[ev.event] || pretty(ev.event || "Event");
      const latest = i === events.length - 1;
      ol.append(el("li", { class: "tl-item" + (latest ? " is-latest" : ""), "data-event": ev.event || "" },
        el("div", { class: "tl-head" },
          el("span", { class: "tl-event" }, label),
          ev.ts ? el("time", { class: "tl-time", datetime: ev.ts, title: fmtDateTime(ev.ts) }, fmtClock(ev.ts)) : null),
        ev.detail ? el("p", { class: "tl-detail" }, String(ev.detail)) : null));
    });
    panel.append(ol);
    return panel;
  }
  function buildAlerts(c) {
    const alerts = (Array.isArray(c.alerts) ? c.alerts : []).filter(Boolean);
    const panel = el("section", { class: "panel", id: "alerts-panel", "aria-labelledby": "alerts-title" },
      el("header", { class: "panel-head" },
        el("div", {}, el("p", { class: "eyebrow" }, "Notifications"), el("h3", { class: "panel-title", id: "alerts-title" }, "Trusted-contact alerts")),
        el("span", { class: "panel-meta" }, alerts.length + (alerts.length === 1 ? " alert" : " alerts"))));
    if (!alerts.length) {
      panel.append(el("div", { class: "panel-empty", id: "alerts-empty" }, icon("bell"), el("span", {}, "No trusted-contact alerts sent for this case. Use “Alert trusted contact” to record a simulated alert.")));
      return panel;
    }
    const ul = el("ul", { class: "alerts-list", id: "alerts" });
    alerts.forEach((a) => {
      const st = alertStatusInfo(a.status);
      ul.append(el("li", { class: "alert-item", "data-testid": "alert-item" },
        el("span", { class: "alert-ico", "aria-hidden": "true" }, icon("bell")),
        el("div", { class: "alert-body" },
          el("div", { class: "alert-head" },
            el("span", { class: "alert-to" }, a.to ? String(a.to) : "Trusted contact"),
            el("span", { class: "alert-status " + st.cls }, st.label)),
          a.message ? el("p", { class: "alert-msg" }, "“" + String(a.message) + "”") : null,
          el("div", { class: "alert-meta" },
            el("span", {}, pretty(a.channel || "trusted_contact")),
            a.created_at ? el("span", { class: "sep", "aria-hidden": "true" }, "·") : null,
            a.created_at ? el("time", { datetime: a.created_at, title: fmtDateTime(a.created_at) }, fmtDateTime(a.created_at)) : null,
            a.id ? el("span", { class: "sep", "aria-hidden": "true" }, "·") : null,
            a.id ? el("span", { title: "Alert ID" }, String(a.id)) : null))));
    });
    panel.append(ul);
    return panel;
  }
  function buildEvidence(c) {
    const ev = (c.evidence && typeof c.evidence === "object") ? c.evidence : {};
    const chain = ev.chain_valid;
    const seqs = ev.audit_event_seqs;
    let chainNode;
    if (chain === true) chainNode = el("span", { class: "chain-pill is-ok", id: "chain-status" }, icon("link"), "Intact · hash chain verified");
    else if (chain === false) chainNode = el("span", { class: "chain-pill is-danger", id: "chain-status", role: "alert" }, icon("alert"), "Mismatch detected");
    else chainNode = el("span", { class: "chain-pill is-neutral", id: "chain-status" }, icon("link"), "Not reported");
    const body = el("div", { class: "ev-body" });
    body.append(
      el("div", { class: "ev-row" }, el("span", { class: "ev-label" }, "Audit chain"), chainNode),
      el("div", { class: "ev-row" }, el("span", { class: "ev-label" }, "Linked audit events"), el("span", { class: "ev-val", id: "evidence-seqs", title: Array.isArray(seqs) ? "Event sequence numbers: " + seqs.join(", ") : "" }, seqLabel(seqs))),
      el("div", { class: "ev-row" }, el("span", { class: "ev-label" }, "Case record"), el("span", { class: "ev-val" }, String(c.case_id || "—"))),
      el("a", { class: "btn btn-outline btn-block ev-export", id: "audit-export-link", href: (typeof ev.export_url === "string" && ev.export_url.indexOf("/api/") === 0) ? ev.export_url : "/api/audit/export?limit=500", target: "_blank", rel: "noopener", "data-testid": "audit-export-link" }, icon("download"), "Export audit trail (JSON)"),
      el("p", { class: "ev-note" }, icon("lock"), el("span", {}, "Hash-chained evidence log. The export contains the full trail for offline verification; operator actions are appended as events.")));
    if (chain === false) {
      body.append(el("div", { class: "resolution-strip is-report", role: "alert" }, icon("alert"), el("span", {}, el("strong", {}, "Chain mismatch. "), "The audit chain did not verify for this case. Treat the evidence as unverified and escalate before relying on it.")));
    }
    return el("section", { class: "panel", id: "evidence-panel", "aria-labelledby": "evidence-title" },
      el("header", { class: "panel-head" },
        el("div", {}, el("p", { class: "eyebrow" }, "Chain of custody"), el("h3", { class: "panel-title", id: "evidence-title" }, "Evidence & audit")),
        el("span", { class: "meta-mono" }, "Tamper-evident")),
      body);
  }
  function buildCaseBottom(c) {
    return el("div", { class: "case-bottom" }, buildTimeline(c), el("div", { class: "bottom-side" }, buildAlerts(c), buildEvidence(c)));
  }

  /* ------------------------------------------------------------------ detail: composer */
  function buildCaseFile(c) {
    const frag = document.createDocumentFragment();
    frag.append(buildHero(c));
    frag.append(buildWhy(c));
    frag.append(buildDecision(c));
    const brief = buildBrief(c);
    if (brief) frag.append(brief);
    frag.append(buildCouncil(c));
    frag.append(buildCaseBottom(c));
    return frag;
  }
  function renderDetail() {
    const root = $("#case-detail");
    if (!root) return;
    const active = document.activeElement;
    const activeId = active && active.id && root.contains(active) ? active.id : null;
    const loading = state.autoSeeding || (state.detailLoading && !state.caseData);
    root.setAttribute("aria-busy", loading ? "true" : "false");
    let node;
    if (loading) {
      node = detailSkeleton(state.autoSeeding ? "Loading the demo portfolio…" : "Opening case file…");
    } else if (state.detailError && !state.caseData) {
      node = detailErrorNode(state.detailError);
    } else if (!state.caseData) {
      node = emptyDeskNode();
    } else {
      node = buildCaseFile(state.caseData);
    }
    clear(root).append(node);
    root.setAttribute("data-case-id", state.caseData && state.caseData.case_id ? state.caseData.case_id : "");
    if (activeId) {
      const again = document.getElementById(activeId);
      if (again && root.contains(again) && !again.disabled) {
        try { again.focus({ preventScroll: true }); } catch (e) {}
      } else if (activeId.indexOf("btn-") === 0) {
        const h = $("#case-payee");
        if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) {} }
      }
    }
    tickHoldCountdowns();
  }

  /* ------------------------------------------------------------------ selection + loading a case */
  function scrollToWorkspace() {
    const ws = $("#workspace");
    if (!ws) return;
    try { ws.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }); } catch (e) { ws.scrollIntoView(); }
  }
  async function loadCase(id, opts) {
    const o = opts || {};
    const seq = ++state.detailSeq;
    try {
      const data = await api("/api/cases/" + encodeURIComponent(id), { timeout: 20000 });
      if (seq !== state.detailSeq || state.selectedId !== id) return;
      const c = data && (data.case || data);
      if (!c || !c.case_id) throw new ApiError("The case file came back empty.", 0);
      state.caseData = c;
      state.detailLoading = false;
      state.detailError = null;
      const row = state.cases.find((x) => x && x.case_id === id);
      state.selectedRowSig = row ? rowSig(row) : rowSigFromCase(c);
      renderDetail();
      updateCopilotContext();
    } catch (e) {
      if (seq !== state.detailSeq || state.selectedId !== id) return;
      state.detailLoading = false;
      const hadCase = !!(state.caseData && state.caseData.case_id === id);
      if (hadCase) {
        if (o.userInitiated) showToast("Couldn't refresh this case file: " + (e && e.message ? e.message : "request failed"), "error");
        return;
      }
      state.caseData = null;
      state.detailError = e instanceof ApiError ? e : new ApiError(e && e.message ? e.message : "The case file couldn't be loaded.", 0);
      renderDetail();
      if (o.userInitiated) showToast("Couldn't open this case file: " + state.detailError.message, "error");
      if (e && e.status === 404) {
        state.selectedId = null;
        state.detailSeq++;
        await refreshPortfolio({ noAutoSeed: true });
      }
    }
  }
  async function syncSelection() {
    if (state.dialogOpen || state.busyAction) return;
    const list = state.cases;
    const has = (id) => list.some((c) => c && c.case_id === id);
    if (state.selectedId && has(state.selectedId)) {
      const row = list.find((c) => c && c.case_id === state.selectedId);
      const sig = rowSig(row);
      const hadCase = !!(state.caseData && state.caseData.case_id === state.selectedId);
      const needsReload = !hadCase || state.selectedRowSig !== sig;
      if (needsReload) {
        if (!hadCase) {
          state.detailLoading = true;
          state.detailError = null;
          state.caseData = null;
          state.detailSeq++;
          renderDetail();
        }
        await loadCase(state.selectedId, { silent: hadCase });
      }
      return;
    }
    const first = list.length ? list[0] && list[0].case_id : null;
    if (first) {
      state.selectedId = first;
      state.caseData = null;
      state.detailError = null;
      state.detailLoading = true;
      state.selectedRowSig = null;
      state.detailSeq++;
      renderDetail();
      updateCopilotContext();
      await loadCase(first, { silent: false });
    } else {
      state.selectedId = null;
      state.caseData = null;
      state.detailError = null;
      state.detailLoading = false;
      state.selectedRowSig = null;
      state.detailSeq++;
      renderDetail();
      updateCopilotContext();
    }
  }
  async function selectCase(id, opts) {
    const o = opts || {};
    if (!id || state.busyAction || state.seeding || state.resetting || state.dialogOpen) return;
    if (state.selectedId === id && state.caseData && state.caseData.case_id === id && !state.detailError) {
      if (o.scroll) scrollToWorkspace();
      return;
    }
    state.selectedId = id;
    state.caseData = null;
    state.detailError = null;
    state.detailLoading = true;
    state.selectedRowSig = null;
    state.detailSeq++;
    renderCaseList();
    renderDetail();
    updateCopilotContext();
    if (o.scroll) scrollToWorkspace();
    const row = state.cases.find((c) => c && c.case_id === id);
    announce("Opening case file: " + (row ? (row.payee_name || row.payee_vpa || id) : id));
    await loadCase(id, { silent: false, userInitiated: true });
    if (o.focusDetail) {
      const h = $("#case-payee");
      if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) {} }
    }
  }
  function openCaseFromIntel(id) {
    if (!id || state.busyAction || state.seeding || state.resetting || state.dialogOpen) return;
    if (state.filter !== "all" || state.search) {
      state.filter = "all";
      state.search = "";
      const inp = $("#case-search");
      if (inp) inp.value = "";
      updateFilterCounts();
    }
    if (state.selectedId === id && state.caseData && state.caseData.case_id === id && !state.detailError) {
      scrollToWorkspace();
      const h = $("#case-payee");
      if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) {} }
      return;
    }
    selectCase(id, { scroll: true, focusDetail: true });
  }

  /* ------------------------------------------------------------------ portfolio refresh + auto-seed + polling */
  function announce(msg) {
    const n = $("#sr-live");
    if (!n) return;
    n.textContent = "";
    setTimeout(() => { n.textContent = msg; }, 40);
  }
  async function refreshPortfolio(opts) {
    const o = opts || {};
    if (state.refreshing) return false;
    if (o.poll && (state.dialogOpen || state.busyAction || state.seeding || state.resetting)) return false;
    state.refreshing = true;
    renderHeaderMeta();
    let autoSeed = false;
    let err = null;
    try {
      const results = await Promise.allSettled([
        api("/api/health", { timeout: 12000 }),
        api("/api/ops/summary", { timeout: 15000 }),
        api("/api/cases?limit=50&status=all", { timeout: 20000 })
      ]);
      const h = results[0], s = results[1], c = results[2];
      if (h.status === "fulfilled") { state.health = h.value || {}; state.healthOk = true; } else { state.healthOk = false; }
      if (s.status === "fulfilled") { state.summary = s.value || {}; state.summaryOk = true; } else { state.summaryOk = false; err = err || (s.reason instanceof ApiError ? s.reason : new ApiError("The portfolio summary didn't refresh.", 0)); }
      if (c.status === "fulfilled") {
        const data = c.value || {};
        const list = Array.isArray(data.cases) ? data.cases.filter(Boolean) : [];
        state.cases = list;
        state.counts = (data.counts && typeof data.counts === "object") ? data.counts : {};
        state.total = num(data.total, list.length) || list.length;
        state.casesOk = true;
        state.lastRefresh = new Date();
        state.initialLoaded = true;
        if (state.total === 0 && list.length === 0 && !state.autoSeedAttempted && !o.noAutoSeed) {
          state.autoSeedAttempted = true;
          autoSeed = true;
          state.autoSeeding = true;
        } else {
          state.autoSeeding = false;
        }
      } else {
        state.casesOk = false;
        state.initialLoaded = true;
        state.autoSeeding = false;
        err = err || (c.reason instanceof ApiError ? c.reason : new ApiError("The case list didn't refresh.", 0));
        if (!state.caseData) {
          state.detailLoading = false;
          state.detailError = err;
        }
      }
      state.connError = err ? { message: err.message || "A live refresh failed.", status: err.status || 0, at: new Date() } : null;
      renderHealth(); renderConnBanner();
      renderSummary(); renderIntelligence(); renderHeaderMeta();
      if (autoSeed) {
        renderCaseList();
        renderDetail();
        updateCopilotContext();
      } else if (state.casesOk) {
        await syncSelection();
        renderCaseList();
      } else {
        renderCaseList();
        if (!state.caseData) renderDetail();
      }
      updateCopilotContext();
    } catch (e) {
      err = e instanceof ApiError ? e : new ApiError(e && e.message ? e.message : "A live refresh failed.", 0);
      state.connError = { message: err.message, status: err.status || 0, at: new Date() };
      if (!state.caseData && !state.detailError) { state.detailError = err; state.detailLoading = false; }
      state.initialLoaded = true;
      state.autoSeeding = false;
      renderHealth(); renderConnBanner(); renderHeaderMeta();
      renderCaseList();
      if (!state.caseData) renderDetail();
    } finally {
      state.refreshing = false;
      renderHeaderMeta();
    }
    if (autoSeed) await seedPortfolio({ auto: true });
    return !state.connError;
  }
  async function retryPortfolio() {
    if (state.refreshing) return;
    await refreshPortfolio({ manual: true });
    if (state.summaryOk === false || !state.playbooks) loadPlaybooks({ force: !state.playbooks });
  }
  function pollTick() {
    if (document.hidden) return;
    if (state.dialogOpen || state.busyAction || state.seeding || state.resetting || state.refreshing) return;
    refreshPortfolio({ poll: true });
  }

  /* ------------------------------------------------------------------ toast */
  let toastTimer = null;
  function showToast(message, kind) {
    const t = $("#toast");
    if (!t) return;
    const isErr = kind === "error";
    const use = $("#toast-icon-use");
    if (use) use.setAttribute("href", isErr ? "#i-alert" : "#i-check");
    const msg = $("#toast-msg");
    if (msg) msg.textContent = message;
    t.classList.toggle("is-error", isErr);
    t.classList.toggle("is-ok", !isErr);
    t.hidden = false;
    t.style.animation = "none";
    void t.offsetWidth;
    t.style.animation = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, isErr ? 6500 : 4400);
  }

  /* ------------------------------------------------------------------ confirm dialog */
  let confirmResolver = null;
  let confirmReturnFocus = null;
  function confirmDialog(opts) {
    const o = opts || {};
    const ae = document.activeElement;
    confirmReturnFocus = o.returnFocus || (ae && ae.id ? ae.id : null);
    const dlg = $("#confirm-dialog");
    if (!dlg || typeof dlg.showModal !== "function") {
      let ok = false;
      try { ok = window.confirm((o.title || "Confirm action") + "\n\n" + (o.body || "")); } catch (e) { ok = false; }
      return Promise.resolve(ok);
    }
    return new Promise((resolve) => {
      if (confirmResolver) { const prev = confirmResolver; confirmResolver = null; try { prev(false); } catch (e) {} }
      confirmResolver = resolve;
      state.dialogOpen = true;
      const card = $("#confirm-card");
      if (card) card.setAttribute("data-tone", o.tone || "info");
      const setText = (sel, txt) => { const n = $(sel); if (n) n.textContent = txt; };
      setText("#confirm-eyebrow", o.eyebrow || "Please confirm");
      setText("#confirm-title", o.title || "Confirm action");
      setText("#confirm-body", o.body || "");
      const use = $("#confirm-icon-use");
      if (use) use.setAttribute("href", "#i-" + (o.icon || "alert"));
      const caseBox = $("#confirm-case");
      if (caseBox) {
        clear(caseBox);
        if (o.caseLine) {
          caseBox.append(el("strong", {}, o.caseLine.left || ""), el("span", {}, o.caseLine.right || ""));
          caseBox.hidden = false;
        } else {
          caseBox.hidden = true;
        }
      }
      const fine = $("#confirm-fine");
      if (fine) {
        clear(fine);
        if (o.fine) { fine.append(icon("lock"), el("span", {}, o.fine)); fine.hidden = false; } else fine.hidden = true;
      }
      const accept = $("#confirm-accept"), cancel = $("#confirm-cancel");
      if (accept) {
        accept.textContent = o.confirmLabel || "Confirm";
        accept.className = "btn " + (o.tone === "danger" ? "btn-danger" : o.tone === "warn" ? "btn-gold" : "btn-ink");
      }
      if (cancel) cancel.textContent = o.cancelLabel || "Cancel";
      document.body.classList.add("modal-open");
      if (!dlg.open) {
        try { dlg.showModal(); } catch (e) { try { dlg.setAttribute("open", ""); } catch (e2) {} }
      }
      const target = o.focusCancel ? cancel : accept;
      setTimeout(() => { try { if (target) target.focus(); } catch (e) {} }, 30);
    });
  }
  function settleConfirm(value) {
    const dlg = $("#confirm-dialog");
    const r = confirmResolver;
    confirmResolver = null;
    state.dialogOpen = false;
    document.body.classList.remove("modal-open");
    if (dlg && dlg.open) { try { dlg.close(); } catch (e) {} }
    const rf = confirmReturnFocus;
    confirmReturnFocus = null;
    if (!value && rf) {
      setTimeout(() => { const n = document.getElementById(rf); if (n && !n.disabled) { try { n.focus({ preventScroll: true }); } catch (e) {} } }, 30);
    }
    if (r) r(!!value);
  }

  /* ------------------------------------------------------------------ case actions */
  function applyCase(c) {
    if (!c || typeof c !== "object" || !c.case_id) return;
    state.caseData = c;
    state.selectedId = c.case_id;
    state.selectedRowSig = null;
    state.detailLoading = false;
    state.detailError = null;
    state.detailSeq++;
  }
  function actionErrorMessage(action, e) {
    const msg = e && e.message ? e.message : "The request failed.";
    const verb = ACTION_VERB[action] || action;
    if (e && e.status === 409) return "That action isn't available right now — " + msg + " The case has been refreshed to its latest state.";
    if (e && e.status === 404) return "This case could not be found — " + msg + " The desk has been refreshed.";
    if (e && e.status === 0) return "Couldn't " + verb + " — " + msg;
    return "Couldn't " + verb + " — " + msg;
  }
  function ensureActionFocus(action) {
    const ae = document.activeElement;
    if (ae && ae !== document.body && ae !== document.documentElement) return;
    const target = (action === "alert" || action === "brief") ? document.getElementById(action === "alert" ? "btn-alert" : "btn-brief") : document.getElementById("case-payee");
    if (!target) return;
    if (target.id === "case-payee") target.setAttribute("tabindex", "-1");
    try { target.focus({ preventScroll: true }); } catch (e) {}
  }
  async function runAction(action, btn) {
    const id = state.selectedId, c = state.caseData;
    if (!id || !c || state.caseData.case_id !== id) return;
    if (state.busyAction || state.seeding || state.resetting || state.dialogOpen) return;
    state.busyAction = action;
    $$("#case-actions .btn").forEach((b) => { b.disabled = true; });
    if (btn && btn.classList) btn.classList.add("is-busy");
    renderHeaderMeta();
    let ok = false, message = "", conflict = false;
    try {
      let res;
      if (action === "cancel_hold" || action === "release_hold" || action === "report") {
        res = await api("/api/cases/" + encodeURIComponent(id) + "/resolve", { method: "POST", body: { action: action, note: "", actor: "user" }, timeout: 30000 });
        if (res && res.case) applyCase(res.case);
        message = (res && res.message) || RESOLVE_FALLBACK[action] || "Case updated.";
      } else if (action === "alert") {
        res = await api("/api/cases/" + encodeURIComponent(id) + "/alert", { method: "POST", body: { channel: "trusted_contact", message: "" }, timeout: 30000 });
        if (res && res.case) applyCase(res.case);
        const a = (res && res.alert) || (res && res.case && Array.isArray(res.case.alerts) ? res.case.alerts[res.case.alerts.length - 1] : null);
        message = a && a.to ? "Trusted-contact alert sent to " + a.to + " (simulated)." : "Trusted-contact alert recorded (simulated).";
      } else if (action === "brief") {
        res = await api("/api/cases/" + encodeURIComponent(id) + "/brief", { method: "POST", body: {}, timeout: 60000 });
        if (res && res.case) applyCase(res.case);
        if (state.caseData && res && res.brief && !state.caseData.brief) state.caseData.brief = res.brief;
        const b = (res && res.brief) || (state.caseData && state.caseData.brief) || {};
        const src = String(b.source == null ? "" : b.source).toLowerCase();
        message = /llm/.test(src) && src !== "deterministic" ? "AI brief generated with " + (b.model || "the configured LLM") + "." : "AI brief generated from the deterministic template.";
      }
      ok = true;
    } catch (e) {
      message = actionErrorMessage(action, e);
      conflict = !!(e && (e.status === 409 || e.status === 404 || e.status === 0));
    } finally {
      state.busyAction = null;
      renderHeaderMeta();
    }
    if (ok) {
      renderDetail();
      showToast(message, "ok");
      announce(message);
      await refreshPortfolio({ afterAction: true });
      if (action === "brief") { revealBrief(); } else { ensureActionFocus(action); }
    } else {
      showToast(message, "error");
      renderDetail();
      await refreshPortfolio({ afterAction: true });
      renderDetail();
    }
  }
  async function confirmRelease() {
    const c = state.caseData;
    if (!c || state.busyAction || state.seeding || state.resetting || state.dialogOpen) return;
    const payee = c.payee_name || c.payee_vpa || "the payee";
    const ok = await confirmDialog({
      eyebrow: "Release confirmation",
      title: "Release " + inr(c.amount) + " to " + payee + "?",
      body: "This lets the held payment through. Only release if you are confident the payment is genuine — the hold exists because the risk model flagged it for review.",
      caseLine: { left: ((c.user && c.user.name) || c.user_name || "Payer") + " → " + payee, right: inr(c.amount) },
      fine: "A release is recorded in the hash-chained audit trail and cannot be undone from this desk.",
      confirmLabel: "Release hold",
      cancelLabel: "Keep hold",
      tone: "warn",
      icon: "arrow-right",
      focusCancel: true,
      returnFocus: "btn-release-hold"
    });
    if (!ok) return;
    await runAction("release_hold", document.getElementById("btn-release-hold"));
  }
  async function confirmAlert() {
    const c = state.caseData;
    if (!c || state.busyAction || state.seeding || state.resetting || state.dialogOpen) return;
    const payee = c.payee_name || c.payee_vpa || "this case";
    const prev = Array.isArray(c.alerts) ? c.alerts.length : 0;
    const ok = await confirmDialog({
      eyebrow: "Trusted-contact alert",
      title: "Alert the trusted contact for " + payee + "?",
      body: (prev ? "An alert was already recorded for this case — resending is safe. " : "") + "Kavach will record a simulated alert to the customer's trusted contact for this payment. No real SMS is sent in this demo.",
      caseLine: { left: ((c.user && c.user.name) || c.user_name || "Customer") + " · " + payee, right: inr(c.amount) },
      fine: "The alert and its message are appended to the audit trail. This is a simulation for the demo.",
      confirmLabel: prev ? "Send another alert" : "Send alert",
      cancelLabel: "Cancel",
      tone: "info",
      icon: "bell",
      focusCancel: false,
      returnFocus: "btn-alert"
    });
    if (!ok) return;
    await runAction("alert", document.getElementById("btn-alert"));
  }
  function revealBrief() {
    const card = $("#brief-card");
    if (!card) return;
    const reduce = reduceMotion();
    try { card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" }); } catch (e) {}
    const h = $("#brief-title");
    if (h) {
      h.setAttribute("tabindex", "-1");
      setTimeout(() => { try { h.focus({ preventScroll: true }); } catch (e) {} }, reduce ? 0 : 260);
    }
  }

  /* ------------------------------------------------------------------ seed + reset */
  async function seedPortfolio(opts) {
    const o = opts || {};
    const auto = !!o.auto;
    if (state.seeding || state.resetting || state.busyAction) return;
    state.seeding = true;
    state.autoSeeding = auto;
    state.autoSeedAttempted = true;
    renderHeaderMeta();
    if (auto) { renderCaseList(); renderDetail(); }
    try {
      await api("/api/demo/seed", { method: "POST", body: {}, timeout: 60000 });
      state.demoLoaded = true;
      state.selectedId = null;
      state.caseData = null;
      state.detailSeq++;
      state.detailError = null;
      state.detailLoading = true;
      state.selectedRowSig = null;
      state.filter = "all";
      state.search = "";
      const inp = $("#case-search");
      if (inp) inp.value = "";
      updateFilterCounts();
      await refreshPortfolio({ noAutoSeed: true });
      showToast(auto ? "Demo portfolio loaded — six scripted cases are on the desk." : "Demo portfolio seeded — six scripted cases are on the desk.", "ok");
      announce("Demo portfolio loaded. " + state.cases.length + " cases on the desk.");
    } catch (e) {
      state.seeding = false;
      state.autoSeeding = false;
      renderHeaderMeta();
      renderCaseList();
      renderDetail();
      const msg = e && e.message ? e.message : "The seed request failed.";
      showToast((auto ? "Couldn't auto-load the demo portfolio — " : "Couldn't seed the demo portfolio — ") + msg, "error");
      if (auto) await refreshPortfolio({ noAutoSeed: true });
    } finally {
      state.seeding = false;
      state.autoSeeding = false;
      renderHeaderMeta();
      renderCaseList();
      renderDetail();
    }
  }
  async function resetPortfolio() {
    if (state.busyAction || state.seeding || state.resetting) return;
    const ok = await confirmDialog({
      eyebrow: "Reset demo",
      title: "Clear the desk and start fresh?",
      body: "This removes all demo cases, trusted-contact alerts, AI briefs and the audit chain for this session. The empty desk will wait for you to seed a new portfolio.",
      caseLine: state.cases.length ? { left: state.cases.length + (state.cases.length === 1 ? " case" : " cases") + " in the current demo portfolio", right: "will be cleared" } : null,
      fine: "This resets the demo only. The playbook library remains available, and auto-seed will not run again this session.",
      confirmLabel: "Reset demo",
      cancelLabel: "Keep cases",
      tone: "danger",
      icon: "refresh",
      focusCancel: true,
      returnFocus: "reset-btn"
    });
    if (!ok) return;
    state.resetting = true;
    state.autoSeedAttempted = true;
    renderHeaderMeta();
    try {
      await api("/api/demo/reset", { method: "POST", body: {}, timeout: 30000 });
      // Clear local state so stale data can never masquerade as fresh.
      state.cases = [];
      state.counts = {};
      state.total = 0;
      state.casesOk = true;
      state.summary = null;
      state.summaryOk = false;
      state.lastRefresh = null;
      state.connError = null;
      state.demoLoaded = false;
      state.autoSeeding = false;
      state.selectedId = null;
      state.caseData = null;
      state.selectedRowSig = null;
      state.detailSeq++;
      state.detailLoading = false;
      state.detailError = null;
      state.filter = "all";
      state.search = "";
      const inp = $("#case-search");
      if (inp) inp.value = "";
      updateFilterCounts();
      renderHealth(); renderConnBanner(); renderHeaderMeta();
      renderSummary(); renderIntelligence(); renderCaseList(); renderDetail();
      updateCopilotContext();
      announce("Demo reset. The desk is clear.");
      await refreshPortfolio({ noAutoSeed: true });
      showToast("Demo reset. The desk is clear — seed a portfolio when you're ready.", "ok");
    } catch (e) {
      showToast("Couldn't reset the demo — " + (e && e.message ? e.message : "request failed"), "error");
      await refreshPortfolio({ noAutoSeed: true });
    } finally {
      state.resetting = false;
      renderHeaderMeta();
      renderCaseList();
      renderDetail();
    }
  }

  /* ------------------------------------------------------------------ playbooks */
  async function loadPlaybooks(opts) {
    const o = opts || {};
    if (state.playbooksLoading) return;
    if (state.playbooks && !o.force) { renderPlaybooks(); return; }
    state.playbooksLoading = true;
    state.playbooksError = null;
    renderPlaybooks();
    try {
      const data = await api("/api/playbooks", { timeout: 15000 });
      const list = Array.isArray(data.playbooks) ? data.playbooks.filter(Boolean) : [];
      state.playbooks = list;
      state.playbooksVersion = data.version ? String(data.version) : "";
      state.playbooksError = null;
      state.playbooksLoading = false;
      renderPlaybooks();
      renderCaseList();
    } catch (e) {
      state.playbooksLoading = false;
      state.playbooksError = e instanceof ApiError ? e : new ApiError(e && e.message ? e.message : "The playbook library couldn't load.", 0);
      renderPlaybooks();
    }
  }
  function playbookCard(p, i) {
    const sevRaw = String(p.severity == null ? "" : p.severity).toLowerCase();
    const sev = ["critical", "high", "medium", "low"].indexOf(sevRaw) !== -1 ? sevRaw : "neutral";
    const sevLabel = sev === "neutral" ? (p.severity ? pretty(p.severity) : "Unrated") : sev.charAt(0).toUpperCase() + sev.slice(1);
    const flags = (Array.isArray(p.red_flags) ? p.red_flags : []).filter(Boolean).map(String);
    const signals = (Array.isArray(p.signals) ? p.signals : []).filter(Boolean).map(String);
    const card = el("article", {
      class: "pbook-card", "data-severity": sev, "data-playbook-id": p.id || "", "data-testid": "playbook-card",
      style: { animationDelay: Math.min(i * 40, 240) + "ms" }
    });
    card.append(el("div", { class: "pbook-top" },
      el("span", { class: "sev-pill is-" + sev }, icon(sev === "critical" || sev === "high" ? "alert" : "flag"), sevLabel),
      el("span", { class: "pbook-index", "aria-hidden": "true" }, String(i + 1).padStart(2, "0"))));
    card.append(el("h3", { class: "pbook-name" }, p.name || pretty(p.id || "Untitled playbook")));
    if (flags.length) {
      card.append(el("div", {},
        el("span", { class: "pbook-flags-label" }, "Red flags"),
        el("ul", { class: "pbook-flags" }, flags.map((f) => el("li", {}, f)))));
    }
    if (p.advice) {
      card.append(el("div", { class: "pbook-advice" },
        el("span", { class: "advice-label" }, "Advice for the customer"),
        el("p", {}, String(p.advice))));
    }
    if (signals.length) {
      card.append(el("div", { class: "pbook-signals", "aria-label": "Typical signals" }, signals.map((s) => el("span", { class: "pbook-signal" }, s))));
    }
    return card;
  }
  function renderPlaybooks() {
    const grid = $("#playbook-grid"), meta = $("#playbooks-meta");
    if (!grid) return;
    if (state.playbooksLoading) {
      grid.setAttribute("aria-busy", "true");
      if (meta) meta.textContent = "Loading library…";
      clear(grid);
      for (let i = 0; i < 3; i++) grid.append(el("div", { class: "skel skel-pbook", "aria-hidden": "true" }));
      return;
    }
    grid.setAttribute("aria-busy", "false");
    if (state.playbooksError) {
      if (meta) meta.textContent = "Unavailable";
      clear(grid).append(el("div", { class: "play-error", role: "alert" },
        icon("alert"),
        el("span", {}, "Couldn't load the playbook library — " + (state.playbooksError.message || "the API didn't answer.")),
        el("button", { type: "button", class: "btn btn-outline btn-sm", id: "playbooks-retry", "data-testid": "playbooks-retry", onclick: () => loadPlaybooks({ force: true }) }, icon("refresh"), "Retry library")));
      return;
    }
    const list = Array.isArray(state.playbooks) ? state.playbooks : [];
    if (meta) meta.textContent = list.length + (list.length === 1 ? " playbook" : " playbooks") + (state.playbooksVersion ? " · v" + state.playbooksVersion : "");
    clear(grid);
    if (!list.length) {
      grid.append(el("div", { class: "play-empty" }, icon("flag"), el("span", {}, "No playbooks are available from the server right now.")));
      return;
    }
    list.forEach((p, i) => grid.append(playbookCard(p, i)));
  }

  /* ------------------------------------------------------------------ copilot */
  function syncAskButton() {
    const input = $("#copilot-input"), ask = $("#copilot-ask");
    if (!input || !ask) return;
    const empty = !input.value.trim();
    ask.disabled = state.copilot.loading || empty || state.resetting || state.seeding;
    ask.classList.toggle("is-busy", state.copilot.loading);
  }
  function updateCopilotContext() {
    const toggle = $("#copilot-case-toggle"), label = $("#copilot-case-label"), note = $("#copilot-context-note");
    if (!toggle || !label) return;
    const c = (state.caseData && state.selectedId && state.caseData.case_id === state.selectedId) ? state.caseData : null;
    if (!c) {
      toggle.disabled = true;
      toggle.checked = false;
      label.textContent = "no case selected";
      if (note) note.textContent = "Portfolio summary only until a case is selected.";
      return;
    }
    toggle.disabled = !!state.copilot.loading;
    toggle.checked = !!state.copilot.useCase;
    label.textContent = toggle.checked ? (c.payee_name || c.payee_vpa || c.case_id) : "portfolio only";
    if (note) note.textContent = toggle.checked ? "Answers will include this case's facts alongside the portfolio." : "Answers will use the portfolio summary only.";
  }
  function renderCopilotChips() {
    const wrap = $("#copilot-chips");
    if (!wrap) return;
    let chips = (Array.isArray(state.copilot.chips) && state.copilot.chips.length ? state.copilot.chips : DEFAULT_QUESTIONS).slice(0, 3);
    clear(wrap);
    chips.forEach((q) => {
      wrap.append(el("button", { type: "button", class: "ask-chip", "data-question": q, "data-testid": "copilot-chip", disabled: state.copilot.loading }, q));
    });
  }
  function copilotPlaceholder() {
    return el("div", { class: "ask-placeholder", id: "copilot-placeholder" },
      el("span", { class: "ask-placeholder-icon", "aria-hidden": "true" }, icon("bot")),
      el("div", {},
        el("p", { class: "ask-placeholder-title" }, "Ask the desk."),
        el("p", { class: "ask-placeholder-text" }, "Try one of the suggested questions, or ask about exposure, holds, outcomes or the selected case. Answers cite the evidence they used.")));
  }
  function renderCopilot() {
    const root = $("#copilot-result");
    if (!root) return;
    const cp = state.copilot;
    if (cp.loading) {
      clear(root).append(el("div", { class: "ask-loading", role: "status" }, el("span", { class: "spinner", "aria-hidden": "true" }), el("span", {}, "Reading the live facts snapshot…")));
      return;
    }
    if (cp.error) {
      const err = cp.error;
      clear(root).append(el("div", { class: "ask-error", id: "copilot-error", role: "alert" },
        icon("alert"),
        el("div", { class: "ask-error-body" },
          el("span", {}, "Couldn't answer that question. " + (err.message || "The copilot request failed.") + " No answer is shown rather than a guess."),
          el("button", { type: "button", class: "btn btn-outline btn-sm", id: "copilot-retry", "data-testid": "copilot-retry", onclick: () => submitCopilot(err.question) }, icon("refresh"), "Try again"))));
      return;
    }
    const r = cp.result;
    if (!r) { clear(root).append(copilotPlaceholder()); return; }
    const isLLM = r.source === "llm";
    const badge = el("span", { class: "src-badge " + (isLLM ? "is-llm" : "is-det"), id: "copilot-source", "data-testid": "copilot-source", "data-source": r.source, title: isLLM ? "Written by the configured LLM from the facts snapshot" : "Written by the deterministic template (no LLM needed)" }, icon(isLLM ? "spark" : "shield-check"), isLLM ? "LLM-assisted" : "Deterministic");
    const meta = el("div", { class: "ask-answer-meta" },
      badge,
      el("span", { class: "ask-meta-item", id: "copilot-model", title: r.model ? "Model: " + r.model : "Model not reported" }, icon("bot"), r.model || (isLLM ? "model not reported" : "template")),
      el("span", { class: "ask-meta-dot", "aria-hidden": "true" }),
      el("span", { class: "ask-meta-item", id: "copilot-latency", title: "Server-side answer latency" }, icon("clock"), r.latency_ms != null ? fmtMs(r.latency_ms) : "—"),
      el("span", { class: "ask-meta-dot", "aria-hidden": "true" }),
      el("span", { class: "ask-meta-item", id: "copilot-context-used", title: "What the answer was grounded in" }, icon("doc"), r.caseName ? "Context: " + r.caseName : "Context: portfolio only"));
    const paras = splitParagraphs(r.answer);
    const textNode = el("div", { class: "ask-text", id: "copilot-answer" }, (paras.length ? paras : [r.answer || "The copilot returned no answer text."]).map((p) => el("p", {}, p)));
    const evItems = r.evidence.map((e) => el("li", {}, e));
    const evidence = el("div", { class: "ask-evidence", id: "copilot-evidence", "data-testid": "copilot-evidence" },
      el("div", { class: "ask-ev-title" }, icon("link"), "Evidence used"),
      evItems.length ? el("ul", { class: "ask-ev-list" }, evItems) : el("p", { class: "ask-placeholder-text" }, "No evidence items were returned with this answer."));
    const foot = el("div", { class: "ask-foot" }, icon(isLLM ? "spark" : "shield-check"),
      el("span", {}, "Grounded in a compact facts snapshot" + (r.caseName ? " plus the selected case" : "") + ". Answers never change a decision or case status."));
    clear(root).append(el("div", { class: "ask-answer" },
      el("p", { class: "ask-q" }, r.question),
      meta, textNode, evidence, foot));
  }
  async function submitCopilot(raw) {
    if (state.copilot.loading || state.resetting || state.seeding) return;
    const input = $("#copilot-input");
    const q = String(raw != null ? raw : (input ? input.value : "")).trim();
    if (!q) { if (input) { try { input.focus(); } catch (e) {} } return; }
    if (input) input.value = q;
    const toggle = $("#copilot-case-toggle");
    const c = (state.caseData && state.selectedId && state.caseData.case_id === state.selectedId) ? state.caseData : null;
    const caseId = (toggle && toggle.checked && c) ? c.case_id : null;
    state.copilot.lastQuestion = q;
    state.copilot.lastCaseId = caseId;
    state.copilot.loading = true;
    state.copilot.error = null;
    syncAskButton();
    updateCopilotContext();
    $$("#copilot-chips .ask-chip").forEach((ch) => { ch.disabled = true; });
    renderCopilot();
    try {
      const res = await api("/api/copilot/ask", { method: "POST", body: { question: q, case_id: caseId }, timeout: 45000 });
      if (!res || typeof res !== "object") throw new ApiError("The copilot returned an empty response.", 0);
      const src = String(res.source == null ? "" : res.source).toLowerCase();
      const evidence = Array.isArray(res.evidence) ? res.evidence.filter((x) => x != null).map(String) : [];
      const suggested = Array.isArray(res.suggested_questions) ? res.suggested_questions.filter((x) => typeof x === "string" && x.trim()).slice(0, 3) : [];
      state.copilot.result = {
        question: q,
        answer: String(res.answer == null ? "" : res.answer).trim() || "The copilot returned no answer text.",
        source: src === "llm" ? "llm" : "deterministic",
        model: res.model ? String(res.model) : "",
        latency_ms: num(res.latency_ms, null),
        evidence: evidence,
        caseName: caseId ? (c.payee_name || c.payee_vpa || c.case_id) : null
      };
      state.copilot.error = null;
      if (suggested.length) state.copilot.chips = suggested;
      state.copilot.loading = false;
      if (input) input.value = "";
      renderCopilotChips();
      syncAskButton();
      renderCopilot();
      updateCopilotContext();
      announce("Copilot answered. Source: " + (state.copilot.result.source === "llm" ? "LLM" : "deterministic") + ".");
    } catch (e) {
      state.copilot.loading = false;
      state.copilot.error = { message: e && e.message ? e.message : "The copilot request failed.", question: q, caseId: caseId, status: e && e.status ? e.status : 0 };
      renderCopilotChips();
      syncAskButton();
      renderCopilot();
      updateCopilotContext();
      announce("Copilot request failed.");
    }
  }

  /* ------------------------------------------------------------------ keyboard / nav helpers */
  function focusRow(delta) {
    const rows = $$("#case-list .case-row");
    if (!rows.length) return;
    const idx = rows.indexOf(document.activeElement);
    let next = idx === -1 ? 0 : idx + delta;
    if (next < 0) next = 0;
    if (next >= rows.length) next = rows.length - 1;
    rows[next].focus();
  }
  function updateNavActive() {
    const links = $$(".topnav-link");
    if (!links.length) return;
    const ids = ["workspace", "intelligence", "playbooks", "ask"];
    let active = "workspace";
    ids.forEach((id) => {
      const n = document.getElementById(id);
      if (!n) return;
      const top = n.getBoundingClientRect().top + window.scrollY - 170;
      if (top <= window.scrollY) active = id;
    });
    links.forEach((a) => {
      const on = a.getAttribute("data-nav") === active;
      a.classList.toggle("is-active", on);
      if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }
  let navRaf = null;
  function onScroll() {
    if (navRaf) return;
    navRaf = window.requestAnimationFrame(() => { navRaf = null; updateNavActive(); });
  }

  /* ------------------------------------------------------------------ wiring */
  function wire() {
    // header
    const seedBtn = $("#seed-btn");
    if (seedBtn) seedBtn.addEventListener("click", () => seedPortfolio({ auto: false }));
    const resetBtn = $("#reset-btn");
    if (resetBtn) resetBtn.addEventListener("click", () => resetPortfolio());
    const retryBtn = $("#retry-btn");
    if (retryBtn) retryBtn.addEventListener("click", retryPortfolio);

    // pipeline search + filters + rows
    const search = $("#case-search");
    if (search) {
      search.addEventListener("input", () => { state.search = search.value || ""; renderCaseList(); });
      search.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && search.value) {
          ev.preventDefault();
          search.value = "";
          state.search = "";
          renderCaseList();
        }
      });
    }
    const filters = $("#case-filters");
    if (filters) {
      filters.addEventListener("click", (ev) => {
        const chip = ev.target.closest ? ev.target.closest(".filter-chip") : null;
        if (!chip) return;
        const f = chip.getAttribute("data-filter");
        if (!f || !FILTER_GROUPS.hasOwnProperty(f)) return;
        if (state.filter === f) return;
        state.filter = f;
        renderCaseList();
      });
    }
    const listEl = $("#case-list");
    if (listEl) {
      listEl.addEventListener("click", (ev) => {
        const row = ev.target.closest ? ev.target.closest(".case-row") : null;
        if (!row) return;
        selectCase(row.getAttribute("data-case-id"), { userInitiated: true });
      });
      listEl.addEventListener("keydown", (ev) => {
        const row = ev.target.closest ? ev.target.closest(".case-row") : null;
        if (!row) return;
        if (ev.key === "ArrowDown") { ev.preventDefault(); focusRow(1); }
        else if (ev.key === "ArrowUp") { ev.preventDefault(); focusRow(-1); }
        else if (ev.key === "Home") { ev.preventDefault(); const rows = $$("#case-list .case-row"); if (rows.length) rows[0].focus(); }
        else if (ev.key === "End") { ev.preventDefault(); const rows = $$("#case-list .case-row"); if (rows.length) rows[rows.length - 1].focus(); }
      });
    }

    // dialog
    const dlg = $("#confirm-dialog");
    const accept = $("#confirm-accept"), cancel = $("#confirm-cancel");
    if (accept) accept.addEventListener("click", () => settleConfirm(true));
    if (cancel) cancel.addEventListener("click", () => settleConfirm(false));
    if (dlg) {
      dlg.addEventListener("cancel", (ev) => { ev.preventDefault(); settleConfirm(false); });
      dlg.addEventListener("click", (ev) => { if (ev.target === dlg) settleConfirm(false); });
    }

    // copilot
    const form = $("#copilot-form");
    if (form) form.addEventListener("submit", (ev) => { ev.preventDefault(); submitCopilot(); });
    const input = $("#copilot-input");
    if (input) input.addEventListener("input", syncAskButton);
    const chips = $("#copilot-chips");
    if (chips) {
      chips.addEventListener("click", (ev) => {
        const chip = ev.target.closest ? ev.target.closest(".ask-chip") : null;
        if (!chip || chip.disabled) return;
        const q = chip.getAttribute("data-question") || chip.textContent.trim();
        submitCopilot(q);
      });
    }
    const toggle = $("#copilot-case-toggle");
    if (toggle) toggle.addEventListener("change", () => {
      state.copilot.useCase = !!toggle.checked;
      updateCopilotContext();
    });

    // footer + nav + shortcuts
    const back = $("#back-to-top");
    if (back) back.addEventListener("click", (ev) => {
      ev.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" });
      const brand = $(".brand");
      if (brand) { try { brand.focus({ preventScroll: true }); } catch (e) {} }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "/" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const t = ev.target;
      const tag = t && t.tagName ? t.tagName.toLowerCase() : "";
      const editable = t && (t.isContentEditable || tag === "input" || tag === "textarea" || tag === "select");
      if (editable || state.dialogOpen) return;
      const s = $("#case-search");
      if (!s) return;
      ev.preventDefault();
      try { s.focus(); if (s.select) s.select(); } catch (e) {}
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    window.addEventListener("online", () => { if (!state.dialogOpen) refreshPortfolio({ poll: true }); });
    window.addEventListener("offline", () => { if (!state.cases.length) return; state.connError = { message: "The browser is offline.", status: 0, at: new Date() }; renderConnBanner(); renderHealth(); renderHeaderMeta(); });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        tickHoldCountdowns();
        tickAges();
        if (!state.dialogOpen && !state.busyAction && !state.seeding && !state.resetting) refreshPortfolio({ poll: true });
      }
    });
  }

  /* ------------------------------------------------------------------ boot + timers */
  function boot() {
    wire();
    state.copilot.chips = DEFAULT_QUESTIONS.slice();
    renderCopilotChips();
    syncAskButton();
    updateCopilotContext();
    renderHeaderMeta();
    updateNavActive();
    loadPlaybooks();
    refreshPortfolio({ initial: true });
    setInterval(tickHoldCountdowns, 1000);
    setInterval(tickAges, 30000);
    setInterval(pollTick, 5000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
