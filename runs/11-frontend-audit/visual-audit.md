# Run 11 — visual / design-system audit

Independent visual audit of the running Router plugin against the canonical Paper design
(p-2-0 D1–D8), the token page (p-4-0) and the accepted run 08 captures. No code was changed.

- **Live instance:** http://127.0.0.1:52220/ (separate dsh web profile, dark shell), captured through
  Chrome DevTools Protocol at 1440×900 and 390×844, deviceScaleFactor 1.
- **Canonical:** Paper p-2-0, boards D1 `2VD-0` (Overview), D5 `3OL-0` (Models), D6a `3U5-0` (Routing),
  D7 `451-0` (Activity), D8 `30C-0` (Settings). Values below are read from `get_jsx` (inline styles),
  not guessed from pixels.
- **Baseline:** `docs/assets/runs/08-spec-compliance/ui/*.png` (accepted).
- **Method:** 10 screen captures (5 tabs × 2 viewports), 4 settings captures (section + popover × 2),
  1 keyboard-focus capture, 8 × 2 zoom crops for measurement, plus 5 canonical screenshots.
  Every number in the tables is a computed style or a measured `getBoundingClientRect`.

**Coverage limit (read this before using the findings):** the live instance has zero routing
decisions and three models, so the *populated* Routing/Activity/Overview-list states that canonical
D1/D6a/D7 show were never exercised. Everything below about those screens concerns their empty
states and persistent chrome. Live data also differs from the mock (30 vs 50 tps floor, model
names); data differences are not findings.

---

## 1. Capture index

| Screen / surface | 1440×900 | 390×844 | Canonical reference |
|---|---|---|---|
| Overview | `overview-1440.png` | `overview-390.png` | `paper-D1-overview.png` |
| Models | `models-1440.png` | `models-390.png` | `paper-D5-models.png` |
| Routing | `routing-1440.png` | `routing-390.png` | `paper-D6a-routing.png` |
| Activity | `activity-1440.png` | `activity-390.png` | `paper-D7-activity.png` |
| Engine | `engine-1440.png` | `engine-390.png` | **none exists** (see V-24) |
| Router settings section | `settings-router-section-1440.png` | `settings-router-section-390.png` | `paper-D8-settings.png` |
| Router settings popover (⚙) | `settings-popover-1440.png` | `settings-popover-390.png` | none (popover not in p-2-0) |
| Keyboard focus | `focus-chip-1440.png` | — | — |

Zoom crops used as evidence: `zoom-overview-sentences.png`, `zoom-overview-slider.png`,
`zoom-models-tablehead.png`, `zoom-models-detail.png`, `zoom-engine-segments.png`,
`zoom-settings-rows.png`, `zoom-390-header.png`, `zoom-390-models-row.png`.

All paths relative to `docs/assets/runs/11-frontend-audit/`.

---

## 2. Findings

Severity: **P1** = visibly wrong or inaccessible on a shipped surface; **P2** = clear design-system
drift from p-2-0/p-4-0; **P3** = polish. 36 findings: **10 P1 / 22 P2 / 4 P3**.

### 2.1 Global chrome (every tab)

| ID | Screen | Issue | Sev | Evidence |
|---|---|---|---|---|
| V-01 | All | Header and content do not share a left edge at desktop. Tab bar `padding: 0 32px` → first tab x=312; Overview page `padding: 40px 44px 48px` → content x=324; Models `padding: 32px` → grid x=312 with rows inset another 10px → text x=324. Canonical puts tabs and content at the same x (311). At 390 both are 20, so the defect is desktop-only. | P2 | computed pads; tabs [312,15,58,29]; `router-overview` [280,44,1160,900] pad `40px 44px 48px`; `paper-D1-overview` tab x=311, sentence x=311 |
| V-02 | All | Header actions drifted from canonical: "Refresh" is a bordered 61×28 button at 12 px Inter (canonical: plain text, 11 px, no border); gear is 28×28 r6 #DFDFDD with a 14 px glyph (canonical 22×22 r5 #EAEAEA, 12 px); status dot 6 px (canonical 5 px); "healthy" #767676 4.54:1 (canonical #555 7.46:1). | P2 | computed: `router-shell-action` 61×28 border 1px rgb(223,223,221), `router-shell-gear` 28×28; canonical jsx `4LH-0` (no border), `4LI-0` 22×22 r5, `4LF-0` 5 px dot |
| V-03 | All | Two focus languages in one page. Shell tabs/actions get `outline: solid 2px #111; offset 2px`; every in-page control (sentence selects, `router-chip`, segments) falls back to the UA ring `outline: auto 2px rgb(122,170,255); offset 0`, drawn around the 18 px inner button inside the 26 px chip, so the ring ignores the chip's 5 px radius. | **P1** | 11-step Tab scan: 7 controls `solid 2px rgb(17,17,17) offset 2px`, 4 controls `auto 2px rgb(122,170,255) offset 0px`; `focus-chip-1440.png`; only one focus rule exists in the plugin CSS (`.router-shell-action,.router-shell-tab:focus-visible`) |
| V-04 | All | Interactive targets below the 24×24 WCAG 2.2 (SC 2.5.8) floor: sentence select triggers 190×**18**, 151×**18**, 128×**18**; `router-chip` 72×26; tabs 26 tall; gear 28×28; Engine segments 26 tall (99×26 at 390); Settings "Advisory" checkbox **13×13**; inputs 30 tall. | **P1** | measured rects at 390; the 18 px element is the focusable button, the 26 px box is a non-interactive wrapper |
| V-05 | All | No text-colour token: 8 greys for body/meta (#333 #444 #555 #5F5F5F #666 #767676 #777 #888). #888 = **3.54:1** and #777 = **4.48:1** on white, used for 9–12 px text ("LIVE", "above 30 tps…", "30 TPS FLOOR", "at 30 tps…", "No calls yet", empty hints, table headers) → AA 4.5:1 failure. #767676 4.54:1 passes by 0.04. | P2 | computed colours + contrast math; canonical uses #666/#888 for the same micro-copy but at 8–9 px mono only |
| V-06 | All | No border/radius tokens. Seven 1 px greys (#D6D6D3 #DFDFDD #E3E3E1 #E6E6E6 #EAEAEA #F0F0EE #F0F0F0) plus a 1 px #111 rule and the 2 px #111 tab underline; radii 1 / 5 / 6 / 8 / 10 px + 50 %. Canonical uses #EAEAEA for section rules, #F3F3F3 for table rows, radii 5/6/7. Mixed `box-sizing` (shell border-box, `.router-scope-chip`/`.router-kpis`/`.router-thead`/`.router-row` content-box) makes the 300 px popover render 334 px. | P2 | computed border table (appendix); `router-settings-popover` `width:300px` → rect 334 |

### 2.2 Overview — the Story UX sentence

| ID | Screen | Issue | Sev | Evidence |
|---|---|---|---|---|
| V-07 | Overview | The sentence — the page's headline — is **16 px / 32 px** (2.0 leading, no letter-spacing). Canonical is **Geist 19 px / 24 px, letter-spacing −0.012em** with 34 px rows. The plugin's own paragraph is 13 px, so the sentence is only 23 % larger than body text; in canonical it is 65 % larger. | **P1** | computed `16px/32px`, `letterSpacing: normal`; canonical `2Y0-0`: `fontSize 19px, lineHeight 24px, letterSpacing -0.012em`, row height 34; `zoom-overview-sentences.png` |
| V-08 | Overview | No content max-width: inner column **1072 px** vs canonical **752 px**. Three measures coexist: sentence + hr + pip row 1072, paragraph/slider block capped at 840, empty-list rule 1072. Canonical caps everything at 752 (840 column incl. 44 px padding). Long sentences now run ~150 characters. | **P1** | `router-overview` content 324→1396; hr [324,265,1072,1]; paragraph width 840; canonical `2XU-0` `width:840px` with 44 px padding |
| V-09 | Overview | Floor slider block is mis-wired: track spans 347→1102 (755 px) but the scale "0" sits at 324 and "100 tps" ends at 1164 (30 px / 62 px outside the track); labels share the track's line instead of sitting below it; "30 TPS FLOOR" is right-aligned on the caption row instead of centred above the track (canonical 8 px mono, `alignSelf:center`); no floor tick on the track. | P2 | [347,335,755,1] track, thumb 9×9 at 573; labels [324,330] and [1118,330,46,13]; canonical `2Z6-0..2ZE-0` |
| V-10 | Overview | Caption order inverted: "at 30 tps · a longer context lowers the ceiling" renders **above** the slot pips (y=367) while the pip row is at y=407; canonical renders it **below** the pips (`2ZP-0`). Result: two stacked 10 px caption lines, then a gap, then the pips. | P2 | rects y=353 / 367 / 407 / 402; `zoom-overview-slider.png` |
| V-11 | Overview | Slot pips contradict their own caption: 4 pips (18×5, r1) all #111 while the label reads "0 of 8 local slots used". Canonical fills only used slots (filled #111 / empty #DDDDDD, e.g. 2 filled + 1 empty for "3 of 8"); the run-08 baseline showed unfilled pips at 0 used. The pip count (4) also does not match the slot count (8). | P2 | pips [324,407,18,5], [350,407]… bg rgb(17,17,17); canonical `2ZL-0..2ZN-0`; 08 `overview-1440.png` |
| V-12 | Overview | The calls list has no designed empty state: "No calls yet" is a single 12 px Geist #888 string flush at the left of a 31 px block whose top rule is 1072 px wide. Canonical defines populated rows only (30 px rows, 1 px #F0F0F0, 34 px mono time column, 330 px title, right-aligned mono meta), and the other tabs use a different empty pattern (V-22). | P2 | [324,437,840,31], 12 px rgb(136,136,136); canonical `2ZV-0…30A-0` |
| V-13 | Overview | Chip affordances are text glyphs, not the designed icon: caret is a "▾" character at 9 px #777 (5×10) instead of an 8×8 SVG chevron with `stroke #B0B0B0`; and `ui-select-value` carries `text-transform: lowercase`, which will render proper-noun model names lowercased ("DeepSeek 4.1 Flash" → "deepseek 4.1 flash"), diverging from canonical which preserves case. | P2 | computed `tt: lowercase` on `ui-select-value`; caret spans 5×10 at 9 px; canonical `2Y3-0` svg 8×8 path stroke #B0B0B0 |

### 2.3 Models

| ID | Screen | Issue | Sev | Evidence |
|---|---|---|---|---|
| V-14 | Models | The two-column body overflows the page padding box: table 760 + 24 gap + detail 328 = **1112 > 1096** content width, so the detail card renders at x=1096→**1424**, 16 px from the viewport edge while the left padding is 32 px. The right column sits outside the layout grid and the page reads asymmetric at 1440. | **P1** | `router-page` [280,44,1160,856] pad 32 → content 312..1408; `router-detail` [1096,279,328,496]; `zoom-models-detail.png` |
| V-15 | Models | Table header mixes two type systems in one row: "State" is 13 px Inter/18 while every other header is 12 px Geist Mono/16 #777 (1 px baseline shift, different family and leading). Labels are sentence case with "Kv" / "Ttft"; canonical headers are uppercase mono 10.5 px, 0.08em, #5F5F5F. The header rule is 1 px solid **#111** — the heaviest rule on the page — while rows use #F0F0F0. | **P1** | header rects y=289 (12 px) vs y=288 (13 px); `router-thead` border-bottom 1px rgb(17,17,17); `paper-D5`; `zoom-models-tablehead.png` |
| V-16 | Models | The name column is far too narrow for real model ids: 218 px of 760 forces a 2-line 14/20 name plus a 2-line sub, so row 1 is **73 px** tall against 45 px for the others (canonical: fixed 54 px rows, 180 px name column, 12.5 px name, single-line 9.5 px sub). At 390 the metadata line wraps and "1M" drops alone onto its own line while the state label right-aligns into the same band. | **P1** | `router-row` h=73 / 45 / 45; `router-model-name` [324,316,218,40]; `zoom-390-models-row.png` |
| V-17 | Models | Detail-card header collides: "Selected model" 13 px, title 17/22 constrained to 205 px (wraps to 2 lines), and the 9 px mono sub "selected · resident" squeezed at x=1332–1405 also wraps to 2 lines beside the name. Canonical stacks the name then a single-line 9.5 px sub beneath it. | P2 | [1115,326,205,44] title; [1332,334,73,24] sub; canonical D5 header; `zoom-models-detail.png` |
| V-18 | Models | KPI strip is the wrong type/size system: labels Inter 13 px sentence case #666 (canonical Geist Mono 10.5 px, 0.08em, uppercase, #5F5F5F), 256 px columns (canonical 220 px), and the pressure readout that canonical renders as a bottom pressure bar is instead a mid-page 10 px mono strip ("PRESSURE OK  HEADROOM 92%  ACTIVE 0 · WAITING 0  ENGINE MAX 8"). | P2 | KPI label/value rects; canonical `3QR-0` (10.5/0.08em/uppercase/#5F5F5F, gap 5); pressure row y=226 |
| V-19 | Models | Numeric cells lost their visual encoding: values are 12 px Geist Mono left-aligned in 66 px columns with "—" placeholders; canonical right-aligns numeric cells in 10.5 px mono and renders TPS as number + 28×2 sparkline (track #DADADA, fill #111). No sparkline appears anywhere in the live table. | P2 | cell rects x=800/866/932; canonical `3RK-0`..`3RN-0` sparkline; `models-1440.png` |

### 2.4 Routing and Activity

| ID | Screen | Issue | Sev | Evidence |
|---|---|---|---|---|
| V-20 | Routing | The empty state replaces the **entire evidence structure**. Canonical D6a renders the 5 gate rows (Scope/Residency/Headroom/Floor/Fallback, with owners and the selected gate), the escapes bars and the right rail (ceiling, context bands, contract limits) regardless of decisions. Live renders only title + copy + hint. The run-08 build also had "Current decision", "Decision order", "Escapes" and the right rail, so this is a regression against both canonical and the accepted baseline. | **P1** | `routing-1440.png` vs `paper-D6a-routing.png` vs `08-spec-compliance/ui/routing-1440.png`; live content area has 4 text nodes |
| V-21 | Routing | The empty state is a dead end: the copy says "Enable Auto routing for this session, then send a message" but the screen exposes no control (and no link/button to Overview where the toggle lives). | P2 | `routing-1440.png`; interactive elements in the page: tabs + Refresh/gear only |
| V-22 | Routing / Activity / Overview | Three empty-state patterns for one product: Routing and Activity = 15/22 Geist 600 title + 12.5/19 Geist #555 copy (560 wide) + 10 px mono #888 hint (3.54:1) with a 28 px top offset; Overview = one 12 px #888 line; Engine = none. None uses a container, icon or CTA. | P2 | computed `router-empty-title/copy/hint` vs "No calls yet"; `routing-1440.png`, `activity-1440.png` |
| V-23 | Activity | No ledger view exists: the only content is the empty state plus the 10 px footer ("snapshot 07:35 · policy r1" / "read-only · five tabs"). Canonical D7 is a blank board and run 08 had no table either, so the persisted-history surface the copy promises ("History is persisted in the ledger file and survives restarts") has no designed or implemented representation. | P3 | `activity-1440.png`; content area has 5 text nodes |

### 2.5 Engine (fifth tab)

| ID | Screen | Issue | Sev | Evidence |
|---|---|---|---|---|
| V-24 | Engine | **No canonical design exists.** p-2-0 has D1–D8 plus S1–S5; there is no Engine board (the tab is mandated by AGENTS as the fifth tab). p-2-0 also has no 390 px artboards at all. The two most complex surfaces — Engine (adapter/connection/models) and the entire mobile layout — are implemented without a visual reference and cannot be conformance-verified. | **P1** | `get_basic_info` on p-2-0: 15 artboards, all 1440 wide (D5 940 tall), none named Engine |
| V-25 | Engine | The adapter segmented control is a one-off pattern: 26 px tall, 10 px mono labels (9 px at 390), selected = black pill r6, unselected = **1 px dashed** #D6D6D3 on #FAFAF9 with #767676 text. It is the only dashed affordance and the only black-filled control besides Save; nothing marks it as a select (no caret). | P2 | [331,131,347,26] each; computed border-style dashed; `zoom-engine-segments.png` |
| V-26 | Engine | Heading scale is a one-off: card titles "Adapter"/"Connection"/"Models" are **20 px Geist 500**, while the plugin's settings section title is 15 px/600 and Overview has no title. Three heading levels for the same hierarchy depth. | P2 | computed 20px/24 fw500 for `router-card-label`; settings 15px/22 fw600 |
| V-27 | Engine | Same action, two treatments: Engine "Save" is a 51×30 black-filled button at **11 px**; the settings section "Save" is a 59×30 ghost button at 13 px. Engine's model row is the smallest data row in the product (11 px name, 9.5 px state). | P3 | rects and computed sizes captured on both surfaces |

### 2.6 Router settings section and popover

| ID | Screen | Issue | Sev | Evidence |
|---|---|---|---|---|
| V-28 | Settings | The plugin's own settings section ignores the plugin's type system: every node computes to `-apple-system` (host stack) at 13/12 px with a 15/22 600 heading, while the Router page is Inter/Geist/Geist Mono. One plugin, two typographic systems. | **P1** | font-family set for the whole dialog = ["-apple-system"]; page families = ["Inter","Geist","Geist Mono"] |
| V-29 | Settings | Form grid staggers: the label column is auto-width, so input left edges are 684 / 725 / 684 while right edges align at 1096 (41 px stagger on the "Ledger directory" row). Canonical D8 stacks label above a full-width field. No dividers between rows (one divider only above the Policy block). | P2 | input widths 412 / 371 / 412; `zoom-settings-rows.png`; canonical D8 |
| V-30 | Settings | Action hierarchy is flat: "Save" and "Reset" are identical ghost buttons (59×30 / 64×30) left-aligned under the fields. Canonical has Reset as a text action and "Save changes" as a filled primary at the right, plus the line "Changes apply to new requests after Save." (missing). | P2 | [532,314,59,30], [603,314,64,30], both 1 px rgba(127,127,127,0.35); `paper-D8-settings.png` |
| V-31 | Settings | Control parity: "Advisory (stored only)" is a bare **13×13 native checkbox** with no visible label binding (canonical: "Advisory agent" toggle switch); "Poll interval (s)" is a 30 px number input (canonical: select showing "30s"); rows carry no description text. | P2 | input[type=checkbox] 13×13, radius 0; `paper-D8-settings.png` |
| V-32 | Settings popover | The ⚙ popover is another one-off: 300 px declared width renders **334 px** (content-box), radius 10 (no other surface uses 10), 13 px copy over 3 lines, "Open Engine" 97×28 r6 ghost, no anchor/arrow. | P3 | `settings-popover-1440.png`, `settings-popover-390.png`; rect [1074,52,334,146], button [1091,155,97,28] |

### 2.7 Responsive and theme

| ID | Screen | Issue | Sev | Evidence |
|---|---|---|---|---|
| V-33 | 390 | The plugin header consumes **120 px** before content (shell bar 44 + tab bar 72): tabs and the status/Refresh/gear cluster wrap onto two rows, the second right-aligned with an empty left half; no mobile design exists to judge it against (V-24). | P2 | `router-shell-tabbar` h=72 at 390 vs 44 at 1440; `zoom-390-header.png` |
| V-34 | 390 | Clipped text: Engine's footer "read-only · five tabs" ends at x=**409** in a 390 viewport (19 px outside) and no scrollbar appears, so it is silently cut. | P3 | overflow scan at 390; `engine-390.png` |
| V-35 | All | Theme gap: the shell is dark (black sidebar, Settings/General → Appearance = "System") while the plugin page hardcodes #FFFFFF surfaces, #111 text and #FAFAF9 panels with no dark variant. Only the settings section adopts host colours (rgba(127,127,127,0.35) borders), so the same plugin renders in two themes at once. p-2-0 is light-only, so there are no dark tokens to implement against. | P2 | computed colours on page vs settings dialog; sidebar/settings dark; canonical light |
| V-36 | All | Breakpoint behaviour is implicit: paddings snap 44→20 and 40→18, Engine segment labels 10→9 px, with no other adaptation; Models KPI 4×256 → 2×2 and the table → stacked rows work, but the metadata wrapping (V-16) and the 2-line detail title (V-17) persist. No 390 canonical exists to verify against. | P2 | 1440 vs 390 computed pads/font sizes; `models-390.png` |

---

## 3. Top 10 (ranked by impact on the Story UX and design-system integrity)

1. **V-07 — the sentence is set at 16/32 instead of 19/24.** The one element the product is built
   around reads as body copy with double leading.
2. **V-08 — no content max-width (1072 px vs canonical 752).** Three competing measures on one page
   make the sentence, the paragraph and the evidence block read as three unrelated layouts.
3. **V-20 — Routing's empty state deletes the evidence structure.** The gate list, escapes and right
   rail are the screen's reason to exist; canonical and run 08 both render them with zero decisions.
4. **V-14 — Models grid overflows the padding box by 16 px.** The detail card sits outside the grid,
   16 px from the window edge against a 32 px left padding.
5. **V-16 — the model column wraps real ids and breaks row rhythm** (73 px vs 45 px rows; "1M" alone
   on a line at 390; state label right-aligned into the metadata band).
6. **V-03 — two focus languages.** Shell controls get the black 2 px ring; every in-page control gets
   the browser's blue ring drawn around an 18 px inner button inside a 26 px chip.
7. **V-04 — sub-24 px targets** (18 px select triggers, 13 px checkbox, 26 px tabs/segments) fail
   WCAG 2.2 SC 2.5.8 and are the main touch-accuracy risk at 390.
8. **V-24 — Engine and 390 have no canonical design.** The two surfaces with the most implementation
   risk are the two that cannot be visually verified; p-2-0 needs a D9 (Engine) and mobile boards.
9. **V-15 — the table header mixes Inter 13 with Geist Mono 12**, sentence-case "Kv"/"Ttft", and a
   #111 rule heavier than every other line on the page.
10. **V-28 + V-35 — the plugin's two surfaces use different type systems and different themes**
    (host -apple-system + dark in settings; Inter/Geist + hardcoded white on the page).

---

## 4. Delta against the run-08 baseline (what changed since the accepted captures)

| Area | Run 08 (accepted) | Now | Verdict |
|---|---|---|---|
| Page header | "DSH / Router" eyebrow + "Router" h1 + subtitle, tabs at y≈90 | No page header; tab bar at the top (y=15) | **Converges** with canonical D1 (no page header) |
| Overview pips | 3 grey (unfilled) bars, "0 of 3 slots used · engine max 8" | 4 black bars, "0 of 8 local slots used · 3 open at this context" | **Regressed**: filled pips at 0 used (V-11) |
| Routing structure | "Current decision" card + "Decision order" gates + "Escapes" + right rail | Empty state only | **Regressed vs canonical + baseline** (V-20) |
| Models table issues | Name wrapping, 2-line "selected · resident", narrow name column | Unchanged | Pre-existing; accepted at 08 but still short of canonical D5 (V-16, V-17) |
| Settings section | Policy block, Save/Reset ghosts, disabled ledger placeholder | Same layout, ledger field now populated | Unchanged (V-29..V-31) |

---

## 5. Evidence appendix — styles actually in use (measured)

**Fonts per screen:** Overview Inter + Geist + Geist Mono; Models Inter + Geist + Geist Mono;
Routing Inter + Geist + Geist Mono; Engine Inter + Geist + Geist Mono; Settings `-apple-system` only.

**Type sizes in use (unique computed values):**

| Screen | Sizes |
|---|---|
| Overview | 9, 10, 10.5, 11, 12, 13, 14, 16 |
| Models | 9, 10, 12, 13, 14, 17, 20 |
| Routing | 10, 12, 12.5, 13, 14, 15 |
| Engine | 9, 9.5, 10, 11, 12, 13, 14, 20 |
| 390 (Overview) | 9, 10, 10.5, 11, 12, 13, 15, 16 |

**Text colours:** #111111 #222222 #333333 #444444 #555555 #5F5F5F #666666 #767676 #777777 #888888
(sentence/list text #111, table cells #333, secondary #666, micro #888).

**Rules and borders:** 1px #111 (table header), 2px #111 (active tab), 1px #DFDFDD (buttons, detail
card, engine cards), 1px #E3E3E1 (overview hr), 1px #E6E6E6 (chips), 1px #EAEAEA (tab bar, KPI strip,
footer), 1px #F0F0F0 / #F0F0EE (rows), 1px dashed #D6D6D3 (disabled segments).

**Radii:** 1 px (pips), 5 px (chips), 6 px (buttons, popover action), 8 px (Engine cards), 10 px
(settings popover), 50 % (status dot).

**Target sizes (measured):** sentence triggers 190×18 / 151×18 / 128×18; chip 72×26; tabs 41–58×26;
Refresh 61×28; gear 28×28; segments 347×26 (99×26 at 390); Save 51×30; Test connection 110×30;
settings Save 59×30 / Reset 64×30; Advisory checkbox 13×13; text inputs 412/371×30.

**Contrast on white (computed, sRGB):** #111 18.88, #333 12.63, #555 7.46, #5F5F5F 6.39, #666 5.74,
#767676 4.54, #777 4.48, #888 3.54, #999 2.85, #E6E6E6 1.25 (chip boundary), #DFDFDD 1.33,
#EAEAEA 1.20. AA normal-text failures: #888 (used at 9–12 px) and #777 (table headers); AA non-text
(3:1) failures for chip/control boundaries (#E6E6E6/#DFDFDD) — inherited from canonical, so fixing
them is a p-4-0 token change, not an implementation bug.

---

## 6. Method caveats

- One live profile, data-dependent: 0 routing decisions, 3 models, 8 local slots. Populated Routing /
  Activity / Overview-call-list layouts were not exercised, so their conformance is **unverified**.
- Focus was driven with real CDP Tab key events (keyboard modality), not `element.focus()`, so the
  `:focus-visible` results are trustworthy.
- Contrast is computed from computed colour/background, not sampled from pixels; all measured
  surfaces are opaque #FFFFFF or #FAFAF9.
- Canonical values are read from `get_jsx` inline styles on p-2-0 (read-only; no canonical edits were
  made in this run).
