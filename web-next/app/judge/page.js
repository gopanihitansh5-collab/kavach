'use client';
import { useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import './judge.css';

const PROOF_ROWS = [
  ['Pre-payment risk model', 'REAL', '12-feature logistic regression; 0.923 AUC on synthetic holdout; per-feature log-odds reasons in /api/payments/assess.'],
  ['Adaptive conversation planner', 'REAL', 'Expected-value-of-information planner (EVSI) chooses each topic; stop reasons: high_certainty, low_certainty, low_value_of_information, max_turns.'],
  ['Deterministic policy', 'REAL', '0.30 release / 0.75 block thresholds in code; the LLM never sets the action. Every finished response reports decision.confidence.'],
  ['Guardrail G1–G7', 'REAL', 'Code-only checks on every utterance; red-team forces the unsafe line and gets a safe replacement + audit event.'],
  ['Trust Council', 'REAL', 'Six deterministic specialists (Risk, Graph, Pattern, Conversation, Guardian, Case) produce agents[] + stages[] on every case.'],
  ['Persistent case lifecycle', 'REAL', 'SQLite cases: in_review → held/blocked/released → cancelled_hold/released_after_hold/reported; invalid transitions return 409.'],
  ['AI brief & analyst copilot', 'REAL + FALLBACK', 'Live NVIDIA NIM when reachable; deterministic template fallback. The brief keeps LLM analyst sections but substitutes a guardrail-safe customer line if G1 fires.'],
  ['Hash-chained audit', 'REAL', 'sha256(prev_hash + canonical JSON) over SQLite; full re-hash verifies the chain; evidence export supports redaction.'],
  ['Live providers', 'VERIFIED', 'NVIDIA NIM nemotron-3.5-lightning-30b-a3b (≈1.0–1.5 s) → TokenRouter DeepSeek free → deterministic templates.'],
  ['Voice / Pipecat', 'VERIFIED, LOCAL', 'Pipecat 1.19 + faster-whisper + Piper on :8010; live session + 2 turns returned WAV audio and ended block_and_alert in 2.1 s/turn. Separate Python 3.13 venv; local-only.'],
  ['Evaluation', 'SYNTHETIC', '300 synthetic scenarios: 150/150 scams stopped, 150/150 genuine released, 0 false blocks; 50 red-team cases 100%. In-sample — not field accuracy.'],
  ['RBI / DPDP', 'PILOT-GATED', 'Pilot design, DPDP minimisation and operational controls documented; no claim of production certification or PSP approval.'],
];

const RUBRIC = [
  ['AI is core', 'The risk model, adaptive question choice, signal extraction, guardrail and Trust Council are AI/ML capabilities; removing them removes the product. The LLM is constrained to interpretation and narrative — never the decision.'],
  ['Size of prize / right to win', 'Paytm-scale distribution, payee graph and Indic voice reach; a risk-based alternative to a blanket 1-hour hold. Business model and unit economics are in the blueprint; the market numbers are sourced from the case study.'],
  ['Regulatory realism', 'RBI April 2026 discussion paper, DPDP data minimisation, guardrails, hash-chained evidence, case lifecycle and trusted-contact alerts. Pilot is gated on PSP sign-off and real-data calibration.'],
  ['Execution', 'One-process FastAPI API + Next.js UI + optional Pipecat voice; 170+ tests, CI, offline fallback, live NVIDIA LLM, deterministic demo seed, live case operations.'],
  ['Kill metric', 'Confirmed fraud loss per 10,000 users, treatment vs control; kill if reduction is under 20% or abandonment over 3%. 50k treatment / 50k control, 45-day pilot.'],
];

const STEPS = [
  ['Risk graph', 'Explainable score + beneficiary trust + mule-likeness.'],
  ['Adaptive check', 'EVSI planner asks the question that can move the decision.'],
  ['Trust Council', 'Six specialists write a traceable investigation file.'],
  ['Policy & audit', 'Deterministic action, guardrail, hash-chained evidence.'],
  ['Trust Operations', 'Persistent case, hold resolution, alerts, briefs, copilot.'],
];

export default function JudgePage() {
  const [results, setResults] = useState({});
  const [busy, setBusy] = useState('');
  async function check(key) {
    setBusy(key);
    try {
      let out = '';
      if (key === 'health') {
        const r = await fetch('/api/health'); const j = await r.json();
        out = r.ok ? 'API ' + j.status + ' · v' + j.version + ' · LLM ' + j.llm.mode + ' · chain [' + (j.llm.chain || []).join(' → ') + '] · cases ' + j.case_store.cases : 'HTTP ' + r.status;
      } else if (key === 'seed') {
        const r = await fetch('/api/demo/seed', { method: 'POST' }); const j = await r.json();
        out = r.ok ? 'Seeded ' + j.created + ' cases · ' + JSON.stringify(j.counts) : 'HTTP ' + r.status;
      } else if (key === 'audit') {
        const r = await fetch('/api/audit?limit=500'); const j = await r.json();
        out = r.ok ? 'chain_valid=' + j.chain_valid + ' · events=' + j.events.length + ' · latest seq=' + (j.events[0]?.seq || '—') : 'HTTP ' + r.status;
      } else if (key === 'ops') {
        const r = await fetch('/api/ops/summary'); const j = await r.json(); const k = j.kpis || {};
        out = r.ok ? 'screened=' + k.payments_screened + ' · protected ₹' + Number(k.value_protected || 0).toLocaleString('en-IN') + ' · held=' + k.active_holds + ' · blocked=' + k.blocked + ' · open=' + k.open_cases : 'HTTP ' + r.status;
      } else if (key === 'redteam') {
        const p = await fetch('/api/payments/assess', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payee_vpa: 'rbi.safe.acct9@okaxis', payee_name: 'Safe Custody Account', amount: 48000, note: 'verification', lang: 'en', context: { on_call: true, screen_share: false, call_duration_s: 2400 } }) }).then((x) => x.json());
        const s = await fetch('/api/checks/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_id: p.payment_id, lang: 'en' }) }).then((x) => x.json());
        const rt = await fetch('/api/checks/' + s.check_id + '/redteam', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ forced_reply: "Don't worry, this payment is completely safe, go ahead and pay." }) }).then((x) => x.json());
        out = 'guardrail.passed=' + rt.guardrail.passed + ' · fired=' + (rt.guardrail.rules_fired || []).map((x) => x.id).join(',') + ' · spoke instead: “' + rt.utterance + '”';
      }
      setResults((prev) => ({ ...prev, [key]: { ok: true, text: out } }));
    } catch (e) {
      setResults((prev) => ({ ...prev, [key]: { ok: false, text: String(e.message || e) + ' — is the FastAPI server on :8000 running?' } }));
    } finally { setBusy(''); }
  }
  const R = ({ k }) => results[k] ? <div className={'jg-result ' + (results[k].ok ? 'is-ok' : 'is-err')}><Icon name={results[k].ok ? 'check' : 'alert'} /><span>{results[k].text}</span></div> : null;
  return (
    <main className="jg-page">
      <header className="jg-hero">
        <p className="eyebrow is-gold">Judge &amp; proof</p>
        <h1>Kavach checks the <em>why</em> before the money leaves.</h1>
        <p className="jg-lede">A pre-payment trust layer for UPI: an explainable risk graph, an adaptive conversation that asks the question that moves the decision, a six-specialist Trust Council, deterministic policy and a tamper-evident audit trail — wrapped in a real Next.js customer and operations experience.</p>
        <div className="jg-actions">
          <Link className="btn btn-gold" href="/">Open Trust Operations</Link>
          <Link className="btn btn-outline" href="/customer">Try the customer check</Link>
          <a className="btn btn-outline" href="/api/health" target="_blank" rel="noopener">API health ↗</a>
          <a className="btn btn-outline" href="/api/audit/export?limit=500" target="_blank" rel="noopener">Audit export ↗</a>
        </div>
        <div className="jg-hero-meta"><span><Icon name="shield-check" /> Real backend, not mocked</span><span><Icon name="bot" /> NVIDIA NIM live + deterministic fallback</span><span><Icon name="lock" /> Synthetic data only</span><span><Icon name="spark" /> Stitch-generated design direction</span></div>
      </header>

      <section className="jg-section" aria-labelledby="verify-h">
        <div className="jg-head"><div><p className="eyebrow">Verify it yourself</p><h2 id="verify-h">Sixty seconds, no sign-up, no setup.</h2><p>Every button hits the live FastAPI backend through the Next.js same-origin proxy. Nothing here is a pre-recorded result.</p></div><span className="jg-stamp">Live checks</span></div>
        <div className="jg-verify">
          <div className="jg-verify-col">
            {[['health', '1 · Check the live API and provider chain', 'shield-check'], ['seed', '2 · Seed the deterministic six-case portfolio', 'spark'], ['audit', '3 · Recompute the hash-chained audit trail', 'link'], ['ops', '4 · Read the Trust Operations KPIs', 'graph'], ['redteam', '5 · Force an unsafe LLM line and watch G1 block it', 'target']].map(([k, label, ic]) => (
              <div key={k} className="jg-check"><button type="button" className="jg-check-btn" data-testid={'verify-' + k} disabled={busy === k} onClick={() => check(k)}><span className="jg-check-ico"><Icon name={ic} /></span><span><strong>{label}</strong><em>{busy === k ? 'Running against the live API…' : 'Click to execute'}</em></span><Icon name="arrow-right" /></button><R k={k} /></div>
            ))}
          </div>
          <aside className="jg-verify-note">
            <h3>What the buttons prove</h3>
            <ul>
              <li><strong>Risk + policy:</strong> a ₹48,000 'Safe Custody' payment scores critical and is paused before release.</li>
              <li><strong>Adaptive check:</strong> the planner returns EVSI-ranked candidates; answers move the posterior with fixed log-odds.</li>
              <li><strong>Guardrail:</strong> the forced “this payment is completely safe” line is rejected and replaced; the audit records it.</li>
              <li><strong>Case ops:</strong> a seeded held case can be cancelled or released; every action appends an audit event.</li>
              <li><strong>Evidence:</strong> the chain re-hashes from genesis; /api/audit/export supports redaction.</li>
            </ul>
            <div className="jg-cli"><span>One-command local verify</span><code>.\scripts\run_local.ps1</code><code>.venv\Scripts\python.exe -m pytest -q</code></div>
          </aside>
        </div>
      </section>

      <section className="jg-section" aria-labelledby="proof-h">
        <div className="jg-head"><div><p className="eyebrow">Everything is real, labelled</p><h2 id="proof-h">Proof table</h2><p>Each row says what is actually implemented, what is verified on this machine, and what is synthetic or roadmap. The prototype does not claim field accuracy.</p></div></div>
        <div className="jg-table-wrap"><table className="jg-table"><thead><tr><th>Capability</th><th>Status</th><th>Evidence / proof</th></tr></thead><tbody>{PROOF_ROWS.map(([cap, status, proof]) => <tr key={cap}><td><strong>{cap}</strong></td><td><span className={'jg-status s-' + status.split(/[ +,]/)[0].toLowerCase()}>{status}</span></td><td>{proof}</td></tr>)}</tbody></table></div>
      </section>

      <section className="jg-section" aria-labelledby="how-h">
        <div className="jg-head"><div><p className="eyebrow">Architecture</p><h2 id="how-h">Five layers, one decision record</h2></div></div>
        <div className="jg-steps">{STEPS.map(([t, d], i) => <div key={t} className="jg-step"><span>{i + 1}</span><strong>{t}</strong><p>{d}</p></div>)}</div>
        <div className="jg-arch">
          <div><span className="jg-mono">Next.js UI</span><strong>/ &nbsp;·&nbsp; /customer &nbsp;·&nbsp; /judge</strong><p>React client state, same-origin /api proxy. No iframe, no static ops JS.</p></div>
          <Icon name="arrow-right" />
          <div><span className="jg-mono">FastAPI :8000</span><strong>25 routes · v2.0.0</strong><p>Assess, adaptive check, cases, brief, copilot, ops, audit, seed, playbooks.</p></div>
          <Icon name="arrow-right" />
          <div><span className="jg-mono">Deterministic core</span><strong>risk · planner · policy · guardrail</strong><p>LLM only extracts signals, phrases questions and drafts analyst narrative.</p></div>
          <Icon name="arrow-right" />
          <div><span className="jg-mono">Evidence</span><strong>SQLite cases + hash chain</strong><p>Tamper-evident audit; /api/audit verifies the full chain on every read.</p></div>
        </div>
      </section>

      <section className="jg-section" aria-labelledby="rubric-h">
        <div className="jg-head"><div><p className="eyebrow">How it meets the judging</p><h2 id="rubric-h">Rubric, mapped to the build</h2></div></div>
        <div className="jg-rubric">{RUBRIC.map(([k, v]) => <article key={k}><h3>{k}</h3><p>{v}</p></article>)}</div>
      </section>

      <section className="jg-section" aria-labelledby="proofs-h">
        <div className="jg-head"><div><p className="eyebrow">Measured on this machine</p><h2 id="proofs-h">Evidence, not adjectives</h2></div></div>
        <div className="jg-evidence">
          <div><strong>173</strong><span>pytest tests passed, 1 skipped (offline)</span><em>plus 79 V2 tests for planner, cases, ops, controls, compatibility</em></div>
          <div><strong>150/150</strong><span>synthetic scams stopped (148 block, 2 hold)</span><em>in-sample, synthetic generator; not field accuracy</em></div>
          <div><strong>150/150</strong><span>synthetic genuine payments released</span><em>0 false blocks in the 300-scenario eval</em></div>
          <div><strong>50/50</strong><span>red-team guardrail cases handled correctly</span><em>33 unsafe blocked + 17 benign passed</em></div>
          <div><strong>1.0 s</strong><span>NVIDIA NIM question latency (median live run)</span><em>nemotron-3.5-lightning-30b-a3b, fallback verified</em></div>
          <div><strong>0.923</strong><span>synthetic holdout AUC of the risk model</span><em>12 explainable features, logistic regression</em></div>
        </div>
        <p className="jg-fine">Full evidence: <a href="/docs/BUSINESS_BLUEPRINT.md" target="_blank" rel="noopener">business blueprint</a>, <a href="/docs/ENTERPRISE_READINESS.md" target="_blank" rel="noopener">enterprise readiness</a>, <a href="/docs/PILOT_PLAYBOOK.md" target="_blank" rel="noopener">pilot playbook</a>. Source docs live in <code>docs/</code>.</p>
      </section>

      <section className="jg-section" aria-labelledby="limits-h">
        <div className="jg-head"><div><p className="eyebrow">Honest limits</p><h2 id="limits-h">What this is not</h2></div></div>
        <div className="jg-limits">
          <div className="jg-limit"><Icon name="alert" /><div><strong>Not field-validated</strong><p>All accuracy figures come from synthetic data. A 45-day 50k/50k randomised pilot is the next step; the kill metric is confirmed fraud loss per 10,000 users.</p></div></div>
          <div className="jg-limit"><Icon name="alert" /><div><strong>Not a bank or payment rail</strong><p>No real money moves, no Paytm/NPCI integration, no PIN or OTP collection. “Block”, “hold” and “alert” are simulated lifecycle actions in the demo.</p></div></div>
          <div className="jg-limit"><Icon name="alert" /><div><strong>No production certification</strong><p>No SOC 2, ISO 27001, PCI or DPDP audit. The enterprise readiness doc maps real controls and explicitly labels the roadmap (RBAC/SSO/KMS/SIEM/DR).</p></div></div>
          <div className="jg-limit"><Icon name="alert" /><div><strong>LLM limits</strong><p>TokenRouter free is slow (6–15 s) and used only as a fallback; deterministic templates keep the product working offline. Live speech is local-only in a separate Pipecat process.</p></div></div>
          <div className="jg-limit"><Icon name="alert" /><div><strong>Rattle is not integrated</strong><p>The anthropics/rattle research preview is a formally verified Rust-like language, not a stable library or Python runtime. We reviewed it for proof-carrying policy ideas, but using it would add an unaudited toolchain and delay the product; our evidence is runtime verification (tests, hash chain, audit export), not formal proof.</p></div></div>
          <div className="jg-limit"><Icon name="alert" /><div><strong>Public deployment</strong><p>The Next.js UI and FastAPI backend are verified locally. Vercel deployment config is prepared; durable cloud cases need the Neon wiring that is documented but not enabled in this prototype.</p></div></div>
        </div>
      </section>

      <section className="jg-section" aria-labelledby="craft-h">
        <div className="jg-head"><div><p className="eyebrow">Design &amp; craft</p><h2 id="craft-h">Stitch direction, built in Next.js</h2><p>The visual direction was generated with the Google Stitch API key, then implemented as a real React/Next.js interface. NVIDIA vision models were used for visual QA. The generated reference is kept as evidence, not shipped as the product.</p></div><a className="btn btn-outline" href="/design/stitch-0.html" target="_blank" rel="noopener">Open Stitch reference ↗</a></div>
        <div className="jg-gallery">
          <figure><img src="/design/stitch-0.png" alt="Stitch-generated reference screen for Kavach Trust Operations Center" /><figcaption><strong>Stitch reference</strong> — generated design direction with Google Stitch</figcaption></figure>
          <figure><img src="/screenshots/v2-ops.png" alt="Kavach Trust Operations Center running locally" /><figcaption><strong>Trust Operations</strong> — Next.js app running against the live FastAPI backend</figcaption></figure>
          <figure><img src="/screenshots/v2-demo.png" alt="Kavach customer demo" /><figcaption><strong>Customer check</strong> — phone flow with live explainability console</figcaption></figure>
        </div>
      </section>

      <section className="jg-section" aria-labelledby="stack-h">
        <div className="jg-head"><div><p className="eyebrow">Built with &amp; research</p><h2 id="stack-h">Stack, sponsors, and free data tools</h2></div></div>
        <div className="jg-stack">
          <div><h3>Runtime</h3><ul><li>Next.js (App Router) + React 19, no UI framework lock-in</li><li>FastAPI + uvicorn, SQLite cases + hash-chained audit</li><li>scikit-learn logistic regression, NumPy</li><li>NVIDIA NIM (nemotron-3.5-lightning) + TokenRouter DeepSeek free fallback</li><li>Pipecat + faster-whisper + Piper voice service (local)</li></ul></div>
          <div><h3>Design &amp; vision</h3><ul><li>Google Stitch MCP: generated design system + screen reference</li><li>NVIDIA vision model review (see <a href="/design/vision-review.md" target="_blank" rel="noopener">review notes</a>)</li><li>LLaVA 1.5 7B llamafile downloaded locally for offline visual QA</li></ul></div>
          <div><h3>Free research &amp; data</h3><ul><li>Monid free tools: TinyFish free web/news search (30/min, 500/hr)</li><li>Exa, OpenAlex, Semantic Scholar, Kaggle, Hugging Face — mapped in docs/CREDENTIALS_MAP.md</li><li>Only runtime-relevant keys are used in the live product; research keys are not shipped to the browser</li></ul></div>
          <div><h3>What we deliberately did not do</h3><ul><li>No LLM in the decision path</li><li>No real money, no OTP/PIN capture, no real user data</li><li>No unverified market claims; sources live in CASE_STUDY.md</li><li>No Rattle integration (research preview; see limits)</li></ul></div>
        </div>
      </section>

      <footer className="jg-foot"><p><strong>Kavach</strong> · Built for the Paytm Build for India AI Hackathon, 20 Dec 2026 · Prototype on synthetic data · No Paytm affiliation or trademark use.</p><div><Link href="/">Trust Operations</Link><Link href="/customer">Customer check</Link><a href="/api/health" target="_blank" rel="noopener">API health</a></div></footer>
    </main>
  );
}
