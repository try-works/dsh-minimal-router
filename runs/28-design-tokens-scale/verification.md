# Run 28 — design-tokens-scale · independent verification (S6)

Verifier: **ver28** (not the author, not the lead). Tree verified: **961c134**
(`docs(run28): audit P1-P3 and record the live two-pane evidence`). Round: 1.
Verdict: **verified with findings** — all three acceptance items pass on the five
tabs; the findings below are scope/caveat items for S5 and S7, not blockers.

| Acceptance item | Verdict |
|---|---|
| One computed-style table across the five tabs showing only scale values | **pass** — every distinct computed font-size at 1440 and 390 is in the closed set; radii only 4/6/8/50% (10px on the editor popover); no `#E3E3E1` / `#F0F0EE` border; letter-spacing only the declared 0 / 0.04em / 0.06em plus the canonical sentence -0.012em (F-1 below) |
| Captures at 1440 and 390 | **pass** — 10 tab captures (5 × 2 viewports) plus editor, empty-state and forced-disabled captures, all under `docs/assets/runs/28-design-tokens-scale/verify/` |
| verify-ui report attached | **pass** — verifier-run `scripts/verify-ui.mjs --run runs/28-design-tokens-scale/run.json --port 52348 --cdp 9413`: **PASS**, ledgerRows 5, failures/consoleErrors/buildChecks empty, served client at the committed bundle offset 1722997 |

## Environment

| Fact | Value |
|---|---|
| Instance | fresh `dsh --profile router-test --no-open --port 52346` |
| Data dir | `DSH_ROUTER_DATA_DIR=/tmp/r28v` (rm -rf'd first), `OMLX_*` unset |
| Ledger | 6 seeded rows in `/tmp/r28v/ledger/ledger.jsonl` using the host schema (`omlxRequestId`/`agentId` null-or-string, `surface` in the closed enum); server probes returned rows=6, current=verify-28-6, policyRev=1 |
| DevTools | already up on 4774 with `--dispatch` (pid 82978) |
| Browser | headless Chrome, CDP 9412, fresh `--user-data-dir=/tmp/r28v/chrome`; `localStorage.routerDevtools="1"` then reload |
| Empty-state probe | second fresh instance `--port 52347`, empty ledger (`/tmp/r28v-empty`), same browser |
| Node | bundled runtime `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` (no `node` on PATH) |
| verified tree | 961c1341c0a9593b5457bffa854cab26c0243151 |

## Commands

```bash
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
cd /Users/erik/DEV/dsh-local-router
rm -rf /tmp/r28v
$NODE docs/assets/runs/28-design-tokens-scale/verify/boot.mjs --port 52346 --cdp 9412
$NODE docs/assets/runs/28-design-tokens-scale/verify/measure.mjs            # steady-state table, report.json
$NODE docs/assets/runs/28-design-tokens-scale/verify/probe.mjs              # inherited line-height / statement
$NODE docs/assets/runs/28-design-tokens-scale/verify/probe2.mjs             # gear + popover
$NODE docs/assets/runs/28-design-tokens-scale/verify/probe3.mjs             # popover structure
$NODE docs/assets/runs/28-design-tokens-scale/verify/editor-probe.mjs       # editor popover radius / tracking
$NODE docs/assets/runs/28-design-tokens-scale/verify/disabled-chip.mjs      # forced disabled dashed chip
$NODE docs/assets/runs/28-design-tokens-scale/verify/devtools.mjs           # get_state -> dispatch -> wait -> diff_state
$NODE docs/assets/runs/28-design-tokens-scale/verify/empty-state.mjs        # empty-title on the empty instance
$NODE docs/assets/runs/28-design-tokens-scale/verify/bundle-check.mjs       # built bundle token presence
$NODE scripts/verify-ui.mjs --run runs/28-design-tokens-scale/run.json --port 52348 --cdp 9413

# gates
$NODE node_modules/typescript/bin/tsc -p tsconfig.json                    # 0
$NODE node_modules/typescript/bin/tsc -p tsconfig.test.json               # 0
$NODE scripts/build-client.mjs                                            # byte-identical
PATH=<runtime>/node/bin:$PATH $NODE <runtime>/pnpm/bin/pnpm.mjs test      # 355/355
$NODE scripts/run-state.mjs runs/28-design-tokens-scale/run.json          # valid
$NODE scripts/paper-sync.mjs check runs/28-design-tokens-scale/run.json   # 8 nodes
```

The measurement is the **steady state**: every tab is mounted once before the
table is taken (each page emits its CSS string into the document and those
`<style>` tags stay mounted while the tab is hidden). `report-firstmount.json`
keeps the first-visit Overview, where `.router-chip` has no global rule yet.

## 1. The computed-style table

Every visible element inside `[data-router-shell]` was walked at each viewport;
text elements are elements with a direct non-whitespace text node. Distinct sets
per tab (raw computed values; radii exclude `0px` = no radius):

### 1440 × 900

| Tab | font-size | line-height | weight | letter-spacing | radius |
|---|---|---|---|---|---|
| Overview | 9, 10, 10.5, 12, 13, 14, 19 | 9, 13, 14, 15, 16, 18, 20, 24 | 400, 500 | 0, 0.52px (0.04em), -0.228px (-0.012em) | 4, 6, 50% |
| Models | 9, 10, 10.5, 12, 12.5, 13, 14, 17, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0, 0.42px (0.04em) | 6, 50% |
| Routing | 9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 20, 22 | 12, 13, 14, 16, 18, 20, 24, 25 | 400, 500 | 0, 0.38px (0.04em) | 6, 8, 50% |
| Activity | 9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0, 0.38px (0.04em), 0.54px / 0.57px (0.06em) | 4, 6, 50% |
| Engine | 9, 9.5, 10, 12, 13, 14, 20 | 12, 13, 16, 18, 20, 24 | 400, 500 | 0 | 6, 8, 50% |

### 390 × 844

| Tab | font-size | line-height | weight | letter-spacing | radius |
|---|---|---|---|---|---|
| Overview | 9, 10, 10.5, 12, 13, 14, 19 | 9, 13, 14, 15, 16, 18, 20, 24 | 400, 500 | 0, 0.52px (0.04em), -0.228px (-0.012em) | 4, 6, 50% |
| Models | 9, 9.5, 10, 10.5, 12, 12.5, 13, 17, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0 (role column hidden at ≤760) | 6, 50% |
| Routing | 9, 9.5, 10, 12, 13, 18, 20, 22 | 12, 13, 16, 18, 20, 22, 24, 25 | 400, 500 | 0, 0.38px (0.04em) | 6, 8, 50% |
| Activity | 9, 9.5, 10, 10.5, 12, 12.5, 13, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0, 0.38px (0.04em), 0.54px / 0.57px (0.06em) | 4, 6, 50% |
| Engine | 9, 9.5, 10, 12, 13, 20 | 12, 13, 16, 18, 20, 24 | 400, 500 | 0 | 6, 8, 50% |

### Union (both viewports, all five tabs)

- **font-size:** 9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 17, 18, 19, 20, 22 → all in
  the closed set `{9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 17, 18, 19, 20, 22, 30}`.
  30 is the display step and is unreferenced by the app (documented). **No
  8 / 8.5 / 11 / 11.5 / 15 appears**, so the P3 collapses hold on screen. Each
  value maps to one named token: 9 mono-fine · 9.5 mono-sub · 10 mono-meta ·
  10.5 caption · 12 meta · 12.5 table-name · 13 small · 14 body · 17 detail ·
  18 kpi · 19 sentence · 20 title · 22 ceiling.
- **font-weight:** 400, 500 in the five tabs; **600 only on the empty-title**
  (measured on the empty instance, §3).
- **line-height:** 9, 12, 13, 14, 15, 16, 18, 20, 22, 24, 25. All are token
  lines except 9 (the chevron's unitless `lineHeight: "1"` × 9px, the documented
  P3 exception) and **15 (inherited DSH host line-height 1.5, F-4)**.
- **border-radius:** 4, 6, 8, 50% in the default table; **10px** measured on the
  opened Overview editor popover (`--radius-popover`, §5); **12px**
  (`--radius-modal`) is defined but no surface renders a frame/modal. No 5px.
- **border-color:** `rgb(17,17,17)` (ink/active), `rgb(180,35,24)` (danger chip),
  `rgb(223,223,221)` (`--stroke`), `rgb(234,234,234)` (`--line`),
  `rgb(240,240,240)` (`--row-line` = #F0F0F0), `rgba(0,0,0,0)` (transparent tab
  underline). **No `rgb(227,227,225)` (#E3E3E1) and no `rgb(240,240,238)`
  (#F0F0EE)** on any tab at either viewport.
- **letter-spacing:** computed raw values 0, 0.38px, 0.42px, 0.52px, 0.54px,
  0.57px, -0.228px. Every value is explained by a declared tracking:
  0 / 0.04em (0.38 @9.5, 0.42 @10.5, 0.52 @13) / 0.06em (0.54 @9, 0.57 @9.5) /
  -0.012em (sentence, -0.228 @19, inherited as px by children). No tracking value
  outside those four declarations appears in the default state. The editor
  caption adds an inline **0.08em** when the editor is open (F-3).

### Assertions

| Assertion | Result |
|---|---|
| every font-size ∈ {9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 17, 18, 19, 20, 22, 30} | **PASS** — union as above, 13 distinct values |
| every radius ∈ {4, 6, 8, 10, 12, 50%} | **PASS** — default 4/6/8/50%, 10 on the editor popover; 12 declared/unreferenced; no 5px |
| letter-spacing shows only 0, 0.04em, 0.06em (DEC-28-07) | **PASS with recorded deviation** — the default table has exactly those three **plus the canonical sentence -0.012em** (pre-existing, not in the task's literal list and not Run 28's drift). The editor-open state adds an inline 0.08em (F-3). No other tracking exists |
| no border colour #E3E3E1 or #F0F0EE | **PASS** — neither value in any tab; row-line is #F0F0F0 (`rgb(240,240,240)`) |

Note on stability: the first-mount Overview has no `.router-chip` tracking
because `EvidenceContentCss` is not in the document yet; after any evidence tab
mounts, the shared class applies 0.04em to the Overview floor chip. Both values
are allowed; this is a page-CSS-scope quirk, pre-existing (not a Run 28 change).

## 2. The elements whose line-height changed in P3

| Element | Live (1440 / 390) | Expected from tokens | Looks intentional? |
|---|---|---|---|
| scope chip (`.router-scope-chip`, and its `ui-select-value`) | **13px / 18px** both widths; height 26, scrollHeight 24 = clientHeight 24 | small 13/18 (was 13/16) | **Yes** — the chip is small text on a fixed 26px chip; the 2px leading matches the tab labels and nothing clips |
| tab labels (all five `.router-shell-tab`) | **13px / 18px** at both widths, weight 500 active / 400 inactive; height 32, scrollHeight 30 | small 13/18 (was 13/16) | **Yes** — identical on all five, inside the 44px tab bar; no clipping |
| close glyph (× , editor open) | **14px / 20px**, 24×24 target | body 14/20 (was 14/14) | **Yes** — body role; the 24px minimum target absorbs the 6px line-box increase |
| gear glyph (⚙) | **14px / 20px @1440; 12px / 20px @390** (media rule `.router-shell-action` sets --type-meta 12px ≤760; line-height stays 20) | body 14/20 (was 14/14) | **Yes for the 20px line-height**; the 390 font-size is the shell-action media rule, pre-existing, and still a scale value (meta 12) |
| gate-source (`.router-gate-source`) | **12px / 16px**, height 16, no clip; now the same 16px line as `.router-gate-name` (12.5/16) | meta 12/16 (was 12/12) | **Yes** — it aligns the gate table's baseline instead of sitting 4px short of the name cell |
| empty-title (`.router-empty-title`) | **14px / 20px / 600**, height 20 = scrollHeight (empty instance, both widths) | body 14/20 (was 15/22) | **Yes but visible** — DEC-28-06's documented collapse to the body step; a single element shrinks 1px/2px. It is the only 600 text in the app and the change needs Erik's sign-off already recorded by DEC-28-06, not a silent one |

The other changed pair in the same state, empty-copy, is 12.5/16 (was
12.5/19) and is consistent with `--type-table-name`. No changed element clips
or overflows (scrollHeight == clientHeight everywhere measured).

## 3. The disabled dashed chip

The rule `.router-segment-button[aria-disabled="true"] { border: 1px dashed
var(--disabled) }` is in `EvidencePages.ts:163` and `DISABLED =
"var(--disabled)"` (line 41), but **no production element in the five tabs
renders the aria-disabled segment state** (Engine finds 0 `[aria-disabled="true"]`
nodes). The production dashed element is the future-adapter chip
(`.router-segment-chip[data-future="true"]`), which is dashed with `--line`
`rgb(234,234,234)`.

I forced the rule in the live DOM on the Engine page (one node appended to the
Engine `.router-segment` group, read, captured, then removed — the page is left
as found):

| Node | border-color | style | radius |
|---|---|---|---|
| real `.router-segment-chip[data-future="true"]` (mtplx · later) | `rgb(234, 234, 234)` = --line | dashed 1px | 6px |
| forced `.router-segment-button[aria-disabled="true"]` | **`rgb(214, 214, 211)` = #D6D6D3** | dashed 1px | 6px |

Capture: `engine-disabled-chip-1440.png` (forced chip visible, dashed darker than
the future chips). So **#D6D6D3 is what the rule computes**, not the old
`#DFDFDD` (`rgb(223,223,221)`). The forced node is verifier test state, not
production markup — see F-2 for the wiring gap this exposes.

## 4. Bundle and source

Source grep over the four CSS sources (PageFrame.ts, EvidencePages.ts,
Overview.ts, RouterPage.ts): **no raw `font-size`/`fontSize`/`font:` px, no raw
`border-radius`/`borderRadius` px or 50%, no `--hairline`, no #E3E3E1, no
#F0F0EE** (all greps return no match; the guard tests run the same checks).
`tokens.ts` carries the 6 canonical + 8 named type steps, 6 radius roles and
`--disabled: #D6D6D3`, `--row-line: #F0F0F0` (no `--hairline`).

Built `packages/plugin/client/index.js` (2,320,151 chars, sha256
`d8fa436b1007c0f9be5d4ece9f201e159390d0fbe59507bb7fefe8af67aeb025`):

- **22/22 token definitions present** — all `--type-*`, all six `--radius-*`,
  `--disabled: #D6D6D3`, `--row-line: #F0F0F0`; every token is referenced by
  our CSS.
- **0 raw size/radius literals inside the 226 `.router-*` rule bodies.**
- Forbidden strings absent: #E3E3E1, #F0F0EE, `--hairline: #`.
- The bundle's 15 raw `font-size` and 21 raw `border-radius` occurrences are
  **vendor CSS** (selectors like `.pause-notes`, `.corner-option`, `.row`,
  `.tab .pill`), not the four sources; `bundle-check.json` records each with 70
  chars of context.

## 5. DevTools session

`get_state` → `dispatch` → `wait` → `diff_state` on the fresh instance:

| Step | Result |
|---|---|
| session | **mx27d691-k1** (app Overview, host browser, 2 instances) |
| `get_state` | `at=3`, `model.editor=null` |
| `dispatch` | `{ _tag: "OpenEditor", key: "floorTps", value: "50" }` → `applied 1/1`, outcome `Updated seq 4` |
| `wait` | `since 3` → `settled: true`, `last: 10` |
| `get_state` | `at=10`, `model.editor={key:"floorTps", draft:"50"}` |
| `diff_state` | `seq 4 from 3`: `editor` changed `null → {key:"floorTps", draft:"50"}` |
| `CloseEditor` | `applied 1/1`, outcome `Updated seq 11` |

Cross-check in the live DOM: the editor popover open at that moment has
`border-radius: 10px` (`--radius-popover`), border `rgb(234,234,234)`
(`--line`); the close glyph is 14px/20px. Capture:
`overview-editor-1440.png`. Record: `devtools.json`.

## 6. Gates

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` | **0** |
| `tsc -p tsconfig.test.json` | **0** |
| `scripts/build-client.mjs` | **byte-identical** — 2,320,151 chars, sha256 `d8fa436b…` before and after |
| `pnpm test` (package.json script) | **355/355 pass, 0 fail** |
| `scripts/run-state.mjs runs/28-design-tokens-scale/run.json` | **valid** |
| `scripts/paper-sync.mjs check runs/28-design-tokens-scale/run.json` | **paper matches run.json (8 nodes)** |
| `scripts/verify-ui.mjs --run … --port 52348` | **PASS** — ledgerRows 5, all three evidence tabs non-empty, routing rail 357.3/1408, mobile 390/390 on Routing/Activity/Engine, failures/consoleErrors/buildChecks empty |

## 7. Findings (for S5 / S7)

1. **F-1 (medium) — the token layer is not "applied everywhere": the DSH
   Settings section is untouched.** `packages/plugin/client/index.ts` (474 lines,
   the Router settings section, not one of the four CSS strings) still carries
   13 raw font sizes (1×11, 4×12, 7×13, 1×**15**px), 5 raw radii (3×6px, 50%,
   999px) and 3 raw line-heights (20, 20, 22px) — e.g. the "Router defaults"
   title at `index.ts:175` is **15/22**, exactly the size DEC-28-06 collapsed in
   the five tabs. The four-source guard cannot see this file and the five-tab
   table does not cover it. The run title's "applied everywhere" and R-28-01's
   "no CSS source" are therefore not true of the app as a whole; decide in S5
   whether to fold the section in now or record a scoped follow-up.
2. **F-2 (low) — `--radius-popover` is inert on the shell settings panel.** The
   bridge renders the panel as `<ui-popover-content classname="router-shell-settings">`
   (attribute `classname`, not `class`), so `.router-shell-settings { border-radius:
   var(--radius-popover) }` never applies; the live panel computes the vendor
   default `0px` / `oklch(0.919 0 0)`. The 10px role is proven live only on the
   Overview editor popover. Not a Run 28 regression (the rule already used 10px)
   but it weakens "actually wired" for R-28-02's popover role.
3. **F-3 (low) — the letter-spacing instruction cannot be taken literally; the
   real inventory is four declarations, plus one editor-only value.** Default
   state: 0 / 0.04em / 0.06em / canonical sentence -0.012em (the -0.012em is
   inherited by the scope chips and the editor number). Editor open adds an
   inline 0.08em caption tracking (`Overview.ts:587`, pre-existing). DEC-28-07
   names only 0.04/0.06em; record 0.08em in F-28-01/F-3 so the drift inventory is
   complete.
4. **F-4 (low) — line-height is not fully tokenised even where font-size is.**
   The Overview LIVE / floor labels set `font-size: 10px` (--type-mono-meta) but
   no line-height, so they inherit the DSH host's unitless 1.5 and compute
   **15px**, not --type-mono-meta-line 13px (the 15px in the table union). Also
   the responsive `.router-statement` 17px rule is dead at ≤600px because the
   inline `--type-sentence-size` 19px wins, so the "responsive 17/24 sentence"
   exception documented by P3 is never exercised. Both pre-existing; decide
   whether to tokenise the inherited line or document it.
5. **F-5 (low) — P4's bundle companion guard was not implemented.** The plan
   (`s2bPlan.bundleConsequence`) promised a `bundle-literal.test.mjs` companion
   asserting token presence and raw-literal absence; the file at HEAD still only
   has the Run 27 rail-width test. I verified the bundle manually (22/22 tokens,
   0 raw literals in our 226 rules, forbidden strings absent), so the gate is
   met by inspection, not by the suite.

Handoff to the lead (not findings): run.json still shows R-28-02/R-28-03
implementation/tests as "pending — S3"/"pending — S2B" and R-28-03 "uncovered";
stages S2B-S6 are still pending/in_progress. Those are the lead's to reconcile
at Review (paper-sync mirrors status/stage flags, so Paper must move with them).

## 8. Captures and records (verifier)

- `verify/report.json` (steady-state table + probes), `verify/report-firstmount.json`
- `verify/{overview,models,routing,activity,engine}-{1440,390}.png`
- `verify/overview-editor-1440.png`, `verify/engine-disabled-chip-1440.png`
- `verify/empty-{routing,activity}-{1440,390}.png` + `verify/empty-state.json`
- `verify/devtools.json`, `verify/bundle-check.json`, `verify/probe.json`,
  `verify/probe2.json`, `verify/probe3.json`, `verify/disabled-chip.json`,
  `verify/editor-probe.json`
- `verify-ui/report.json`, `verify-ui/build-identity.json`,
  `verify-ui/{routing,activity,engine}-{1440,390}.png`

Limits: the 10px popover role is measured on the Overview editor popover (the
settings panel is inert, F-2); the 12px modal role has no surface to measure;
the disabled chip is a forced state (no production node renders it, F-2);
below-the-fold content was measured via computed styles, not a full-page image.
