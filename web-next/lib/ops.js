/* Kavach · Trust Operations — shared client helpers (pure functions + fetch wrapper). */

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status || 0;
  }
}

export async function api(path, opts) {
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
        credentials: "same-origin",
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
      const msg = d ? String(d) : (res.status === 404 ? "Not found." : res.status === 409 ? "That action isn't available right now." : "Request failed (HTTP " + res.status + ").");
      throw new ApiError(msg, res.status);
    }
    if (data == null) throw new ApiError("The API returned an empty response.", res.status || 0);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ labels */
export const STATUS = {
  in_review: { label: "In review", cls: "review" },
  held: { label: "Held", cls: "held" },
  blocked: { label: "Blocked", cls: "blocked" },
  released: { label: "Released", cls: "released" },
  released_after_hold: { label: "Released after hold", cls: "released" },
  cancelled_hold: { label: "Hold cancelled", cls: "cancelled" },
  reported: { label: "Reported", cls: "reported" },
  failed: { label: "Failed", cls: "failed" },
};

export const FILTERS = [
  { key: "all", label: "All" },
  { key: "open", label: "Open / held" },
  { key: "blocked", label: "Blocked" },
  { key: "released", label: "Released" },
  { key: "reported", label: "Reported" },
  { key: "cancelled", label: "Hold cancelled" },
];

export const FILTER_GROUPS = {
  all: null,
  open: ["in_review", "held"],
  blocked: ["blocked"],
  released: ["released", "released_after_hold"],
  reported: ["reported"],
  cancelled: ["cancelled_hold"],
};

export const BAND_LABEL = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };
export const BAND_KEYS = ["low", "medium", "high", "critical"];

export const SHORT_TYPO = {
  digital_arrest: "Digital arrest",
  kyc_remote_access: "Fake KYC / remote access",
  task_reward: "Task / reward scam",
  investment: "Investment / job scam",
  impersonation: "Family / friend impersonation",
  biller_spoof: "Utility / biller impersonation",
  unknown: "No strong playbook match",
};

export const SIGNAL_LABELS = {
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
  job_task_reward: "Task / reward offer",
};

export const GRAPH_SIGNAL_LABELS = {
  payer_diversity: "Many unrelated payers",
  new_account: "New account",
  prior_reports: "Prior fraud reports",
  verified_merchant: "Verified merchant",
  repeat_beneficiary: "Repeat beneficiary",
};

export const ACTION_LABEL = {
  block_and_alert: "Block & alert",
  hold: "Hold for review",
  release: "Release",
  cancel_hold: "Hold cancelled",
  release_hold: "Hold released",
  report: "Reported",
  voice_check: "Voice check",
};

export const EVENT_LABEL = {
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
  voice_check_completed: "Voice check completed",
};

export const AGENT_ICONS = {
  risk: "graph", graph: "link", pattern: "flag", conversation: "chat",
  guardian: "shield-check", case: "doc", policy: "scale", planner: "eye", brief: "doc",
};

export const DEFAULT_QUESTIONS = [
  "What is our biggest exposure right now?",
  "Which cases need an analyst decision right now?",
  "How is the risk model performing on this portfolio?",
];

export const RESOLVE_FALLBACK = {
  cancel_hold: "Hold cancelled. The money stays in the account.",
  release_hold: "Hold released. The payment will be released.",
  report: "Case reported for investigation.",
};

export const ACTION_VERB = {
  cancel_hold: "cancel the hold",
  release_hold: "release the hold",
  report: "report the case",
  alert: "send the alert",
  brief: "generate the brief",
};

export const ACTION_NOTE = {
  held: "Held — cancel keeps the money in the account, release lets the payment through, and report escalates.",
  blocked: "Blocked — report escalates the case for investigation; hold actions don't apply to a blocked payment.",
  released: "Released — no open hold. You can still report this payment if new fraud evidence appears.",
  released_after_hold: "Released after hold — reporting is still available if new evidence appears.",
  reported: "Reported — the case is closed for lifecycle actions; alert and brief remain available.",
  cancelled_hold: "Hold cancelled — the money stayed in the account; the case is closed for lifecycle actions.",
  in_review: "Still in review — lifecycle actions unlock once the adaptive check concludes.",
  failed: "Provider failure — no lifecycle action is available for this case.",
};

/* ------------------------------------------------------------------ primitives */
export function num(x, d) {
  const v = typeof x === "number" ? x : (typeof x === "string" && x.trim() !== "" ? Number(x) : NaN);
  return isFinite(v) ? v : (d === undefined ? null : d);
}
export function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
export function trimNum(n, digits) { return String(parseFloat(Number(n).toFixed(digits == null ? 2 : digits))); }
export function parseTs(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isFinite(v.getTime()) ? v.getTime() : null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  const t = Date.parse(String(v));
  return isFinite(t) ? t : null;
}
export function toDate(v) { const t = parseTs(v); return t == null ? null : new Date(t); }
const pad2 = (n) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtClock(v) { const d = toDate(v); return d ? pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : "—"; }
export function fmtClockSec(d) {
  if (!(d instanceof Date) || !isFinite(d.getTime())) return "—";
  return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
}
export function fmtDateTime(v) {
  const d = toDate(v);
  return d ? d.getDate() + " " + MONTHS[d.getMonth()] + ", " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : "—";
}
export function relAge(v, nowMs) {
  const t = parseTs(v);
  if (t == null) return "—";
  const now = nowMs == null ? Date.now() : nowMs;
  const s = Math.max(0, (now - t) / 1000);
  if (s < 45) return "just now";
  if (s < 90) return "1m ago";
  const m = Math.floor(s / 60);
  if (m < 60) return m + "m ago";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h ago";
  return Math.floor(h / 24) + "d ago";
}
export function inr(a) {
  const n = num(a, null);
  if (n == null) return "—";
  try { return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 }); } catch (e) { return "₹" + String(n); }
}
export function inrCompact(a) {
  const n = num(a, null);
  if (n == null) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e7) return "₹" + trimNum(n / 1e7, 2) + " Cr";
  if (abs >= 1e5) return "₹" + trimNum(n / 1e5, 2) + " L";
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
export function pct(p) {
  const n = num(p, null);
  if (n == null) return "—";
  const v = n <= 1 ? n * 100 : n;
  const r = Math.round(v);
  if (r >= 100 && v < 100) return ">99%";
  if (r <= 0 && v > 0) return "<1%";
  return clamp(r, 0, 100) + "%";
}
export function fmtMs(ms) {
  const n = num(ms, null);
  if (n == null || n < 0) return "—";
  if (n < 10) return trimNum(n, 1) + " ms";
  if (n < 1000) return Math.round(n) + " ms";
  if (n < 60000) return trimNum(n / 1000, 2) + " s";
  return trimNum(n / 60000, 1) + " min";
}
export function pretty(v) {
  const s = String(v == null ? "" : v).replace(/[_-]+/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").trim();
  if (!s) return "—";
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function splitParagraphs(text) {
  const s = String(text == null ? "" : text).replace(/\r\n/g, "\n").trim();
  if (!s) return [];
  return s.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}
export function fmtDuration(seconds) {
  const s = num(seconds, 0);
  if (s == null || s <= 0) return "";
  if (s < 60) return Math.round(s) + " sec";
  const m = Math.floor(s / 60);
  if (m < 60) return m + " min" + (s % 60 ? " " + Math.round(s % 60) + " sec" : "");
  return Math.floor(m / 60) + "h " + pad2(m % 60) + "m";
}
export function fmtCountdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? h + ":" + pad2(m) + ":" + pad2(sec) : pad2(m) + ":" + pad2(sec);
}
export function holdText(atMs, format, now) {
  const diff = atMs - (now == null ? Date.now() : now);
  const expired = diff <= 0;
  const cd = fmtCountdown(diff);
  if (format === "pill") return expired ? "Hold SLA · window elapsed" : "Hold SLA · " + cd + " left";
  if (format === "compact") return expired ? "window elapsed" : cd + " left";
  return expired ? "elapsed" : cd;
}
export function bandOf(p) {
  const n = num(p, 0);
  return n < 0.3 ? "low" : n < 0.6 ? "medium" : n < 0.85 ? "high" : "critical";
}
export function holdDeadline(c, policy) {
  if (!c || c.status !== "held") return null;
  let ms = parseTs(c.hold_expires_at);
  let estimated = false;
  if (ms == null) {
    const base = parseTs(c.created_at);
    const mins = num(c.decision && c.decision.hold_minutes, num(policy && policy.hold_minutes, null));
    if (base != null && mins != null && mins > 0) { ms = base + mins * 60000; estimated = true; }
  }
  return ms == null ? null : { ms, iso: new Date(ms).toISOString(), estimated };
}

/* ------------------------------------------------------------------ domain helpers */
export function statusLabel(st) { return (STATUS[st] && STATUS[st].label) || pretty(st || "unknown"); }
export function typologyLabel(t, playbooks) {
  if (!t) return "Unclassified";
  if (Array.isArray(playbooks)) {
    const p = playbooks.find((x) => x && x.id === t);
    if (p && p.name) return p.name;
  }
  return SHORT_TYPO[t] || pretty(t);
}
export function typologyRowLabel(t, playbooks) {
  if (!t) return "Unclassified";
  return SHORT_TYPO[t] || typologyLabel(t, playbooks);
}
export function typologyForCase(c, playbooks) {
  return (c && c.playbook && c.playbook.name) || typologyLabel(c && c.typology, playbooks);
}
export function decisionClass(action) {
  return (action === "block_and_alert" || action === "hold" || action === "release") ? action : "other";
}
export function decisionIcon(action) {
  if (action === "release") return "shield-check";
  if (action === "hold") return "clock";
  if (action === "block_and_alert") return "shield-alert";
  return "scale";
}
export function agentStatusInfo(status) {
  const s = String(status == null ? "" : status).toLowerCase();
  if (/complete|done|finished|pass|ok\b/.test(s)) return { label: "Complete", cls: "is-ok", icon: "check" };
  if (/block|fail|error|reject|deny|halt/.test(s)) return { label: pretty(s), cls: "is-danger", icon: "x" };
  if (/flag|warn|review|caution|partial/.test(s)) return { label: pretty(s), cls: "is-warn", icon: "alert" };
  if (/run|active|pending|thinking|queued/.test(s)) return { label: pretty(s), cls: "is-conv", icon: "clock" };
  return { label: s ? pretty(s) : "Recorded", cls: "is-neutral", icon: "check" };
}
export function trustLevelInfo(level) {
  const l = String(level == null ? "" : level).toLowerCase();
  if (!l || l === "unknown" || l === "unrated") return { label: "Unknown", cls: "is-neutral" };
  if (/trusted|known|verified|safe|low|good/.test(l)) return { label: pretty(l), cls: "is-ok" };
  if (/risky|high|danger|mule|fraud|blocked/.test(l)) return { label: pretty(l), cls: "is-danger" };
  if (/medium|moderate|caution|watch|new|unverified/.test(l)) return { label: pretty(l), cls: "is-warn" };
  return { label: pretty(l), cls: "is-neutral" };
}
export function alertStatusInfo(status) {
  const s = String(status == null ? "" : status).toLowerCase();
  if (/simulat/.test(s)) return { label: "Simulated", cls: "is-sim" };
  if (/sent|deliver|ok|success/.test(s)) return { label: pretty(s), cls: "is-ok" };
  if (/fail|error|bounce/.test(s)) return { label: pretty(s), cls: "is-danger" };
  return { label: s ? pretty(s) : "Recorded", cls: "is-neutral" };
}
export function seqLabel(seqs) {
  const nums = (Array.isArray(seqs) ? seqs : []).map((x) => Number(x)).filter((x) => isFinite(x)).sort((a, b) => a - b);
  if (!nums.length) return "—";
  const uniq = Array.from(new Set(nums));
  const contiguous = uniq.every((v, i) => i === 0 || v === uniq[i - 1] + 1);
  if (uniq.length >= 3 && contiguous) return "seq " + uniq[0] + "–" + uniq[uniq.length - 1] + " (" + uniq.length + " events)";
  return "seq " + uniq.slice(0, 8).join(", ") + (uniq.length > 8 ? " …" : "");
}
export function actionsFor(status) {
  const s = status || "";
  return {
    cancel_hold: s === "held",
    release_hold: s === "held",
    report: ["held", "blocked", "released", "released_after_hold"].indexOf(s) !== -1,
    alert: true,
    brief: true,
  };
}
export function actionTitle(action, status, enabled) {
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
export function hasBriefContent(b) {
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
export function rowSig(row) {
  if (!row) return "";
  return [row.case_id || "", row.status || "", row.updated_at || "", row.alerts_count == null ? "" : row.alerts_count, row.resolution ? JSON.stringify(row.resolution) : "", row.headline || "", row.amount == null ? "" : row.amount, row.risk_score == null ? "" : row.risk_score, row.action || ""].join("|");
}
export function rowSigFromCase(c) {
  if (!c) return "";
  return [c.case_id || "", c.status || "", c.updated_at || "", Array.isArray(c.alerts) ? c.alerts.length : "", c.resolution ? JSON.stringify(c.resolution) : "", c.headline || "", c.amount == null ? "" : c.amount, c.risk_score == null ? "" : c.risk_score, c.action || ""].join("|");
}
export function filterCounts(cases) {
  const counts = { all: cases.length, open: 0, blocked: 0, released: 0, reported: 0, cancelled: 0 };
  cases.forEach((c) => {
    if (!c) return;
    ["open", "blocked", "released", "reported", "cancelled"].forEach((key) => {
      if (FILTER_GROUPS[key].indexOf(c.status) !== -1) counts[key]++;
    });
  });
  return counts;
}
export function filteredCases(cases, filter, search, playbooks) {
  const group = FILTER_GROUPS[filter];
  const raw = String(search || "").trim().toLowerCase();
  const terms = raw ? raw.split(/\s+/).filter(Boolean) : [];
  return cases.filter((c) => {
    if (!c) return false;
    if (group && group.indexOf(c.status) === -1) return false;
    if (!terms.length) return true;
    const hay = [c.payee_name, c.payee_vpa, c.user_name, c.case_id, c.payment_id, c.typology, typologyRowLabel(c.typology, playbooks), c.headline, c.action, c.band, c.status, c.status ? statusLabel(c.status) : "", String(c.amount == null ? "" : c.amount), inr(c.amount)].join(" ").toLowerCase();
    return terms.every((t) => hay.indexOf(t) !== -1);
  });
}
export function healthParts(h) {
  const x = h || {};
  const llm = x.llm && typeof x.llm === "object" ? x.llm : {};
  const prov = x.provider && typeof x.provider === "object" ? x.provider : {};
  const modeRaw = x.mode != null ? x.mode : (llm.mode != null ? llm.mode : (prov.mode != null ? prov.mode : ""));
  const mode = String(modeRaw || "");
  const lastModel = x.last_model != null ? x.last_model : (llm.last_model != null ? llm.last_model : (prov.last_model != null ? prov.last_model : ""));
  let chain = [];
  if (Array.isArray(llm.chain)) chain = llm.chain;
  else if (Array.isArray(prov.chain)) chain = prov.chain;
  else if (Array.isArray(x.providers && x.providers.chain)) chain = x.providers.chain;
  return { mode, lastModel: lastModel ? String(lastModel) : "", chain: chain.map(String), status: x.status ? String(x.status) : "" };
}
