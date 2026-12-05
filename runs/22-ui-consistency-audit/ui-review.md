# Run 22 — visual UI review (independent pass)

Reviewer: `run22-ui-reviewer` (vision-capable) · 2026-11-29 · scope: T-027, read-only.
Inputs: the 12 captures in `docs/assets/runs/22-ui-consistency-audit/` (1440×900 and
390×844 @2×, Overview/Models/Routing/Activity/Engine/settings), `docs/AUDIT-2026-11-29-ui-consistency.md`,
`runs/22-ui-consistency-audit/findings.md`, `run.json`, and read-only source
(`packages/ui/src/{EvidencePages,Overview,tokens}.ts`, `packages/plugin/client/RouterPage.ts`).
No source was modified.

Method: every capture was eyeballed, then the same features were re-cropped at 2–10× and
stacked side by side (the nine labelled montages below). Geometry was measured on the PNGs
(Pillow): hairline positions, text line bands, control border boxes, corner arcs. Source was
read only to name the selector responsible. Numbers below are CSS px (the 390 captures are
2× and were divided).

![detail vs page headers](ui-review/01-headers-detail-vs-page.png)
![tables and rows](ui-review/02-tables-and-rows.png)
![controls, chips, captions](ui-review/03-controls-chips-captions.png)
![right edge overhang](ui-review/04-right-edge-overhang.png)
![390 overview / activity / engine](ui-review/05-390-overview-activity-engine.png)
![corner radii](ui-review/06-corner-radii.png)
![390 routing / models / settings](ui-review/07-390-routing-models-settings.png)
![detail zooms](ui-review/08-detail-zooms.png)
![card corners at 10x](ui-review/09-card-corners.png)

---

## Verdict

**Owner's complaint is visible, not just measurable.** Flipping tabs changes the page
skeleton, the gutter, the card language and the heading size. The pages look like five
tickets implemented by five people who each had the same palette and nothing else.

**On the audit: REVISE.** Its conclusions and its top-10 priorities are correct and I
confirmed the six "high" findings exist. But the finding list is **not complete**: the
visual pass adds 13 user-visible defects below (two of them high, on the primary pages),
and it **misses the visible consequence** of the two-pane layout entirely (the rail is
16 px outside the page). It also rates eight findings as user-facing that no one can see.
Treat the audit as a good code-hygiene inventory, not yet as a UI-consistency inventory.

| Tab | Verdict | One line |
|---|---|---|
| Overview | **broken** | Its own styling system *and* three objective layout defects (dead 390 padding rule, 840 px ledger in a 1072 px page, no footer) |
| Models | drift visible | Rail overhangs the page gutter 16 px; `pinned` printed twice per row; card title 17 px where Routing uses 20 px |
| Routing | drift visible | Rail overhangs; page does not fit 900 px (footer below the fold); card title and in-card subsection both 20 px |
| Activity | drift visible | Best-composed of the four; CSV control is a fourth button language and wraps badly at 390 |
| Engine | drift visible | Full-width rounded cards vs two-pane square panels; 9 px note directly above 12 px status; future adapters read as broken |
| Settings popover | drift visible | 318 px sheet over the content at 390, hiding the card it points at; its own 12 px type and elevation |

---

## 1. What the eye catches, tab by tab

**Overview.** The page does not open like the others: no page title, no KPI band, no footer,
no card. It starts with a 10 px mono `LIVE` and a 19 px sentence at a **44 px gutter**, while
the tab label above it starts at 32 px and every other tab starts at 32 px (measured content
box 324→1395 vs 312→1407). The chips are 26 px mono selects (radius 5), not the 24 px filter
chips (radius 4). The ledger below is a different table: **no header row, 35 px rows**
(rules at y 514/549/584/619), mono timestamp and mono `remote · deepseek-v4-pro · scope`,
12.5 px meta, and it is only **840 px wide inside a 1072 px page** — the row rules visibly
stop 232 px short of the full-width divider above them
(![04](ui-review/04-right-edge-overhang.png), bottom crop). A 101×2 px gray rule is used as an
inline glyph before "2 of 8 local slots used" — it reads as a stray divider, not a bullet.

**Models.** Four KPI cells (13 px label / 20 px value / 12 px sub), a mono pressure strip,
then a table whose header sits on a near-black 1 px rule and whose rows are **not** a uniform
height (73 / 53 / 45 / 45 px, because names and meta wrap) — unlike Activity's uniform 45 px.
The right card says `Selected model` in 13 px, then a 20 px name, then `selected · default`
in 11 px mono. Its right edge (x 1423) is **16 px outside the page's right gutter** (x 1408),
which is visible against the footer text and KPI rules below it.

**Routing.** Opens with a bordered, ~10 px-radius card ("Current decision"), then a 20 px
"Decision order", then a 52 px gate table, then a 20 px "Escapes · 3 of 7 · 43%". The right
rail repeats the 20 px heading inside every card ("Ceiling", "Context bands", "Concurrency
ceiling", "Contract limits", "Pinned") — **"Ceiling" and "Context bands" are the same size,
18 px apart**, so a card title and its subsection read as siblings. The rail is the only rail
with a **white** fill (Models/Activity use #FAFAF9) and square corners while cards are 8 px
rounded on Engine. The page does not fit 900 px: the Pinned card is clipped at the bottom and
the footer is below the fold — the only tab where that happens.

**Activity.** The most coherent page: filter chips, six KPI cells, one table, one record card.
But the record card's header is **9.5 px mono uppercase**, i.e. the "card title" role is 9.5 px
here, 17 px on Models, 20 px on Routing. The CSV control is a bordered box with an
**underlined** label — the only underlined text in the app, a fourth button language. The
"deferred" outcome is rendered in danger red although it is a normal verdict.

**Engine.** Three full-width cards (8 px radius, white fill) instead of a table plus rail.
The Adapter card stacks a **9 px** mono note directly above a **12 px** mono status line in the
same block; on the 390 capture that pair is 9 px wrapped to two lines and nearly illegible.
The adapter control is a 3-segment bar whose future segments are dashed and pale — they read
as disabled/broken rather than "later". The Save button (29 px, black) and Test connection
(28–32 px, outline) are the only primary/outline pair styled this way on the page.

**Settings.** 318 px wide at both viewports; on a 390 screen it covers the Adapter card it
points to ("Open Engine") and its shadow falls over the page with no scrim.

---

## 2. Do the three highest findings show up in the pixels?

### F-22-01 — three overlapping CSS blocks · **partly visible, as its symptoms**

The structure itself is invisible; what is visible is that two adjacent rules in the *same*
block come from *different* blocks:

* Models KPI tile: label renders **13 px** (`.router-kpi-label`, canonical block) directly
  above a value that renders **20 px** (`.router-kpi-value`, R7f block, which overrides the
  canonical 18 px). The label/value ratio 13/20 matches neither block's intent (base 9/22,
  canonical 13/18).
* Engine Adapter card: `.router-note` (only defined in the base block, 9 px) sits 18 px above
  `.router-engine-status` (raised to 12 px by the canonical block) — a 9 px line above a
  12 px line in the same card (![03](ui-review/03-controls-chips-captions.png), crop J).
* Models row: `.router-row` min-height 44 px (canonical/R7f) but rendered rows are 45/53/73 px
  because the R7f name/sub sizes (14/12 px) wrap differently from the base 13/9.5.

So yes: the cascade is visible, but a user experiences it as "these values look wrong", not as
"three blocks". Keep F-22-01 as the root cause, not as a user-visible finding.

### F-22-02 — Overview is a separate system · **confirmed, strongly**

Measured, same viewport: Overview gutter 44/44, content 1072 px, no max-width; evidence pages
32/32, content 1096 px. Overview has **no footer** (`Overview.ts` contains no `Footer`; it is
rendered on all four evidence pages and visible at y 841–850 there). Overview has no header
band at all. Its rows, chips, radii, mono usage and table width are its own. This is the
largest single cause of Owner's "not reusing components", bigger than F-22-03/04/05.

### F-22-11 — no type scale · **confirmed as an effect, count needs correcting**

The eye does not count 15 sizes; it sees **a 20 px plateau and a gray micro-cluster**:

* 20 px is used for a page section heading ("Decision order", cap-height 15 px), a rail card
  title ("Ceiling"), an in-card subheading ("Context bands"), a KPI value ("2 of 4", cap 15 px),
  a record title ("Draft weekly summary"/"Qwen3.8-27B-oQ4e-mtp") and a section total
  ("Escapes · 3 of 7 · 43%"). Five unrelated roles, one size → flat hierarchy.
* Under 15 px I measured **eight** distinct sizes actually rendered on these six screens:
  9 (engine note), 9.5 (chips, pager, record body, APPLIED), 10 (footer), 10.5 (gate meaning),
  11 (panel rows, buttons), 12 (th, kv-key, engine status), 12.5 (gate name, decision sub),
  13 (KPI label, kv-value). They all read as "small gray"; three of them (12/12.5/13) are
  indistinguishable. The source's 15 literals include dead/unused values (8, 8.5, 15, 18) that
  do not appear in these captures.
* The visible failure is the pairing, not the total: **9 px next to 12 px**, and **9 px body
  copy** in the Models detail note — the least readable text on the page.

---

## 3. Finding-by-finding: what the pixels support

| ID | Eye verdict | Evidence / reason |
|---|---|---|
| F-22-01 | root cause, not visible as such | see §2; visible via 13/20 KPI pair and 9/12 caption pair |
| F-22-02 | **confirmed (high impact)** | 44 vs 32 gutter, 1072 vs 1096 width, no footer, own ledger/chips/radii |
| F-22-03 | confirmed, low impact | 26 px/radius 5/13 px mono vs 24 px/radius 4/9.5 px mono; never on screen together, so the eye reads them as siblings |
| F-22-04 | not visible | shell 12 px vs page 11 px button text; different roles; imperceptible |
| F-22-05 | **measurement wrong** | rendered rows: Models 73/53/45/45, Activity 45, Routing 53, **Overview 35** (not in the finding). 44 px is a min-height, not a height |
| F-22-06 | not visible (not captured) | no empty/loading/error state appears in any of the 12 captures; only CSS evidence |
| F-22-07 | **confirmed** | Overview 44/44 vs evidence 32/32 (1440); 45 vs 20 (390); Overview content is also 12 px right of its own tab label |
| F-22-08 | not visible | 16 vs canonical 18 px card padding; no one can see 2 px |
| F-22-09 | **consequence missed** | the 20→18 px and 328→264 px deltas are invisible, but the 328 px hard-coded rail **overflows the content box by 16 px** (new F-22-17) |
| F-22-10 | partly confirmed | card-title role 9.5/17/20 px across tabs is glaring; 11 px button type is not |
| F-22-11 | **confirmed as effect** | see §2; eight sub-15 px sizes render on screen, 20 px plateau |
| F-22-12 | **confirmed** | APPLIED radius 0, filter chip 4, Overview chip 5, buttons/inputs 6, Engine card 8, Routing decision card ~10; same rail is square on Models/Activity (![06](ui-review/06-corner-radii.png), ![09](ui-review/09-card-corners.png)) |
| F-22-13 | **not visible** | #EAEAEA / #E3E3E1 / #DFDFDD differ by 1–2 RGB steps; nobody can see it. Code hygiene, not UX |
| F-22-14 | **not visible** | two blacks (#111 vs oklch .145) and the vendor shadow are not attributable by eye |
| F-22-15 | source-confirmed, **not visible in stills** | one `:hover` rule in the whole router UI (`RouterPage.ts:158`); needs a live pointer pass to confirm the felt effect |
| F-22-16 | not visible | only the dashed future segments are observable; the three disabled mechanisms are indistinguishable in stills |

---

## 4. Visual issues the audit missed

**F-22-17 · high · layout — the two-pane split overflows the page.**
`.router-main/.router-table { flex: 0 0 760px }` + 24 px gap + `.router-rail/.router-detail
{ flex: 0 0 328px }` = **1112 px** inside a **1096 px** content box, so on Models, Routing and
Activity the right rail ends at **x 1423** while the page content, footer, KPI rules and the
shell controls all end at **x 1408** — the only 16 px the eye sees as "not lined up"
(![04](ui-review/04-right-edge-overhang.png)). Cause: `EvidencePages.ts:301-306`; the design
only fits at `max-width:1180`, which the host never reaches with the sidebar open (available
1159). Fix: grid with `minmax(0,1fr)` + a 24 px gap, or `max-width: calc(760px + 24px + 328px)`.

**F-22-18 · high · layout/responsive — Overview's 390 padding rule is dead.**
`Overview.ts:641` sets inline `padding: 40px 44px 48px`; `Overview.ts:128` has
`.router-overview { padding: 16px 20px 32px }` for ≤760 px but inline wins. At 390 Overview keeps
a **45 px** gutter while all four evidence pages use **20 px** (`.router-page { padding: 20px }`):
~12 % of the phone width is unused, and the sentence wraps to 9 lines. Nothing in the audit
mentions this; it is the single most visible 390 defect.

**F-22-19 · high · layout — Overview's ledger is a different, narrower table.**
840 px inside a 1072 px page (232 px short), 35 px rows vs 44–50 elsewhere, #F0F0EE rules,
mono timestamp/meta (Activity renders the same fields in sans), no header, no selection rail,
no bold title, and its row rules stop mid-page under a full-width divider
(![02](ui-review/02-tables-and-rows.png), crop C). The same seven records look like two products.

**F-22-20 · medium · layout — Overview has no footer.** The four evidence pages end with
"snapshot 05:32 · policy r1" / "read-only · five tabs" above a rule at y 828; Overview's page
just ends in white. The missing shared footer is the clearest single proof of F-22-02.

**F-22-21 · medium · layout — page height is not composed.** Routing's rail runs past 900 px
(footer below the fold, "Pinned" card clipped), while Models/Activity/Engine finish 215–285 px
above their footer. Three tabs are half-empty at 1440 and one scrolls.

**F-22-22 · medium · components — the CSV control is a fourth button language, and breaks at
390.** Bordered box + **underlined** label (unique in the UI), radius ~8 next to 4 px chips. At
390 the filter row wraps: chips on row 1 (24 px), then "7 rows" and the CSV box (measured
34 px tall) alone at the right on row 2, 10 px lower, with a large empty gap left of them
(![05](ui-review/05-390-overview-activity-engine.png), middle).

**F-22-23 · medium · layout — the 390 KPI band starves the table.** Activity carries six KPIs,
which stack 2-up into a 335 px band, pushing the first ledger row to ~576 px — below the fold.
Models (four KPIs) reaches its table at ~430 px. Same component, very different
above-the-fold content; the mobile KPI grid also loses the band's top/bottom grouping.

**F-22-24 · medium · tokens/hierarchy — 20 px is the whole type scale (see §2), and the card
title role is 9.5 / 17 / 20 px on Activity / Models / Routing.**

**F-22-25 · medium · tokens — six sizes render as one gray tier, and 9 px is used for body
copy.** `.router-note` (9 px) is never lifted by the later CSS blocks; the Models detail
paragraph and the Engine adapter note are set at 9 px, below the 12 px floor the canonical doc
itself states.

**F-22-26 · low · components — Models duplicates the state per row:** `pinned` in the State
column and `SUBAGENT · PINNED` in the Role column on the same line
(![02](ui-review/02-tables-and-rows.png), crop A).

**F-22-27 · low · states/tokens — "deferred" is red.** A normal routing outcome is drawn in
`--danger`, the same tone as the save error, and it is the only saturated colour in the UI
besides the blue escape bars.

**F-22-28 · low · layout — the orphan rule on Overview.** The 101×2 px gray rule before
"2 of 8 local slots used…" reads as a stray divider/broken bullet
(![08](ui-review/08-detail-zooms.png), bottom); at 390 it sits above a wrapped two-line caption.

**F-22-29 · low · responsive — three 390 collisions.** "30 TPS FLOOR" interleaves with the
3-line caption ("…anything slower 30 TPS" / "escalates to remote FLOOR"); the Engine segment
truncates to "mlx-serve · l…" with no title; the Overview chip caret sits 8 px before the
sentence period and reads as two dots at 1×
(![05](ui-review/05-390-overview-activity-engine.png), top, ![08](ui-review/08-detail-zooms.png), top).

---

## 5. Corrections to the audit's measurements

* **Rows (F-22-05):** rendered heights are Models 73/53/45/45, Activity 45, Routing 53,
  Overview 35 — not "44/44/52". The interesting defect is Models' *variable* row height and
  Overview's 35 px rows, both missing from the finding.
* **Detail width (F-22-09):** the 328 px figure is right, the consequence is the 16 px
  overflow (F-22-17), not the difference from canonical 264 px.
* **Control heights (F-22-10):** measured boxes are **20** (APPLIED), 24 (chips, pager),
  26 (Overview chip, segment), 28 (shell action), 29 (Save), 38 (input) — six heights, and the
  20 px status chip is smaller than anything in the audit's list.
* **Type sizes (F-22-11):** 15 is the count of literals in source; **eight** distinct sizes
  render on these six screens under 15 px, and four of the source literals never appear.
* **Card padding (F-22-08):** all cards measure 16 px (glyph bearing adds ~2 px); the
  canonical-vs-rendered delta is invisible, so it should be dropped from a UI list.

---

## 6. 1440 vs 390

**What does not change:** the type scale. Headings, KPI values and card copy measure the same
CSS size at 390 as at 1440 (e.g. the Engine card heading band is 18 px in both). The mobile
experience is not "bigger type"; it is the same type in a narrower column.

**What changes:** the evidence pages collapse to a 20 px gutter and stack the rail under the
table; tables drop their header and columns and grow to 68–72 px rows with inline mono meta;
the KPI grid becomes 2-up; the Filters row gains `margin-left:0; width:100%` for its meta.

**What breaks at 390 (visible in the captures):**

1. Overview keeps its 44 px desktop gutter (F-22-18) — 45 vs 20 px, the largest visual jump
   between tabs on a phone, and its sentence wraps to 9 lines.
2. Activity's filter bar wraps and strands the CSV box on its own row (F-22-22).
3. Activity's six-KPI band pushes the table below the fold (F-22-23).
4. The Overview caption and "30 TPS FLOOR" interleave (F-22-29).
5. The Engine segment truncates "mlx-serve · l…" and the 9 px note wraps to two lines of
   near-illegible gray above a 12 px line.
6. The settings popover (318 px) covers the Adapter card it refers to.
7. Tap targets stay at desktop sizes: 24 px chips, a 24 px text-only pager, 9.5 px chip labels.
8. The Overview ledger's mono meta wraps into 3-line rows while its 44 px gutter keeps the
   columns narrow; the Activity row instead moves to a 4-line card. Same records, two
   different mobile behaviours.

---

## 7. Top-5 for Owner

1. **Overview still looks like another app.** 44 px gutter (45 on the phone, because its
   mobile padding rule is overridden by an inline style), no footer, no header band, and its
   own 35 px / 840 px-wide ledger. This is the "not reusing components" complaint in one tab.
2. **The right rail sticks out.** On Models, Routing and Activity the detail card ends 16 px
   past the page's own right margin because the split is hard-coded 760+24+328. It is the one
   alignment error you can see without measuring.
3. **Every "important" thing is 20 px** — page headings, card titles, in-card subheadings, KPI
   numbers, record titles — so nothing leads. The same card title is 9.5 px on Activity, 17 px
   on Models and 20 px on Routing.
4. **The small print is a smear.** Eight sizes between 9 and 13 px; two paragraphs of real
   explanatory copy (Models detail, Engine adapter) are set at 9 px and are the least legible
   text in the product.
5. **On a phone, the tabs behave differently.** Overview is inset 45 px while everything else
   is 20 px; Activity strands its CSV button and spends its first screen on KPIs; the Engine
   adapter label truncates and the settings sheet covers the card it explains.

---

## 8. Limits of this review

* **Happy path only.** All 12 captures show populated data: no empty, loading, error, disabled
  (other than the future adapters) or hover state is captured, so the audit's states axis
  (F-22-06, F-22-15, F-22-16) cannot be visually confirmed — only source-verified.
* **No second live instance was booted.** The captures were sufficient for gutter, rhythm,
  type, colour, radii, elevation, 390 behaviour; hover/focus and the popover's dismissal path
  still need a live pass (source confirms the single `:hover` rule).
* **Dark theme** does not exist in `tokens.ts`; nothing to review.
* **DSH shell** (sidebar, tab row, "healthy", Refresh/gear) is host-owned. It was measured only
  as a reference line (it shares the 32 px gutter that the rail breaks).
* **Vendor internals** (`<ui-select>`, `<ui-popover>`) were not reopened; the visible leak
  (a second shadow/black) is invisible in the captures anyway.
* Numbers are pixel measurements of PNGs, not computed styles; the audit's computed values are
  consistent with them where both exist, and the differences are noted in §5.
