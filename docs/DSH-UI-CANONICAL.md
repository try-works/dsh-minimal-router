# DSH Router UI — Canonical Design System

Extracted read-only from Paper 2026-11-28. Sources: p-4-0 D1 (60X-0 pages/nav), D2 (63O-0 foundations/theme), D3 (6D5-0 components/variants), D4 (6S9-0 states/compositions); p-2-0 D5 (3OL-0), D6a (3U5-0), D6b (3ZP-0), D7 (451-0), D8 (30C-0); specs S2 (4BO-0), S3 (4BP-0), S4 (4BQ-0), S5 (4BR-0).

Authoritative = p-4-0 design system. Where p-2-0 boards diverge, the divergence is marked [DRIFT] and is a defect to fix, not a token.

---

## 1. Color tokens

One light theme: router-light. One red, **no green**.

| Token | Hex | Role |
|---|---|---|
| --bg | #FFFFFF | page background |
| --surface | #FAFAF9 | read-only panels, selected rows |
| --line | #EAEAEA | default hairline, table row separators |
| --ink | #111111 | primary text, accent, active chip/underline |
| --muted | #777777 | secondary text |
| --danger | #B42318 | errors only |

Supporting grays (used, not tokens): #333333 secondary body · #555555/#666666 muted labels · #999999 metadata only · #AAAAAA disabled/meta-on-dark · #767676 disabled chip text · #DFDFDD card stroke · #D6D6D3 dashed disabled border · #F0F0F0 light row border · danger surface #FEF3F2 stroke #EFD5D2.

Rules: no gradients, no colour-coded routes, no second accent; charts use ink opacity. One red, no green success. [DRIFT] Engine 'healthy' used #2F6F4E green — remove; health = ink dot + text. #999999 is metadata only, never body text.

---

## 2. Typography

Families: **Geist** (display/title/sentence/body), **Inter** (small/UI), **Geist Mono** (data/meta/numbers). Decision 2026-11-28: the sentence and prose use Geist, not Inter.

| Token | Family | Size/line | Weight | Tracking | Use |
|---|---|---|---|---|---|
| display | Geist | 30 / 34 | 400 | -0.025em | page title — architecture boards only; app pages have none |
| title | Geist | 20 / 24 | 500 | — | section heading |
| sentence | Geist | 19 / 24 | 400 | -0.012em | Router Overview sentence |
| body | Inter | 14 / 20 | 400 | — | prose (non-sentence) |
| small | Inter | 13 / 18 | 400 | — | descriptions |
| meta | Geist Mono | 12 / 16 | 400 | — | data · table meta |

Rules: no eyebrow / no all-caps kicker; mono is for data, not for section labels; numbers use Geist with tabular figures for tables and KPIs; raw data values use Geist Mono.

[DRIFT] p-2-0 uses 7.5–9px mono uppercase for section labels, KPI labels, table headers and card titles ('ADAPTER', 'MODEL', 'DECISION ORDER'). Rebuild as small/title (not mono, not all-caps), 12–13px minimum.

Correct applied sizes (from the canonical 5-tab boards):
- Tab label: 13 / 16 Inter; active 500 #111111, inactive 400 #555555.
- KPI value: 18 / 22 Geist #111111 (tabular).
- KPI label: 10 / 13 Geist Mono #5F5F5F uppercase [DRIFT → small 13/18 Inter, sentence case].
- KPI caption: 10.5 / 14 Inter #666666.
- Table header: 9.5 / 12 Geist Mono #5F5F5F uppercase [DRIFT → meta 12/16].
- Table name: 12.5 / 16 Inter 500 #111111.
- Table cell: 10.5 / 14 Geist Mono #222222.
- Table sub/meta: 9.5 / 12 Geist Mono #555555.
- Card title: 10 / 13 Geist Mono #5F5F5F uppercase [DRIFT → title 20/24 or small 13/18].
- Chip text: 10.5 / 14 Inter.
- Footer/meta line: 9.5–10 / 12–13 Geist Mono #5F5F5F / #767676.

---

## 3. Spacing & layout

Spacing scale (4px base): **4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48**.

- Page padding: **32** each side.
- Content max-width: **752** (decision 2026-11-28; p-2-0 sentence Geist 19/24).
- Section gap: **28** + hairline rule between sections.
- Row height: **36 / 44** (dense tables keep **44** for hit area).
- Form row: **64**.
- Tab row: **44** (the page top; no title block adds vertical space).
- Column gutter: **24**.

Grid: single **12-column** grid, content max 752, left-aligned inside host padding. Tables scroll horizontally before type shrinks. Sections stack (single column) — no second sidebar / window frame.

[DRIFT] p-2-0 uses 40–44px page padding and ~1090 content width. Rebuild to 32 / 1180.

---

## 4. Radius · border · shadow

| Element | Radius |
|---|---|
| chip | 4 |
| input / button | 6 |
| card | 8 |
| popover | 10 |
| page frame | 12 |
| modal | 12 |

Borders: hairline 1px #EAEAEA; card stroke 1px #DFDFDD; disabled ('later') chip 1px dashed #D6D6D3 fill #FAFAF9 text #767676; active chip #111111 fill white text; focus ring 2px ink + 2px offset (always visible).

Elevation (only floating editors — popover/modal, never cards/tables/buttons): 0 18px 44px rgba(0,0,0,.12); 0 2px 8px rgba(0,0,0,.06).

---

## 5. Shared card / section anatomy

Card: --surface #FAFAF9 or #FFFFFF fill, 1px #DFDFDD stroke, radius 8, padding 18. Title = title 20/24 500 (Geist) — not mono-uppercase. Sections stack with 28 gap.

Header / nav (no page titles):
- DSH shell is inherited (sidebar 264, brand, workspaces, chat) — the router never draws it.
- The **tab row (44px)** is the page top.
- Tabs: Overview · Models · Routing · Activity · Engine (5). Active = 2px #111111 underline, weight 500; inactive = 400 #555555.
- Tab row right: health dot (ink #111111) + text 'healthy' (10px mono), Refresh, gear (22×22).
- **No page title, no breadcrumb, no title meta line.** The tab row already indicates the page.

---

## 6. Table / row / detail-pane anatomy + per-page grid

Shared row: height 44 (dense); left 'selected' rail 2px #111111 (transparent when not selected); selected row background #FAFAF9; 1px #F0F0F0 separators.

### Models (S2) — split: table 800 / detail 264
- KPI row: 4 tiles (local pool · memory · concurrent-at-floor · evictions).
- Table columns: Model · State · Memory · KV · Conc · TPS · TTFT.
- Detail pane: selected-model title 17/22 500, 'selected · default' meta, fact rows (State / Role / Throughput / KV cache / ceiling), speed-over-concurrency chart.
- Footer: pressure strip (memory / KV / concurrency) + 'snapshot · policy r7'.

### Routing (S3) — split: main 660 / rail 340
- Main: current-decision card (model-first line with role and skipped candidates, applied / not-applied-with-reason badge + four-gate chain), decision-order table (1 Residency → 2 Headroom → 3 Floor → 4 Fallback, each with source), escapes bar chart (24 h, sums to stated total).
- Rail: ceiling chart (bands D6a / continuous D6b), ceiling-by-context table, contract limits (concurrency ceiling, memory guard), pinned card.
- Gate source labels: adapter · derived · router (never oMLX field names).

### Activity (S4) — single full-width table + bottom record strip
- Filters row: last 24 h · all roles · all models · all outcomes · export csv.
- KPI row: requests · ran locally · tokens · p50 decode · p50 TTFT · evictions.
- Table columns: time · request · model · role · gate · policy · outcome · decision; outcome is applied or not applied with a reason (+ policyRev · gate · decision in the joined record).
- Joined record strip: queue → prefill → decode → outcome timeline + KV/memory/outcome.

### Engine (5th tab) — adapter full-width + two columns
- Adapter card full width: 'Adapter' title, 'CURRENT · oMLX 0.8.3' meta, chips (oMLX·current filled / mtplx·later + mlx-serve·later dashed-disabled), health status line ('admin API 200 · 34 ms · 3 of 3 models · last test 14:32:05').
- Below: Connection card | Models card — two equal columns.
- Footer: 'read-only · five tabs'. No Save/Reset (router does not change host models).

### Settings (S5) — split: defaults 620 / policy summary 300
- Router defaults panel: endpoint, ledger directory, poll interval, advisory toggle, Reset/Save.
- Policy summary card: current sentence values + 'Open Overview' link.

Column-split normalization (12-col grid, gutter 24): main 8 cols ≈ 787 / side 4 cols ≈ 393. Use this target when reconciling 800/264 and 660/340.

---

## 7. State layouts (loading / empty / error / stale / offline / partial)

Every state has a visible reason and a way out. No shimmer, no fake rows, no page-level spinners.

| State | Layout |
|---|---|
| loading (page) | first read → static hairline rows (no shimmer, no spinner) |
| empty (page) | one sentence + reason; no fake rows |
| stale | stale marker with age + last-known facts; Refresh |
| offline | offline status (dot + text); dependent actions disabled; Refresh |
| partial | explicit missing-link badge (e.g. '3 of 5 sources', 'join missing'); never drop/zero the row |
| table empty | filter returns nothing → inline message; reset filter |
| table error | request fails → inline message; Retry |
| editor conflict | 409 → 'changed elsewhere — reload' with server value; Reload · Cancel |
| settings dirty/saving/saved/error/disabled | dirty primary · saving disabled · saved confirmation · field error · disabled has no focus stop |

Loading/empty/error replace the table, never the whole page.

---

## 8. Motion & accessibility

Motion: 120ms chips/buttons, 180ms popovers; ease-out; opacity + transform only. No entrance choreography, no spring, no loop. Reduced motion removes fade/scale, keeps focus.

Accessibility: visible focus ring (2px ink + 2px offset); Tab/Shift+Tab/Enter/Space/Esc; chips have role/name/label; editors trap focus and return it; 44px min hit area; contrast #111 on white ≥ 18:1, secondary ≥ 4.5:1; no color-only status (dot + text); honor prefers-reduced-motion.

---

## 9. Drift register (fix these)

1. Green health #2F6F4E → ink dot + text.
2. 7.5–9px mono-uppercase labels/titles → small/title sentence case, ≥12px.
3. Page padding 40/44 → 32; content width → max 1180.
4. Tab row 4 tabs → 5 tabs (Engine). Tab label 12px → 13px.
5. Card stroke #E3E3E1 → #DFDFDD.
6. Models 800/264 and Routing 660/340 → reconcile to 8/4 cols (787/393) on the 12-col grid.
7. KPI sample data (pool memory 92/128 · guard 112) is a fixture, not a token.

---

## Decision log

- 2026-11-28 (Owner): typeface is **Geist** for sentence/body; Router content column **752px** (sentence Geist 19/24, letter-spacing -0.012em). Resolves the Run 11 audit conflict between p-2-0 and this doc; p-2-0/p-4-0 token pages need aligning in the token/visual repair task.
