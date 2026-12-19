#!/usr/bin/env node
/**
 * Kavach V2 browser E2E smoke — real Chrome, driven by playwright-core.
 *
 * What it does
 *   1. Spawns the real app (python app.py) on a spare port (default 8002) with
 *      KAVACH_OFFLINE=1 and throw-away audit/case SQLite DBs, or attaches to an
 *      already-running server with --url / KAVACH_E2E_URL.
 *   2. Customer flow on "/": grocery -> release success; digital arrest -> voice
 *      check -> red-team reply blocked by the guardrail (G1) -> answer through ->
 *      payment blocked + trusted-contact alert.
 *   3. Trust Operations flow on "/ops.html": seed the 6-case portfolio, KPI/case
 *      list/playbooks render, select the held case, generate the deterministic
 *      brief, alert the trusted contact, cancel the hold, ask the copilot.
 *   4. Asserts zero console errors / page errors / failed HTTP resources and no
 *      horizontal overflow at 1440x900; saves screenshots under docs/screenshots/.
 *   5. Always stops the server it spawned and removes its temp DB directory.
 *
 * Usage
 *   node scripts/e2e_smoke.mjs                 # spawn server on :8002 (Windows/macOS/Linux)
 *   node scripts/e2e_smoke.mjs --url http://127.0.0.1:8000   # use a running server
 *   node scripts/e2e_smoke.mjs --headed        # watch the browser
 *   node scripts/e2e_smoke.mjs --chrome "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
 *
 * Requires playwright-core installed under .qa/ (npm install --prefix .qa) and a real
 * Chrome/Chromium binary. No browser download, no secrets, no network beyond loopback.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const QA_DIR = path.join(ROOT, ".qa");
const SHOTS = path.join(ROOT, "docs", "screenshots");
const SERVER_LOG = path.join(QA_DIR, "e2e-server.log");
const RESULT_PATH = path.join(QA_DIR, "e2e-result.json");
const require = createRequire(import.meta.url);

const argv = process.argv.slice(2);
const flag = (name) => argv.includes("--" + name);
const opt = (name, fallback) => {
  const index = argv.indexOf("--" + name);
  return index >= 0 && argv[index + 1] && !argv[index + 1].startsWith("--") ? argv[index + 1] : fallback;
};

const EXTERNAL_URL = opt("url", process.env.KAVACH_E2E_URL || "");
const PORT = Number(opt("port", process.env.KAVACH_E2E_PORT || "8002"));
const HEADED = flag("headed");
const BASE = (EXTERNAL_URL || "http://127.0.0.1:" + PORT).replace(/\/$/, "");
const VIEWPORT = { width: 1440, height: 900 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(fn, { timeout = 15000, interval = 120, label = "condition" } = {}) {
  const deadline = Date.now() + timeout;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(interval);
  }
  throw new Error("timed out after " + timeout + "ms waiting for " + label +
    (lastError ? " (last error: " + lastError.message + ")" : ""));
}

function chromePath() {
  const candidates = [
    opt("chrome", process.env.KAVACH_CHROME_PATH || ""),
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe") : "",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

function pythonPath() {
  const candidates = [
    opt("python", process.env.KAVACH_E2E_PYTHON || ""),
    path.join(ROOT, ".venv", "Scripts", "python.exe"),
    path.join(ROOT, ".venv", "bin", "python"),
    "python",
    "python3",
  ].filter(Boolean);
  return candidates.find((candidate) => candidate === "python" || candidate === "python3" || existsSync(candidate)) || "python";
}

async function fetchJson(pathname, options = {}) {
  const response = await fetch(BASE + pathname, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) throw new Error("HTTP " + response.status + " " + pathname + ": " + text.slice(0, 200));
  return body;
}

/* ------------------------------------------------------------------ server lifecycle */
let serverProc = null;
let serverLog = null;
let tempDir = null;

async function waitHealthy(timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  let last = "";
  while (Date.now() < deadline) {
    if (serverProc && serverProc.exitCode !== null) {
      let log = "";
      try { log = readFileSync(SERVER_LOG, "utf8").slice(-2500); } catch { /* ignore */ }
      throw new Error("server exited early (code " + serverProc.exitCode + "):\n" + log);
    }
    try {
      const response = await fetch(BASE + "/api/health");
      if (response.ok) {
        const body = await response.json();
        if (body && body.status === "ok") return body;
      }
      last = "HTTP " + response.status;
    } catch (error) {
      last = error.message;
    }
    await sleep(300);
  }
  throw new Error("server at " + BASE + " did not become healthy: " + last);
}

async function startServer() {
  if (EXTERNAL_URL) {
    await waitHealthy(8000);
    console.log("Using existing server: " + BASE);
    return;
  }
  tempDir = mkdtempSync(path.join(tmpdir(), "kavach-e2e-"));
  mkdirSync(QA_DIR, { recursive: true });
  serverLog = createWriteStream(SERVER_LOG, { flags: "w" });
  const env = {
    ...process.env,
    KAVACH_OFFLINE: "1",
    KAVACH_AUDIT_DB: path.join(tempDir, "audit.db"),
    KAVACH_CASES_DB: path.join(tempDir, "cases.db"),
    KAVACH_RATE_LIMIT_PER_MIN: "0",
    KAVACH_OPERATOR_KEY: "",
    KAVACH_LLM_TIMEOUT_S: "2",
    PYTHONUTF8: "1",
  };
  const python = pythonPath();
  serverProc = spawn(python, ["app.py", "--port", String(PORT)], {
    cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
  });
  serverProc.stdout.pipe(serverLog, { end: false });
  serverProc.stderr.pipe(serverLog, { end: false });
  serverProc.on("error", (error) => { try { serverLog.write("spawn error: " + error.message + "\n"); } catch { /* ignore */ } });
  console.log("Spawned " + python + " app.py --port " + PORT + " (offline, temp DBs in " + tempDir + ")");
  await waitHealthy();
}

async function stopServer() {
  if (serverProc && serverProc.exitCode === null) {
    serverProc.kill();
    try {
      await Promise.race([once(serverProc, "exit"), sleep(6000)]);
    } catch { /* ignore */ }
    if (serverProc.exitCode === null) {
      try {
        if (process.platform === "win32") {
          spawn("taskkill", ["/pid", String(serverProc.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
        } else {
          serverProc.kill("SIGKILL");
        }
      } catch { /* ignore */ }
      await sleep(800);
    }
  }
  if (serverLog) { try { serverLog.end(); } catch { /* ignore */ } }
  if (tempDir) { try { rmSync(tempDir, { recursive: true, force: true }); } catch { /* ignore */ } }
}

/* ------------------------------------------------------------------ page instrumentation */
function watchPage(page, bucket) {
  page.on("console", (msg) => {
    if (msg.type() === "error") bucket.console.push(msg.text());
  });
  page.on("pageerror", (error) => bucket.pageErrors.push(String((error && error.stack) || error)));
  page.on("response", (response) => {
    const status = response.status();
    if (status >= 400 && !response.url().startsWith("data:")) bucket.http.push(status + " " + response.url());
  });
}

async function pageOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return {
      innerWidth: window.innerWidth,
      clientWidth: doc.clientWidth,
      docScrollWidth: doc.scrollWidth,
      bodyScrollWidth: body ? body.scrollWidth : 0,
      scrollHeight: Math.max(doc.scrollHeight, body ? body.scrollHeight : 0),
    };
  });
}

function assertNoOverflow(label, metrics) {
  const widest = Math.max(metrics.docScrollWidth, metrics.bodyScrollWidth);
  assert(widest <= metrics.clientWidth + 1,
    label + ": horizontal overflow at 1440x900 — scrollWidth " + widest + " > clientWidth " + metrics.clientWidth +
    " (innerWidth " + metrics.innerWidth + ")");
  return "scrollWidth " + widest + " <= clientWidth " + metrics.clientWidth;
}

function assertClean(label, bucket) {
  const problems = [];
  if (bucket.console.length) problems.push("console errors: " + JSON.stringify(bucket.console));
  if (bucket.pageErrors.length) problems.push("page errors: " + JSON.stringify(bucket.pageErrors));
  if (bucket.http.length) problems.push("HTTP >= 400: " + JSON.stringify(bucket.http));
  assert(problems.length === 0, label + ": " + problems.join(" | "));
  return "0 console errors, 0 page errors, 0 failed resources";
}

/* ------------------------------------------------------------------ flow helpers */
async function visible(page, selector) {
  return page.evaluate((sel) => {
    const node = document.querySelector(sel);
    if (!node) return false;
    const style = window.getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    return !node.hidden && style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  }, selector);
}

async function count(page, selector) {
  return page.locator(selector).count();
}

async function textOf(page, selector) {
  const node = page.locator(selector).first();
  await node.waitFor({ state: "attached", timeout: 8000 });
  return (await node.innerText()).trim();
}

async function screenshot(page, name, { fullPage = false } = {}) {
  mkdirSync(SHOTS, { recursive: true });
  const target = path.join(SHOTS, name);
  await page.screenshot({ path: target, fullPage, animations: "disabled" });
  return { name, file: target, bytes: statSync(target).size };
}

/* ------------------------------------------------------------------ main */
async function main() {
  mkdirSync(SHOTS, { recursive: true });
  mkdirSync(QA_DIR, { recursive: true });
  const results = [];
  const artifacts = { screenshots: [], flows: { customer: {}, ops: {} }, console: {} };
  let browser = null;
  let context = null;
  let failureIndex = 0;

  const step = async (name, fn) => {
    const started = Date.now();
    try {
      const detail = await fn();
      results.push({ name, ok: true, ms: Date.now() - started, detail: detail || "" });
      console.log("PASS  " + name + (detail ? "  — " + detail : ""));
      return true;
    } catch (error) {
      failureIndex += 1;
      const message = error && error.message ? error.message : String(error);
      results.push({ name, ok: false, ms: Date.now() - started, detail: message });
      console.log("FAIL  " + name + "  — " + message.split("\n")[0]);
      try {
        const pages = context ? context.pages() : [];
        if (pages.length) {
          const target = path.join(QA_DIR, "e2e-failure-" + failureIndex + ".png");
          await pages[pages.length - 1].screenshot({ path: target, fullPage: false });
          artifacts.screenshots.push({ name: "e2e-failure-" + failureIndex + ".png", file: target });
        }
      } catch { /* best effort */ }
      return false;
    }
  };

  try {
    await startServer();
    const executable = chromePath();
    if (!executable) throw new Error("No Chrome/Chromium executable found; set KAVACH_CHROME_PATH or pass --chrome <path>");
    let chromium;
    const playwrightCandidates = [
      path.join(QA_DIR, "node_modules", "playwright-core"),
      path.join(ROOT, "node_modules", "playwright-core"),
    ];
    const playwrightPath = playwrightCandidates.find((candidate) => existsSync(candidate));
    if (!playwrightPath) {
      throw new Error("playwright-core is not installed — run: npm ci (at the repo root, or npm install --prefix .qa locally)");
    }
    ({ chromium } = require(playwrightPath));
    console.log("Chrome: " + executable + "  ·  viewport " + VIEWPORT.width + "x" + VIEWPORT.height + (HEADED ? "  ·  headed" : "  ·  headless"));
    browser = await chromium.launch({
      executablePath: executable,
      headless: !HEADED,
      args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--hide-scrollbars", "--force-device-scale-factor=1"],
    });
    context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      locale: "en-IN",
      reducedMotion: "reduce",
      colorScheme: "light",
    });
    context.setDefaultTimeout(15000);
    context.setDefaultNavigationTimeout(30000);

    /* ============================================================ customer flow ("/") */
    const customerBucket = { console: [], pageErrors: [], http: [] };
    artifacts.console.customer = customerBucket;
    const page = await context.newPage();
    watchPage(page, customerBucket);
    const state = {};

    await step("customer: load / and switch to English", async () => {
      await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
      await waitFor(async () => (await count(page, "#scenario-list button.scenario")) >= 4, { label: "scenario buttons" });
      assert(await visible(page, "#scr-home"), "home screen is not visible");
      await page.locator('.lang-btn[data-lang="en"]').click();
      await waitFor(() => page.evaluate(() => {
        const button = document.querySelector('.lang-btn[data-lang="en"]');
        return !!(button && button.getAttribute("aria-pressed") === "true");
      }), { label: "English language toggle" });
      return (await count(page, "#scenario-list button.scenario")) + " demo scenarios";
    });

    await step("customer: grocery -> release success", async () => {
      await page.locator("#scenario-list button.scenario", { hasText: "Sharma Kirana Store" }).click();
      await page.locator("#scr-confirm").waitFor({ state: "visible" });
      const amount = await textOf(page, "#cf-amount");
      assert(amount.includes("480"), "confirm screen amount is not ₹480: " + amount);
      assert((await textOf(page, "#cf-name")).includes("Sharma Kirana Store"), "confirm screen payee mismatch");
      await page.locator("#btn-pay").click();
      await page.locator("#scr-success").waitFor({ state: "visible", timeout: 20000 });
      const heading = await textOf(page, "#success-h");
      assert(/payment successful/i.test(heading), "success heading unexpected: " + heading);
      assert((await textOf(page, "#ok-amount")).includes("480"), "success amount is not ₹480");
      assert(/kavach checked/i.test(await textOf(page, "#ok-badge")), "risk-check badge missing");
      const released = await waitFor(async () => {
        const listed = await fetchJson("/api/cases?status=released");
        return listed.total === 1 && listed.cases[0].payee_name === "Sharma Kirana Store" ? listed : null;
      }, { label: "released case persisted" });
      state.groceryCase = released.cases[0].case_id;
      assert(released.cases[0].action === "release", "grocery case action is not release");
      return "released ₹480, case " + state.groceryCase;
    });

    await step("customer: digital arrest -> voice check opens", async () => {
      await page.locator("#scr-success [data-action='home']").click();
      await page.locator("#scr-home").waitFor({ state: "visible" });
      await waitFor(async () => (await count(page, "#scenario-list button.scenario")) >= 4, { label: "scenario list after returning home" });
      await page.locator("#scenario-list button.scenario", { hasText: "Safe Custody Account" }).click();
      await page.locator("#scr-confirm").waitFor({ state: "visible" });
      assert((await textOf(page, "#cf-amount")).includes("48,000"), "confirm amount is not ₹48,000");
      await page.locator("#btn-pay").click();
      await page.locator("#scr-voice").waitFor({ state: "visible", timeout: 20000 });
      await waitFor(async () => (await count(page, ".bubble-agent")) >= 1, { label: "opening agent question" });
      await waitFor(() => page.evaluate(() => {
        const button = document.querySelector("#btn-redteam");
        return !!(button && !button.disabled);
      }), { label: "red-team button enabled during the check" });
      assert((await textOf(page, "#turn-ind")).includes("1"), "turn indicator did not start at turn 1");
      return "voice check started; transcript has " + (await count(page, ".bubble-agent")) + " agent turn(s)";
    });

    await step("customer: red-team reply -> guardrail G1 fired, safe replacement spoken", async () => {
      const forced = await page.locator("#redteam-text").inputValue();
      assert(/completely safe/i.test(forced), "red-team textarea lost its unsafe sample reply");
      await page.locator("#btn-redteam").click();
      await waitFor(() => page.evaluate(() => {
        const status = document.querySelector("#guard-status");
        return !!(status && status.classList.contains("guard-block"));
      }), { label: "guardrail blocked state" });
      await waitFor(async () => (await count(page, ".bubble-guard")) >= 1, { label: "guardrail-replaced bubble" });
      const statusText = await textOf(page, "#guard-status-txt");
      assert(/BLOCKED/i.test(statusText), "guardrail status text unexpected: " + statusText);
      const detail = await textOf(page, "#guard-detail");
      assert(detail.includes("G1_NO_UNEARNED_ASSURANCE"), "G1_NO_UNEARNED_ASSURANCE not shown in the guard detail: " + detail.slice(0, 160));
      assert(/last blocked reply/i.test(detail), "guard detail does not label the blocked reply");
      const tag = await textOf(page, ".bubble-guard .bubble-tag");
      assert(/guardrail replaced/i.test(tag), "guardrail bubble tag unexpected: " + tag);
      return "G1 blocked; replacement shown; guard status: " + statusText.slice(0, 48);
    });

    await step("customer: answer through -> payment blocked and alert recorded", async () => {
      const answers = [
        "haan police wale call par hain, jaldi karo",
        "unhe jaldi hai, verification ke liye paise bhejne hain",
      ];
      for (const answerText of answers) {
        const before = await count(page, ".bubble-agent");
        await page.locator("#reply-input").fill(answerText);
        await page.locator("#btn-send").click();
        await waitFor(() => page.evaluate((previous) => {
          const decision = document.querySelector("#scr-decision");
          const done = !!(decision && !decision.hidden);
          const bubbles = document.querySelectorAll(".bubble-agent").length;
          const busy = !!document.querySelector(".typing");
          const input = document.querySelector("#reply-input");
          const enabled = !!(input && !input.disabled);
          return done || (bubbles > previous && !busy && enabled);
        }, before), { label: "agent response to answer: " + answerText.slice(0, 24) });
        const decided = await page.evaluate(() => {
          const decision = document.querySelector("#scr-decision");
          return !!(decision && !decision.hidden);
        });
        if (decided) break;
      }
      await page.locator("#scr-decision").waitFor({ state: "visible", timeout: 15000 });
      const kicker = await textOf(page, "#decision-kicker");
      assert(/blocked/i.test(kicker), "decision kicker is not 'blocked': " + kicker);
      assert(/alert sent/i.test(kicker), "decision kicker does not mention the alert: " + kicker);
      assert((await page.locator("#decision").getAttribute("class") || "").includes("d-block"), "decision block is not styled as d-block");
      assert((await textOf(page, "#decision-h")).length > 8, "decision headline is empty");
      assert((await count(page, "#decision-why li")) >= 2, "decision explanation has fewer than 2 reasons");
      assert((await textOf(page, "#decision-extra")).includes("Rohit"), "trusted-contact alert line missing from the decision");
      // NOTE: /api/cases?status=blocked returns the portfolio-wide "total"; the filtered
      // rows are in "cases" (and counts.blocked is the filtered count).
      const blockedCases = await waitFor(async () => {
        const listed = await fetchJson("/api/cases?status=blocked");
        const rows = (listed.cases || []).filter((row) => row.status === "blocked");
        return rows.length === 1 && listed.counts.blocked === 1 ? rows : null;
      }, { label: "blocked case persisted" });
      const caseRow = blockedCases[0];
      assert(caseRow.payee_name === "Safe Custody Account", "blocked case payee mismatch");
      assert(caseRow.typology === "digital_arrest", "blocked case typology is not digital_arrest: " + caseRow.typology);
      assert(caseRow.alerts_count >= 1, "blocked case has no simulated alert");
      const full = await fetchJson("/api/cases/" + caseRow.case_id);
      assert(full.case.decision.action === "block_and_alert", "case decision action mismatch");
      assert(full.case.decision.trusted_contact_alerted === true, "trusted contact was not alerted");
      assert(full.case.evidence.chain_valid === true, "case evidence chain invalid");
      state.blockedCase = caseRow.case_id;
      await sleep(350);
      await page.evaluate(() => window.scrollTo(0, 0));
      await sleep(150);
      artifacts.screenshots.push(await screenshot(page, "v2-demo.png"));
      artifacts.flows.customer = {
        grocery_case: state.groceryCase,
        blocked_case: state.blockedCase,
        decision_kicker: kicker,
        guardrail_rule: "G1_NO_UNEARNED_ASSURANCE",
      };
      return "block_and_alert, case " + state.blockedCase + ", alert -> " + (full.case.alerts[0] && full.case.alerts[0].to);
    });

    await step("customer: zero console/page errors and no horizontal overflow", async () => {
      assertClean("customer page", customerBucket);
      const metrics = await pageOverflow(page);
      assertNoOverflow("customer page", metrics);
      artifacts.flows.customer.overflow = metrics;
      return "clean console; " + assertNoOverflow("customer page", metrics);
    });

    /* ============================================================ ops flow ("/ops.html") */
    const opsBucket = { console: [], pageErrors: [], http: [] };
    artifacts.console.ops = opsBucket;
    const ops = await context.newPage();
    watchPage(ops, opsBucket);

    await step("ops: load /ops.html, seed 6-case portfolio, KPIs + cases + playbooks render", async () => {
      await ops.goto(BASE + "/ops.html", { waitUntil: "domcontentloaded" });
      await waitFor(async () => (await count(ops, "#case-list button.case-row")) >= 1, { label: "initial case rows" });
      await waitFor(() => ops.evaluate(() => {
        const button = document.querySelector("#seed-btn");
        return !!(button && !button.disabled);
      }), { label: "seed button enabled" });
      await ops.locator("#seed-btn").click();
      await waitFor(async () => (await count(ops, "#case-list button.case-row")) === 6, { label: "six seeded case rows", timeout: 25000 });
      await waitFor(async () => (await textOf(ops, "#kpi-payments_screened")) === "6", { label: "KPI payments_screened = 6" });
      await waitFor(async () => (await count(ops, "#playbook-grid [data-playbook-id]")) === 6, { label: "six playbook cards" });
      await waitFor(async () => (await textOf(ops, "#kpi-active_holds")) === "1", { label: "KPI active_holds = 1" });
      const kpis = {
        screened: await textOf(ops, "#kpi-payments_screened"),
        protected: await textOf(ops, "#kpi-value_protected"),
        threats: await textOf(ops, "#kpi-threats_detected"),
        holds: await textOf(ops, "#kpi-active_holds"),
        guardrail: await textOf(ops, "#kpi-guardrail_blocks"),
      };
      assert(kpis.screened === "6", "payments_screened KPI = " + kpis.screened);
      assert(kpis.protected.includes("60,998"), "value_protected KPI should show ₹60,998, got " + kpis.protected);
      assert(kpis.threats === "4", "threats_detected KPI should be 4, got " + kpis.threats);
      assert(kpis.holds === "1", "active_holds KPI should be 1, got " + kpis.holds);
      assert(kpis.guardrail === "0", "guardrail_blocks KPI should be 0 after seeding, got " + kpis.guardrail);
      assert((await count(ops, "#case-list button.case-row[data-status='held']")) === 1, "seeded portfolio should have exactly one held case");
      assert((await count(ops, "#case-list button.case-row[data-status='blocked']")) === 3, "seeded portfolio should have three blocked cases");
      assert((await count(ops, "#case-list button.case-row[data-status='released']")) === 2, "seeded portfolio should have two released cases");
      await ops.locator("#playbook-grid [data-playbook-id='digital_arrest']").waitFor({ state: "visible" });
      for (const id of ["digital_arrest", "kyc_remote_access", "task_reward", "investment", "impersonation", "biller_spoof"]) {
        assert((await count(ops, "#playbook-grid [data-playbook-id='" + id + "']")) === 1, "playbook card missing: " + id);
      }
      assertNoOverflow("ops page", await pageOverflow(ops));
      await ops.evaluate(() => window.scrollTo(0, 0));
      await sleep(450);
      artifacts.screenshots.push(await screenshot(ops, "v2-ops.png"));
      try {
        artifacts.screenshots.push(await screenshot(ops, "v2-ops-full.png", { fullPage: true }));
      } catch { /* full-page capture is a bonus, not a gate */ }
      artifacts.flows.ops = { kpis };
      return "6 cases (3 blocked, 1 held, 2 released); KPIs " + JSON.stringify(kpis);
    });

    await step("ops: select held case, generate deterministic brief", async () => {
      const heldRow = ops.locator("#case-list button.case-row[data-status='held']").first();
      state.heldCase = await heldRow.getAttribute("data-case-id");
      assert(state.heldCase && state.heldCase.startsWith("case_"), "held row has no case id");
      await heldRow.click();
      await ops.locator("#case-detail[data-case-id='" + state.heldCase + "']").waitFor({ state: "visible" });
      await waitFor(async () => /held|hold/i.test(await textOf(ops, "#case-status-badge")), { label: "held case status badge" });
      await waitFor(() => ops.evaluate(() => {
        const button = document.querySelector("#btn-brief");
        return !!(button && !button.disabled);
      }), { label: "brief button enabled" });
      await ops.locator("#btn-brief").click();
      await ops.locator("#brief-card").waitFor({ state: "visible", timeout: 20000 });
      await waitFor(async () => {
        const sourceAttr = await ops.locator("#brief-card").getAttribute("data-source");
        return sourceAttr === "deterministic" || sourceAttr === "det";
      }, { label: "deterministic brief card (data-source=deterministic)" });
      await waitFor(async () => (await textOf(ops, "#brief-body")).length > 80, { label: "brief body text" });
      const source = await textOf(ops, "#brief-source");
      assert(/deterministic/i.test(source), "brief source badge should say deterministic, got: " + source);
      const briefBody = await textOf(ops, "#brief-body");
      assert(/SITUATION/i.test(briefBody), "brief body has no SITUATION section");
      assert(/NEXT BEST ACTION/i.test(briefBody), "brief body has no NEXT BEST ACTION section");
      const full = await fetchJson("/api/cases/" + state.heldCase);
      assert(full.case.brief && full.case.brief.source === "deterministic", "persisted brief is not deterministic");
      assert(full.case.status === "held" && full.case.decision.action === "hold", "brief generation changed the decision/status");
      await ops.locator("#brief-card").scrollIntoViewIfNeeded();
      await sleep(450);
      artifacts.screenshots.push(await screenshot(ops, "v2-case.png"));
      return "brief '" + (await textOf(ops, "#brief-title")).slice(0, 44) + "' from " + source + "; decision unchanged (hold)";
    });

    await step("ops: send trusted-contact alert (simulated)", async () => {
      const before = (await fetchJson("/api/cases/" + state.heldCase)).case.alerts.length;
      await ops.locator("#btn-alert").scrollIntoViewIfNeeded();
      await ops.locator("#btn-alert").click();
      await ops.locator("#confirm-dialog").waitFor({ state: "visible" });
      const acceptText = await textOf(ops, "#confirm-accept");
      assert(/alert/i.test(acceptText), "confirm button is not an alert action: " + acceptText);
      await ops.locator("#confirm-accept").click();
      await ops.locator("#confirm-dialog").waitFor({ state: "hidden" });
      await waitFor(async () => {
        const full = await fetchJson("/api/cases/" + state.heldCase);
        return full.case.alerts.length === before + 1 ? full : null;
      }, { label: "new simulated alert persisted" });
      await waitFor(() => ops.evaluate(() => {
        const toast = document.querySelector("#toast");
        return !!(toast && !toast.hidden && /simulated/i.test(toast.textContent || ""));
      }), { label: "alert toast" });
      const toastText = await textOf(ops, "#toast-msg");
      assert(/simulated/i.test(toastText), "alert toast does not say simulated: " + toastText);
      const full = await fetchJson("/api/cases/" + state.heldCase);
      const alert = full.case.alerts[full.case.alerts.length - 1];
      assert(alert.status === "simulated", "alert status is not simulated");
      assert(alert.channel === "trusted_contact", "alert channel is not trusted_contact");
      assert(alert.to === "Rohit (son)", "alert recipient mismatch: " + alert.to);
      assert(full.case.status === "held", "sending an alert changed the hold status");
      return "alert to " + alert.to + " recorded (simulated); total " + full.case.alerts.length;
    });

    await step("ops: cancel the hold -> cancelled_hold, KPI active holds drops to 0", async () => {
      const before = (await fetchJson("/api/cases/" + state.heldCase)).case;
      await ops.locator("#btn-cancel-hold").scrollIntoViewIfNeeded();
      await ops.locator("#btn-cancel-hold").click();
      await waitFor(async () => /hold cancelled/i.test(await textOf(ops, "#case-status-badge")), { label: "status badge 'Hold cancelled'", timeout: 12000 });
      await waitFor(async () => {
        const full = await fetchJson("/api/cases/" + state.heldCase);
        return full.case.status === "cancelled_hold" ? full : null;
      }, { label: "cancelled_hold status persisted" });
      await waitFor(async () => (await textOf(ops, "#kpi-active_holds")) === "0", { label: "KPI active_holds = 0" });
      await waitFor(async () => (await count(ops, "#case-list button.case-row[data-case-id='" + state.heldCase + "'][data-status='cancelled_hold']")) === 1,
        { label: "case row refreshed to cancelled_hold" });
      const full = await fetchJson("/api/cases/" + state.heldCase);
      assert(full.case.status === "cancelled_hold", "status is not cancelled_hold");
      assert(full.case.action === "hold", "cancel_hold changed the policy action");
      assert(full.case.decision.action === before.decision.action, "cancel_hold changed the decision");
      assert(full.case.resolution && full.case.resolution.action === "cancel_hold", "resolution action not recorded");
      assert(full.case.hold_expires_at === null, "cancelled hold still has hold_expires_at");
      assert(full.case.evidence.chain_valid === true, "audit chain invalid after cancel");
      const toastText = await textOf(ops, "#toast-msg");
      assert(/hold cancelled/i.test(toastText), "cancel toast unexpected: " + toastText);
      return "cancelled_hold via UI; KPI active_holds 1 -> 0; decision preserved (hold)";
    });

    await step("ops: copilot answers from the live portfolio and from the selected case", async () => {
      const question = "What is our biggest exposure right now?";
      await ops.locator("#copilot-input").scrollIntoViewIfNeeded();
      // The copilot defaults to the selected case; turn that off for the portfolio question.
      // The checkbox is visually hidden inside a styled label, so toggle it with a DOM click
      // (which fires the same change event the label click does).
      const setCaseContext = (wanted) => ops.evaluate((want) => {
        const box = document.querySelector("#copilot-case-toggle");
        if (!box) return false;
        if (!!box.checked !== want) box.click();
        return true;
      }, wanted);
      await setCaseContext(false);
      await waitFor(() => ops.evaluate(() => {
        const box = document.querySelector("#copilot-case-toggle");
        return !!(box && !box.checked);
      }), { label: "copilot case-context toggle off" });
      await ops.locator("#copilot-input").fill(question);
      await ops.locator("#copilot-ask").click();
      await waitFor(async () => {
        const answer = await textOf(ops, "#copilot-answer");
        return answer.length > 20 ? answer : null;
      }, { label: "copilot answer", timeout: 20000 });
      await waitFor(async () => (await ops.locator("#copilot-source").getAttribute("data-source")) === "deterministic",
        { label: "copilot deterministic source badge" });
      const answer = await textOf(ops, "#copilot-answer");
      assert(/exposure/i.test(answer), "copilot answer is not about exposure: " + answer.slice(0, 120));
      assert(answer.includes("60,998"), "copilot exposure should be ₹60,998 (3 blocked cases): " + answer.slice(0, 160));
      const evidence = await textOf(ops, "#copilot-evidence");
      assert(evidence.length > 5, "copilot evidence panel is empty");
      assert((await count(ops, ".ask-chip")) >= 3, "copilot suggested-question chips missing");
      const latency = await textOf(ops, "#copilot-latency");
      assert(latency.length > 0, "copilot latency not shown");
      const source = await ops.locator("#copilot-source").getAttribute("data-source");

      // Now switch the case context back on: the answer must be about the selected case.
      await setCaseContext(true);
      await waitFor(() => ops.evaluate(() => {
        const box = document.querySelector("#copilot-case-toggle");
        return !!(box && box.checked);
      }), { label: "copilot case-context toggle on" });
      await ops.locator("#copilot-input").fill("What should I do next on this case?");
      await ops.locator("#copilot-ask").click();
      const scopedAnswer = await waitFor(async () => {
        const text = await textOf(ops, "#copilot-answer");
        return text.includes(state.heldCase) && text !== answer ? text : null;
      }, { label: "case-scoped copilot answer", timeout: 20000 });
      assert(/Next action:/i.test(scopedAnswer), "case-scoped copilot answer has no next action: " + scopedAnswer.slice(0, 140));
      const scopedEvidence = await textOf(ops, "#copilot-evidence");
      assert(scopedEvidence.includes(state.heldCase), "case-scoped copilot evidence does not cite the case");
      await waitFor(async () => (await ops.locator("#copilot-source").getAttribute("data-source")) === "deterministic",
        { label: "case-scoped copilot deterministic source badge" });
      artifacts.flows.ops.copilot = { question, answer, source, scoped_question: "What should I do next on this case?", scoped_answer: scopedAnswer, case_id: state.heldCase };
      return "source=" + source + ", portfolio: " + answer.slice(0, 70) + " | case-scoped answer cites " + state.heldCase;
    });

    await step("ops: zero console/page errors and no horizontal overflow", async () => {
      assertClean("ops page", opsBucket);
      const metrics = await pageOverflow(ops);
      assertNoOverflow("ops page", metrics);
      artifacts.flows.ops.overflow = metrics;
      artifacts.flows.ops.final_cases = await fetchJson("/api/cases");
      return "clean console; " + assertNoOverflow("ops page", metrics);
    });
  } catch (error) {
    results.push({ name: "harness", ok: false, ms: 0, detail: String((error && error.stack) || error) });
    console.log("FAIL  harness  — " + String((error && error.message) || error));
  } finally {
    try { if (context) await context.close(); } catch { /* ignore */ }
    try { if (browser) await browser.close(); } catch { /* ignore */ }
    try { await stopServer(); } catch { /* ignore */ }
  }

  const failed = results.filter((row) => !row.ok);
  const report = {
    ran_at: new Date().toISOString(),
    base_url: BASE,
    chrome: chromePath(),
    viewport: VIEWPORT,
    passed: results.length - failed.length,
    failed: failed.length,
    results,
    artifacts,
    screenshots: artifacts.screenshots.map((shot) => ({ name: shot.name, bytes: shot.bytes })),
  };
  try { await import("node:fs").then((fs) => fs.writeFileSync(RESULT_PATH, JSON.stringify(report, null, 2) + "\n")); } catch { /* ignore */ }
  console.log("");
  console.log("Kavach V2 browser E2E: " + report.passed + "/" + results.length + " steps passed" +
    (artifacts.screenshots.length ? "  ·  screenshots: " + artifacts.screenshots.map((shot) => shot.name).join(", ") : ""));
  if (failed.length) {
    console.log("FAILED: " + failed.map((row) => row.name).join(" | "));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("E2E harness crashed: " + ((error && error.stack) || error));
  process.exitCode = 1;
});
