---
name: Kavach Trust Operations Center
colors:
  surface: '#f9f9ff'
  surface-dim: '#c9dbff'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f0f3ff'
  surface-container: '#e8eeff'
  surface-container-high: '#dfe8ff'
  surface-container-highest: '#d6e3ff'
  on-surface: '#071b37'
  on-surface-variant: '#434655'
  inverse-surface: '#1f314d'
  inverse-on-surface: '#ecf0ff'
  outline: '#747686'
  outline-variant: '#c4c5d7'
  surface-tint: '#2351da'
  primary: '#0036b1'
  on-primary: '#ffffff'
  primary-container: '#1f4ed8'
  on-primary-container: '#cbd3ff'
  inverse-primary: '#b7c4ff'
  secondary: '#7f5700'
  on-secondary: '#ffffff'
  secondary-container: '#fdb734'
  on-secondary-container: '#6d4a00'
  tertiary: '#004e48'
  on-tertiary: '#ffffff'
  tertiary-container: '#006861'
  on-tertiary-container: '#8fe4da'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dde1ff'
  primary-fixed-dim: '#b7c4ff'
  on-primary-fixed: '#001452'
  on-primary-fixed-variant: '#0038b6'
  secondary-fixed: '#ffdead'
  secondary-fixed-dim: '#ffba3c'
  on-secondary-fixed: '#281900'
  on-secondary-fixed-variant: '#604100'
  tertiary-fixed: '#9cf2e8'
  tertiary-fixed-dim: '#80d5cb'
  on-tertiary-fixed: '#00201d'
  on-tertiary-fixed-variant: '#00504a'
  background: '#f9f9ff'
  on-background: '#071b37'
  surface-variant: '#d6e3ff'
typography:
  headline-lg:
    fontFamily: Newsreader
    fontSize: 36px
    fontWeight: '500'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Newsreader
    fontSize: 28px
    fontWeight: '500'
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Newsreader
    fontSize: 28px
    fontWeight: '500'
    lineHeight: 36px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Newsreader
    fontSize: 22px
    fontWeight: '500'
    lineHeight: 28px
    letterSpacing: -0.01em
  title-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.01em
  title-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 18px
    letterSpacing: 0.01em
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.25rem
  margin: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system establishes an editorial fintech trust command center tailored for Indian UPI pre-payment fraud intelligence. Built for risk analysts, fraud operations teams, and compliance officers, the interface balances high-density telemetry with the calm authority of a financial broadsheet.

The visual language blends **Minimalism** with **Corporate / Modern** precision:
- **Editorial Authority:** Crisp typographic hierarchy pairs literary serif headlines with utilitarian sans-serif data tables and tabular numerals, signaling institutional trust and analytical rigor.
- **Tactile Paper Surfaces:** Warm ivory backgrounds and elevated off-white cards evoke physical ledger paper, reducing eye strain during extended monitoring sessions.
- **Calm Operational Focus:** Generous breathing room, fine 1px structural rules, and restrained semantic color usage ensure high-risk alerts stand out immediately without visual noise.

## Colors

The palette is anchored in warm paper neutrals and deep ink, reserving saturated hues strictly for interactive actions and risk-state signaling.

- **Backgrounds & Surfaces:** The primary canvas uses warm ivory (`#f7f2e8`) with a subtle paper grain. Elevated cards, drawers, and data panels sit on crisp off-white (`#fffdf9`) or pure white (`#ffffff`) to create clear separation without heavy drop shadows.
- **Ink & Borders:** Deep navy (`#10233f`) serves as the primary ink for headings, body copy, and tabular data. Muted slate-navy (`#475569`) supports secondary metadata, while fine 1px warm-gray/navy rules (`rgba(16, 35, 63, 0.12)`) define structural boundaries.
- **Action & Brand Accents:** Indigo (`#1f4ed8`) drives primary actions, active navigation states, and focus rings. Marigold (`#e7a41f`) provides a warm secondary accent for pending-review flags, watchlist indicators, and editorial highlights.
- **Semantic Status:**
  - **Verified / Safe:** Emerald (`#0f766e` / `#059669`) indicates cleared UPI handles, verified merchant VPA (Virtual Payment Address) records, and low-risk transactions.
  - **Blocked / High-Risk:** Oxblood red (`#881337` / `#991b1b`) signals blocked transactions, mule-account rings, and critical fraud alerts.

## Typography

The typographic system pairs **Newsreader** for editorial display headings with **Inter** for dense operational data, controls, and metadata.

- **Editorial Headings:** `Newsreader` is reserved for page titles, brief summaries, and KPI hero callouts, lending an authoritative, broadsheet-like cadence to the command center.
- **Tabular Precision:** All `Inter` instances displaying UPI transaction amounts (INR), risk scores, timestamps, VPA counts, and latency metrics must enable `font-variant-numeric: tabular-nums` so columns align vertically.
- **Uppercase Micro-Labels:** `label-sm` is styled in uppercase with `0.04em` tracking for table column headers, status badges, and section eyebrows.

## Layout & Spacing

This design system uses a **12-column fluid grid** with generous outer margins and disciplined internal card padding to keep dense fraud intelligence scannable.

- **Desktop (>= 1280px):** 12-column grid with `2rem` (32px) outer canvas margins and `1.25rem` (20px) gutters. Primary investigation views pair an 8-column transaction ledger or graph canvas with a 4-column contextual risk dossier.
- **Tablet (768px – 1279px):** Collapses to an 8-column grid with `1.5rem` (24px) margins. Secondary inspection drawers stack below or slide over the main ledger.
- **Mobile (< 768px):** Single-column fluid stack with `1rem` (16px) margins and `1rem` (16px) vertical gaps between cards.
- **Breathing Room:** Cards maintain `1.5rem` (`space-lg`) internal padding, while adjacent sections separate by `2.5rem` (`space-xl`) to prevent visual crowding.

## Elevation & Depth

Hierarchy is communicated through **tonal layers** and **low-contrast outlines** rather than heavy drop shadows.

- **Base Canvas:** Warm ivory (`#f7f2e8`) forms the lowest plane.
- **Elevated Cards:** Crisp white/ivory (`#fffdf9` / `#ffffff`) surfaces sit above the canvas, bounded by fine `1px solid rgba(16, 35, 63, 0.12)` rules.
- **Ambient Shadows:** Only floating overlays (command palettes, popovers, and slide-over investigation drawers) use a soft, diffused shadow (`0 12px 32px -8px rgba(16, 35, 63, 0.10)`) tinted with deep navy.

## Shapes

The shape language balances crispness with approachability. Primary elevated cards and investigation containers use **14px (`0.875rem`)** rounded corners, sitting cleanly within the roundedness scale. Interactive controls—buttons, inputs, and table row highlights—use `0.5rem` (8px) corners, while status chips and risk-score pills use full pill rounding (`9999px`).

## Components

- **Buttons:**
  - *Primary:* Solid indigo (`#1f4ed8`) fill, crisp white text, `0.5rem` radius, `0.5rem 1rem` padding.
  - *Secondary:* Transparent fill with `1px solid rgba(16, 35, 63, 0.2)` border and deep navy (`#10233f`) text.
  - *Destructive / Block:* Oxblood red (`#881337`) fill for irreversible actions such as blocking a VPA or freezing a merchant settlement.
- **Chips & Risk Badges:** Pill-shaped (`9999px`) with `label-sm` typography. Semantic states use subtle tinted backgrounds (e.g., 10% opacity emerald or oxblood) paired with full-saturation text and a 1px matching border.
- **Cards:** `#fffdf9` or `#ffffff` background, `14px` (`0.875rem`) border radius, `1px solid rgba(16, 35, 63, 0.12)` border, and `1.5rem` internal padding.
- **Input Fields:** White (`#ffffff`) background, `1px solid rgba(16, 35, 63, 0.2)` border, `0.5rem` radius, and a `2px` indigo (`#1f4ed8`) focus ring.
- **Lists & Data Tables:** Crisp `1px` horizontal hairlines (`rgba(16, 35, 63, 0.08)`), generous `0.75rem` vertical row padding, and tabular numerals for all financial and risk-score columns.
- **Checkboxes & Radio Buttons:** `1px` navy border with indigo (`#1f4ed8`) fill and crisp white checkmarks when selected.
- **Domain-Specific Components:**
  - *Pre-Payment Risk Dossier:* A 4-column sticky side panel displaying VPA age, device fingerprint match, and velocity-rule triggers.
  - *Rule-Trigger Timeline:* A vertical hairline timeline showing real-time fraud-engine checks in chronological order.