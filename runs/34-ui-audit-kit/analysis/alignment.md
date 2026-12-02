# Run 34 — Router UI alignment audit (measured)

Run: 34-ui-audit-kit · analyst: a34-align · date: 2026-12-03
Method: all three channels per the brief.

- **Source**: full inventory of `packages/ui/src/tokens.ts`, `PageFrame.ts`, `Overview.ts`, `EvidencePages.ts`, `SettingsPages.ts`, `packages/plugin/client/RouterPage.ts` (ShellCss). Tokens defined 57 / referenced 55 (2 unused, 1 doc-comment false positive).
- **Live**: real instance booted via `scripts/devtools-session.mjs --port 52296 --cdp 9416 --tab Overview`; every tab measured at **1440×900** and **390×844** through CDP `Runtime.evaluate` with `getComputedStyle` (typography/border/radius/background histograms, control rects, focus-selector coverage by `Element.matches` against all 226 rendered `:focus-visible` selectors, style-tag census). Inactive tab panels stay mounted with the `hidden` attribute — every probe scoped to the visible frame only.
- **Captures**: confirmed against `docs/assets/runs/25-context-page/verify-ui/settings-context-1440.png` and `activity-1440.png` (native select chevrons, surface-background number fields, chip band, square joined-record panel, page-frame footer).

Frame baseline (measured, good): all seven tabs centre in **max-width 1180px** with **32px** gutter at 1440 (rendered 1160px) and **20px** gutter at 390; no horizontal overflow on any tab at either width. Findings below are everything that still diverges.

**Counts: styling 8 · design-system 7 · component 4 · layout 3 = 22 findings.**

---

## Styling

### F-34-01 · styling · the row/hairline role uses three greys; two different greys even within one role pair
- **Inconsistent**: the same semantic hairline is rendered as `--row-line #F0F0F0`, `--line #EAEAEA` and `--stroke #DFDFDD`. Evidence table row separators are #F0F0F0; Context/Roles row separators (ROWBAR) are #EAEAEA — two greys for “row divider”. Same for the field border role: Engine `.router-input` border is #DFDFDD, Context/Roles select/number border is #EAEAEA. Chips: Overview chip border #DFDFDD, Activity chip border #EAEAEA.
- **Measured**: Models frame border histogram = `Top:1px rgb(240,240,240)` ×10 + `Bottom … 240` ×3; Context frame = **only** `rgb(234,234,234)` (35 top borders); Engine inputs `1px rgb(223,223,221)`; Overview chip `1px rgb(223,223,221)`; Activity chips/notice `rgb(234,234,234)`.
- **Pages**: all seven (row divider: Models/Routing/Activity vs Context/Roles; field border: Engine vs Context/Roles; chip border: Overview vs Activity).
- **Source**: `EvidencePages.ts:61` (.router-row, ROW_LINE=var(--row-line)) vs `SettingsPages.ts:35` (ROWBAR borderTop var(--line)); `EvidencePages.ts:167` (.router-input border CARD=var(--stroke)) vs `SettingsPages.ts:30` (FIELD border var(--line)); `Overview.ts:746` (chip border var(--stroke)) vs `EvidencePages.ts:124` (.router-chip border var(--line)).
- **Fix**: map each border role (row divider, panel edge, field border) to exactly one token and reuse it on all seven pages.

### F-34-02 · styling · the uppercase mono micro-label role has four recipes (size, tracking and colour all differ)
- **Inconsistent**: joined-record head, Activity cell micro-caps, settings eyebrow and applied/deferred caps are the same typographic role but render differently.
- **Measured**: record-head 9px/12px ls 0.54px (0.06em) colour #5F5F5F (--meta); Activity chip/cell caps 9.5px ls 0.38px (0.04em) and 9.5px ls 0.57px (0.06em); settings eyebrow 9px ls 0.9px (0.1em) colour **#B4B4B4** (--text-eyebrow); deferred caps 9.5px ls 0.04em. Four tracking values live: 0.38 / 0.54 / 0.57 / 0.9px.
- **Pages**: Routing, Activity, Context, Roles.
- **Source**: `EvidencePages.ts:144` (record-head 0.06em), `:124` (chip 0.04em), `:92–93` (applied/deferred 0.04em); `SettingsPages.ts:458` (eyebrow letterSpacing “0.1em”, EYEBROW colour).
- **Fix**: one eyebrow/caps token step (size + line + tracking + colour) used by every uppercase micro-label.

### F-34-03 · styling · six chip/badge recipes for the same “small labelled pill” role
- **Inconsistent**: same visual role, six box recipes.
- **Measured**: Activity filter chip h24 pad 4/10 type 9.5/12 r4; Overview sentence chip h26 pad 0/7 type 13/18 r4 (border #DFDFDD); settings tool chip h≈21 pad 2/6 type 10/13 r4 bg #F2F2F0 (--subtle); Engine segment chip pad 6/4 type 10/13 r**6**; notice tag pad 4/4 type 9/12 r4; applied/deferred caps pad 4/8 r**0**.
- **Pages**: Activity, Overview, Context, Roles, Engine, Routing (+ notice on the evidence state pages).
- **Source**: `EvidencePages.ts:124,128,161,199,92–93`; `Overview.ts:863–889` (inline chip recipe); `SettingsPages.ts:472` (inline tool-chip recipe).
- **Fix**: one chip primitive (size variant) with the pressed/on/off states shared.

### F-34-04 · styling · the sentence’s letter-spacing leaks as absolute px into smaller inline children
- **Inconsistent**: `.router-statement` sets `letterSpacing: “-0.012em”` (−0.228px at 19px); children that change font-size inherit the **computed −0.228px**, so 12px mono text ends up at −0.019em.
- **Measured**: letter-spacing histogram on Overview: `-0.228px@19px` ×8 (intended) **and `-0.228px@12px` ×3** (drift); plus `0.52px@13px` and `0.57px@9px` from other recipes on the same page.
- **Pages**: Overview (chips/stat text inside the sentence).
- **Source**: `Overview.ts:742` (statement inline letterSpacing -0.012em); computed values from the live frame.
- **Fix**: set letter-spacing in em on each role (or reset it on the chip/help spans) so it scales per font-size.

### F-34-05 · styling · line-heights come from four non-token sources
- **Inconsistent**: roles that the type scale says are token pairs (size+line) instead get `150%`, `normal`, `1`, or an inherited value.
- **Measured**: settings note **10.5px/15.75px** (150%) and eyebrow/sub 9px/**13.5px** or `normal`; Engine `.router-input` 12px/**normal**; Models `.router-model-button` 13px/**19.5px** (inherits DSH host body 150% via `font: inherit`); Overview chevron spans 9px/**9px** (`lineHeight: “1”`); ui-select-value forced 13/18 while its font renders 12 (12px/18px pairs ×3 on Overview).
- **Pages**: Context, Roles, Engine, Models, Overview.
- **Source**: `SettingsPages.ts:461` (lineHeight “150%”), `Overview.ts:770,806,846,870` (lineHeight “1”), `EvidencePages.ts:167` (.router-input, no line-height); tokens.ts type pairs.
- **Fix**: give every text role its token line-height; never rely on inherited/percent lines.

### F-34-06 · styling · zero hover states on page controls while transitions imply them; the shell has the only hover
- **Inconsistent**: the ui package contains **no `:hover` rule at all**; the only hover treatment in the app is the shell’s `.router-shell-action:hover`. Chips, pager buttons, model buttons, segment buttons and settings rows are inert under the pointer, yet five page control classes declare `transition: opacity 120ms, transform 120ms` that can never fire.
- **Measured/Source**: grep of all five ui CSS sources: hover rules = 0 (`RouterPage.ts:202` is the single hover rule); transition list at the end of EvidenceContentCss (“.router-button, .router-chip, .router-segment-button, .router-model-button, .router-pager-button { transition: … }”).
- **Pages**: Overview, Models, Routing, Activity, Engine, Context, Roles.
- **Fix**: add one hover recipe (or remove the dead transitions and state that hover is deliberately none).

### F-34-07 · styling · the Context/Roles controls have no focus rule; they inherit the DSH host’s focus ring
- **Inconsistent**: Run 17’s single focus language is a fixed 13-selector list of `router-*` classes. Every Context/Roles control is styled inline with **no class**, so none is covered; the DSH global `:focus-visible { outline-color: … }` wins instead of the Router `2px solid var(--ink)` ring.
- **Measured**: against the 226 rendered `:focus-visible` selectors, `Element.matches` = false for the settings `select`, `input[type=number]`, switch button and action button (coverage object all-false).
- **Pages**: Context, Roles (focus elsewhere — chips, Engine inputs, shell — is covered).
- **Source**: `RouterPage.ts:207–220` (focus list), `SettingsPages.ts:480–514` (classless controls); live coverage probe.
- **Fix**: put the controls on classes (or broaden the selector to `[data-control]:focus-visible`) so one ring covers all seven tabs.

### F-34-08 · styling · duplicated rule blocks inside one stylesheet
- **Inconsistent**: `.router-table` is declared twice with different properties (the later block only adds `overflow-x: auto`, easy to lose on refactor) and there are two separate `@media (max-width: 1100px)` blocks that should be one.
- **Measured/Source**: `EvidencePages.ts:58` and `EvidencePages.ts:128` (`.router-table`); the two 1100px blocks follow the 1180 block in EvidenceContentCss; the 760-block repeats `flex-wrap: wrap` already in the base `.router-kpis` rule (`:49`).
- **Pages**: Models, Activity (table rules); all split-frame pages.
- **Fix**: merge the duplicate selectors and media blocks so each class has one home.

---

## Design-system

### F-34-09 · design-system · Context/Roles bypass PageFrame, and the shell still thinks they use it
- **Inconsistent**: five tabs mount in `.page-frame` (gap 28, `min-height: calc(100vh - 44px)`, `background: var(--bg)`, `font-family: var(--font-prose)`, canonical footer 10/0/28 · gap 16 · text `--dim #767676`). Context/Roles mount in `.router-settings-host`, which carries **only** width/max-width/padding/box-sizing, and render a hand-rolled footer (borderTop, `marginTop: 18px, paddingTop: 12px, gap 12px`, hint colour `--meta #5F5F5F`, Save/Reset buttons). Meanwhile `frameFor()` in the shell declares a PageFrame footer `{ left: “router settings”, right: “seven tabs” }` for these tabs that is never rendered — two sources for the footer contract, neither rendered.
- **Measured**: Context/Roles footer = `settings-hand-rolled top=1px rgb(234,234,234) mt18pt12 btn=2` vs other tabs `page-frame-footer pad=10px 0px 28px btn=0`; hint colour rgb(118,118,118) vs rgb(95,95,95). Host computed `minHeight: null` (frame 856px at 1440).
- **Pages**: Context, Roles.
- **Source**: `RouterPage.ts:233` (.router-settings-host), `RouterPage.ts:139` (frameFor footer), `SettingsPages.ts:563–571` (hand-rolled footer) vs `PageFrame.ts:15–42`.
- **Fix**: render Context/Roles inside PageFrame (settings footer as a frame footer slot/children) and delete the dead frameFor branch.

### F-34-10 · design-system · the token block and the evidence stylesheet are re-injected per mounted tab
- **Inconsistent**: PageFrame injects `RouterTokensCss + PageFrameCss` as a `<style>` on **every mount**, and all seven tab panels stay mounted (hidden), so the live DOM carries the identical `:root { --bg: … }` token block **6×** and the 26 KB `.router-empty {…}` EvidenceContentCss **4×** (plus ScopeStyle 1×) among 177 style tags; the shell injects its own token copy (`RouterPage.ts:815`).
- **Measured**: style-tag census: `:root { --bg: #FFFFFF; --line: #EA…` ×6, `.router-empty { display: flex…` ×4.
- **Pages**: all (grows with visited tabs).
- **Source**: `PageFrame.ts` view (style element inside the frame), `RouterPage.ts:815`.
- **Fix**: inject tokens/styles once per document (idempotent mount or the shell’s single `<style>`) instead of per frame instance.

### F-34-11 · design-system · the section-title role is split across two fonts
- **Inconsistent**: tokens.ts documents title = Geist(--font-prose) 500 20/24; five of six title uses are Geist, but Routing’s page-level decision title is Inter at the same size.
- **Measured**: Routing frame histogram has `Geist|20px/24px|w500` ×8 (panel/card/state labels) **and** `Inter|20px/24px|w500` ×1 (.router-decision-title).
- **Pages**: Routing (against its own rail labels, Engine cards, state titles).
- **Source**: EvidenceContentCss `.router-decision-title { font-family: var(--font-ui) }` vs `.router-panel-label / .router-card-label / .router-state-title { font-family: var(--font-prose) }`; `EvidencePages.ts:100,107,158,194`.
- **Fix**: set .router-decision-title to var(--font-prose) (or change the role in tokens, but not both).

### F-34-12 · design-system · error copy renders at three different type roles
- **Inconsistent**: the same “inline failure message” role is 12px meta on Overview, 13/18 small on the evidence state page, 10.5px caption on Context/Roles (field issue line + role=alert).
- **Measured/Sources**: `Overview.ts:709` (`fontSize: var(--type-meta-size)`, no line token), `EvidencePages.ts:196` (.router-state-message 13/18), `SettingsPages.ts:551,579` (caption 10.5, 150%).
- **Pages**: Overview, Models/Routing/Activity/Engine (state), Context, Roles.
- **Fix**: one error-text role (size+line+colour token) used by all three.

### F-34-13 · design-system · empty/loading/error have three competing grammars (including the system’s only weight-600)
- **Inconsistent**: `.router-state` (title Geist 20/24, message 13/18, dashed 34px placeholder box, skeleton 8px lines) vs `.router-empty` (title **14px weight 600** — the only 600 in the whole UI; copy 12.5/16 borrowed from the *table-name* role) vs `.router-empty-row` (12/16 plain text). Which one you get depends on which page hit “nothing”.
- **Measured/Source**: `EvidencePages.ts:45–48` (.router-empty*, font-weight 600 at :46), `:188–200` (.router-state*), `:153` (.router-empty-row); Models and Activity empty paths use `.router-empty-row` (`:679,1148`), shared status pages use `.router-state` (`:421–443`).
- **Pages**: Models, Routing, Activity, Engine (loading/error/empty variants), Overview (its own inline error span, see F-34-12).
- **Fix**: one state component with a tone, so empty/loading/error look identical everywhere.

### F-34-14 · design-system · declared tokens that nothing uses (drift between scale and pages)
- **Inconsistent**: `--radius-modal` and `--type-display-size/--type-display-line` (30/34) are defined but referenced nowhere in the UI — 57 defined, 55 referenced. Either the modal/display roles are unbuilt or the scale carries dead steps.
- **Measured**: token census over all six sources; computed style confirms no element renders 30px text or 12px radius.
- **Pages**: n/a (scale-level).
- **Source**: `tokens.ts:24,28–29`.
- **Fix**: drop the unused steps or bind them to the components that need them (editor popover = modal radius).

### F-34-15 · design-system · two styling strategies: token CSS classes on five pages, inline styles on two
- **Inconsistent**: Overview (52 `.style()` calls) and SettingsPages (33 `.style()`, exactly **one** `.class()`) are painted with inline objects; EvidencePages is class-driven (196 `.class()`, 6 inline). tokens.ts promises “every other style file references var(--token) … a dark theme can be added without component edits” — the inline pages are the exception: page CSS, hover/focus selectors and theme overrides cannot reach them (see F-34-07).
- **Measured**: per-file call counts (source census).
- **Pages**: Overview, Context, Roles.
- **Source**: `Overview.ts:560–958`, `SettingsPages.ts:452–581` vs `EvidencePages.ts` throughout; promise at `tokens.ts:4–6`.
- **Fix**: move the two inline-styled pages onto token classes with a `router-` prefix, same as the evidence pages.

---

## Component

### F-34-16 · component · two different select components across the seven tabs
- **Inconsistent**: Overview edits models with the UI SDK **ui-select web component**, Context/Roles use a **native `<select>`** restyled inline; the SDK one needed **31 `!important`** overrides in Overview’s ScopeStyle to fight vendor leaks (including the known 32px inner-button min-height) while the native one exposes the OS chevron (visible in settings-context-1440.png).
- **Measured**: chip select trigger h=24px (forced `height/max-height: 24px !important`), settings select h=26px, border #EAEAEA, 10px/normal Geist Mono; Overview chip select value 13px/18px.
- **Pages**: Overview vs Context, Roles.
- **Source**: `Overview.ts:29–58` (ScopeStyle !important block), `SettingsPages.ts:490` (h.select + FIELD).
- **Fix**: pick one select primitive (the vendored ui-select or a shared styled wrapper) and one field-height token.

### F-34-17 · component · no vendored component library is used anywhere — every control is hand-built
- **Inconsistent**: despite vendoring `@effect/ui-kit` (Switch, Button, Select, Field…) and `@ui-sdk/web`, none of the four UI source files imports either (import census: `@effect/ui/html`, `@effect/ui`, `effect` only). The switch (32×18 pill + 14px knob, aria-pressed rather than role=switch), all buttons, inputs, chips, sliders are hand-built per page with locally-invented values — which is why F-34-03/05/16/19 exist.
- **Measured**: imports of Overview/EvidencePages/SettingsPages/PageFrame; live `.router-settings-host [role=switch]` count 0 while buttons with aria-pressed exist.
- **Pages**: Context, Roles (switch, select, number, slider, chips), all (buttons).
- **Source**: import lists (top of all four files); `SettingsPages.ts:476–515`.
- **Fix**: adopt @effect/ui-kit primitives (or publish a local `router-controls` module) so one switch/button implementation serves seven pages.

### F-34-18 · component · control heights form a 24/26/28/30/33/34/38 ladder with no sizing token
- **Inconsistent**: measured control heights: ui-select trigger 24px, Activity chip 24, pager 24, settings select and Save button 26, shell action 28, settings number **30** (FIELD sets height 26 but box-sizing is unset and the UA adds), settings action row-button 33, Engine button 34, Engine input **38**. Consequently Context rows alternate four heights (35 / 43 / 47 / 33) while every evidence table row is a uniform 44/45.
- **Measured**: controls inventory (1440): button h=18 (switch) / 24 / 26 / 33; input[number] h=30; input[text] h=38; select h=26; .router-button h=34; Context child heights [35,33,43,43,47,47,47,35]; .router-row h=45, .router-thead h=45.
- **Pages**: Context, Roles vs Engine vs Activity/Overview vs shell.
- **Source**: `SettingsPages.ts:30` (FIELD 26), `EvidencePages.ts:167,171` (38 / 8px+12px padding), `RouterPage.ts:201` (min-height 28), Overview ScopeStyle (24 !important).
- **Fix**: one control-height token set (e.g. sm 24 / md 28 / lg 38) and box-sizing: border-box on inline fields.

### F-34-19 · component · four surface grammars for the same “inline disclosure / panel” role
- **Inconsistent**: Routing/Engine cards are `bg --bg, border #DFDFDD, radius 8, padding 16`; the Models detail and Activity joined-record use the identical position (expanded panel under the selected row) but `bg --surface, border #DFDFDD, radius 0`, padding 16 vs 12/16; the state notice uses `bg --surface, border #EAEAEA, radius 4`.
- **Measured**: RADIUS histograms — Routing {8px×4}, Engine {8px×3, 6px×7}, Models {} (detail radius 0, pad 16, bg rgb(250,250,249), border 1px rgb(223,223,221)), Activity {} (record), notice source radius-chip.
- **Pages**: Routing, Engine (rounded) vs Models, Activity (square) vs state pages (notice).
- **Source**: `EvidencePages.ts:156` (.router-card r8) vs `:74` (.router-detail r0) vs `:143` (.router-record r0) vs `:199` (.router-notice r4).
- **Fix**: one panel/surface component with an explicit variant (raised vs flush), not four hand-built borders.

---

## Layout

### F-34-20 · layout · the frame’s inter-child gap contract exists on five tabs only
- **Inconsistent**: `.page-frame` lays out its children with `gap: 28px` (20px ≤760); `.router-settings-host` has **no gap** (computed `gap: normal`) so its children stack purely on borders and ad-hoc margins (footer marginTop 18, note paddingBlock 8, eyebrow paddingTop 12). The 28→20 collapse at 390 therefore also skips Context/Roles.
- **Measured**: frame gap 28px on Overview…Engine, `normal` on Context/Roles (both 1440 and 390).
- **Pages**: Context, Roles.
- **Source**: `PageFrame.ts:17` vs `RouterPage.ts:233`.
- **Fix**: give the settings host the same gap contract (or host it in PageFrame, see F-34-09).

### F-34-21 · layout · `min-height: calc(100vh - 44px)` hardcodes the tab-bar height, which is 77px at 390
- **Inconsistent**: five tabs pin their footer to the fold assuming a 44px tab bar; at 390 the bar wraps to **77px** (measured `barH 77px`, flex-wrap wrap), so the frame undershoots the fold by ~33px and the footer floats mid-screen; Context/Roles have no min-height at all (footer simply trails the rows — three effective footer behaviours).
- **Measured**: tabbar 44px at 1440 / 77px at 390; `.page-frame` minHeight 856px at 1440 (calc(100vh−44)); host minHeight null.
- **Pages**: all seven at ≤~840px width (where the bar wraps), Context/Roles always.
- **Source**: `PageFrame.ts:24`, ShellCss tabbar `:195`, 390 wrap block `:236`.
- **Fix**: derive the offset from the tab bar (e.g. flex column shell with `flex: 1` content) instead of subtracting 44px.

### F-34-22 · layout · the page opener (header composition) differs on every tab
- **Inconsistent**: there is no page-header contract. Overview opens with the 19px sentence; Models with the 108px KPI band (label 13 Inter / value 18 Geist); Activity with a 24px chip filter row and `5 rows / csv` right-aligned; Routing with a 20px decision title block; Engine with a segment row inside a card; Context/Roles open **directly on a 9px eyebrow** (height 26 incl. 12px top padding) with no title, no band, no summary line.
- **Measured**: first-visible-child census per tab (Overview sentence 19/24; Models `.router-kpis` h=108; Activity `.router-filters` chips h=24; Routing `.router-decision-title` 20/24; Context eyebrow 9px #B4B4B4).
- **Pages**: all seven (each different; the two settings tabs share the “no opener” extreme).
- **Source**: `Overview.ts:742`, `EvidencePages.ts:49,123,826,1408`, `SettingsPages.ts:62–63` (first row is an eyebrow).
- **Fix**: define one opener per page family (evidence: band or title; settings: a title + description row above the first eyebrow).

---

## Confirmed with captures
- `settings-context-1440.png`: native select chevrons (F-34-16), number fields on #FAFAF9 vs white selects (F-34-01 field greys), page starts on a 9px eyebrow (F-34-22), no PageFrame footer in view (F-34-09).
- `activity-1440.png`: pressed chip ink fill, square `.router-record` under the table (F-34-19), page-frame footer pinned bottom (F-34-09 contrast).

## Could not measure (and why)
1. **Live loading / error / empty states** — the harness data always loads; state pages were verified from source rules and class inventory only (F-34-12/13 line refs are static, not computed).
2. **Visual appearance of :hover and :focus-visible** — headless CDP cannot hold a real pointer/keyboard focus state; F-34-06/07 are proven by rule absence and `Element.matches` selector coverage, not by pixels.
3. **1728×N pass** — not re-run live (max-width: 1180 rule is static; reference capture exists, no expected delta).
4. **Overview editor popover and the subset inline editor open/editing states** (including `.router-edit-input` and the popover-vs-card radius question under F-34-19) — states were not opened during the session.
5. **Dark theme** — none exists; noted only as the promise in tokens.ts that inline styles undercut (F-34-15).
6. **Real oMLX telemetry** — the instance ran on the harness’s synthetic 3-row ledger; per-cell data-dependent truncation was not exercised beyond the fixtures.

## Notes for the repair run (not findings)
- Hidden-but-mounted panels (7 frames in DOM) inflate the CSS duplication (F-34-10) and were a measurement trap: every naive probe reads Overview’s frame.
- `.router-mobile-only` / sub-cell swap at ≤760 worked (no overflow at 390 anywhere) — the Run 32 table work holds.
- The 390 tab-bar wrap is correct behaviour; only the hardcoded 44px assumption (F-34-21) is wrong.
