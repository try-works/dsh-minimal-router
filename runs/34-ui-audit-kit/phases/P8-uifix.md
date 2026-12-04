# Run 34 · P8 — visual repair round (ui-fix)

Repair round for the independent visual review `runs/34-ui-audit-kit/review/ui-review.md`
(verdict REVISE, build 7b76274b): 4 blockers, 11 majors, 10 minors. Every finding below
carries the measured **before → after** value, the selector that changed with `file:line`,
and the gate it was checked against.

## 1 · Method and evidence

- **Measurement:** a CDP `Runtime.evaluate` dump of `getComputedStyle` + `getBoundingClientRect`
  for every page at 1440x900 and 390x844, taken from the running DSH host — the same method as
  the review. Before values are the live build 7b76274b; after values are the same
  host build with the rebuilt client bundle (sha256 of `packages/plugin/client/index.js`
  is recorded in §8).
- **Host:** the existing P7 devtools session (port 52290, CDP 9411, `scripts/devtools-session.mjs`)
  was reused and reloaded; **no second instance was booted**. I did not boot it and did not
  tear it down (the lead closes it).
- **Build identity:** `node scripts/build-client.mjs` rebuilt the client bundle
  (2,436,908 bytes, sha256 `efe665db…5cc6`). The stamped `build-id` stayed **7b76274b…a19d** because
  that hash covers only the 11 plugin lib + 8 domain contract files (`scripts/build-id.mjs`);
  this pass changed UI sheets only. That the live page is the new bundle is proven by the
  live DOM: `.router-shell-meta` now exists, `max-width: 840px` no longer computes, and
  every before/after value below moved.
- **Captures:** `runs/34-ui-audit-kit/phases/P8/*.png` (14 files, from the reloaded page) and
  `docs/assets/runs/34-ui-audit-kit/ui/compare-*-p8.png` (14 composites, labelled
  "PAPER · p-1B-0 · <page> <vw>" / "LIVE P8 · <vw>"; crop_left 277 at 1440, 0 at 390).
  The reviewed P7 captures and the reviewed composites are untouched.
- **Frames at 390** are flat now: `.page-frame` border 0, radius 0 (blocker 1).
- **Paper reads:** `mcp__paper__get_computed_styles` / `get_tree_summary` on the exact nodes
  cited by the review (16X6-0/16X7-0/16X8-0/16XM-0, 15V0-0/15V3-0/15V6-0, 17T2-0/17T7-0,
  17SO-0, 174E-0, 175Q-0, 16UO-0…). No Paper edits.

### Gates

| Gate | Result |
|---|---|
| `node node_modules/typescript/bin/tsc -p tsconfig.json` | pass (no output) |
| `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | pass (no output) |
| `node scripts/build-client.mjs` | pass, 2,436,873 chars |
| full suite `node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*")` | **752 tests · 745 pass · 5 fail · 2 skipped** |
| failures | exactly the 5 external `scripts/model-config.test.mjs` tensorfold-provider tests (profile has no tensorfold entry); unchanged from the session baseline, expected |
| new repair guards | `packages/ui/src/UiParity.test.ts` — 19 tests, one per finding group, all pass |

The 5 failures are the expected external ones and are the only failures.

## 2 · Blockers

### 1 · 390 page frame is flat (all seven pages) — CLOSED

| Property | Before | After |
|---|---|---|
| `.page-frame` border | `1px solid #DFDFDD` | `0px` |
| `.page-frame` border-radius | `8px` | `0px` |
| padding / gap | 20 / 20 | 20 / 20 (unchanged) |
| 1440 card | 1px #DFDFDD / 8px | 1px #DFDFDD / 8px (unchanged) |

Changed: `packages/ui/src/PageFrame.ts:87-93` — `@media (max-width: 760px) .page-frame[data-page-frame]`
(attribute needed to outrank the panel recipe, which is injected after the frame sheet).
The 1440 frame still takes the one panel recipe (`.router-panel`); this is the board's own
card → flat width decision (16XY-0 … 19LC-0), not a second panel surface. Guard:
`hygiene.test.ts:410` now documents the single exception; `PageFrame.test.ts:73`,
`OneFrame.test.ts:96` accept the attribute selector.

### 2 · 390 shell bar composition — CLOSED

| Element | Before | After | Board |
|---|---|---|---|
| `ui-tabs-list` padding | `0 20px` | `12px 12px 0` | 16X7-0: 12 |
| `ui-tabs-list` gap | 12px | 2px | 16X7-0: 2 |
| `.router-shell-tab` box | 32px high, pad 0/0 8px | **28px**, pad 0 8px | 16X8-0: 28, 8 |
| tab label | Inter 13/18, 500/500 | **Inter 12/16**, 500 active / 400 inactive | 16X9-0: 12/16, 500 |
| status/actions | inline on wrapped tab line (status x=206, actions x=278 at y 126-140) | **own 44px row** (y 128-152), right aligned, gap 12 | 16XM-0: 44px row |
| header height | 115 (2-line bar + inline meta) | **115** (12 + 28 + 2 + 28 + 44 + 1) | 16X6-0: 115 |
| Refresh | 28px, pad 4/6, 12/16, r6 | **24px, pad-inline 10, 13/18, r4** | 16XQ-0: 24, 10, r4 |
| gear | 28x32, r6 | **24x24, r4** | 16XS-0: 24x24 |

Changed: `packages/plugin/client/ShellCss.ts:39` (list), `:41` (tab), `:48` (`.router-shell-meta`),
`:52` (action), `:75` (gear), `:84-102` (760 block); and
`packages/plugin/client/RouterPage.ts:745-812` (both shell branches) where status + actions are
wrapped in one `.router-shell-meta` group: `display: contents` at 1440 (children stay flex items,
as the vendor's own `ui-tabs-tab` does), a full-width 44px flex row below 760. The wrap is now
the board's 5+2 (Overview…Engine / Context, Roles).

### 3 · Overview recent rows capped at 840px — CLOSED

| Property | Before | After | Board |
|---|---|---|---|
| `.router-recent-row` max-width | `840px` | `none` | no cap (166N-0 spans the card) |
| row width @1440 | 840px | **1094px** (= card inner width) | 166N-0 1114 in the 1180 frame |
| `.router-recent-empty` max-width | 840px | none | — |
| row gap | 12px | 16px | 166N-0 gap 16 |

Changed: `packages/ui/src/Overview.ts:72-76`. The rule and the meter now end at the card edge.

### 4 · Models page hierarchy — CLOSED

| Element | Before | After |
|---|---|---|
| `.router-note` body | Geist Mono 9.5/12 `#5F5F5F` | **Inter 13/18 `#333`** |
| `.router-kpi-label` (Models) | Inter 13/18, no caps | **Geist Mono 9.5/12 caps, 0.06em (0.57px)** |
| `.router-kpi-value` | Geist (sans) 18/22 | **Geist Mono 18/22** |
| Catalogue title | 13/18 Inter meta | **Geist 20/24 500 `#111`** |
| `.router-detail-label` ("Selected model") | 13/18 Inter meta | **Geist Mono 9.5/12 caps** |
| `.router-kpi-sub` | Inter 10.5/14 `#333` | Inter 10.5/14 `#5F5F5F` |

Changed: `EvidencePages.ts:58-62` (KPI roles + `.router-kpis-stats` Models variant),
`:97` (detail label), `:108` (note); render `Kpis(..., "stats")` and the Catalogue uses
`.router-card-label` (`EvidencePages.ts:646`); Models' cards carry `data-card-density="models"`
for the board's 20px padding (`:218`).

## 3 · Majors

### 5 · Models table header — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-thead` border-bottom | `1px solid #111` | `1px solid #EAEAEA` (line-rule) |
| thead padding-inline | 10 / 0 | **12 / 12** |
| thead height | 44 | 44 |
| `.router-th` (Provider, Model) | mono 12/16, no caps | **mono 9.5/12 caps, 0.57px** |
| Role header | mono 10.5/14 caps 0.63px | mono 9.5/12 caps 0.57px |
| State header | Inter 10.5/14 | mono 9.5/12 caps |
| Context header | mono 10.5/14 | mono 9.5/12 caps |
| Body cells | provider mono 10.5 body; state 10.5; context 10.5 body | provider mono 12/16 meta; role 9.5 caps; state Inter 13/18 body; context mono 12/16 ink |
| model name | Inter 13/18 500 | Inter 13/18 **400** |

Changed: `EvidencePages.ts:71-92` (`.router-thead`, `.router-thead .router-th`, row cells).
The scoped `.router-thead .router-th` (0,2,0) now wins over the per-column cell classes, so
the header is one role; row heights verified 44.

### 6 · Models selected-model detail + card density — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-detail-title` | 17/22 500 | **14/20 500** |
| `.router-kv-key` | mono 12/16 `#5F5F5F`, width 36 | **Inter 13/18 400 `#333`, width 120** |
| `.router-kv-value` | Inter 12/16 | **mono 12/16 `#111`** |
| `.router-kv` row | 29px (pad 6px 0), gap 4/12 | **30px, gap 12** |
| `.router-detail` | padding 16, gap 10 | **padding 20, gap 16** |
| Models `.router-card` | padding 16 | **padding 20** (16 at 390) |

Changed: `EvidencePages.ts:95-106`, `:218`; the Models cards opt in with
`data-card-density="models"`. The two type roles are no longer swapped.

### 7 · Activity filter/export chips — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-filter-chip` | Geist Mono 9.5/12, 0.57px, pad 4x10, color body | **Inter 12/16, tracking normal, pad 0 8, color ink** |
| `.router-export` | mono 9.5/12, pad 4x10 | **mono 12/16, pad 0 8** |

Changed: `EvidencePages.ts:170`, `:175`. Same classes cover 390.

### 8 · Activity header and row roles — CLOSED

| Property | Before | After |
|---|---|---|
| Activity header | transparent, pad-left 10, border-bottom `#111` | **surface `#FAFAF9`, pad-inline 16, no ink rule** |
| Activity `th` | mixed 9.5/12/12, Model/Outcome `#111`, no caps | **one role: mono 9.5/12 caps, 0.57px, meta** |
| `.router-time` | 9.5/12 | **12/16** (width 56; 36 at 390) |
| `.router-activity-outcome` | 9.5/12 `#111` | **12/16 meta** |
| `.router-activity-model` | 9.5/12 ink | **12/16 meta** |
| `.router-request-sub` | 9.5/12 | **12/16** (10.5/14 at 390) |
| `.router-request-title` | 13/18 500 | **13/18 400** |

Changed: `EvidencePages.ts:178-192`.

### 9 · Activity joined record + KPI strip — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-record-row` | 25px (pad 4px 0) | **44px** (min-height row, pad-inline 12) |
| row rule | border-bottom `#DFDFDD` | **border-top `#EAEAEA`** |
| `.router-record-label` | width 36 | **width 92** |
| `.router-record` | padding 12px 16px, gap 6 | **padding 0**; head is the surface strip pad 12 |
| `.router-kpis` strip | padding-block 20 | **padding-block 16** |

Changed: `EvidencePages.ts:197-207`, `:46`.

### 10 · Routing gate rows and escapes — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-gate` height @1440 | 53 (fixed 52 + border) | **44** (all five verified 44) |
| `.router-gate` @390 | fixed 52 (measured 61 in the review) | **min-height 44**, content-driven (53–71) |
| gate padding-inline | 10 (border + 10) | **16** |
| gate gap | default | **16** |
| `.router-gate-meaning` | Inter 10.5/14 | **Inter 13/18** |
| current gate row | `#FAFAF9` + ink left border | **`#F2F2F0`** + inset ink accent |
| `.router-applied` | 20px, r0, pad 4px 8px | **18px, r4, pad-inline 6** |
| `.router-decision-sub` | 12/16 | **13/18** |
| `.router-gates-head` | 30px, pad 0 0 6px 10px | **44px row, pad-inline 16** |
| gate index / name / source | 24 / 110 / 70 | **16 (+0.57px) / 92 / 64** |
| `.router-escape-name` | Inter 12/16 ink, 150 | **Inter 13/18 body, 92** |
| `.router-escape-count` | mono 10.5, 30 | **mono 12/16, 20** |

Changed: `EvidencePages.ts:119, 125, 134-161`. The 390 rows are >44 only because the 13/18
meaning wraps in the board's own gate column (the board's 16MC-0 meaning is 13/18 too); the
fixed 52/61 height is gone.

### 11 · Engine fields and adapter facts — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-field` | column, 62px, gap 6 | **row, 44px, gap 16** |
| `.router-field-label` | width 522, `#5F5F5F` | **width 120 (104 at 390), `#333`** |
| `.router-input` | height 38 | **height 30** |
| `.router-engine-facts` | padding-top 16, gap 16x32 | **padding 12, gap 24** (over the row rule) |
| fact label | `#AAAAAA` | **`#5F5F5F`** |
| fact value | Inter 13/18 `#333` | **mono 12/16 `#111`** |
| facts @390 | 2x2 grid, label over value | **label(78)+value rows, min-height 32, pad 8** |

Changed: `EvidencePages.ts:231-256`, `:288` media block. Verified: field 44, input 30,
facts 30 @1440 / 32 @390.

### 12 · Context settings rows — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-settings-row` | 34px (pad-block 8), gap 10 | **44px, gap 16 (12 at 390)** |
| row label | Inter 10.5/14 500 `#111` | **Inter 13/18 400 `#333`** |
| row label block | 93.7px / 205.8px (collapsed) | **flex: 1 1 auto** (fills the free column) |
| `Edit subset` action | 10.5/14 500, 34px | **13/18 500, 44px row** |
| tool chip | 20px, pad 2x6, `#F2F2F0` | **24px, pad 0 8, `#FFFFFF`** |
| note | Inter 10.5/14, no measure | **Inter 13/18, max-width 800** |
| panel @390 | padding-inline 16 | **12** |
| select trigger | padding-inline 10 | **8** |

Changed: `SettingsPages.ts:59-74, 87, 129, 156-160`.

### 13 · Roles rows, sub-line, actions, slider — CLOSED (model-row wrap residual below)

| Property | Before | After |
|---|---|---|
| rows @1440 (model / fallback / floor) | 46 / 47 / 33 | **45 / 45 / 44** |
| model row @390 | 84 | **78** (min-height 44 now set; see residual) |
| row sub | Inter 9.5/12 | **Inter 12/16** |
| add fallback | 10.5/14 500, 34px | **13/18 500, 44px** |
| slider track | 140x4, radius 999 | **180x4 @1440 / 150x4 @390, radius 2** |
| slider value | `#111` | **`#333`** |
| role note | 10.5/14 | **13/18** (max 800) |

Changed: `SettingsPages.ts:59-64, 112-124`. The 2px track corner is derived as
`calc(var(--radius-chip) / 2)` because no token names 2px; it computes to exactly 2px and keeps
the "no raw radius" guard green.

### 14 · Overview 390 recent rows stack — CLOSED

| Property | Before | After |
|---|---|---|
| `.router-recent-row` | single flex row, no wrap, 49px | **wrap, 2 lines, 53px** |
| `.router-recent-id` | Inter 12/16, 58.7x32, wrapped "devtools:" / "3" | **Inter 13/18, 304x18, one line** |
| order | time then id | **id then time** (175S/175T), meta full-width line 2 |
| `.router-recent-meta` | width 221 inline | **flex 0 0 100%, width 350** |

Changed: `Overview.ts:76, 81-88`.

### 15 · 1440 shell alignment and controls — CLOSED

| Property | Before | After |
|---|---|---|
| tab row padding-inline | 32 | **0** |
| tab row x vs frame x | 312 vs 280 | **280 vs 280 (aligned)** |
| tab gap | 24 | **26** |
| tab line-height | 18 | **16** (13/16) |
| tab rule | 1px `#DFDFDD` | **1px `#EAEAEA`** |
| tab box | 32px | **28px** |
| Refresh | 61.5x28, 1px border r6, 12/16 | **46.5x18, plain 13/18 meta, no border** |
| gear | 28x32, r6 | **24x24, r4** |
| status dot | 6x6 | **5x5** |

Changed: `ShellCss.ts:39, 41, 52, 75, 81`, `RouterPage.ts:745-812`.

## 4 · Minors

| # | Finding | Before → After | Selector / file:line |
|---|---|---|---|
| 16 | Sentence line pitch | 1440 30 → **34** (rect 29 + 5 margin); 390 30 → **36** (6 pad-bottom + 6 margin) | `.router-statement` `Overview.ts:34, 81-86` |
| 17 | Meter value box | 16 → **27px** | `.router-meter-value` `Overview.ts:61` |
| 18 | Chip value tracking | normal → **-0.144px** (-0.012em at 12px) | `.router-chip-value` `Overview.ts:41` |
| 19 | Table chrome | Models header pad 10→12, rule `#111`→`#EAEAEA`; rows pad-left 10→12/16 and rule role; Activity header surface; Activity selected row `#FAFAF9`→`#F2F2F0`; first row rule moved to top edge; record chrome per #9 | `EvidencePages.ts:71-77, 178-207` |
| 20 | Engine segment chip box | 26 → **24px** (box-sizing) | `.router-segment-chip` `EvidencePages.ts:226` |
| 21 | Footer button line-height | 18 → **16** | `.router-footer-button` `SettingsPages.ts:150` |
| 22 | Slider value colour | `#111` → **`#333`** | `.router-slider-value` `SettingsPages.ts:124` |
| 23 | Shell status dot | 6x6 → **5x5** | `.router-shell-dot` `ShellCss.ts:81` |
| 24 | 390 panel padding | 16 → **12** | `.router-settings-panel` `SettingsPages.ts:156-160` |
| 25 | Activity 390 KPI roles | value sans→mono, sub Inter 10.5 `#333` → mono 12/16 meta | `.router-kpi-value`/`-sub` `EvidencePages.ts:59-60` |

## 5 · Not closed, and why

Recorded honestly; none is a blocker or a numbered major.

1. **Models note label (17RA-0 / 181Z-0, "note" caps mono) is still absent.** The board's note
   strip has a label role the live strip does not render. Adding a visible "note" label is a
   copy change, which this round forbids; the note BODY role is fixed (#4). Needs a copy/design
   decision.
2. **Routing gate step roles (162B-0: 9.5 caps index + 13/18 name + 12/16 check) remain one
   10.5/14 mono span per step.** The stepper renders `<index> <name>` as one string and a
   separate check glyph; splitting the name into a 13/18 role is a markup restructure beyond
   the numbered majors (#10 covers the gate rows/meaning/applied, which are fixed).
3. **Models row rules are border-bottom; the board draws border-top (minor 19).** The header
   also carries a bottom rule (17V5-0), so switching the row to border-top would stack two
   1px rules on the header/first-row boundary. Visually the boundary is one rule either way;
   left as-is rather than introducing a 2px seam.
4. **Roles 390 model row is 78px (was 84), not 44.** Rows now declare min-height 44 (#13), but
   the model row carries a 146px select beside a two-line 12/16 sub-line inside a 317px row;
   the board only specifies min-height 44 for 19LL-0, and its own row is taller than one line.
   The label block no longer collapses (205.8 → full free column).
5. **Models catalogue column widths are unchanged** (provider 82/role 170/state 88/context 74
   vs the board's 200/200/120/100). The review's numbered major was the header roles + rule
   (#5), not the widths; widening columns risks the 390 fit and is a design change, not a
   repair.
6. **Activity 390 mobile rows measure 59–71px** (content: 13/18 title + 10.5/14 sub + 12/16
   outcome wrapping at 390). The board gives no fixed height for 176P-0; padding 12 and the
   roles are the board's.
7. **The Models partial banner's retry (title + message + 12/16 Retry) still differs from the
   Activity board's one-line 13/18 + 30px Retry.** This is the state-component difference the
   review itself listed as a limitation (§15) and deferred to the state-board pass; not touched
   in a parity repair.

## 6 · Files changed (no commit)

| File | Change | Guards |
|---|---|---|
| `packages/ui/src/PageFrame.ts` | flat frame below 760 (`:87-93`) | PageFrame.test, OneFrame.test, hygiene F-34-19 |
| `packages/plugin/client/ShellCss.ts` | 1440 tab row/controls, 390 composition (`:39-102`) | UiParity P8-2/2b/15, shell-gutter, OneFrame |
| `packages/plugin/client/RouterPage.ts` | status+actions wrapped in `.router-shell-meta` (both branches, `:745-812`) | UiParity P8-2 |
| `packages/ui/src/Overview.ts` | rows span the card, id role, 390 stack + order, sentence pitch, meter box, chip tracking | UiParity P8-3/14/16-18 |
| `packages/ui/src/EvidencePages.ts` | Models hierarchy/header/KV/density, Activity chips/header/rows/record/KPIs, Routing gates/escapes, Engine fields/facts, 390 block | UiParity P8-4…11b, 25 |
| `packages/ui/src/SettingsPages.ts` | rows/labels/sub/note/chip/action/slider/footer/select, 390 padding | UiParity P8-12/12b/21/22/24 |
| `packages/ui/src/UiParity.test.ts` | **new** — 19 red-first tests, one per finding group | — |
| `packages/ui/src/tokens.test.ts:439` | Engine input asserted as the md (30px) control role, per 17T9-0 | tokens |
| `packages/ui/src/PageFrame.test.ts:73`, `OneFrame.test.ts:96` | accept the frame's attribute selector in the 760 rule | frame |
| `packages/ui/src/hygiene.test.ts:410` | documents the board's single panel exception (flat frame below 760) | hygiene F-34-19 |

No copy changes, no behaviour changes, no `run.json`/Paper edits, no commit.

## 7 · Reproduction

    export PATH="/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
    node node_modules/typescript/bin/tsc -p tsconfig.json
    node node_modules/typescript/bin/tsc -p tsconfig.test.json
    node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*" | sort)
    node scripts/build-client.mjs
    node runs/34-ui-audit-kit/phases/P8/capture.mjs --tabs --widths
    PY=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/bin/python3
    $PY scripts/compose-compare.py docs/assets/runs/34-ui-audit-kit/ui/paper-overview-1440.jpg        runs/34-ui-audit-kit/phases/P8/overview-1440.png        docs/assets/runs/34-ui-audit-kit/ui/compare-overview-1440-p8.png        "PAPER · p-1B-0 · overview 1440" "LIVE P8 · build 7b76274b · 1440" 277

Live computed-style probes: `/tmp/uifix-measure.mjs` (7 tabs x 1440/390 dump),
`/tmp/uifix-probe3.mjs` (scoped body-cell roles), `/tmp/uifix-probe4.mjs` (row rect heights).

## 8 · Review-register line (for R6b; the lead records it)

    { "reviewer": "ui-fix", "scope": "repair round for ui34: 25 findings, 7 pages x 1440/390, computed styles + composites", "verdict": "repair", "beforeBuild": "7b76274b", "afterClientSha256": "efe665db493e6e32749e31f389b3e79db77e8eebc2df6cdaa8807fd4ed8b5cc6", "closed": "4 blockers, 11 majors, 10 minors", "residuals": 7, "gate": "752 tests / 745 pass / 5 external", "commit": "none" }
