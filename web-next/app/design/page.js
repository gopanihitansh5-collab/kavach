'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import './design.css';

const MAP = [
  ['01 Customer home & payment selection', '/customer', 'Live in React', 'Scenario cards, payee summary, English-first greeting; optional हिंदी.'],
  ['02 Payment risk assessment', '/customer', 'Live in React', 'Live risk gauge, factor bars, Trust graph and Trust Council console.'],
  ['03 Adaptive voice safety check', '/customer', 'Live in React + Pipecat', 'Planner-chosen questions, quick replies, red-team guardrail; voice agent on :8010.'],
  ['04 Payment decision outcome', '/customer', 'Live in React', 'Release / hold / block; cancel-hold, release-after-review and report actions.'],
  ['05 Trusted contacts protection settings', 'Trust Operations → case → Alert', 'Live as action', 'Simulated trusted-contact alert, idempotent within 5s, evidence timeline.'],
  ['06 Trust Operations Command Centre', '/', 'Live in React', 'KPIs, case pipeline, seed/reset, health, case actions, copilot.'],
  ['07 Case investigation workspace', '/ → select case', 'Live in React', 'Case hero, risk reasons, beneficiary trust, decision, AI brief, timeline.'],
  ['08 Beneficiary intelligence network graph', '/customer', 'Live in React', 'SVG TrustGraph: payer → payee → payer diversity / age / reports / mule score.'],
  ['09 Trust Council agent trace', '/ → select case', 'Live in React', 'Six agents + six stages per case, confidence and latency.'],
  ['10 Playbook typology library', '/#playbooks', 'Live in React', 'Six scam playbooks with red flags, advice and matching signals.'],
  ['11 Portfolio intelligence analytics', '/#intelligence', 'Live in React', 'Typology mix, funnel, outcomes, active holds from live cases.'],
  ['12 AI analyst copilot Ask Kavach', '/#ask', 'Live in React', 'Grounded portfolio Q&A; LLM or deterministic badge; evidence list.'],
  ['13 Audit trail & evidence verification', '/ → evidence / /judge', 'Live in API + UI', 'Hash-chained audit, full re-hash, redacted export, case evidence links.'],
  ['14 Landing page & architecture FAQ', '/judge', 'Adapted', 'Judge page covers the narrative, architecture and limits.'],
  ['15 Live verification laboratory', '/judge', 'Live in React', 'Five live buttons: health, seed, audit, ops, red-team G1.'],
  ['16 Technical proof & evaluation', '/judge', 'Adapted', 'Proof table, measured evidence, rubric mapping, honest limits.'],
  ['17 System health & observability', '/', '/api/health', 'Header pill, provider chain, last model, latency, case store counts.'],
];

const TOKENS = [
  ['Midnight Navy', '#101B2B', 'Navigation rail, authority text, dark panels'],
  ['Electric Teal', '#18B6A4', 'Trust, verified safety, analyst actions'],
  ['Warm White', '#F7F8FA', 'Canvas ground'],
  ['Pure White', '#FFFFFF', 'Elevated surfaces'],
  ['Amber', '#E5A33B', 'Holds and warnings'],
  ['Muted Red', '#DC525B', 'Critical fraud blocks'],
];

export default function DesignPage() {
  const [screens, setScreens] = useState([]);
  const [active, setActive] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/stitch/screens.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error('manifest')))).then((list) => {
      setScreens(list || []);
      const first = (list || []).find((s) => s.slug.startsWith('06-')) || (list || [])[0];
      setActive(first || null);
    }).catch(() => setError("Couldn't load the Stitch design manifest."));
  }, []);
  const product = useMemo(() => screens.filter((s) => /^\d\d-/.test(s.slug)), [screens]);
  const sheets = useMemo(() => screens.filter((s) => !/^\d\d-/.test(s.slug)), [screens]);
  return (
    <main className="ds-page">
      <header className="ds-hero">
        <div>
          <p className="eyebrow is-gold">Stitch design system · Google Stitch export</p>
          <h1>One trust language, <em>32 screens</em>.</h1>
          <p className="ds-lede">The Stitch API generated a full Kavach Trust OS design system and 17 product screens plus 15 brand, component and system sheets. They are the design direction; the live product is the React/Next.js app, and every product screen maps to a working route.</p>
          <div className="ds-actions">
            <Link className="btn btn-gold" href="/">Open live Trust Operations</Link>
            <Link className="btn btn-outline" href="/customer">Open live Customer check</Link>
            <Link className="btn btn-outline" href="/judge">Judge &amp; proof</Link>
            <a className="btn btn-outline" href="/stitch/design-system.md" target="_blank" rel="noopener">Design system .md ↗</a>
          </div>
        </div>
        <div className="ds-tokens" aria-label="Stitch design tokens">
          {TOKENS.map(([name, hex, use]) => (<div key={name} className="ds-token"><span style={{ background: hex }} /><strong>{name}</strong><em>{hex}</em><small>{use}</small></div>))}
        </div>
      </header>

      {error && <div className="ds-error" role="alert"><Icon name="alert" /> {error}</div>}

      <section className="ds-section" aria-labelledby="map-h">
        <div className="ds-head"><div><p className="eyebrow">Screen → build map</p><h2 id="map-h">What Stitch designed, and where it lives</h2><p>Design references are not shipped as static pages. Each one is implemented as React state in the Next.js app, backed by the live FastAPI API.</p></div><span className="ds-badge">17 product screens</span></div>
        <div className="ds-map"><table><thead><tr><th>Stitch screen</th><th>Live route</th><th>Status</th><th>Implementation</th></tr></thead><tbody>{MAP.map(([screen, route, status, note]) => (<tr key={screen}><td><strong>{screen}</strong></td><td><code>{route}</code></td><td><span className={'ds-status ' + (status.startsWith('Live') ? 'is-live' : 'is-adapt')}>{status}</span></td><td>{note}</td></tr>))}</tbody></table></div>
      </section>

      <section className="ds-section" aria-labelledby="gallery-h">
        <div className="ds-head"><div><p className="eyebrow">Design gallery</p><h2 id="gallery-h">Browse the Stitch export</h2><p>Select a screen to preview its original Stitch export. Loading uses the generated HTML only for reference; the product itself runs on live data.</p></div></div>
        <div className="ds-gallery">
          <aside className="ds-list" aria-label="Stitch screens">
            <p className="ds-group">Product screens</p>
            {product.map((s) => (<button key={s.slug} type="button" className={'ds-row ' + (active && active.slug === s.slug ? 'is-active' : '')} onClick={() => setActive(s)}><span className="ds-num">{(s.slug.match(/^\d+/) || [''])[0]}</span><span><strong>{s.label}</strong><em>{s.dir.replaceAll('_', ' ')}</em></span></button>))}
            <p className="ds-group">Brand, components &amp; system sheets</p>
            {sheets.map((s) => (<button key={s.slug} type="button" className={'ds-row ' + (active && active.slug === s.slug ? 'is-active' : '')} onClick={() => setActive(s)}><span className="ds-num"><Icon name="spark" /></span><span><strong>{s.label}</strong><em>{s.dir.replaceAll('_', ' ')}</em></span></button>))}
          </aside>
          <div className="ds-preview">
            {active ? (
              <>
                <div className="ds-preview-head"><div><p className="eyebrow">Stitch reference</p><h3>{active.label}</h3><p>{active.dir}</p></div><a className="btn btn-outline btn-sm" href={active.src} target="_blank" rel="noopener">Open full screen ↗</a></div>
                <div className="ds-frame"><iframe key={active.slug} src={active.src} title={'Stitch reference: ' + active.label} loading="lazy" /></div>
                <p className="ds-fine">Reference export only. Tailwind CDN is loaded inside the preview; the live app has no external CSS/JS dependency. Design tokens: Inter, Spline Sans Mono, midnight navy, electric teal, amber, muted red.</p>
              </>
            ) : <div className="ds-empty"><Icon name="spark" /><p>Loading Stitch gallery…</p></div>}
          </div>
        </div>
      </section>

      <section className="ds-section" aria-labelledby="ds-doc-h">
        <div className="ds-head"><div><p className="eyebrow">Design system</p><h2 id="ds-doc-h">What the export defines</h2></div><a className="btn btn-outline" href="/stitch/design-system.md" target="_blank" rel="noopener">Read full markdown ↗</a></div>
        <div className="ds-cards">
          <article><h3>Palette</h3><p>Midnight Navy for authority and navigation; Electric Teal for verified trust and analyst actions; Amber for holds; Muted Red for blocks; warm white canvas with pure white surfaces.</p></article>
          <article><h3>Typography</h3><p>Inter across display, heading, body and labels; Spline Sans Mono for UPI handles, case IDs, hashes, timestamps and risk deltas. Tabular numerals for money and counts.</p></article>
          <article><h3>Layout</h3><p>Persistent enterprise rail for ops, generous 12-column workspace, dense tables, evidence-first case files, and a calm mobile-first customer surface. Advisory, not authority: no unearned “safe” claims.</p></article>
          <article><h3>What shipped</h3><p>The live Next.js app uses a custom paper/ink/indigo/marigold system for the customer and ops surfaces; this export is the alternative Stitch direction and the reference for the Trust graph, case workspace and verification lab. We did not copy Stitch HTML into production.</p></article>
        </div>
      </section>
      <footer className="ds-foot"><p><strong>Kavach Trust OS</strong> · Stitch design export, 19 Dec 2026 · Product code: React/Next.js + FastAPI · Design reference: Google Stitch → <a href="/docs/JUDGE.md" target="_blank" rel="noopener">JUDGE.md</a></p></footer>
    </main>
  );
}
