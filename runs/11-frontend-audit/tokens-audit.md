# Run 11 · R-11-03 — design tokens and theme audit

Auditor: audit-ui-sdk (independent subagent, read-only). Run: 11-frontend-audit. No feature code changed.
Sources of truth: Paper p-4-0 "Design system — DSH router", read through the Paper MCP in read-only mode this run. Token rows come from artboard D2 "Foundations and theme" (node 63O-0), verified node by node: colour tokens --bg #FFFFFF (6AE-0/6AF-0), --surface #FAFAF9 (6AI-0/6AJ-0), --line #EAEAEA (6AM-0/6AN-0), --ink #111111 (6AQ-0/6AR-0), --muted #777777 (6AU-0/6AV-0), --danger #B42318 (6AY-0/6AZ-0); type scale display 30/34 -0.025em, title 20/24 500, body 14/20 400, small 13/18 400, meta 12/16 mono (rows 69G-0..6A3-0); spacing 4·8·12·16·20·24 with page padding 32, content 1180, section gap 28, rows 36/44, tab row 44 (6B3-0..6BJ-0); radii 4/6/8/10/12 (6BM-0..6BX-0); elevation only 0 18px 44px rgba(0,0,0,.12) + 0 2px 8px rgba(0,0,0,.06) (6C1-0/6C2-0); motion 120ms chips/buttons (6CL-0); one theme "router-light", dark not shipped (68K-0..68T-0). Cross-checked against docs/DSH-UI-CANONICAL.md §1-§9, which is the extracted text of the same boards.

Files scanned (all of packages/ui/src and packages/plugin/client, production files only): Overview.ts (574 lines), EvidencePages.ts (1418), RouterPage.ts (465), index.ts (454); RouterIcon.ts, evidence-client.ts, mount.ts, keys.ts, preview.ts contain no style values.

## Counts

| Measure | Value |
|---|---|
| Files with style values | 4 of 9 |
| Hex literals | 170 occurrences, 28 unique (Overview 64, EvidencePages 80, RouterPage 23, client/index.ts 3) |
| Hex literals equal to a p-4-0 token | 83 (49%) |
| Hex literals equal to a documented supporting gray (canon §1) | 43 (25%) |
| Hex literals with no token in p-4-0 | 44 (26%) |
| CSS custom properties declared by the app | 0 |
| p-4-0 token variables used in code | 0 (--bg/--surface/--line/--ink/--muted/--danger) |
| Host --dsw-* variables used | 3 (all in the model-menu row) |
| rgba/rgb literals | 11 occurrences, 8 unique |
| font-size declarations | 124 occurrences, 18 values; 4 values on the p-4-0 scale (36 declarations, 29%); 75 declarations (60%) below the 12px floor |
| font-family stacks | 6 (3 sans, 3 mono incl. quoted variants; plus "inherit") |
| border-radius declarations | 20 occurrences, 8 CSS + 1 JS value; 4 values off the 4/6/8/10/12 scale (1, 2, 3, 5px; 50%/999px are pills and fine) |
| box-shadow declarations | 4 (1 matches canonical elevation, 3 do not) |
| spacing values in padding/gap/margin | 153; 31 off the 4px scale (20%), in 29 declarations |
| Findings | 11 (4 high, 4 medium, 3 low) — §6 |

## 1. Colour inventory — every literal, mapped

Class column: TOKEN = exact p-4-0 token duplicated as a literal; SUP = documented supporting gray (canon §1); NONE = no token in p-4-0.

| Value | n | Where (file:line) | Class | Nearest p-4-0 token / expected | Sev |
|---|---|---|---|---|---|
| #FFFFFF | 28 | Overview:12,25,55,272,344; EvidencePages:47,124; RouterPage:113,124,127; … | TOKEN | --bg #FFFFFF | High (should be var) |
| #111111 | 27 | Overview:13,29,56,279,327; EvidencePages:31; RouterPage:116,118; … | TOKEN | --ink #111111 | High |
| #777777 | 20 | Overview:66,408,435,455,471; EvidencePages:306; … | TOKEN | --muted #777777 | High |
| #666666 | 14 | Overview:46,520; EvidencePages:53,105,112,263; … | SUP | canon supporting gray (muted label) | Med |
| #888888 | 12 | Overview:295,307,379,491,496,498,502,544,561,565; EvidencePages:46; RouterPage:253; … | NONE | --muted #777777 (contrast) or #999999 is metadata-only | High |
| #E3E3E1 | 11 | Overview:273,488,536; EvidencePages:124,128,160,165,169,171,194; RouterPage:253 | NONE | --line #EAEAEA or card stroke #DFDFDD | High |
| #555555 | 8 | Overview:489; EvidencePages:32,45,175,245; RouterPage:115,120; … | SUP | canon supporting gray (muted label) | Med |
| #E6E6E6 | 7 | Overview:26,57,387,419,442,467,478 | NONE | card stroke #DFDFDD | High |
| #DFDFDD | 6 | Overview:10,355; EvidencePages:38; RouterPage:120,124,127 | SUP | card stroke (canon §4) | Med |
| #333333 | 5 | EvidencePages:68,69,124,144,150 | SUP | canon supporting gray | Low |
| #AAAAAA | 4 | EvidencePages:151,162,171,189 | SUP | disabled / placeholder (contrast-exempt) | Low |
| #B42318 | 3 | Overview:367; EvidencePages:40; RouterPage:118 | TOKEN | --danger #B42318 | Med |
| #767676 | 3 | EvidencePages:34,271; RouterPage:117 | SUP | disabled chip text / footer | Low |
| #A1281C | 3 | EvidencePages:92,140,188 | NONE | --danger #B42318 (second red) | High |
| #F2F2F0 | 2 | Overview:35; EvidencePages:171 | NONE | --surface #FAFAF9 | Med |
| #F0F0EE | 2 | Overview:541,555 | NONE | row separator #F0F0F0 (near-duplicate) | Med |
| #EAEAEA | 2 | EvidencePages:35; RouterPage:114 | TOKEN | --line #EAEAEA | Med |
| #444444 | 2 | EvidencePages:66,209 | NONE | #333333 supporting gray | Low |
| #ffffff | 2 | client/index:370,385 | TOKEN (case variant) | --bg #FFFFFF | Low |
| #DDDDDD | 1 | Overview:511 | NONE | --line #EAEAEA / #F0F0F0 | Med |
| #5F5F5F | 1 | EvidencePages:33 | SUP | canon mono label gray | Low |
| #F0F0F0 | 1 | EvidencePages:36 | SUP | light row border | Low |
| #FAFAF9 | 1 | EvidencePages:37 | TOKEN | --surface #FAFAF9 | Low |
| #D6D6D3 | 1 | EvidencePages:39 | SUP | disabled dashed border | Low |
| #EDEDEA | 1 | EvidencePages:186 | NONE | --line #EAEAEA | Low |
| #D9D9D5 | 1 | EvidencePages:189 | NONE | #D6D6D3 disabled dashed | Low |
| #FCFCFB | 1 | EvidencePages:193 | NONE | --surface #FAFAF9 | Low |
| #CFCFCF | 1 | RouterPage:121 | NONE | card stroke #DFDFDD (hover) | Low |

rgba literals: rgba(127,127,127,0.35) 3 (client/index:124,133,239) plus the spaced spelling rgba(127, 127, 127, 0.35) 1 (:370) — host-adaptive border, rgba(0,0,0,.12) 2, rgba(0,0,0,.06) 1, rgba(0,0,0,.05) 1, rgba(0,0,0,0.25) 1, rgba(17,17,17,0.08) 1, rgba(127,127,127,0.25) 1. Only the two host-adaptive ones in the settings section are defensible (that row is meant to inherit the host theme); the rest are palette values expressed twice.

## 2. Typography

p-4-0 type scale: display 30/34 400 -0.025em, title 20/24 500, body 14/20 400, small 13/18 400, meta 12/16 mono 400. Canon also states numbers use Geist with tabular figures and raw data uses Geist Mono.

| Size declared | n | Nearest token | Where (first) | Sev |
|---|---|---|---|---|
| 22px | 2 | none (later overridden to 18 then 20) | EvidencePages:52,111 | Med (dead) |
| 20px | 5 | title 20/24 | EvidencePages:88,157,260,264,302 | OK |
| 18px | 2 | none | EvidencePages:216,246 | Med |
| 17px | 2 | none (documented detail title 17/22 in canon §6) | EvidencePages:74,255 | Low |
| 15px | 2 | none (statement, mobile !important) | Overview:73; EvidencePages:44 | Med |
| 14px | 3 | body 14/20 | EvidencePages:190,308; RouterPage:123 | OK |
| 13px | 14 | small 13/18 | EvidencePages:63,245,254,258,265,267,303 | OK |
| 12.5px | 5 | between meta 12 and small 13 | EvidencePages:45,103,134,251,261 | Med |
| 12px | 14 | meta 12/16 | EvidencePages:89,158,248,256,257,263,280 | OK |
| 11.5px | 2 | below floor | EvidencePages:191,219 | Med |
| 11px | 11 | below floor | Overview:44; EvidencePages:66,78,108,117,152,164 | Med |
| 10.5px | 5 | below floor | EvidencePages:104,196,247,252,262 | Med |
| 10px | 16 | below floor | Overview:64; EvidencePages:46,53,68,69,95,109 | High (canon §9.2 drift) |
| 9.5px | 22 | below floor | EvidencePages:65,82,91,92,93,124,127 | High |
| 9px | 15 | below floor | EvidencePages:51,57,64,67,72,75,79 | High |
| 8.5px | 3 | below floor | EvidencePages:77,105,194 | High |
| 8px | 1 | below floor | EvidencePages:221 | High |

Important caveat: EvidencePages.ts contains three stacked CSS layers in one string — base styles (lines 42-238), "Canonical design system overrides" (240-293) and "R7f two-pane split" (295-323). Later layers re-declare the same selectors, so a share of the sub-12px declarations above is dead at runtime (e.g. .router-kpi-label 9px is re-declared 13px, .router-th 9px is re-declared 12px, .router-kpi-value 22px becomes 18px then 20px). Two consequences: the declared inventory overstates effective violations, and the file has no single source of truth for type — the same value is expressed up to three times.

Font families (6 distinct stack spellings, all relying on host-installed fonts):

| Stack | Used by | Where |
|---|---|---|
| Geist, Inter, system-ui, sans-serif | page/shell base | EvidencePages:29 (SANS), RouterPage:113 |
| Inter, system-ui, sans-serif | tab labels, actions, small text | EvidencePages:30 (INTER), RouterPage:115,120,125-127 |
| Geist, Inter, sans-serif | editor popover | Overview:276 |
| 'Geist Mono', ui-monospace, monospace | data/meta | EvidencePages:28 (MONO), RouterPage:117 |
| Geist Mono, monospace (unquoted, no generic-precedence fallback) | chips, scale labels, meta | Overview:291,330,377,387,403,419,432,442,452,467,478,491,496,500,502,561,565 |
| 'Geist Mono', monospace | loading row | RouterPage:253 |

There is no @font-face, no stylesheet import and no documented dependency on DSH-provided Geist/Inter: if the host does not ship them the page silently falls back to system-ui and a generic monospace, which changes every metric (the shell and the pages also disagree on the mono fallback chain).

## 3. Radius and elevation

| Element | Declared | Canonical | Where | Sev |
|---|---|---|---|---|
| chip | 5px | 4 | Overview:36,387,419,442,467,478 | Med |
| chip/filter | 4px | 4 | EvidencePages:272 | OK |
| button/input/segment | 6px | 6 | Overview:11,342,355; EvidencePages:160,165,169,170,270; RouterPage:120,127 | OK |
| card/popover (editor) | 8px / 10px | 8 / 10 | Overview:27,274; EvidencePages:155 | OK |
| settings popover | 10px | 10 | RouterPage:124 | OK |
| notice tag | 3px | 4 (chip) | EvidencePages:194 | Low |
| bars / pips | 1px, 2px | none (decorative) | Overview:512,538; EvidencePages:113,186 | Low |
| switch track / dot | 999px, 50% | pill / circle | client/index:368,384; RouterPage:128 | OK |
| host row radius | var(--dsw-radius-md, 8px) | host token | client/index:404 | OK (host) |

Elevation — canonical is exactly two layers, 0 18px 44px rgba(0,0,0,.12) and 0 2px 8px rgba(0,0,0,.06), floating editors only:

| Declaration | Where | Canonical? |
|---|---|---|
| 0 18px 44px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06) | RouterPage:124 | exact match |
| 0 6px 20px rgba(17,17,17,0.08) | Overview:275 | no — different spread, colour and single layer |
| 0 16px 40px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.05) | Overview:28 | near-miss (40 vs 44, .05 vs .06) |
| 0 1px 2px rgba(0,0,0,0.25) | client/index:386 | control affordance, outside the elevation set |

## 4. Spacing

The 4px scale in p-4-0 is 4·8·12·16·20·24 (plus documented 28 section gap, 36/44 row heights, 44 tab row, 64 form row, page padding 32).

| Off-scale value | n | Where (first) | Nearest scale step |
|---|---|---|---|
| 18px | 8 | Overview:72; EvidencePages:47,71,106,152,155,200,253 | 16 or 20 |
| 3px | 5 | Overview:41; EvidencePages:108,145,214; RouterPage:135 | 4 |
| 9px | 4 | EvidencePages:176,207,225; RouterPage:127 | 8 |
| 14px | 5 | Overview:24; EvidencePages:200,232; RouterPage:124,131 | 12 or 16 |
| 5px | 3 | EvidencePages:124,128,194 | 4 |
| 22px | 1 | EvidencePages:94 | 24 |
| 11px | 1 | RouterPage:115 | 12 |
| 7px | 1 | EvidencePages:169 | 8 |
| 1px | 1 | EvidencePages:194 | 0 or 2 |

31 of the 153 values fall off the scale (20%), across 29 declarations (two declarations carry two off-scale values). The recurring ones are 18px (8) and 14px (5), both one step away from 16 and 12/16.

Page frame: EvidencePages .router-page is 32px padding, max-width 1180 (canon-correct, line 241; the <=760px override is 20px, line 287). Overview .router-overview is 40px 44px 48px and content max-width 840 (Overview:369,383) — still the p-2-0 value that canon §3 and drift item 3 ask to rebuild to 32 / 1180. RouterPage shell tab bar is 0 32px, height 44 (RouterPage:114) — correct.

## 5. Theme consistency

* One theme is canonical: p-4-0 D2 says "router-light" is the only shipped theme, dark not shipped but addable without changing components (nodes 68K-0..68T-0). The code is consistent with light-only in the sense that it hardcodes light values, but it also hardcodes them in a way that makes the "add dark without changing components" promise impossible: 0 token declarations, 170 literals.
* Only 3 host variables are used, all in the model-menu row: var(--dsw-alias-bg-elevated, #ffffff) (client/index:370), var(--dsw-radius-md, 8px) (:404), var(--dsw-alias-label-primary, inherit) (:405). The settings section otherwise paints with translucent gray borders (rgba(127,127,127,0.35) at :124,133,239; 0.25 at :212) and color: inherit (:127,136,242,338) — that panel is host-adaptive, while the shell and all Effect UI pages are fixed light. Two theming strategies meet inside one dialog.
* No :root block, no color-scheme declaration, no prefers-color-scheme query anywhere in packages/. prefers-reduced-motion is honoured (RouterPage:138, EvidencePages:291; canon §8) — motion accessibility is fine.
* Visual consequence, visible in the frozen Run 10 capture docs/assets/runs/10-ui-sdk-parity/ui-sdk-select-open-1440.png: a permanently white page (Overview content max 840 of an 1180 design width) sits inside the dark DSH shell. That is a design decision, but it is not tokenised, so it cannot be inverted later.

Contrast (WCAG AA 4.5:1 for normal text, 3:1 for large), computed against #FFFFFF:

| Colour | Ratio | Verdict | Used as text at |
|---|---|---|---|
| #111111 (--ink) | 18.88:1 | pass | body/labels |
| #333333 | 12.63:1 | pass | cells |
| #444444 | 9.74:1 | pass | state cells |
| #555555 | 7.46:1 | pass | muted |
| #5F5F5F | 6.39:1 | pass | mono labels |
| #666666 | 5.74:1 | pass | muted labels |
| #767676 | 4.54:1 | pass (marginal) | footer, disabled chip |
| #777777 (--muted) | 4.48:1 | FAIL by 0.02 | secondary text, 20 declarations |
| #888888 | 3.54:1 | FAIL | LIVE badge, timestamps, hints, scale labels (12 declarations, 9-12px) |
| #AAAAAA | 2.32:1 | disabled/placeholder only | pager disabled, dashed segment, state box |
| #B42318 (--danger) | 6.57:1 | pass | errors |
| #A1281C | 7.41:1 | pass (but a second red) | deferred, error tone |

## 6. Findings (proposed follow-ups for FINDINGS.md)

| ID | Sev | Finding | Evidence | Proposed follow-up |
|---|---|---|---|---|
| F-11-TK-01 | HIGH | No token layer exists: 0 CSS custom properties, 0 uses of the six p-4-0 tokens, 170 literals (83 of them exact token duplicates) in 4 files; the same value is written up to 28 times | §Counts; Overview.ts, EvidencePages.ts, RouterPage.ts, client/index.ts | Declare the p-4-0 tokens once (:root plus a theme class) from the D2 rows and replace literals; the design doc DSH-UI-CANONICAL.md §1-§4 already lists the mapping |
| F-11-TK-02 | HIGH | Default strokes use four different grays for one role: #E3E3E1 (11), #E6E6E6 (7), #DFDFDD (6), #EAEAEA (2); canon drift item 5 explicitly replaced #E3E3E1 with #DFDFDD | table rows above; docs/DSH-UI-CANONICAL.md §9 item 5 | Normalise: hairline --line #EAEAEA, card/chip/input stroke #DFDFDD; delete #E3E3E1 and #E6E6E6 |
| F-11-TK-03 | HIGH | Text below AA contrast: #888888 at 3.54:1 in 12 places (LIVE badge, timestamps, hints, scale labels, all 9-12px) and --muted #777777 itself at 4.48:1 | Overview:295,307,379,491,496,498,502,544,561,565; EvidencePages:46; RouterPage:253 | Replace #888888 text with #666666 (5.74:1); for #777777 either darken the token or restrict it to >=19px |
| F-11-TK-04 | HIGH | Two reds: --danger #B42318 and the untokenised #A1281C for deferred/error tone; canon says one red, no second accent | EvidencePages:92,140,188 vs :40 | Use --danger only; if a softer tone is needed derive it from the token, not a new hex |
| F-11-TK-05 | MED | Type scale is ad hoc: 18 declared sizes, 29% on the p-4-0 scale, 60% below the 12px floor, and three stacked CSS layers re-declare the same selectors so declared != effective | §2 table; EvidencePages.ts:42-323 | Reduce to the five tokens (display/title/body/small/meta) plus documented component sizes; delete the superseded layers instead of overriding them |
| F-11-TK-06 | MED | Font dependency is undeclared and inconsistent: 6 stack spellings, unquoted "Geist Mono, monospace" in Overview, 'Geist Mono', ui-monospace in RouterPage, no @font-face or import, no statement that DSH provides the families | §2 family table | Declare one family set (Geist / Inter / Geist Mono with identical fallbacks) and either import the faces or document the host dependency |
| F-11-TK-07 | MED | Elevation is non-canonical in 3 of 4 shadows (editor popover 0 6px 20px rgba(17,17,17,.08); select content 0 16px 40px + .05; switch thumb) — canon allows exactly two layers and only on floating editors | Overview:28,275; client/index:386 vs RouterPage:124 | Use the two canonical layers everywhere; the settings popover already does |
| F-11-TK-08 | MED | Theme is unreachable: light values hardcoded, only 3 host --dsw-* uses, no :root, no color-scheme, no prefers-color-scheme; the settings panel is host-adaptive while its neighbours are not | client/index:370,404,405 vs the rest; capture docs/assets/runs/10-ui-sdk-parity/overview-ui-sdk-1440.png | Ship the tokens as variables and add a dark declaration so p-4-0's "dark can be added without changing components" holds |
| F-11-TK-09 | LOW | Page frame still on p-2-0 values in Overview: padding 40/44/48, content max 840, statement 16/32 with a 15px !important mobile override (canon: 32, 1180, body 14/20) | Overview:369,383,73 | Rebuild Overview to the canon frame; EvidencePages already uses 32/1180 |
| F-11-TK-10 | LOW | Radii drift: 5px chips in Overview vs 4px in EvidencePages vs 4 in canon; 3px notice tag; 1-2px bars | Overview:36,387,419,442,467,478; EvidencePages:194 | One chip radius (4), one tag radius (4), bars by token |
| F-11-TK-11 | LOW | 20% of spacing values are off the 4px scale, with 18px and 14px recurring; radii/spacing are set inline in Overview and in CSS in EvidencePages, so the same gap has two representations | §4 table | Snap to 4/8/12/16/20/24 when touching the components |

## 7. Method notes and limits

* All counts are mechanical: every hex/rgba/font-size/font-family/radius/shadow/spacing literal in the four files was extracted with a script and classified by hand against the p-4-0 D2 rows and docs/DSH-UI-CANONICAL.md. Locations are 1-based.
* Declared values are not effective values in EvidencePages.ts because of the three stacked layers (§2 caveat). A computed-style pass against the running app is the visual auditor's job (R-11-04); this report intentionally does not claim computed values.
* Paper p-4-0 was read only (get_basic_info, get_tree_summary on 63O-0/6D5-0/6S9-0); no node was created, edited or deleted in this run.
* #999999 and #2F6F4E (the old green health) were searched for and are absent from production code, so drift items 1 (green) and the "#999999 metadata only" rule are already satisfied.
