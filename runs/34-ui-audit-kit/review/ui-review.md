# Run 34 — visual UI review (ui34)

Reviewer: **ui34** — independent visual reviewer, not the author of any Run 34 phase.
Date: 2026-12-04. Repo: /Users/erik/DEV/dsh-local-router.
Design target: Paper file 01M886MM65ERCVH3JBN3RP81N8, page p-1B-0 **DSH router — pages v2** (the seven pages at 1440 and 390) and page p-1A-0 **DSH router — design system v2** (tokens 13RR-0, components 13RS-0, skeleton 13RT-0, states 13RU-0).
Code under review: commits 4beadf5 (P6 repair), 3b2b28b (frame hugs content), da2f080 (P7 parity pass one), built as 7b76274b.

## Verdict: **REVISE**

The live pages are recognisably the approved pages and a large part of the design system is implemented exactly: the token layer, the 1440 page frame (32px padding, 28px gap, 8px radius, #DFDFDD hairline), the Overview sentence and chip geometry, the meter, the shared footer, the kit switches/selects, and the 1440 card grammar all match the boards value-for-value. The build is current and the evidence is from a real DSH host, not a preview harness.

It is not yet an APPROVE. Four blockers and eleven major deltas remain, and they are visible without measurement:

- At 390 every page is painted inside a raised card. Every 390 board is a flat, borderless page.
- At 390 the plugin shell does not match the boards: 13px labels in 32px tabs with 12px gaps and 20px side padding, with the status/actions flowing on the tab line, instead of the boards' 12px labels in 28px tabs with 8px padding, 2px gaps, 12px side padding and a dedicated 44px status row. The wrap point and the second row differ on every page.
- The Overview "Recent calls" rows are capped at 840px at 1440, while the board rows span the card. The live page visibly leaves the right third of the rule/meter empty.
- The Models page's core hierarchy is not the board's: the note body is 9.5px mono instead of 13px Inter, KPI labels are 13px Inter instead of 9.5px caps mono, the Catalogue title is 13px meta instead of 20px Geist, and the table header mixes 12px mono, 10.5px caps and 10.5px Inter instead of one 9.5px caps role.

A second cluster of type-role regressions runs through the settings pages (Context/Roles row labels are 10.5px/14px 500 instead of 13px/18px 400), Activity (9.5px mono filter chips and a mixed table header; 25px record rows instead of 44px), Engine (stacked label-over-input fields and 38px inputs instead of 44px rows with 30px inputs; 13px Inter fact values instead of 12px mono), and Routing (53/61px gate rows instead of 44px; 10.5px gate meaning instead of 13px). Every finding below has both measured numbers and the selector to change.

## 1 · Evidence and build identity

I verified the live evidence rather than trusting the phase record.

| Check | Method | Result |
|---|---|---|
| Host build id | GET /api/router/health from the live page | buildId = 7b76274b783781e7066ce7e1514a7665d344230072c9da5e6bdfae115909a19d |
| Served client build id | fetch the served @dsh-local-router/plugin/client.js and read the stamped id | 7b76274b783781e7066ce7e1514a7665d344230072c9da5e6bdfae115909a19d (4,447,982 chars) |
| Committed build id | packages/plugin/lib/build-id.js | 7b76274b…a19d |
| Live instance | /tmp/devtools-session.json from the P7 session | port 52290, CDP 9411, data dir /tmp/devtools-session-1796358918367, booted 12:35 from scripts/devtools-session.mjs |
| P7 captures | runs/34-ui-audit-kit/phases/P7/*.png | 14 files, 12:36, after the 12:33 build |
| Geometry freshness | current getComputedStyle frame heights vs P7 capture-probes.json | 1440: 417 / 914 / 812 / 655 / 584 / 1018 / 1112; 390: 513 / 1078 / 1410 / 848 / 680 / 1046 / 1192 — identical |
| Composites | docs/assets/runs/34-ui-audit-kit/ui/compare-*.png | 14 files, 12:38, each header names the artboard and build 7b76274b |

**These captures are from a running dsh host, not a preview harness.** The host is the separate profile and port booted by scripts/devtools-session.mjs; every live value in this report is a browser getComputedStyle result from that host. The Effect UI DevTools pill (the small "22" badge at the bottom-right) is visible in the captures because the session runs with routerDevtools=1; it is a debug affordance and is not part of the design. The 390 captures also include the 48px DSH mobile header (the hamburger bar) that the plugin does not own; the Paper boards begin at the plugin shell.

I did not boot a second instance: the P7 session was already live and current when I started. I reused it and left it running; no instance was booted by me, so none is mine to tear down.

### Paper values

Paper values are read with mcp__paper__get_computed_styles on the exact nodes, and token references resolved with mcp__paper__get_tokens (65 tokens; the same values as packages/ui/src/tokens.ts). They are not estimated from screenshots. Live values are getComputedStyle from the host at 1440x900 and 390x844, deviceScaleFactor 1. A per-page DOM+computed-style dump was taken for all seven tabs at both widths (the same selectors the capture script uses: .router-shell-tab, .page-frame, the page classes).

### Comparison basis (read this before the tables)

- The 1440 Paper boards are **main-area 1440** canvases with no DSH sidebar: a 1180px page frame centred with 130px gutters. The live 1440 viewport has a 280px DSH sidebar, so the plugin's main column is **1160px**; the frame is 1160px wide (max-width 1180) and has 0px outer gutter. Absolute width and gutter rows below are marked **context**, not defects: the 32px frame padding, 28px gap, 8px radius and #DFDFDD border are identical and are the values that matter.
- The 1440 boards align the tab bar with the page frame (both at 130px). The live tab bar uses 32px padding while the frame starts at the main column's edge (280px vs 312px). That **alignment** delta is independent of the sidebar width and is a finding.
- The 390 boards and the live 390 viewport are both 390px; the 390 comparisons are same-scale. On six of the seven 390 pages the live frame is 385px because the content column owns a 5px vertical scrollbar; Overview is 390px. The 5px is browser scrollbar, not a style defect.
- Composites: the 390 halves are the same scale (both 390px scaled once). The 1440 composites are width-normalised by scripts/compose-compare.py (each half is scaled to 700px) because the board is 1440px and the cropped live is 1163px; do **not** compare glyph sizes across the two halves of a 1440 composite. The computed-style table is the measurement; the composite is the visual artefact.
- State/content differences are not counted as style deltas: the live ledger has 3 rows where the board shows 5; Models is in its partial state and shows the partial banner; Activity has 3 rows and no partial banner; Overview's controller popover is closed at 390 while the board shows it open. Those are data states. Style values are compared on the same component in the same role.
- Abbreviations in the tables: **type** means font-family / font-size / line-height / weight; **box** means height, radius, border and padding. Both measured numbers are always present.

## 2 · Composite index (board left, live right)

All are 1436px wide, labelled "PAPER · p-1B-0 · <page> <vw> (artboard <id>)" and "LIVE · build 7b76274b · <vw>".

| Page | 1440 composite | 390 composite |
|---|---|---|
| Overview | [compare-overview-1440.png](docs/assets/runs/34-ui-audit-kit/ui/compare-overview-1440.png) | [compare-overview-390.png](docs/assets/runs/34-ui-audit-kit/ui/compare-overview-390.png) |
| Models | [compare-models-1440.png](docs/assets/runs/34-ui-audit-kit/ui/compare-models-1440.png) | [compare-models-390.png](docs/assets/runs/34-ui-audit-kit/ui/compare-models-390.png) |
| Routing | [compare-routing-1440.png](docs/assets/runs/34-ui-audit-kit/ui/compare-routing-1440.png) | [compare-routing-390.png](docs/assets/runs/34-ui-audit-kit/ui/compare-routing-390.png) |
| Activity | [compare-activity-1440.png](docs/assets/runs/34-ui-audit-kit/ui/compare-activity-1440.png) | [compare-activity-390.png](docs/assets/runs/34-ui-audit-kit/ui/compare-activity-390.png) |
| Engine | [compare-engine-1440.png](docs/assets/runs/34-ui-audit-kit/ui/compare-engine-1440.png) | [compare-engine-390.png](docs/assets/runs/34-ui-audit-kit/ui/compare-engine-390.png) |
| Context | [compare-context-1440.png](docs/assets/runs/34-ui-audit-kit/ui/compare-context-1440.png) | [compare-context-390.png](docs/assets/runs/34-ui-audit-kit/ui/compare-context-390.png) |
| Roles | [compare-roles-1440.png](docs/assets/runs/34-ui-audit-kit/ui/compare-roles-1440.png) | [compare-roles-390.png](docs/assets/runs/34-ui-audit-kit/ui/compare-roles-390.png) |

Source captures: runs/34-ui-audit-kit/phases/P7/<page>-<vw>.png. Board captures: docs/assets/runs/34-ui-audit-kit/ui/paper-<page>-<vw>.jpg.

## 3 · The shell at 1440 (same DOM on all seven pages)

Measured on Overview and re-read on every tab; the values are byte-identical across the seven pages.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 15V0-0 | padding-inline | 130px | ui-tabs-list / .router-shell-tabbar | 0px 32px | no — context (see §1) and alignment |
| 15V1-0 | gap between tabs | 26px | ui-tabs-list | 24px | no — 2px |
| 15V0-0 | border-bottom | 1px solid #EAEAEA (line-rule) | ui-tabs-list | 1px solid #DFDFDD (line-field) | no — wrong hairline role |
| 15V3-0 | active tab type | Inter 13px/16px, 500, #111 | .router-shell-tab[data-active="true"] | Inter 13px/18px, 500, #111 | no — line-height 16 vs 18 |
| 15V5-0 | inactive tab | Inter 13px/16px, #5F5F5F | .router-shell-tab | Inter 13px/18px, #5F5F5F | no — line-height 16 vs 18 |
| 15VJ-0 | status type | Geist Mono 10.5px/14px, #5F5F5F | .router-shell-status | Geist Mono 10.5px/14px, #5F5F5F | yes |
| 15VI-0 | status dot | 5x5, 50%, #111 | .router-shell-dot | 6x6, 50%, #111 | no — 1px |
| 15VK-0 | Refresh | Inter 13px/18px, #5F5F5F, no border | .router-shell-action | Inter 12px/16px, 1px #DFDFDD, radius 6px, 61.5x28 | no — control changed |
| 15VL-0 | gear | 24x24, radius 4px, 1px #DFDFDD | .router-shell-gear | 28x32, radius 6px, 1px #DFDFDD | no — 4x8 larger, wrong radius |
| 15VR-0 | frame width | 1180px | .page-frame | 1160px | no — context (1160px main column) |
| 15VR-0 | frame padding / gap | 32px / 28px | .page-frame | 32px / 28px | yes |
| 15VR-0 | frame border / radius | 1px #DFDFDD / 8px | .page-frame | 1px #DFDFDD / 8px | yes |
| 15V0-0 + 15VR-0 | left edge alignment | 130px / 130px (aligned) | ui-tabs-list vs .page-frame | 312px / 280px (32px inset) | no — tabs do not align with the frame |

## 4 · The shell at 390 (same DOM on all seven pages)

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 16X7-0 | padding-inline | 12px | ui-tabs-list | 20px | no — 8px |
| 16X7-0 | gap between tabs | 2px | ui-tabs-list | 12px | no — 10px |
| 16X8-0 | tab box | 28px high, padding 8px, 2px underline | .router-shell-tab | 32px high, padding 0 0 8px, 2px underline | no — 4px high, no side padding |
| 16X9-0 | tab type | Inter 12px/16px, 500 active | .router-shell-tab[data-active="true"] | Inter 13px/18px, 500 | no — 1px larger, 2px leading |
| 16XM-0 | status/actions row | own 44px row, gap 12px, right-aligned, padding-inline 12px | .router-shell-status / .router-shell-actions | no row: status at x=206, actions at x=278 on the wrapped tab line | no — composition differs |
| 16XQ-0 | Refresh | 24px high, padding-inline 10px, Inter 13px/18px, radius 4px | .router-shell-action | 28px high, padding 4px 6px, Inter 12px/16px, radius 6px | no |
| 16XS-0 | gear | 24x24, radius 4px | .router-shell-gear | 28x32, radius 6px | no |
| 16XY-0 | page-frame border | none | .page-frame | 1px solid #DFDFDD | no — **blocker** |
| 16XY-0 | page-frame radius | 0 | .page-frame | 8px | no — **blocker** |
| 16XY-0 | page-frame padding / gap | 20px / 20px | .page-frame | 20px / 20px | yes |
| 16X6-0 | shell header height | 115px (70px tab rows + 44px status row + 1px rule) | ui-tabs-list | 115px (wrapped 2-line tab bar + inline status/actions) | height yes, composition no |

Because the 390 tab bar is a different composition, the DEC-34-05 "115px" measurement is a measurement of the current implementation, not of the board's composition. Fixing §4's type and padding will change the wrap and must re-measure --shell-header.

## 5 · Overview — 15UX-0 (1440) / 16X5-0 (390)

### Overview, 1440

Board: 15UX-0. Capture: runs/34-ui-audit-kit/phases/P7/overview-1440.png. Composite: compare-overview-1440.png (see §1 for scale).

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 15VR-0 | frame width | 1180px (x=130) | .page-frame | 1160px (x=280) | no — context (1160px main column) |
| 15VR-0 | frame padding / gap / radius | 32 / 28 / 8 | .page-frame | 32 / 28 / 8 | yes |
| 15VR-0 | frame border | 1px #DFDFDD | .page-frame | 1px #DFDFDD | yes |
| 16N0-0 | sentence type | Geist 19px/24px, tracking -0.012em, #111 | .router-sentence-text | Geist 19/24, -0.228px (-0.012em at 19px), #111 | yes |
| 16MZ-0 | line box | height 34px, padding-top 5px (pitch 34) | .router-statement / .router-statements | height 24px, no padding, 6px gap (pitch 30) | no — 4px per line, 16px block |
| 16N1-0 | chip box | 24px high, radius 4, 1px #DFDFDD, padding-inline 8, gap 6 | .router-chip | 24, 4, 1px #DFDFDD, 8, 6 | yes |
| 16N2-0 | chip value | Geist Mono 12/16, tracking -0.012em, #111 | .router-chip-value | Geist Mono 12/16, tracking normal, #111 | no — tracking |
| 19QT-0 | caps label | Geist Mono 9.5/12, 0.06em, #5F5F5F, uppercase | .router-meter-label | Geist Mono 9.5/12, 0.57px, #5F5F5F, uppercase | yes |
| 19QU-0 | meter value | Geist Mono 12/16, #111, height 27px | .router-meter-value | Geist Mono 12/16, #111, height 16px | no — 11px shorter |
| 19QW-0 | meter track | 6px, radius 999, #DFDFDD | .router-meter-track | 6, 999, #DFDFDD | yes |
| 19R0-0 | meter status | Geist Mono 12/16, #5F5F5F | .router-meter-status | Geist Mono 12/16, #5F5F5F | yes |
| 166N-0 | row box | height 34px, gap 16px | .router-recent-row | height 33px (padding 8px 0), gap 12px | no — 1px/4px |
| 166N-0 | row width | 100% (1114px measured) | .router-recent-row | 840px (max-width: 840px) | no — **blocker** |
| 166O-0 | time | Geist Mono 12/16, #5F5F5F, width 44 | .router-recent-time | Geist Mono 12/16, #5F5F5F, 44 | yes |
| 166P-0 | id | Inter 13/18, #111 | .router-recent-id | Inter 12/16, #111 | no — 1px smaller |
| 166Q-0 | meta | Geist Mono 12/16, #5F5F5F | .router-recent-meta | Geist Mono 12/16, #5F5F5F | yes |
| 166R-0 | row rule | 1px top #EAEAEA | .router-recent-row | 1px top #EAEAEA | yes |

### Overview, 390

Board: 16X5-0. Capture: runs/34-ui-audit-kit/phases/P7/overview-390.png. Composite: compare-overview-390.png (same scale).

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 16XY-0 | frame border / radius | none / 0 | .page-frame | 1px #DFDFDD / 8px | no — **blocker** |
| 16XY-0 | frame padding / gap | 20 / 20 | .page-frame | 20 / 20 | yes |
| 17O9-0 | sentence type | Geist 19/24, -0.012em | .router-sentence-text | Geist 19/24, -0.228px | yes |
| 1734-0 + 17OV-0 | sentence line pitch | 24 + 6 padding-bottom + 6 gap = 36px | .router-statements + .router-statement | 24 + 6 gap = 30px | no — 6px per line |
| 17OA-0 | chip | 24 high, radius 4, padding-inline 8, #DFDFDD | .router-chip | 24, 4, 8, #DFDFDD | yes |
| 1756-0 | meter block | gap 8, padding-bottom 20 | .router-meter | gap 10, padding-bottom 24 | no — 2/4px |
| 19R3-0 | caps label | 9.5/12, 0.06em, #5F5F5F | .router-meter-label | 9.5/12, 0.57px, #5F5F5F | yes |
| 19R4-0 | value | Geist Mono 12/16, #111 | .router-meter-value | Geist Mono 12/16, #111 | yes |
| 175Q-0 | recent row layout | column, padding-block 8, gap 2 (two lines) | .router-recent-row | single flex row, padding 8px 0, gap 12, height 49 | no — **major** |
| 175S-0 | id | Inter 13/18, #111 | .router-recent-id | Inter 12/16, #111, 58.7x32 (wraps to two lines) | no — role + wrap |
| 175T-0 | time | Geist Mono 12/16, #5F5F5F | .router-recent-time | Geist Mono 12/16, #5F5F5F | yes |
| 175U-0 | meta | Geist Mono 12/16, #5F5F5F, width 100% | .router-recent-meta | Geist Mono 12/16, #5F5F5F, width 224 | yes |

## 6 · Models — 17Q9-0 (1440) / 180Y-0 (390)

### Models, 1440

Board: 17Q9-0. Capture: runs/34-ui-audit-kit/phases/P7/models-1440.png. Composite: compare-models-1440.png. The live page is in its **partial** state; the banner is state, not a style delta.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 17R2-0 | frame | 1180px, padding 32, gap 28, radius 8, 1px #DFDFDD | .page-frame | 1160px, 32, 28, 8, 1px #DFDFDD | width context; rest yes |
| 17R8-0 | note strip | padding 10/16, gap 12, #FAFAF9, radius 8, 1px #DFDFDD | .router-notice | padding 10/12, gap 10, #FAFAF9, radius 8, 1px #DFDFDD | no — 4px/2px |
| 17RA-0 | note label | Geist Mono 9.5/12, 0.06em, #5F5F5F, uppercase, text "note" | (no node) | label absent; the strip starts with the body text | no — missing role |
| 17RB-0 | note body | Inter 13/18, #333 | .router-note | Geist Mono 9.5/12, #5F5F5F | no — **blocker** |
| 17UA-0 | card padding | 20px | .router-card | 16px | no — 4px |
| 17UD-0 | KPI label | Geist Mono 9.5/12, 0.06em, #5F5F5F, uppercase | .router-kpi-label | Inter 13/18, #5F5F5F, no uppercase | no — **blocker** |
| 17UE-0 | KPI value | Geist Mono 18/22, #111 | .router-kpi-value | Geist 18/22, #111 (not mono) | no — family |
| 17UF-0 | KPI sub | Inter 10.5/14, #5F5F5F | .router-kpi-sub | Inter 10.5/14, #333 | no — colour |
| 17UU-0 | pressure row | Geist Mono 12/16, #5F5F5F, gap 20, padding-top 14, no bottom rule | .router-pressure | Geist Mono 10.5/14, #333, gap 16, padding 10px 0, border-bottom 1px #DFDFDD | no — role, size and rule |
| 17V2-0 | Catalogue title | Geist 20/24, 500, #111 | .router-detail-label | Inter 13/18, #5F5F5F | no — **blocker** |
| 17V5-0 | table header | 44px high, padding-inline 12, 1px bottom #EAEAEA | .router-thead | 44px, padding-left 10, 1px bottom #111 | no — padding and rule colour |
| 17V7-0 | th type | Geist Mono 9.5/12 caps, 0.06em, #5F5F5F (all five) | .router-th | 12/16 mono (Provider, Model), 10.5/14 caps (Role), 10.5/14 Inter (State, Context); no uppercase | no — **major** |
| 17YV-0 | row box | 44px, padding-inline 12, border-top 1px #EAEAEA | .router-row | 44px, padding-left 10, border-bottom 1px #EAEAEA | no — 2px and edge |
| 17YX-0 | provider cell | Geist Mono 12/16, #5F5F5F, width 200 | .router-provider-cell | Geist Mono 10.5/14, #333 | no |
| 17YY-0 | model cell | Inter 13/18, 400, #111 | .router-model-name | Inter 13/18, 500, #111 | no — weight |
| 17YZ-0 | role cell | Geist Mono 9.5/12 caps, 0.06em, #5F5F5F, width 200 | .router-role-cell | Geist Mono 10.5/14 caps, #5F5F5F | no — size |
| 17Z0-0 | state cell | Inter 13/18, #333, width 120 | .router-state-cell | Inter 10.5/14, #333 | no — size |
| 17Z1-0 | context cell | Geist Mono 12/16, #111, width 100 | .router-context-cell | Geist Mono 10.5/14, #333 | no — size and colour |
| 17ZO-0 | selected card | padding 20, gap 16 | .router-card | padding 16, gap 12 | no — 4px/4px |
| 17ZS-0 | selected title | Inter 14/20, 500, #111 | .router-detail-title | Inter 17/22, 500, #111 | no — 3px/2px |
| 17ZW-0 | KV row | height 30, gap 12, border-top #EAEAEA | .router-kv | 29px (padding 6px 0), gap 4/12, border-top #EAEAEA | no — 1px |
| 17ZX-0 | KV key | Inter 13/18, #333, width 120 | .router-kv-key | Geist Mono 12/16, #5F5F5F | no — role swap |
| 17ZY-0 | KV value | Geist Mono 12/16, #111 | .router-kv-value | Inter 12/16, #111 | no — role swap |

### Models, 390

Board: 180Y-0. Capture: runs/34-ui-audit-kit/phases/P7/models-390.png. Composite: compare-models-390.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 181R-0 | frame border / radius | none / 0 | .page-frame | 1px #DFDFDD / 8px | no — **blocker** |
| 181R-0 | frame padding / gap | 20 / 20 | .page-frame | 20 / 20 | yes |
| 181W-0 | note strip | padding 10/12, gap 6, #FAFAF9 | .router-notice | padding 10/12, gap 10, #FAFAF9 | no — 4px gap; label absent |
| 181Z-0 | note label | 9.5/12 mono caps | (no node) | absent | no — missing role |
| 1820-0 | note body | Inter 13/18, #333 | .router-note | Geist Mono 9.5/12, #5F5F5F | no — **blocker** |
| 1822-0 | pool card / KPI label | padding 16; label 9.5/12 mono caps | .router-card / .router-kpi-label | padding 16; label Inter 13/18 | padding yes; label no |
| 1826-0 | KPI value | Geist Mono 18/22, #111 | .router-kpi-value | Geist 18/22, #111 | no — family |
| 1827-0 | KPI sub | Inter 10.5/14, #5F5F5F | .router-kpi-sub | Inter 10.5/14, #333 | no — colour |
| 182S-0 / 182U-0 | Catalogue | card padding 16; title Geist 20/24, 500 | .router-card / .router-detail-label | padding 16; title Inter 13/18, #5F5F5F | padding yes; title no |
| 182X-0 | mobile row | padding-inline 12, padding-block 10, gap 8 | .router-row | padding-left 10, height 61, no padding-block | no |
| 1831-0 | model name | Inter 13/18, 400, #111 | .router-model-name | Inter 13/18, 500, #111 | no — weight |
| 1834-0 | provider line | Geist Mono 12/16, #5F5F5F | .router-mobile-sub | Geist Mono 12/16, #333, merged with role and "no local metrics" | no — role and colour |
| 1835-0 | role caps | Geist Mono 9.5/12 caps, #5F5F5F | (no node) | absent (folded into the 12px sub) | no — missing role |
| 1836-0 | state | Inter 13/18, #333 | .router-mobile-state | Geist Mono 10.5/14, #333 | no — role and size |
| 1842-0 / 1844-0 | selected card | padding 16, gap 14; label 9.5/12 caps | .router-card / .router-detail-label | padding 16, gap 12; label 13/18 Inter | no — gap and label |
| 1848-0 / 1849-0 / 184A-0 | KV row | 30px; key Inter 13/18 #333; value Geist Mono 12/16 #111 | .router-kv / .router-kv-key / .router-kv-value | 29px; key Geist Mono 12/16 #5F5F5F; value Inter 12/16 #111 | no — role swap |

## 7 · Routing — 15UZ-0 (1440) / 16GZ-0 (390)

### Routing, 1440

Board: 15UZ-0. Capture: runs/34-ui-audit-kit/phases/P7/routing-1440.png. Composite: compare-routing-1440.png. Live decision data differs (devtools:3 vs verify-ui:5); the row count and labels are data, not style.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 161W-0 | frame | 1180px, padding 32, gap 28, radius 8, 1px #DFDFDD | .page-frame | 1160px, 32, 28, 8, 1px #DFDFDD | width context; rest yes |
| 1621-0 | decision card | padding 16, gap 12, radius 8, 1px #DFDFDD | .router-card | 16, 12, 8, 1px #DFDFDD | yes |
| 1623-0 | label | Geist Mono 9.5/12, 0.06em, #5F5F5F, uppercase | .router-caps-label | 9.5/12, 0.57px, #5F5F5F, uppercase | yes |
| 1627-0 | title | Geist 20/24, 500, #111 | .router-decision-title | Geist 20/24, 500, #111 | yes |
| 1628-0 | sub | Inter 13/18, #5F5F5F | .router-decision-sub | Inter 12/16, #5F5F5F | no — 1px/2px |
| 19QB-0 | meta | Geist Mono 12/16, #5F5F5F | .router-decision-meta | Geist Mono 12/16, #5F5F5F | yes |
| 1629-0 | applied chip | 18px high, padding-inline 6, radius 4, #111 bg, #FFF text | .router-applied | 20px high, padding 4px 8px, radius 0, #111 bg, #FFF text | no — **major** |
| 162B-0 | gate steps | padding 12, border-top 1px, 9.5px caps index + 13/18 name + 12/16 check | .router-step | 10.5/14 mono for every step, no 13/18 name role | no — roles collapsed |
| 163P-0 / 163Q-0 | decision-order header | 44px high, padding-inline 16; Geist 20/24, 500 | .router-gates-head | 30px high, padding 0 0 6px 10px; Geist 20/24, 500 | no — 14px shorter |
| 163R-0 | gate row | 44px high, padding-inline 16, gap 16, #F2F2F0, border-top 1px #EAEAEA | .router-gate | 53px high, padding-left 10, gap default, #FAFAF9, border-bottom 1px #EAEAEA | no — **major** (9px + 6px) |
| 163S-0 | gate index | Geist Mono 9.5/12, 0.06em, #5F5F5F, width 16 | .router-gate-index | Geist Mono 9.5/12, no tracking, #5F5F5F, width 24 | no — width/tracking |
| 163T-0 | gate name | Inter 13/18, 500, #111, width 92 | .router-gate-name | Inter 13/18, 500, #111, width 110 | no — width |
| 163U-0 | gate meaning | Inter 13/18, #5F5F5F | .router-gate-meaning | Inter 10.5/14, #5F5F5F | no — 2.5px/4px |
| 163V-0 | gate source | Geist Mono 9.5/12, 0.06em, #5F5F5F, width 64, uppercase | .router-gate-source | Geist Mono 9.5/12, 0.57px, #5F5F5F, width 70, uppercase | width 6px; type yes |
| 164G-0 / 164H-0 | escapes card / title | padding 16, gap 12; Geist 20/24, 500 | .router-card / .router-gates-head | 16, 12; 20/24, 500, padding 0 0 6px 10px | no — 10px title inset |
| 164K-0 | escape label | Inter 13/18, #333, width 92 | .router-escape-name | Inter 12/16, #111, width 150 | no — role and width |
| 164L-0 | escape count | Geist Mono 12/16, #111, width 20 | .router-escape-count | Geist Mono 10.5/14, #111, width 30 | no — 1.5px/4px |
| 164M-0 | escape track | 2px #EAEAEA | .router-escape-track | 2px #EAEAEA | yes |

### Routing, 390

Board: 16GZ-0. Capture: runs/34-ui-audit-kit/phases/P7/routing-390.png. Composite: compare-routing-390.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 16HU-0 | frame | padding 20, gap 20, width 390 | .page-frame | 385 (scrollbar), padding 20, gap 20, border 1px, radius 8 | border/radius **blocker**; width context |
| 16HZ-0 | decision card | padding 16, gap 12, radius 8 | .router-card | 16, 12, 8 | yes |
| 16I1-0 | label | Geist Mono 9.5/12 caps | .router-caps-label | 9.5/12, 0.57px, uppercase | yes |
| 16I8-0 | sub | Inter 13/18, #5F5F5F | .router-decision-sub | Inter 12/16, #5F5F5F | no |
| 16M7-0 | decision-order header | 44px high, padding-inline 16 | .router-gates-head | 30px high, padding 0 0 6px 10px | no — 14px |
| 16M9-0 | gate row | min-height 44, padding 16, gap 10, #F2F2F0 | .router-gate | 61px high, padding-left 10, #FAFAF9 | no — **major** (17px) |
| 16MA-0 | index | 9.5/12 caps, #5F5F5F | .router-gate-index | 9.5/12 mono, #5F5F5F | minor tracking |
| 16MB-0 | name | Inter 13/18, 500, #111 | .router-gate-name | Inter 13/18, 500, #111 | yes |
| 16MC-0 | meaning | Inter 13/18, #5F5F5F | .router-gate-meaning | Inter 10.5/14, #5F5F5F (2 lines in 173px) | no — **major** |
| 16MD-0 | source | Geist Mono 9.5/12 caps, #5F5F5F | .router-gate-source | Geist Mono 9.5/12, 0.57px, uppercase | yes |

## 8 · Activity — 16S6-0 (1440) / 16Y4-0 (390)

### Activity, 1440

Board: 16S6-0. Capture: runs/34-ui-audit-kit/phases/P7/activity-1440.png. Composite: compare-activity-1440.png. Live is 3 rows with no partial banner; the board shows the partial state and 5 rows. The banner's own style is checked where it exists.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 16T1-0 | frame | 1180px, padding 32, gap 28, radius 8 | .page-frame | 1160px, 32, 28, 8 | width context; rest yes |
| 16T6-0 | partial banner | padding 10/16, gap 12, #FAFAF9, radius 8, 1px #DFDFDD | .router-notice | padding 10/12, gap 10, #FAFAF9, radius 8, 1px #DFDFDD | no — 4px/2px (state surface) |
| 16TH-0 | active filter chip | 24px, padding-inline 8, radius 4, Inter 12/16, #FFF on #111 | .router-filter-chip | 24px, padding 4px 10px, radius 4, Geist Mono 9.5/12, #FFF on #111 | no — **major** |
| 16TJ-0 | inactive filter chip | 24px, padding-inline 8, Inter 12/16, #111 | .router-filter-chip | 24px, padding 4px 10px, Geist Mono 9.5/12, #333 | no — **major** |
| 16TI-0 | chip label | Inter 12/16 | .router-filter-chip | Geist Mono 9.5/12 | no — family and size |
| 16ZO-0 | csv | 24px high, padding-inline 8, Geist Mono 12/16 | .router-export | 24px, padding 4px 10px, Geist Mono 9.5/12 | no — 2.5px |
| 16TR-0 | KPI strip | padding 16, border-top + bottom 1px | .router-kpis | padding 20px 0, border-top + bottom 1px | no — 4px vertical |
| 16TT-0 | KPI label | Inter 13/18, #5F5F5F | .router-kpi-label | Inter 13/18, #5F5F5F | yes |
| 16TU-0 | KPI value | Geist Mono 18/22, #111 | .router-kpi-value | Geist 18/22, #111 | no — family |
| 16TV-0 | KPI sub | Geist Mono 12/16, #5F5F5F | .router-kpi-sub | Inter 10.5/14, #333 | no — family, size, colour |
| 16UO-0 | table header | 44px high, padding-inline 16, #FAFAF9 | .router-thead | 44px high, padding-left 10, transparent | no — surface, padding |
| 16UP-0 | th | Geist Mono 9.5/12, 0.06em, #5F5F5F, uppercase, width 56 | .router-th | Time 9.5/12, Request 12/16, Model 9.5/12 #111, Gate 9.5/12, Policy 9.5/12, Outcome 9.5/12 #111, Decision 9.5/12; no uppercase | no — **major** |
| 16UW-0 | data row | 44px, padding-inline 16, first row #F2F2F0, border-top | .router-activity-row | 45px, padding-left 10, first row #FAFAF9, border-bottom | no |
| 16UX-0 | time | Geist Mono 12/16, #5F5F5F, width 56 | .router-time | Geist Mono 9.5/12, #5F5F5F, width 44 | no |
| 16UZ-0 | request title | Inter 13/18, 400, #111 | .router-request-title | Inter 13/18, 500, #111 | no — weight |
| 16V0-0 | request sub | Geist Mono 12/16, #5F5F5F | .router-request-sub | Geist Mono 12/16, #5F5F5F | yes |
| 16V1-0 | model cell | Geist Mono 12/16, #5F5F5F, width 150 | .router-activity-model | Geist Mono 10.5/14, #5F5F5F, width 110 | no |
| 16V4-0 | outcome | Geist Mono 12/16, #5F5F5F | .router-activity-outcome | Geist Mono 9.5/12, #5F5F5F | no |
| 174E-0 | record card | radius 8, 1px #DFDFDD; header #FAFAF9 padding 12 | .router-record | padding 10px 12px, gap 6, #FAFAF9, radius 8, 1px #DFDFDD | no — padding/gap |
| 174I-0 | record row | 44px high, padding-inline 12, border-top | .router-record-row | 25px high, padding 4px 0, border-top | no — **major** |
| 174J-0 | record label | Geist Mono 12/16, #5F5F5F, width 92 | .router-record-label | Geist Mono 12/16, #5F5F5F, width 36 | no — width |

### Activity, 390

Board: 16Y4-0. Capture: runs/34-ui-audit-kit/phases/P7/activity-390.png. Composite: compare-activity-390.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 16Z0-0 | frame | padding 20, gap 20, width 390 | .page-frame | 385 (scrollbar), padding 20, gap 20, 1px border, radius 8 | border/radius **blocker**; width context |
| 16ZG-0 / 16ZH-0 | filter chip | 24px, padding-inline 8, Inter 12/16 | .router-filter-chip | 24px, padding 4px 10px, Geist Mono 9.5/12 | no — **major** |
| 16ZQ-0 | KPI strip | padding 16, gap 20 | .router-kpis | padding 20px 0, gap 24 | no |
| 16ZT-0 / 16ZU-0 | KPI label / value | Inter 13/18 #5F5F5F; Geist Mono 18/22 #111 | .router-kpi-label / .router-kpi-value | Inter 13/18 #5F5F5F; Geist 18/22 #111 | label yes; value family no |
| 176P-0 | mobile row | padding 12, gap 2, #F2F2F0, first row | .router-activity-row | height 61, #FAFAF9 | no — layout |
| 176R-0 | time | Geist Mono 12/16, #5F5F5F, width 36 | .router-time | Geist Mono 9.5/12, width 44, padding-top 2 | no |
| 176S-0 | request title | Inter 13/18, 400, #111 | .router-request-title | Inter 13/18, 500, #111 | no — weight |
| 176T-0 | outcome | Geist Mono 12/16, #5F5F5F | .router-activity-outcome | Geist Mono 9.5/12, #5F5F5F | no |
| 176V-0 | row sub | Geist Mono 10.5/14, #5F5F5F | .router-request-sub | Geist Mono 9.5/12, #5F5F5F | no |
| 174I-0 | record row | 44px high, padding-inline 12 | .router-record-row | 25px high, padding 4px 0 | no — **major** |

## 9 · Engine — 17RD-0 (1440) / 17VD-0 (390)

### Engine, 1440

Board: 17RD-0. Capture: runs/34-ui-audit-kit/phases/P7/engine-1440.png. Composite: compare-engine-1440.png. The live Models table is empty (0 adapter models); the table's rows are state, but the card/table grammar is checked where rendered.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 17S8-0 | frame | 1180px, padding 32, gap 28, radius 8 | .page-frame | 1160px, 32, 28, 8 | width context; rest yes |
| 17SD-0 | Adapter card | padding 16, gap 12, radius 8, 1px #DFDFDD | .router-card | 16, 12, 8, 1px #DFDFDD | yes |
| 17SF-0 | card title | Geist 20/24, 500, #111 | .router-card-label | Geist 20/24, 500, #111 | yes |
| 17SH-0 | segment row | gap 8 | .router-segment | gap 8 | yes |
| 17SI-0 | segment chip | 24px high, padding-inline 10, radius 4, 1px #111, Geist Mono 12/16 | .router-segment-chip | 26px high (content-box: 24 + 2px border), padding 10, radius 4, 1px #111, Geist Mono 12/16 | no — 2px box |
| 17SO-0 | facts row | padding 12, gap 24, border-top 1px | .router-engine-facts | padding-top 16, gap 16/32, border-top 1px | no — 4px/8px |
| 17SQ-0 | fact label | Geist Mono 9.5/12, 0.06em, #5F5F5F, uppercase | .router-engine-fact-label | Geist Mono 9.5/12, 0.57px, #AAAAAA, uppercase | no — wrong grey |
| 17SR-0 | fact value | Geist Mono 12/16, #111 | .router-engine-fact-value | Inter 13/18, #333 | no — **major** |
| 17T2-0 | Connection card | padding 16, gap 12, radius 8 | .router-card | 16, 12, 8 | yes |
| 17T4-0 | card title | Geist 20/24, 500 | .router-card-label | 20/24, 500 | yes |
| 17T7-0 | field row | 44px high, gap 16; label left, input right | .router-field | 62px high column: label above input, gap 6 | no — **major** |
| 17T8-0 | field label | Inter 13/18, #333, width 120 | .router-field-label | Inter 13/18, #5F5F5F, width 522 | no — colour and width |
| 17T9-0 | input | 30px high, radius 6, padding-inline 10, 1px #DFDFDD | .router-input | 38px high, radius 6, padding-inline 10, 1px #DFDFDD | no — **major** (8px) |
| 17TM-0 / 17TN-0 | Models table card | 1px #DFDFDD, radius 8; header 44px, padding-inline 16 | .router-card | 1px #DFDFDD, radius 8; empty (82px high, no header) | state — not scored |
| 17XG-0 / 17XH-0 | Test connection | 38px high, radius 6, 1px #DFDFDD, Inter 13/18 | .router-footer-button | 38px, radius 6, 1px #DFDFDD, Inter 13/18 | yes |

### Engine, 390

Board: 17VD-0. Capture: runs/34-ui-audit-kit/phases/P7/engine-390.png. Composite: compare-engine-390.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 17W9-0 | frame | padding 20, gap 20, width 390 | .page-frame | 385 (scrollbar), padding 20, gap 20, 1px border, radius 8 | border/radius **blocker**; width context |
| 17WE-0 / 17WG-0 | Adapter card / title | padding 16, gap 12; Geist 20/24, 500 | .router-card / .router-card-label | 16, 12; Geist 20/24, 500 | yes |
| 17WI-0 | segment row | 3 chips on one row, gap 8 | .router-segment | wraps to 2 rows (60px), gap 8 | no — board one row (note: board's own 334px > 318px inner width; the board risks overflow here) |
| 17WQ-0 | fact row | label 78px + value on one line, padding 8, min-height 32 | .router-engine-facts / .router-engine-fact | 2x2 grid, label above value, 97px block | no — **major** |
| 17WR-0 / 17WS-0 | fact label / value | 9.5/12 mono caps #5F5F5F; 12/16 mono #111 | .router-engine-fact-label / -value | 9.5/12 #AAAAAA; Inter 13/18 #333 | no |
| 17X7-0 | field row | 44px high, label 104px + input 30px on one line | .router-field | 62px column, label above 38px input | no — **major** |
| 17X9-0 | input | 30px high, radius 6, padding-inline 10 | .router-input | 38px, radius 6, padding-inline 10 | no — 8px |
| 17XG-0 / 17XH-0 | footer buttons | 38px high, radius 6, Inter 13/18 | .router-footer-button | 38px, radius 6, Inter 13/18 | yes |

## 10 · Context — 15UY-0 (1440) / 1678-0 (390)

### Context, 1440

Board: 15UY-0. Capture: runs/34-ui-audit-kit/phases/P7/context-1440.png. Composite: compare-context-1440.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 197Q-0 | frame | 1180px, padding 32, gap 28, radius 8 | .page-frame | 1155px (scrollbar), 32, 28, 8 | width context; rest yes |
| 197X-0 | block label | Geist Mono 9.5/12, 0.06em, #5F5F5F, uppercase | .router-settings-label | Geist Mono 9.5/12, 0.57px, #5F5F5F, uppercase | yes |
| 197Y-0 | panel | padding-inline 16, radius 8, 1px #DFDFDD | .router-settings-panel | padding-inline 16, radius 8, 1px #DFDFDD | yes |
| 197Z-0 | row | min-height 44, gap 16 | .router-settings-row | 34px high, padding 8px 0, gap 10 | no — **major** |
| 1981-0 | row label | Inter 13/18, 400, #333 | .router-settings-row-label | Inter 10.5/14, 500, #111 | no — **major** |
| 1982-0 / 1983-0 | switch | 32x18, radius 999, #111; thumb 12, #FAFAF9 | .router-switch / -thumb | 32x18, 999, #111; thumb 12, #FAFAF9 | yes |
| 1985-0 | Edit subset | Inter 13/18, 500, #111 | .router-settings-action | Inter 10.5/14, 500, #111 | no — **major** |
| 1987-0 | chips | 24px high, padding-inline 8, radius 4, #FFF, 1px #DFDFDD | .router-settings-chip | 20px high, padding 2px 6px, radius 4, #F2F2F0, 1px #DFDFDD | no — **major** |
| 1988-0 | chip text | Geist Mono 10.5/14, #111 | .router-settings-chip | Geist Mono 10.5/14, #111 | yes |
| 198U-0 | note | Inter 13/18, #5F5F5F, max-width 800 | .router-settings-note | Inter 10.5/14, #5F5F5F, no max-width | no — **major** |
| 1996-0 | select | 146x30, radius 6, padding-inline 8, Inter 13/18 | .router-select-trigger | 146x30, radius 6, padding-inline 10, Inter 13/18 | padding 2px |
| 19B7-0 / 19B9-0 | footer buttons | 38px high, radius 6, Inter 13/16 | .router-footer-button | 38px, radius 6, Inter 13/18 | no — line-height |

### Context, 390

Board: 1678-0. Capture: runs/34-ui-audit-kit/phases/P7/context-390.png. Composite: compare-context-390.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 19C4-0 | frame | padding 20, gap 20, width 390 | .page-frame | 385 (scrollbar), 20, 20, 1px border, radius 8 | border/radius **blocker**; width context |
| 19CB-0 | block label | 9.5/12 mono caps | .router-settings-label | 9.5/12, 0.57px, uppercase | yes |
| 19CC-0 | panel | padding-inline 12, radius 8, 1px #DFDFDD | .router-settings-panel | padding-inline 16, radius 8, 1px #DFDFDD | no — 4px |
| 19CD-0 | row | min-height 44, gap 12 | .router-settings-row | 34px high, padding 8px 0, gap 10 | no — **major** |
| 19DE-0 | row label | Inter 13/18, 400, #333 | .router-settings-row-label | Inter 10.5/14, 500, #111 | no — **major** |
| 19CG-0 | switch | 32x18, 999, #111; thumb 12 | .router-switch / -thumb | 32x18, 999, #111; 12 | yes |
| 19CJ-0 | Edit subset | Inter 13/18, 500, #111 | .router-settings-action | Inter 10.5/14, 500, #111 | no — **major** |
| 19CL-0 | chip | 24px high, padding-inline 8, #FFF | .router-settings-chip | 20px high, padding 2px 6px, #F2F2F0 | no — **major** |
| 19D8-0 | note | Inter 13/18, #5F5F5F | .router-settings-note | Inter 10.5/14, #5F5F5F | no — **major** |
| 19DK-0 | select | 146x30, radius 6 | .router-select-trigger | 146x30, radius 6 | yes |
| 19FK-0 / 19FM-0 | footer buttons | 38px high, radius 6, Inter 13/16 | .router-footer-button | 38px, radius 6, Inter 13/18 | no — line-height |

## 11 · Roles — 16BI-0 (1440) / 16NZ-0 (390)

### Roles, 1440

Board: 16BI-0. Capture: runs/34-ui-audit-kit/phases/P7/roles-1440.png. Composite: compare-roles-1440.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 19GR-0 | frame | 1180px, padding 32, gap 28, radius 8 | .page-frame | 1155px (scrollbar), 32, 28, 8 | width context; rest yes |
| 19GY-0 | block label | Geist Mono 9.5/12 caps | .router-settings-label | 9.5/12, 0.57px, uppercase | yes |
| 19GZ-0 | panel | padding-inline 16, radius 8, 1px #DFDFDD | .router-settings-panel | padding-inline 16, radius 8, 1px #DFDFDD | yes |
| 19H0-0 / 19H8-0 / 19HH-0 | row | min-height 44, gap 16 | .router-settings-row | 46px (model), 47px (fallback), 33px (floor), padding 8px 0, gap 10 | no — **major** |
| 19H2-0 | row label | Inter 13/18, 400, #333 | .router-settings-row-label | Inter 10.5/14, 500, #111 | no — **major** |
| 19H3-0 | row sub | Inter 12/16, #5F5F5F | .router-settings-row-sub | Inter 9.5/12, #5F5F5F | no — **major** |
| 19H4-0 | select | 146x30, radius 6, 1px #DFDFDD | .router-select-trigger | 146x30, radius 6, 1px #DFDFDD | yes |
| 19HG-0 / 19M1-0 | add fallback | Inter 13/18, 500, #111 | .router-settings-action-end | Inter 10.5/14, 500, #111, 34px high | no — **major** |
| 19HL-0 / 19HM-0 / 19HO-0 | slider | track 180x4, radius 2, #EAEAEA; thumb 14, 2px #111 | .router-slider-track / -thumb | track 140x4, radius 999; thumb 14, 2px #111 | no — **major** (40px and radius) |
| 19HP-0 | slider value | Geist Mono 12/16, #333 | .router-slider-value | Geist Mono 12/16, #111 | no — colour |
| 19HR-0 | role note | Inter 13/18, #5F5F5F, max-width 800 | .router-settings-note | Inter 10.5/14, #5F5F5F, no max-width | no — **major** |

### Roles, 390

Board: 16NZ-0. Capture: runs/34-ui-audit-kit/phases/P7/roles-390.png. Composite: compare-roles-390.png.

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| 19LC-0 | frame | padding 20, gap 20, width 390 | .page-frame | 385 (scrollbar), 20, 20, 1px border, radius 8 | border/radius **blocker**; width context |
| 19LJ-0 | block label | 9.5/12 mono caps | .router-settings-label | 9.5/12, 0.57px, uppercase | yes |
| 19LK-0 | panel | padding-inline 12 | .router-settings-panel | padding-inline 16 | no — 4px |
| 19LL-0 / 19LT-0 / 19M2-0 | row | min-height 44, gap 12 | .router-settings-row | 84px (model), 47px, 33px, padding 8px 0, gap 10 | no — **major** |
| 19LN-0 | row label | Inter 13/18, 400, #333 | .router-settings-row-label | Inter 10.5/14, 500, #111 | no — **major** |
| 19LO-0 | row sub | Inter 12/16, #5F5F5F | .router-settings-row-sub | Inter 9.5/12, #5F5F5F | no — **major** |
| 19MC-0 | role note | Inter 13/18, #5F5F5F | .router-settings-note | Inter 10.5/14, #5F5F5F | no — **major** |
| 19LP-0 | select | 146x30, radius 6 | .router-select-trigger | 146x30, radius 6 | yes |
| 19M1-0 | add fallback | Inter 13/18, 500 | .router-settings-action-end | Inter 10.5/14, 500 | no — **major** |
| 19M6-0 / 19M7-0 / 19MA-0 | slider | track 150x4, radius 2; value 12/16 mono #333 | .router-slider-track / .router-slider-value | track 140x4, radius 999; value 12/16 mono #111 | no — **major** |
| 19FK-0 / 19FM-0 | footer buttons | 38px, radius 6, Inter 13/16 | .router-footer-button | 38px, radius 6, Inter 13/18 | no — line-height |

## 12 · Findings, prioritised

Severity: **blocker** = the page is not the approved page at the reviewed width; **major** = a named role or box on the page is visibly wrong and must change before close; **minor** = a measured delta that should be corrected in the same pass but does not change the page's reading.

### Blockers

1. **390 · all seven pages · the page frame is a raised card.** Paper 16XY-0 (Overview), 181R-0 (Models), 16HU-0 (Routing), 16Z0-0 (Activity), 17W9-0 (Engine), 19C4-0 (Context), 19LC-0 (Roles) are flat: #FFFFFF ground, padding 20, gap 20, no border, no radius. Live .page-frame at 390 has border 1px solid #DFDFDD and border-radius 8px. This is the first thing visible in every 390 composite. Change the page-frame surface at 760 and below in packages/ui/src/PageFrame.ts (or its CSS) to be flat. Paper: 16XY-0 computed; live: .page-frame (getBoundingClientRect 390/385 x 513...1410; getComputedStyle border 1px #DFDFDD, radius 8). Note the boards themselves switch: the 1440 frame is a card, the 390 frame is flat. Matching the approved boards means flat at 390; if the one-panel rule is meant to hold at both widths, that is a board change for Erik, not a silent live deviation.
2. **390 · all seven pages · the plugin shell bar is a different composition.** Paper 16X7-0: padding-inline 12, gap 2; 16X8-0: 28px high, padding 8px; 16X9-0: Inter 12/16; status and actions on their own 44px row (16XM-0, gap 12, right-aligned, padding-inline 12). Live ui-tabs-list: padding 0 20, gap 12, min-height 115; .router-shell-tab: 32px high, no horizontal padding, Inter 13/18; .router-shell-status at x=206 and .router-shell-actions at x=278 on the wrapped tab line, not on a status row. The board wraps 5+2 tabs and puts the status below; the live wraps 6+1 and puts the status beside Roles. Change the 760-and-below rules in packages/plugin/client/ShellCss.ts and re-measure --shell-header (DEC-34-05's 115 is a measurement of the current composition, not of the board's).
3. **1440 · Overview · Recent calls is capped at 840px.** Paper 166M-0, 166N-0 and 166R-0 span the full content width (1114px measured in the 1180 frame). Live .router-recent-row and .router-recent-empty have max-width: 840px; the rows end at 1153px while the rule and meter end at 1407px. Change: remove max-width 840px (or bind it to the frame width) in packages/ui/src/Overview.ts lines 63-64. The board shows no measure cap and the 720 measure token was deleted in P6.
4. **Models · both widths · the page hierarchy is not the board's.** Paper 17RB-0 note body: Inter 13/18 #333; live .router-note: Geist Mono 9.5/12 #5F5F5F. Paper 17UD-0 KPI label: Geist Mono 9.5/12 caps #5F5F5F; live .router-kpi-label: Inter 13/18 #5F5F5F. Paper 17UE-0 KPI value: Geist Mono 18/22; live .router-kpi-value: Geist 18/22 (proportional). Paper 17V2-0 Catalogue: Geist 20/24 500 #111; live .router-detail-label: Inter 13/18 #5F5F5F. These four roles are the page's hierarchy and all are one to three steps off. Change in packages/ui/src/EvidencePages.ts (the Models sheet) to the T3/T4/T5/D4 roles; the exact values are in this table.

### Major

5. **Models · both widths · table header.** Paper 17V5-0: 44px, padding-inline 12, border-bottom 1px #EAEAEA (line-rule); 17V7-0...17VB-0: one role, Geist Mono 9.5/12 caps, 0.06em, #5F5F5F. Live .router-thead: padding-left 10, border-bottom 1px #111; .router-th: Provider/Model 12/16 mono, Role 10.5/14 caps, State 10.5/14 Inter, Context 10.5/14 mono — four treatments in one row and no uppercase. Selectors: .router-thead, .router-th, .router-th-model, .router-role-cell, .router-state-cell, .router-context-cell.
6. **Models · both widths · selected-model detail and card density.** Paper 17ZS-0 14/20 500; live .router-detail-title 17/22 500. Paper 17ZX-0 key Inter 13/18 400 #333; live .router-kv-key Geist Mono 12/16 #5F5F5F. Paper 17ZY-0 value Geist Mono 12/16 #111; live .router-kv-value Inter 12/16 #111. Paper 17UA-0, 17V0-0 and 17ZO-0 cards padding 20; live .router-card padding 16. The detail grid has swapped its two type roles. Selectors: .router-detail-title, .router-kv, .router-kv-key, .router-kv-value, .router-card.
7. **Activity · both widths · filter and export chips.** Paper 16TH-0 and 16TJ-0: 24px, padding-inline 8, Inter 12/16; 16ZO-0 csv: 24px, padding-inline 8, Geist Mono 12/16. Live .router-filter-chip: 24px, padding 4px 10px, Geist Mono 9.5/12; .router-export: Geist Mono 9.5/12. The filter row reads as micro-labels instead of controls. Selectors: .router-filter-chip, .router-export; the same classes are used at 390.
8. **Activity · both widths · table header and mobile row roles.** Paper 16UO-0 and 16UP-0: surface header, one 9.5/12 caps mono #5F5F5F role. Live .router-thead: transparent, border-bottom #111, padding-left 10; .router-th: Time 9.5, Request 12/16, Model 9.5 #111, Gate 9.5, Policy 9.5, Outcome 9.5 #111, Decision 9.5, no uppercase. At 390 the header is hidden and .router-time and .router-activity-outcome are 9.5/12 against Paper 176R/176T 12/16; .router-request-sub is 9.5/12 against 176V 10.5/14. Selectors: .router-th, .router-thead, .router-time, .router-activity-outcome, .router-request-sub.
9. **Activity · 1440 · record detail.** Paper 174I-0: 44px high, padding-inline 12. Live .router-record-row: 25px high, padding 4px 0. Paper 174F-0 header: #FAFAF9, padding 12; live .router-record padding 10px 12px, gap 6. Paper KPI strip 16TR padding 16; live .router-kpis padding 20px 0. Selectors: .router-record-row, .router-record, .router-kpis.
10. **Routing · both widths · gate rows.** Paper 163R-0 and 16M9-0: 44px, padding-inline 16, gap 16/10, #F2F2F0; 163U-0 and 16MC-0 meaning Inter 13/18 #5F5F5F; 1629-0 applied 18px high, radius 4, padding-inline 6; 1628-0 sub 13/18. Live .router-gate: 53px (1440) and 61px (390), padding-left 10, #FAFAF9, border-bottom; .router-gate-meaning Inter 10.5/14; .router-applied 20px high, radius 0, padding 4px 8px; .router-decision-sub 12/16. Selectors: .router-gate, .router-gate-meaning, .router-applied, .router-decision-sub. The Escapes block has the same family of deltas: Paper 164K-0 label Inter 13/18 #333 against .router-escape-name Inter 12/16 #111, and 164L-0 count Geist Mono 12/16 against .router-escape-count 10.5/14, with the title inset 10px by .router-gates-head padding.
11. **Engine · both widths · Connection fields and adapter facts.** Paper 17T7-0 and 17X7-0: one 44px row with a 120/104px label and a 30px input; 17T9-0 and 17X9-0 input 30px. Live .router-field is a 62px column (label above), .router-input 38px, and .router-engine-columns stacks the two fields at 390. Paper 17SR-0 and 17WS-0 fact value Geist Mono 12/16 #111; live .router-engine-fact-value Inter 13/18 #333. Paper fact label #5F5F5F; live #AAAAAA. At 390 Paper 17WQ-0 is a label+value row (78px label); live is a 2x2 label-over-value grid. Selectors: .router-field, .router-input, .router-engine-columns, .router-engine-fact-value, .router-engine-fact-label, .router-engine-facts.
12. **Context · both widths · settings rows.** Paper 1981-0 and 19DE-0: Inter 13/18 400 #333; live .router-settings-row-label Inter 10.5/14 500 #111. Paper 197Z-0 and 19CD-0: min-height 44; live .router-settings-row 34px, padding 8px 0. Paper 1985-0 and 19CJ-0 Edit subset 13/18 500; live .router-settings-action 10.5/14 500. Paper 1987-0 and 19CL-0 chip 24px #FFF; live .router-settings-chip 20px #F2F2F0. Paper 198U-0 and 19D8-0 note 13/18; live .router-settings-note 10.5/14. At 390 the panel padding-inline is 12 in Paper and 16 live. Selectors: .router-settings-row, .router-settings-row-label, .router-settings-action, .router-settings-chip, .router-settings-note.
13. **Roles · both widths · rows, sub-line, actions and slider.** Same row-label, sub, action, note and footer deltas as Context. Paper 19H3-0 sub Inter 12/16 #5F5F5F; live .router-settings-row-sub 9.5/12. Paper 19HG-0 and 19M1-0 add fallback 13/18 500; live 10.5/14 500. Paper 19HM-0 track 180x4 at 1440 and 150x4 at 390, radius 2; live .router-slider-track 140x4, radius 999. Paper 19HP-0 value #333; live #111. The 390 model row measures 84px against the board's 44px min-height, and the label block is 205.8px wide against the board's flexible block. Selectors: .router-settings-row, .router-settings-row-label, .router-settings-row-sub, .router-settings-action-end, .router-settings-note, .router-slider-track, .router-slider-value.
14. **Overview · 390 · Recent calls does not stack.** Paper 175Q-0: column, gap 2, two lines (id 13/18 and time 12/16; meta 12/16). Live .router-recent-row: single flex row, gap 12, height 49; .router-recent-id is 12/16 and 58.7x32, so "devtools:3" wraps to "devtools:" and "3". The 390 row must stack; change .router-recent-row (wrap or column) and .router-recent-id to 13/18.
15. **1440 · all seven pages · shell alignment and controls.** Paper 15V0-0 aligns the tab row with the page frame (both at 130) and uses plain 13/18 Refresh text plus a 24x24 radius-4 gear. Live tabs start at 312 while the frame starts at 280 (32px inset), because ui-tabs-list pads 32 while .page-frame is flush at the content column. Live Refresh is a 12/16 bordered 61.5x28 control; the gear is 28x32 radius 6. Tab line-height is 18 against Paper 16; gap 24 against 26. Selectors: [data-router-shell] ui-tabs-list, .router-shell-action, .router-shell-gear, .router-shell-tab. The alignment part does not depend on the sidebar width; the control deltas are absolute at any width. The fix is to choose one container for the tabs and the frame: either give the page column the 32px gutter and align the tabs to it (frame 1096 at this viewport), or remove the tab inset at this width (tabs touch the shell edge); the board's 130 is a 1440-canvas number and cannot be transplanted.

### Minor

16. **Overview · both widths · sentence rhythm.** Paper 16MZ-0 (1440) is a 34px line box with 5px padding-top; Paper 1734-0 (390) is 24px + 6px padding-bottom + 6px gap = 36px pitch. Live .router-statement is 24px high with a 6px gap = 30px pitch at both widths. Selectors: .router-statements, .router-statement. The font size and line-height themselves match exactly.
17. **Overview · 1440 · meter value box.** Paper 19QU-0 height 27px; live .router-meter-value height 16px. The value text is right; the box shortens the meter head by 11px.
18. **Overview · 1440 · chip value tracking.** Paper 16N2-0 -0.012em; live .router-chip-value normal. Minor.
19. **Models and Activity · 1440 · table chrome.** Table header padding 10 against 12; row padding 10 against 16; Models row uses border-bottom where the board uses border-top; Activity first row #FAFAF9 against #F2F2F0; Models pressure row 10.5/14 body against 12/16 mono meta with a 1px bottom rule. Selectors as above.
20. **Engine · 1440 · segment chip box.** Paper 24px; live 26px because .router-segment-chip is content-box (height 24 + 2px border). Add box-sizing: border-box.
21. **Footer · Context, Roles, Engine · button line-height.** Paper 13/16; live 13/18. Buttons are otherwise 38px, radius 6, matching.
22. **Roles · both widths · slider value colour.** Paper #333; live #111. The track and thumb geometry are in finding 13.
23. **Shell · 1440 · status dot.** Paper 5x5; live 6x6. Minor.
24. **Context and Roles · 390 · panel padding.** Paper 12px; live 16px. Minor, but it compounds the row density.
25. **Activity · 390 · KPI value and sub roles.** Same value family and sub role as 1440 (Geist against mono; 10.5 Inter against 12 mono). Minor per cell, systematic across six cells.

## 13 · What matches (measured yes, not waived)

- **The token layer is real.** 65 Paper tokens, 12 colours, 3 fonts, the 6-step type scale, 6 tracking tokens, 8 spacing steps and 6 radii; the live values resolve to the same hex and px values. No colour drift in the sampled tree (#FFFFFF, #FAFAF9, #F2F2F0, #111111, #333333, #5F5F5F, #DFDFDD, #EAEAEA, #B4261A all match).
- **The 1440 frame grammar matches:** 32px padding, 28px gap, 8px radius, 1px #DFDFDD, white ground, max-width 1180 (the 1160 width is the 1160px main column). All seven 1440 pages.
- **Overview's core sentence matches:** Geist 19/24, -0.012em (live -0.228px), #111; chips 24px, radius 4, 1px #DFDFDD, 8px padding, gap 6; caps label 9.5/12, 0.06em; meter 6px track, radius 999; status line 12/16 mono.
- **The 1440 card grammar matches on Routing, Activity, Engine, Context and Roles:** 16px padding, 12px gap, 8px radius, 1px #DFDFDD; Routing's decision card and Escape card; Engine's Adapter and Connection cards; the settings panels.
- **Controls that match:** kit switch 32x18 radius 999 with a 12px thumb; kit Select 146x30 radius 6; footer buttons 38px radius 6; Activity and Models table rows 44px with a 1px rule; the Engine segment chip colour, radius and padding (box-sizing aside); the Activity partial banner surface and padding (4px and 2px aside).
- **The state surface reads as one grammar:** the live partial banner uses the same .router-notice surface (10px 12px, #FAFAF9, radius 8, 1px #DFDFDD) and the same 9.5 caps danger tag as Paper 16T6-0; the Models note strip uses that surface too, which is why the surface values match and only the body role is wrong. The live banner adds a title line and a 12/16 Retry where the Activity board's 16T6 is one 13/18 line plus a 30px Retry; that is a state-component difference (see limitations), not a page-layout one.
- **The layouts stack at 390:** page padding 20, card gap 20, sentence wraps per line, table rows become mobile rows, settings blocks stack and the column scrolls. The 390 failures are type and composition, not structural collapse.

## 14 · Context differences and explicit non-findings

These are real visual differences but not plugin defects; do not fix them in the plugin:

- **1440 frame width 1160 against 1180, and 0 against 130 outer gutter.** The board is a 1440 main-area canvas; the live full viewport has a 280px DSH sidebar, leaving 1160. The frame max-width 1180 correctly fills 1160. At 1728 the frame would centre at 1180 with 134px gutters. The 32px frame padding, gap, radius and border are the design values and match.
- **1440 shell tab inset 32.** This is not purely context (finding 15): the board aligns tabs with the frame, the live does not at any width. But the 130 against 32 padding number is context; do not set 130.
- **390 frame width 385 on six pages.** The content column owns a 5px scrollbar; the frame is 385 because the scrollbar is inside the column. Overview (no scrollbar) is 390.
- **The 390 boards are flat while the 1440 boards are cards.** That is a board-level width decision, not a token mismatch; the live currently uses the 1440 card at both widths.
- **The 48px DSH mobile header above the plugin shell at 390.** It is host chrome, visible in the live captures but absent from the boards; both boards and live start the plugin at the shell. Do not add it to the board or remove it from the host.
- **The Effect UI DevTools pill** at the bottom-right is a debug affordance (routerDevtools=1), not design.
- **Data states:** 3 against 5 ledger rows; the Models partial banner; Activity without the partial banner; Overview's controller popover closed at 390 against open on the board; Activity 3 rows against 5. Style comparisons are on the same component; content is not scored.
- **The Paper 390 Engine segment row (17WI-0)** puts three non-shrinking chips in a 318px card inner width (334px of chips), so the board itself risks overflow. The live wraps to two rows. This is a board issue, not a live defect; either the board should allow wrap or the card should be wider.

## 15 · Limitations of this pass

- This is the static reading state at 1440x900 and 390x844. Hover, focus, selected, disabled and loading/empty/error states (design system board 13RU-0) were not re-driven for visual parity in this pass; the state component was checked where it appears (partial banner, disabled settings block). A follow-up should capture the state board at both widths. One concrete state-component difference seen in the Models partial banner: the live notice is a title + message + 12/16 Retry button (padding 8px 12px, radius 6), while the Activity board's 16T6-0 is one 13/18 body line + a 30px Retry. Reconcile it when the states board is reviewed.
- The 1440 composites are width-normalised by the supplied script (section 2); the 390 composites are same-scale. All numeric claims are computed styles, not pixel measurements from the composites.
- The live page at 1440 is in a data state with 3 ledger rows and a partial Models state; the boards show 5 rows and a complete state. Content deltas are excluded, but the state can hide a component (for example the Engine Models table body).
- I did not modify packages/, run.json, Paper or the committed P7 captures and composites. I wrote only this report (runs/34-ui-audit-kit/review/ui-review.md). No commits.
- The P7 session (port 52290, CDP 9411) was already running when I started; I reused it and did not boot a second instance. It remains for the lead to close.

## 16 · Reproduction

Build check, from the live page:

    GET /api/router/health -> {"buildId":"7b76274b...a19d"}
    fetch(plugin client bundle) clientBuildId -> "7b76274b...a19d"
    packages/plugin/lib/build-id.js -> "7b76274b...a19d"

Evidence capture (already current; this is the command that produced the P7 files):

    export PATH="/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
    node runs/34-ui-audit-kit/phases/P7/capture.mjs --tabs --widths

Live computed-style dump (the method used here; a fresh CDP connection per width):

    node /tmp/ui34-dump-live.mjs    # 7 tabs x 1440/390, JSON of every node's getComputedStyle
    node /tmp/q.mjs <page> <width> <class> ...    # read the first node of each class

Paper read:

    mcp__paper__get_computed_styles({ fileId: "01M886MM65ERCVH3JBN3RP81N8", nodeIds: [ ... ] })
    mcp__paper__get_tokens({ fileId: "01M886MM65ERCVH3JBN3RP81N8" })

The per-page node IDs are in the tables; the board ids are in the header and section 2. The live classes are the same classes the capture script clicks (.router-shell-tab) and the page sheets render (.page-frame, .router-*).

## 17 · Review-register line (for R6b; the lead records it)

    { "reviewer": "ui34", "scope": "visual parity: 7 pages x 1440/390 vs p-1B-0 artboards, computed styles + composites", "verdict": "revise", "build": "7b76274b", "blockers": 4, "majors": 11, "minors": 10, "commit": "none (review only)" }

## Second pass — repair round (commit 46b278d)

Reviewer: **ui34** — same independent reviewer, second pass. Date: 2026-12-04.
Reviewed commit: **46b278d** ("P8: visual parity repair - all 4 blockers, 11 majors and 10 minors closed"), on top of da2f080.
Client bundle: packages/plugin/client/index.js, **2,436,908 bytes, sha256 efe665db493e6e32749e31f389b3e79db77e8eebc2df6cdaa8807fd4ed8b5cc6**, built 13:15:31.
Build id: **7b76274b…a19d**, unchanged by design: scripts/build-id.mjs hashes the 11 plugin lib + 8 domain contract files, not the UI sheets (the id alone therefore cannot identify this round; the client sha and the live DOM markers below do).
Host GET /api/router/health: buildId 7b76274b…a19d. Served plugin bundle: 4,461,769 chars, contains .router-shell-meta, data-page-frame and the P8 rows — i.e. the page I measured is serving the P8 client.

### How this pass was measured

- I booted my own instance (scripts/devtools-session.mjs --port 52292 --cdp 9413, fresh data dir) rather than trusting the fixer's page; no other live instance was running (the P7 Chrome/host were gone). I killed it after the measurements (section "Cleanup").
- A fresh CDP dump of getComputedStyle + getBoundingClientRect for all 7 tabs at 1440x900 and 390x844 (/tmp/live34p8/*.json), the same method and selectors as the first pass. The P8 captures (13:12–13:13) predate the final 13:15 build by minutes; the live P8 values match the P8 screenshots (tab bar, flat 390 frame, Activity time wrap, Roles row, Models row, Routing gates all reproduced), so the captures are representative, but every number below is from the live page, not from the captures or the fixer's report.
- Paper values are unchanged from the first pass (same p-1B-0 nodes, same tokens); I re-read the specific nodes where the board's actual height matters (17V5, 17YV, 17V7/9/A/B, 16UW, 16M9, 16ME/16MJ/16MO, 176P/176W, 182X, 19LL/19LT/19M2).
- P8 composites: docs/assets/runs/34-ui-audit-kit/ui/compare-<page>-<vw>-p8.png (14). I did not regenerate them; the P8 capture set is the lead's evidence and is visually consistent with the live values. The 390 halves are same-scale; the 1440 halves are width-normalised by the supplied compositor (as in the first pass).

### Verdict: **REVISE** — the four blockers are closed; five measured major residuals remain

This is a substantial, real repair. All four blockers are closed, seven of the eleven majors are fully closed, and the 1440 pages now read as the boards. I cannot APPROVE because five measured deltas remain, all bounded: four are 390 row/layout mismatches and one is the Models 1440 table grid. Two further minor residuals are listed. The repair introduced one regression (Models 390 rows got shorter than the board and than the P7 live: 61 → 51 px) and one fix that does not hold at 390 (the Roles model label block is full-width, so the select wraps below it instead of sitting beside it).

### First-pass findings, re-measured

Legend: closed = the board value is now met (both widths unless stated); partial = one width or one component is still out.

| # | Finding | After (measured) | Board | Verdict |
|---|---|---|---|---|
| 1 | 390 page frame raised | .page-frame border 0px, radius 0px; padding 20, gap 20 | flat, 20/20 | closed |
| 2 | 390 shell composition | ui-tabs-list pad 12px 12px 0, gap 2; tab 28px, pad 0 8px, Inter 12/16; status/actions own 44px row at y118, right-aligned; header 115; Refresh 24/pad 10/13-18/r4; gear 24x24/r4 | same; header 115 | closed |
| 3 | Overview recents 840 cap | .router-recent-row 1094px, max-width none; id 13/18; row 35 | full width; row 34 | closed |
| 4 | Models hierarchy | .router-note 13/18 Inter #333; .router-kpi-label 9.5/12 mono caps; .router-kpi-value Geist Mono 18/22; Catalogue 20/24 Geist 500; note strip 10/16 gap 12 | 13/18; 9.5 caps; mono 18/22; 20/24 | closed (note label residual below) |
| 5 | Models table header | .router-thead 44, padding 12, rule #EAEAEA; .router-th all 9.5/12 caps, 0.57px, meta | 44, pad 12, #EAEAEA; 9.5 caps mono | closed (State th family minor below) |
| 6 | Models detail/density | .router-detail-title 14/20; .router-kv 30; key 13/18 Inter; value 12/16 mono; cards 20 | 14/20; 30; 13/18; 12/16; 20 | closed at 1440; 390 rows partial (R2) |
| 7 | Activity filter/export chips | 24px, pad 8, Inter 12/16; csv 12/16 | 24, 8, 12/16 | closed |
| 8 | Activity header/mobile roles | .router-activity-head 44, #FAFAF9, pad 16; all th 9.5 caps; row 44/pad16/#F2F2F0 top rule; time 12/16; title 400; model/outcome 12/16 | same | closed at 1440; 390 time partial (R3) |
| 9 | Activity record | .router-record-row 44/pad 12; head #FAFAF9 pad 12; KPI strip 16 | 44; 12; 16 | closed |
| 10 | Routing gates | .router-gate 44, pad 16, gap 16, #F2F2F0, top rule; meaning 13/18; applied 18/r4/pad6; sub 13/18; head 44 | 44; 16; 13/18; 18/r4; 13/18; 44 | closed at 1440; 390 partial (R4) |
| 11 | Engine fields/facts | .router-field 44px row, .router-input 30px; facts label #5F5F5F, value 12/16 mono; 390 facts label+value rows; fields label+input rows | 44/30; 12 mono; rows | closed |
| 12 | Context settings rows | .router-settings-row 44/min-height 44; label 13/18 400 #333; action 13/18 500; chip 24 #FFF; note 13/18; 390 panel pad 12 | 44; 13/18; 24; 13/18; 12 | closed |
| 13 | Roles rows/slider | 1440 rows 44/45, min-height 44; label 13/18; sub 12/16; action 13/18 500; track 180x4/r2; value #333 | 44; 13/18; 12/16; 180/r2; #333 | closed at 1440; 390 model row partial (R1) |
| 14 | Overview 390 stack | recent row 350x53, column/wrap, id 13/18 304x18, time 12/16 44, meta 12/16 full width | two-line row | closed |
| 15 | 1440 shell | tabs start x280 = frame x280; tab 28, 13/16, gap 26; rule #EAEAEA; Refresh plain 46.5x18 13/18; gear 24/r4; dot 5 | aligned; 13/16; plain; 24; 5 | closed at 1440 (wider-width caveat below) |
| 16 | Sentence pitch | 1440 34 (29 + 5); 390 36 (6 + 6) | 34; 36 | closed |
| 17 | Meter value box | .router-meter-value 27px | 27 | closed |
| 18 | Chip tracking | -0.144px (-0.012em at 12) | -0.012em | closed |
| 19 | Table chrome | Models header pad12/rule #EAEAEA; Activity surface/first row; pressure row 12/16 padTop14 gap20 no rule | same | closed except Models row border-bottom (documented) |
| 20 | Segment chip | 123.2x24 (box-sizing border-box) | 24 | closed |
| 21 | Footer line-height | 13/16 | 13/16 | closed |
| 22 | Slider value | #333 | #333 | closed |
| 23 | Status dot | 5x5 | 5x5 | closed |
| 24 | 390 panel padding | 12px | 12 | closed |
| 25 | Activity 390 KPI | value mono 18/22; sub 12/16 mono meta | mono; 12/16 | closed |

### Residuals (measured board vs live)

**R1 · MAJOR · Roles, 390 · the L1 model row wraps the select below the label.** Board 19LL-0: row 324x54, label block 166 wide, select 146x30 beside it at x211 (row top +12). Live: row 319x78, label block 319 wide (x33), select 146x30 at x206/y264 — a second line, 48px lower than the select's board y. The cause is the label block taking the full row; a 146px select and a 319px block cannot share the 319px row, so flex-wrap moves the select down. This is finding 13's 390 row, still open. Selectors: .router-settings-row, .router-settings-row-label-block (needs flex:1 1 auto / min-width:0, not full width), .router-select-anchor. A 24px row overshoot and a control in the wrong place on the page's first role.

**R2 · MAJOR · Models, 390 · catalogue rows are 51px, not 61px, and the second line lost its provider role.** Board 182X-0: row 316x61, second line 1833 at 18px high with provider 12/16 + role 9.5 caps + state 13/18. Live: row 311x51; .router-mobile-sub 9.5/12 (one line, provider + role + "no local metrics" merged) and .router-mobile-state 10.5/14 Inter; sub 205.9x12. This is a regression from P7 (the P7 row was 61 and the sub was 12/16): the P8 repair reduced the sub to 9.5 to fit the merged string, shortening every catalogue row by 10px. The board's row is 61. Selectors: .router-row, .router-mobile-sub (restore 12/16; split role to the 9.5 caps role), .router-mobile-state (13/18). Content "no local metrics" is the extra string that forced the shrink; move it rather than shrinking the provider role.

**R3 · MAJOR · Activity, 390 · the time wraps mid-value.** Board 176R-0: 36 wide, Geist Mono 12/16, 16px high ("00:11" one line); row 176P-0 58px. Live .router-time: 36 wide, 12/16 but 36x34 — "05:15" breaks as "05:1" / "5" (the P8 capture shows "04:3" / "4"), making the first row 71px instead of 58/59. The shell's overflow-wrap:anywhere is inherited; add white-space: nowrap to .router-time (or 1-2px more width). This is finding 8's 390 time role; the type is right, the wrap is not.

**R4 · MAJOR · Routing, 390 · gate rows are 53/71px, not 69px.** Board 16M9/16ME/16MJ/16MO: every row 348x69, padding 16, gap 10, name 13/18. Live: rows 53 / 71 / 53 / 53 / 71; .router-gate padding 8px 12px, gap 12, min-height 44; .router-gate-name 12/18 (width 78) and meaning 137 wide. The 390 gate block uses a different (1440-flavoured) density; with padding 16/gap 10/name 13 the rows would be 69. Selectors: .router-gate, .router-gate-name, .router-gate-meaning. This is finding 10's 390 row.

**R5 · MAJOR · Models, 1440 · the table grid is not the board's.** Board 17V5/17YV: table row 1072; columns Provider 200, Model flexible (388), Role 200, State 120, Context 100, gaps 16. Live: row 1047; Provider 82, Model 609, Role 170, State 88, Context 74, no gaps between cells (provider ends 428, model starts 428; role starts 1037 immediately after model; state/context likewise). The live table is a compressed-left / huge-model layout; the board's five columns are evenly proportioned. This is the fixer's documented residual #5, but it is visible in the P8 composite and I am measuring it as a major layout residual, not a minor. Selectors: .router-row, .router-provider-cell, .router-role-cell, .router-state-cell, .router-context-cell; the 390 table hides these columns, so the 1440 widths can be set without a 390 fit risk.

**R6 · minor · Activity, 1440 · Decision data cell is caption size.** Board 16V5-0 12/16; live .router-activity-decision 9.5/12 (80x12). The header is correctly 9.5; the data below it is not. Selector: .router-activity-decision.

**R7 · minor · Models, both · State table-header cell is Inter, not mono.** Board 17VA-0 Geist Mono 9.5/12 caps; live .router-th.router-state-cell is Inter 9.5/12 (same size, uppercase, tracking; only the family differs). Selector: .router-th.router-state-cell (or split the body state cell from the th).

### The fixer's seven documented residuals, re-checked

| # | Fixer residual | Reviewer check |
|---|---|---|
| 1 | Models note label absent | Confirmed: note strip body 13/18 now, but no dot/"NOTE" label (17RA-0/181Z-0). Copy/design decision, not a type repair. |
| 2 | Routing gate step roles one 10.5 mono span | Confirmed at 1440: .router-step 10.5/14 mono; board 162B is 9.5 caps index + 13/18 name + 12/16 check. Markup restructure, documented. |
| 3 | Models rows border-bottom vs board border-top | Confirmed: .router-row border-bottom #EAEAEA; board 17YV border-top. One rule at the boundary; cosmetically neutral. |
| 4 | Roles 390 model row 78, not 44 | Confirmed 78, but the board's actual 19LL row is **54**, not 44, and the select is beside the label block in the board. The residual is bigger than "taller than one line": it is a wrap (R1). |
| 5 | Models catalogue column widths | Confirmed; I measure it as R5 (major), including the missing gaps. |
| 6 | Activity 390 rows 59–71 | Confirmed 59/71; the board 176P is **58**, and the first row is 71 because the time wraps (R3), not just "content". |
| 7 | Partial-banner retry differs | Confirmed; state-board pass, documented in the first pass §15. |

### Wider-width caveat (not at the reviewed widths)

The 1440 fix aligns tabs with the frame at 1160 content (both start at x280) by dropping the tab bar's side padding. At a wider viewport the frame maxes at 1180 and centres, while the tab bar stays at the content edge, so the two will diverge again (at 1728 the frame would start at x414, the tabs at x280). The review widths are 1440/390 and the board is a 1440 canvas, so this does not block; it is noted for the design-system follow-up.

### What is genuinely fixed

The four blockers are fixed with real measurements: the 390 frame is flat; the 390 shell is the board's 12/16, 28px, 2px-gap, 12px-padding, 44px-status-row composition with a 115px header; Overview's recents span the card and stack correctly; the Models hierarchy is the board's. The 1440 shell now aligns with the frame, uses 13/16 tabs, a plain Refresh and a 24px gear. The settings pages, Engine, Activity chips/header/record, Routing 1440, the Overview sentence/meter/chips and every minor except the two listed are at the board's values. This is not a small improvement; it is most of the surface.

### Cleanup and constraints

- The instance I booted (port 52292, CDP 9413) was killed after the measurements; no other instance was started. The P8 captures/composites were not modified. No code, Paper, run.json or committed evidence was edited. No commits.
- The P8 captures (13:12) predate the final 13:15 build; the live P8 DOM at 13:20+ matches them for every value cited, and all measurements are from that live page.
- The 1440 composites remain width-normalised (board 1440 vs live crop 1163), as in the first pass; the table is the measurement, the composite is the visual artefact.

### Review-register line (R6b, second pass)

    { "reviewer": "ui34", "pass": 2, "scope": "re-measure all 25 first-pass findings on commit 46b278d, 7 pages x 1440/390, fresh instance", "verdict": "revise", "buildId": "7b76274b", "clientSha256": "efe665db493e6e32749e31f389b3e79db77e8eebc2df6cdaa8807fd4ed8b5cc6", "blockersClosed": 4, "majorsClosed": 7, "majorsResidual": 5, "minorsResidual": 2, "residuals": ["Roles 390 model row select wraps (78 vs 54)", "Models 390 row 51 vs 61, provider/role lost", "Activity 390 time wraps (36x34 vs 36x16)", "Routing 390 gate rows 53/71 vs 69", "Models 1440 table grid 82/609/170/88/74 vs 200/flex/200/120/100"], "commit": "none (review only)" }

## Third pass - focused

Focused re-verification of seven fixes on commit 5d4e52f, live store (oMLX connected), fresh isolated instance (dsh 52700 / chrome 9522). Every number below is from my own getComputedStyle dump. Data-driven differences (row counts, tps, pool sizes, extra fallback) are context, not findings.

| # | Check | Measured | Expected | Verdict |
|---|---|---|---|---|
| 1 | Roles@390 L1 model row + select | 54px; select x=206 beside label x=33–194 (y overlap) | ~54px; select beside label | PASS |
| 2 | Models@390 catalogue row / 2nd line / state | 85px; 12/16; 13/18 | ~61px; 12/16; 13/18 | FAIL (row height) |
| 3 | Activity@390 time cell wrap | "05:48" one line, white-space nowrap, scrollH=clientH=18 | no wrap | PASS |
| 4 | Routing@390 gate rows / padding / name | 69px; 16px; 13/18 | ~69px; 16px; 13/18 | PASS |
| 5 | Models@1440 columns / gap | body 200/339/200/120/100 gap 16; header 200/403/200/120/100 gap 0 | 200/388/200/120/100; 16 | FAIL (model 339/403, header gap 0) |
| 6 | Models@1440 State header + note | State th Geist Mono uppercase; "NOTE" Geist Mono uppercase | mono caps; caps NOTE | PASS |
| 7 | Models@1440 facts grid / model cell | 2 cols (507.5px ea), 5 rows each; model sub display:none | 2-col (5 ea); single line | PASS |

Details:
- #2: catalogue row is 85px, not ~61px. The row is flex-wrap:wrap; .router-model-cell takes the full 287px, so .router-mobile-only ("pinned · 33.1 GB") wraps to a third line. The second line (.router-mobile-sub "engine · subagent · pinned") is 12/16 and the state value (.router-mobile-state "pinned") is 13/18 — both correct; only the row height is off.
- #5: Model column is 339px (body) / 403px (header), not 388px. Header .router-thead has no gap (0) while body .router-row has 16px, so header and body columns are misaligned (header Model x=546 w=403 vs body Model x=562 w=339).

Verdict: REVISE — failures #2 and #5.








