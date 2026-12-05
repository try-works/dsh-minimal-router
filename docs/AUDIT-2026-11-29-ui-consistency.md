# UI Consistency Audit — dsh-local-router Router UI

Run 22 · T-027 · 2026-11-29 · auditor: run22-auditor

**Verdict on Owner’s report: CONFIRMED.** The five tabs and the Router settings
sheet do not reuse one set of components, layout or styling. The single biggest
cause is structural: the evidence pages ship **three sequential CSS blocks that
redefine the same selectors** (<code>PageCss</code> base → “canonical overrides” →
“R7f split”), and the Overview page is a **separate styling system** (its own
<code>ScopeStyle</code> plus inline styles) from the four evidence pages. All findings
below are measured from the running instance (1440×900 and 390×844) and from
<code>packages/ui/src/*.ts</code> / <code>packages/plugin/client/RouterPage.ts</code>. No source was
changed.

How this was measured: a fresh DSH instance (<code>--profile router-test --port 52282</code>,
<code>DSH_ROUTER_DATA_DIR=/tmp/router-r22</code>) seeded with 7 ledger rows, driven by
headless Chrome on CDP 9352. Computed styles were read per tab via
<code>getComputedStyle</code>; token drift was measured by parsing the CSS template
literals in <code>tokens.ts</code>, <code>Overview.ts</code>, <code>EvidencePages.ts</code> and <code>RouterPage.ts</code>.
Screenshots: <code>docs/assets/runs/22-ui-consistency-audit/</code> (12 PNGs, 1440 and 390
for Overview/Models/Routing/Activity/Engine/settings).

---

## 1. Findings

| ID | Title | Axis | Severity | Canonical thing to use |
|----|-------|------|----------|------------------------|
| F-22-01 | EvidencePages ships three overlapping CSS blocks for the same selectors | components | **high** | one <code>PageCss</code> block |
| F-22-02 | Overview and the evidence tabs are two separate styling systems | components | **high** | one shared page/section/chip component set |
| F-22-03 | Two parallel chip implementations (5px vs 4px) | components | **high** | one <code>Chip</code> component |
| F-22-04 | Two button styles (<code>.router-button</code> vs <code>.router-shell-action</code>) | components | medium | one <code>Button</code> component |
| F-22-05 | Three table/row primitives (min-height 44/44 · height 52 — rendered heights vary) | components | medium | one <code>Row</code> primitive |
| F-22-06 | Three empty/notice/error state paths | components | medium | one <code>Notice</code> + one <code>EmptyState</code> |
| F-22-07 | Page padding 40/44/48 (Overview) vs 32 (evidence) | layout | **high** | page padding 32 |
| F-22-08 | Card/detail padding 16px vs canonical 18px | layout | medium | padding 18 |
| F-22-09 | KPI value 20px, detail pane 328px vs canonical 18px/264px | layout | medium | 18px / 8-col grid |
| F-22-10 | Control/label type drift (button 11px, labels 9→13px) | layout | medium | small 13px |
| F-22-11 | 15 literal font sizes, no type-scale tokens | tokens | **high** | type tokens (30/20/19/14/13/12) |
| F-22-12 | Radius tokens defined but unused; literal 4/5/6/8/10/50% | tokens | medium | <code>var(--radius-*)</code> |
| F-22-13 | Three hairline grays used interchangeably | tokens | medium | <code>--line</code> #EAEAEA + <code>--stroke</code> #DFDFDD |
| F-22-14 | Two shadow systems + two “black” inks (vendor leak) | tokens | low | router elevation + <code>--ink</code> |
| F-22-15 | No hover state on page controls (only shell action) | states | **high** | one hover treatment |
| F-22-16 | Disabled/error expressed three different ways | states | medium | one state vocabulary |

### F-22-01 — EvidencePages ships three overlapping CSS blocks (components, high)

**Measured evidence.** <code>packages/ui/src/EvidencePages.ts</code> builds <code>PageCss</code> by
concatenating three sequential blocks that target the same class names:

1. base block (<code>.router-page { padding:16px 32px 0 } …</code>, mono 9px uppercase labels),
2. <code>/* Canonical design system overrides */</code> (<code>.router-page { padding:32px; gap:28px }</code>, Inter 13px labels),
3. <code>/* R7f two-pane split */</code> (<code>.router-detail { flex:0 0 328px }</code>, <code>.router-kpi-value { font-size:20px }</code>, <code>.router-model-name { font-size:14px }</code> …).

The cascade order is the only thing that decides the rendered value. Two counts,
both over the <code>PageCss</code> literal in <code>EvidencePages.ts</code> (259 top-level +
<code>@media</code> rules):

- **Distinct rule blocks** (brace-depth-aware walk; class matched as a token, so
  <code>.router-kpi</code> does not also match <code>.router-kpis</code>/<code>.router-kpi-label</code>):
  <code>.router-segment-button</code> ×8, <code>.router-detail</code> ×7, <code>.router-kpi</code> ×6,
  <code>.router-chip</code> ×6, <code>.router-panel</code> ×6, <code>.router-button</code> ×5,
  <code>.router-row</code> ×5, <code>.router-page</code> ×4, <code>.router-body</code> ×4, and ×3:
  <code>.router-kpis</code>, <code>.router-model-name</code>, <code>.router-th</code>, <code>.router-gate</code>.
- **Raw substring occurrences** (what a plain <code>grep -o</code> counts): <code>.router-kpi</code> 18,
  <code>.router-detail</code> 13, <code>.router-page</code> 11, <code>.router-segment-button</code> 8,
  <code>.router-button</code> 6. The <code>.router-kpi</code> 18 and <code>.router-gate</code> 17 include
  substring matches (<code>.router-kpis</code>, <code>.router-kpi-label/value/sub</code>,
  <code>.router-gate-name/meaning/source</code>, <code>.router-gates-head</code>), not the class itself.

The earlier “×6, ×5” figures came from a flat-brace regex that miscounted the
nested <code>@media</code> block; they are superseded by the rule-block counts above.

Because the three blocks disagree on the same properties, the “winner” is not a
token or a design decision — it is source order. This is the root cause of most
layout/token drift below.

**Canonical.** One <code>PageCss</code> block whose values are <code>docs/DSH-UI-CANONICAL.md</code>.

**Consolidation.** Delete the base and “canonical overrides” blocks; make the R7f
block the only block and fold the canonical values (§1–§9) into it, then close
the matching <code>docs/DSH-UI-CANONICAL.md</code> §9 drift register items.

### F-22-02 — Overview and the evidence tabs are two styling systems (components, high)

**Measured evidence.** Overview (<code>packages/ui/src/Overview.ts</code>) renders its own
container <code>.router-overview</code>, its own <code>ScopeStyle</code> stylesheet, and inline
<code>.style({…})</code> for the sentence, chips and editor — it does **not** import or
render <code>PageCss</code> or any <code>Kpis</code>/<code>Footer</code>/<code>EvidenceStatus</code>/card helper. The four
evidence pages (<code>EvidencePages.ts</code>) share <code>Styles</code>, <code>Kpis</code>, <code>Footer</code>,
<code>EvidenceStatus</code>, <code>EvidenceNotice</code>. So “page”, “section header”, “card” and
“chip” each have **two owners**: Overview and EvidencePages.

**Canonical.** One shared page shell (padding, max-width), one <code>SectionHeader</code>
(<code>title 20/24</code>), one <code>Chip</code>, one <code>Card</code>.

**Consolidation.** Extract <code>Page</code>, <code>SectionHeader</code>, <code>Chip</code>, <code>Card</code>,
<code>Notice</code>, <code>EmptyState</code> into <code>packages/ui/src/components/</code> and have Overview and
EvidencePages import them.

### F-22-03 — Two parallel chip implementations (components, high)

**Measured evidence.** The Overview scope chip is an inline-styled
<code>.router-scope-chip</code> wrapping a UI SDK <code>&lt;ui-select&gt;</code>:
<code>border-radius:5px; padding:0 7px; height:26px; font-size:13px; border:1px solid var(--stroke)</code>
(<code>Overview.ts:669,710,744</code>), with ~30 lines of <code>!important</code> overrides in
<code>ScopeStyle</code> to shrink the vendor select. The Activity filter chip is a plain
<code>&lt;button class="router-chip"&gt;</code>:
<code>border-radius:4px; padding:4px 10px; min-height:24px; font-size:9.5px; border:1px solid var(--hairline)</code>.
Two chips → two radii (5 vs 4), two borders (--stroke vs --hairline), two type
sizes (13 vs 9.5), two heights (26 vs 24), two element kinds (<code>&lt;ui-select&gt;</code> vs
<code>&lt;button&gt;</code>).

**Canonical.** One chip: radius 4, text 10.5/14 Inter (canonical §2).

**Consolidation.** Build one <code>Chip</code> component (or a <code>ui-sdk</code> chip) and use it for
both the scope editor and the Activity filters.

### F-22-04 — Two button styles (components, medium)

<code>.router-button</code> (evidence pages): <code>font:11px/14 Inter; padding:8px 12px; radius 6</code>.
<code>.router-shell-action</code> (tab row Refresh/gear): <code>font:12px/16 Inter; padding:4px 8px; radius 6</code>.
Two buttons, same role, different type size and padding. Consolidate on one
<code>Button</code> (small 13/18, radius 6).

### F-22-05 — Three table/row primitives (components, medium)

Models <code>.router-row</code> (min-height 44px), Activity <code>.router-activity-row</code>
(min-height 44px), Routing <code>.router-gate</code> (height 52px) — plus <code>.router-kv</code>
fact rows and <code>.router-record-row</code>. Three near-identical “row + selected rail”
primitives. Consolidate on one <code>Row</code> with a <code>variant</code> (dense 44 / gate 52).

_Corrected (Run 29, R-29-02): the 44px values are <code>min-height</code>s, not fixed
heights, so rendered heights vary — Models 73/53/45/45, Activity 45, Routing 53,
Overview 35 (22-ui-consistency-audit/ui-review.md:154)._

### F-22-06 — Three empty/notice/error state paths (components, medium)

- Routing/Activity render inline <code>.router-empty</code> + <code>.router-empty-title/copy/hint</code> — resolved Run 29 (DEC-29-02): all five tabs share <code>EvidenceStatus</code>; the inline hint line moved into its <code>hint</code> slot.
- <code>EvidenceStatus</code> component (loading/empty/error) with <code>.router-state</code> skeleton.
- <code>EvidenceNotice</code> component (stale/offline/partial) with <code>.router-notice</code>.
- Overview renders inline <code>.router-save-error</code> and <code>.router-conflict-notice</code>.

Four state renderers where canonical §7 specifies one notice + one empty layout.
Consolidate on <code>Notice</code> + <code>EmptyState</code> + <code>InlineError</code>.

### F-22-07 — Page padding drift (layout, high)

Overview <code>.router-overview</code> inline: <code>padding:40px 44px 48px</code> (<code>Overview.ts:641</code>),
no max-width. Evidence <code>.router-page</code>: <code>padding:32px; max-width:1180px; gap:28px</code>
(computed 32/28 on all four evidence tabs). Canonical §3: **32 / 1180**. Overview
is the drift the canonical register already flags (§9 #3 “40/44 → 32”).

### F-22-08 — Card/detail padding (layout, medium)

<code>.router-card</code> and <code>.router-detail</code> both render <code>padding:16px</code> (computed).
Canonical §5 card anatomy: **padding 18**.

### F-22-09 — KPI value and detail pane widths (layout, medium)

<code>.router-kpi-value</code> renders **20px/24** (R7f block) vs canonical **18px/22**.
<code>.router-detail</code> renders <code>flex:0 0 328px</code> (R7f) vs canonical **264px**
(§6 “table 800 / detail 264”, §9 #6 “reconcile to 8/4 cols 787/393”).
<code>.router-panel</code> is 328px (R7f) vs 340px (base block).

### F-22-10 — Control/label type drift (layout, medium)

<code>.router-button</code> <code>font-size:11px</code> (canonical small 13px); <code>.router-input</code>
<code>font-size:11px; height:38px</code>; section labels span three treatments — 9px mono
uppercase (base, dead), 13px Inter (canonical override), 20px <code>SANS</code> (R7f
<code>.router-gates-head</code>/<code>.router-panel-label</code>). Same “label” job, three sizes.

### F-22-11 — 17 distinct font-size literals in EvidencePages CSS, no type tokens (tokens, high)

Method: regex <code>font-size:\s*([\d.]+)px</code> over the raw <code>.ts</code> source (CSS
template literals) and <code>fontSize:\s*"([\d.]+)px"</code> for inline <code>.style({…})</code>
objects, counted per file, then the union of distinct values.

| File | CSS <code>font-size</code> decls | distinct CSS values | inline <code>fontSize</code> decls | distinct inline values |
|---|---|---|---|---|
| EvidencePages.ts | 111 | 17 (8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 15, 17, 18, 20, 22px) | 2 | 2 (10, 12px) |
| Overview.ts | 3 | 3 (10, 11, 17px) | 27 | 8 (9, 10, 10.5, 11, 12, 13, 14, 19px) |
| RouterPage.ts | 10 | 4 (10, 12, 13, 14px) | 0 | 0 |
| tokens.ts | 0 | 0 | 0 | 0 |

Union across the four files (CSS + inline): **18 distinct px values** (adds 8.5,
19, 22 to the earlier 15). Every value is a literal; <code>tokens.ts</code> defines
**0** <code>--font-size-*</code> tokens. The canonical scale defines **6** (display 30 ·
title 20 · sentence 19 · body 14 · small 13 · meta 12); the non-scale sizes
(8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12.5, 15, 17, 18, 22) are drift canonical
§2/§9 #2 already names (“7.5–9px mono-uppercase → ≥12px”). The run’s review
register (run22-ui-reviewer) records that only a subset of these render, the rest
being overridden in the cascade.

### F-22-12 — Radius tokens defined but unused (tokens, medium)

<code>tokens.ts</code> defines <code>--radius-chip/button/card/popover/large</code> (4/6/8/10/12) but the
CSS uses **literals** <code>4, 5, 6, 8, 10, 50%</code>. The <code>5px</code> value (Overview inline chip
+ a vendor default) is not in the scale, and <code>12px</code> (page frame) is never used.
The rendered-DOM sweep found radii <code>4px, 5px, 6px, 8px, 50%</code>.

### F-22-13 — Three hairline grays (tokens, medium)

Three near-identical grays are used interchangeably as 1px borders:
<code>--line</code> #EAEAEA, <code>--hairline</code> #E3E3E1, <code>--stroke</code> #DFDFDD (plus <code>--row-line</code>
#F0F0EE). Canonical §1/§4: hairline = <code>--line</code> #EAEAEA, card stroke = #DFDFDD;
<code>--hairline</code> #E3E3E1 is exactly the drift §9 #5 flags (“card stroke #E3E3E1 →
#DFDFDD”). <code>.router-chip</code> borders <code>var(--hairline)</code> while <code>.router-detail</code>/
<code>.router-record</code> border <code>var(--stroke)</code> — the same 1px line is three tokens.

### F-22-14 — Two shadow systems + two blacks (tokens, low)

The router popover/settings shadow is a literal
<code>0 18px 44px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06)</code> (matches canonical),
but the rendered DOM also contains a **vendor shadow**
<code>oklch(0 0 0/.06) 0 1px 2px, oklch(0 0 0/.16) 0 8px 24px -8px</code> leaking from
<code>&lt;ui-popover&gt;</code>/<code>&lt;ui-tabs&gt;</code>. Likewise the sweep found two near-blacks:
<code>rgb(17,17,17)</code> (<code>--ink</code>) and <code>oklch(0.145 0 0)</code> (vendor default). Vendor
components are not restyled to the router elevation/ink.

### F-22-15 — No hover state on page controls (states, high)

Only <code>.router-shell-action:hover</code> exists. <code>.router-button</code>, <code>.router-chip</code>,
<code>.router-segment-button</code>, <code>.router-model-button</code> and <code>.router-pager-button</code> all
declare <code>transition: opacity 120ms, transform 120ms</code> **but have no <code>:hover</code>
rule**, so hover is visually inert on every page-level control. Canonical §8
expects “120ms chips/buttons”.

### F-22-16 — Disabled/error expressed three ways (states, medium)

Disabled uses <code>:disabled</code> (<code>.router-button</code>, <code>.router-pager-button</code>),
<code>[aria-disabled="true"]</code> (<code>.router-segment-button</code>) and <code>[data-future="true"]</code>
(<code>.router-segment-chip</code>) with three different visual recipes. Error tone uses
both <code>[data-tone="error"]</code> / <code>[data-deferred="true"]</code> attributes and inline
<code>style="color:var(--danger)</code> (<code>.router-save-error</code>, Engine <code>role="alert"</code>).
One state vocabulary would replace all six spellings.

---

## 2. Per-tab measurements (1440×900, computed)

### Layout / spacing

| Property | Overview | Models | Routing | Activity | Engine |
|---|---|---|---|---|---|
| page container | <code>.router-overview</code> inline | <code>.router-page</code> | <code>.router-page</code> | <code>.router-page</code> | <code>.router-page</code> |
| page padding | 40px 44px 48px | 32px | 32px | 32px | 32px |
| page gap | — (no gap) | 28px | 28px | 28px | 28px |
| page max-width | none | 1180px | 1180px | 1180px | 1180px |
| card padding | — (no cards) | — | 16px | 16px | 16px |
| detail/panel width | — | 328px | 328px | 328px | — |
| row height | — | 44px | 52px (gate) | 44px | — |
| KPI value | — | 20px/24 | 20px/24 | 20px/24 | 20px/24 |
| label size | 10px (LIVE) / 13px chip | 13px (kpi) / 12px (th) | 13px / 12.5px gate | 13px / 12px | 13px field |

Distinct values in use: **page padding** 2 (40/44/48, 32) · **card padding** 1
(16) · **row height** 2 (44, 52) · **label type size** ≥5 (9, 10, 12, 12.5, 13,
20) · **control height** 5 (24 chip, 26 chip, 28 shell-action, 32 button, 38 input).

### Style tokens (rendered DOM sweep, 1440)

| Token property | Distinct values in DOM | var() or literal |
|---|---|---|
| font-size | 9, 10, 10.5, 11, 12, 13, 14, 16, 19 px (9) | all literals (no type tokens) |
| color | oklch(.145 0 0), #111, #333, #555, #666, #767676, #777 (7) | #111=var(--ink), grays=var(--*), oklch=vendor literal |
| font-family | Geist Mono, Geist/Inter, Inter (3) | var(--font-*) |
| border-radius | 4px, 5px, 6px, 8px, 50% (5) | literals (+ 5px vendor) |
| box-shadow | router rgba(.12/.06); vendor oklch(.06/.16) (2) | literals |
| border-width | 1px, 2px | literal 1px hairline / 2px focus+tab-underline |

The sweep was taken on the Overview tab before any evidence tab mounted, so it
under-reports evidence-only values; the source parse (§1 F-22-11/12) is the
authoritative token count.

### Interaction / state coverage

| Control family | focus-visible | hover | disabled | empty | error |
|---|---|---|---|---|---|
| shell tab / action | yes (grouped) | action only | — | — | degraded dot |
| <code>.router-button</code> | yes (grouped) | **no** | <code>:disabled</code> | — | inline <code>role=alert</code> |
| <code>.router-chip</code> (filter) | yes (grouped) | **no** | n/a (pressed) | — | — |
| <code>.router-segment-button</code> | yes | **no** | <code>[aria-disabled]</code> | — | — |
| <code>.router-segment-chip</code> | yes | **no** | <code>[data-future]</code> | — | — |
| <code>.router-model-button</code> | yes | **no** | n/a | <code>.router-empty-row</code> | — |
| <code>.router-pager-button</code> | yes | **no** | <code>:disabled</code> | — | — |
| <code>.router-input</code> | yes | n/a | n/a | — | — |
| page state | — | — | — | <code>EvidenceStatus</code> | <code>EvidenceStatus</code> / inline |

Focus is the one axis that is already unified: a single grouped
<code>[data-router-shell] … :focus-visible</code> rule in <code>RouterPage.ts</code> (Run 17 R-17-01).

---

## 3. What is already consistent

- **Focus ring** — one grouped <code>:focus-visible</code> rule covers every control (Run 17 R-17-01). No second focus language.
- **Core color tokens** — <code>--bg/--surface/--line/--ink/--muted/--danger</code> match canonical §1 exactly and are used via <code>var()</code> throughout.
- **Font families** — Geist / Inter / Geist Mono via <code>var(--font-*)</code> only; no literal family strings except <code>inherit</code>.
- **Evidence-tab shell** — the four evidence pages share one <code>Kpis</code>, <code>Footer</code>, <code>Styles</code> helper and one page container (32/28/1180).
- **Tab row** — 5 tabs, 44px, 2px ink underline, health dot + “healthy” (10px mono), Refresh + gear: matches canonical §5.
- **Popover elevation** — the router popover/settings shadow matches canonical elevation exactly.
- **Reduced motion** — <code>prefers-reduced-motion: reduce</code> disables transitions in both <code>ShellCss</code> and <code>PageCss</code>.
- **Honest empty/error states** — no invented rows, dash/“not captured” instead of guessed numbers (canonical §7).

---

## 4. Top-10 consolidation (impact × effort)

1. **Merge the three <code>PageCss</code> blocks into one** (F-22-01) — highest leverage; fixes most of F-22-08/09/10/12/13 at once. *Low effort (delete/merge text), high impact.*
2. **Ship a shared component module** (<code>Page</code>, <code>SectionHeader</code>, <code>Card</code>, <code>Chip</code>, <code>Button</code>, <code>Notice</code>, <code>EmptyState</code>) and migrate Overview onto it (F-22-02, 03, 04, 06). *Medium effort, high impact — directly answers Owner’s “not reusing components”.*
3. **Introduce type-scale tokens** (<code>--font-display/title/sentence/body/small/meta</code>) and replace the 15 literals (F-22-11). *Medium effort, high visibility.*
4. **Normalise page padding** — Overview 40/44/48 → 32, add <code>max-width:1180</code> (F-22-07). *Trivial effort.*
5. **Unify the chip** — one chip (radius 4, 10.5/14) for scope + filters (F-22-03). *Low effort.*
6. **Add hover to page controls** — one <code>:hover</code> rule for button/chip/segment/model/pager (F-22-15). *Trivial effort.*
7. **Use the radius tokens** — replace 4/5/6/8/10/50% literals with <code>var(--radius-*)</code> (F-22-12). *Trivial effort.*
8. **Collapse the three hairlines** — delete <code>--hairline</code>, route borders to <code>--line</code>/<code>--stroke</code> (F-22-13). *Low effort.*
9. **Restyle vendor components** (ui-select/ui-popover/ui-tabs) to router ink/elevation so oklch black/shadow don’t leak (F-22-14). *Medium effort.*
10. **One state vocabulary** — single disabled/error/hover recipe (F-22-16). *Low effort.*

Items 1, 4, 5, 6, 7, 8 are ready to become their own small runs; item 2 is the
largest and should be its own run with a Paper design gate.

---

## 5. What could not be measured

- **Visual pixel inspection by this auditor.** This auditor's model does not accept image
  input, so the 12 screenshots could not be eyeballed here; the report relies on
  computed-style and source measurements instead. The PNGs are saved under
  <code>docs/assets/runs/22-ui-consistency-audit/</code>. **Visual inspection is still
  required by a ui-reviewer** (assigned: run22-ui-reviewer, verdict REVISE at
  b21bad8); its 13 new visible defects are in the run’s review register.
- **Vendor default tokens.** <code>&lt;ui-select&gt;</code>, <code>&lt;ui-popover&gt;</code> and <code>&lt;ui-tabs&gt;</code> inject
  their own CSS (oklch colors, a second shadow, 5px radius); these were observed
  in the rendered sweep but their exact source lines live in <code>@ui-sdk/web</code>/
  <code>@effect/ui</code>, not in this repo, so they are reported as “vendor leak” without a
  repo line number.
- **Dark theme.** Only the light theme is defined (<code>tokens.ts</code>); there is no dark
  variant to measure.
- **Engine/Models with live backend data.** The instance ran with oMLX env unset,
  so Models showed the empty/remote-only state and Engine the unreachable path
  rather than a fully populated pool; the seeded ledger still exercised Routing
  and Activity with real rows.
- **Interaction beyond hover/focus/disabled.** Keyboard trap/return-focus for the
  editor popover and the pager were not scripted; they are covered by existing
  Scene tests (Run 17) and are outside this audit’s scope.