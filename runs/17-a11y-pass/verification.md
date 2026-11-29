# Run 17 verification — T-024 (17-a11y-pass)

Independent verifier: `run17-verifier` (not the author, not the lead).
Verdict: **FAILED** — R-17-01, R-17-02 and R-17-04 do not hold as written;
R-17-03 and R-17-05 pass. Gates are green.

Commit verified: `a98e833684579625ee8725a7729d3a04bb51a4c1` (HEAD; the two commits
under test are `e43842b` and `a98e833`). Working tree clean before and after my
run (I rebuilt the client; it reproduced the committed bundle byte-for-byte).

I re-ran every gate and reproduced every requirement myself. The lead's evidence
(port 52267/52268) was not trusted or reused.

## Environment

| item | value |
| --- | --- |
| repo / commit | `/Users/erik/DEV/dsh-local-router` @ `a98e833` (HEAD, tree clean) |
| node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | **port 52269**, profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/router-r17-verify` (removed first), `OMLX_API_KEY/OMLX_BASE_URL/DSH_ROUTER_OMLX_API_KEY/DSH_ROUTER_OMLX_URL` unset (the only `OMLX` string in the environment was `.omlx/bin` inside PATH) |
| devtools server | started by me on **4774 with `--dispatch`** (nothing was listening before), `@effect/ui-devtools` bin |
| browser | headless Chrome 158.0.8127.89, CDP on **9341**, fresh profile `/tmp/r17-chrome` |
| devtools flag | `localStorage.routerDevtools = "1"` + reload; Router opened from the DSH sidebar |
| devtools sessions | `mx1aqpfx-k1` (first instance) and `mx1ayjqs-k1` (Overview, current; entries below) |
| activity data | 7 rows seeded into `/tmp/router-r17-verify/ledger/ledger.jsonl` (`req-0`…`req-6`, gate/floor/headroom/residency/fallback, mixed local/remote). This is the documented startup load path (`loadLedgerRows` in `packages/plugin/lib/index.js`), not a code change: the pager and the escape bars only mount with rows, and the lead's own analysis deferred that re-check to verification |

## Gates (my run, the lead's exact commands)

| gate | command | result |
| --- | --- | --- |
| tsc source | `…/node node_modules/typescript/bin/tsc -p tsconfig.json` | `tsc-source-exit=0` |
| tsc test | `…/node node_modules/typescript/bin/tsc -p tsconfig.test.json` | `tsc-test-exit=0` |
| full suite | the test files after `--test ` in package.json | `tests 295 / pass 295 / fail 0` |
| client build | `…/node scripts/build-client.mjs` | `wrote …/index.js 2312522 chars, 68059 lines`; `git status --porcelain` empty afterwards → the committed bundle is current/reproducible |
| run state | `…/node scripts/run-state.mjs runs/17-a11y-pass/run.json` | `valid` (S6 in_progress 0/1) |
| paper sync | `…/node scripts/paper-sync.mjs check runs/17-a11y-pass/run.json` | `paper matches run.json (23 nodes)` |

The three new scene tests exist and pass: `scene: Escape closes the open editor`,
`scene: closing the editor returns focus to the chip that opened it`,
`scene: the current engine adapter exposes a pressed state` (22/22 in the two
scene files; 295/295 overall).

## Requirement matrix

| req | verdict | basis |
| --- | --- | --- |
| R-17-01 one focus language | **FAIL** | The 13 tabbed controls on Overview/Activity/Engine (tabs, actions, select triggers, chips, model buttons, pager buttons, editor Save/Cancel/range/popover) all show `solid 2px rgb(17,17,17)` offset 2px, but the Activity CSV export link and the two Engine text inputs still show the vendor/UA ring — two focus languages remain |
| R-17-02 every target ≥24×24 | **FAIL** | Activity tab: 6 interactive controls below the minimum (filter chips 22 tall, csv link 22 tall, pager buttons 12 tall); with the chip editor open: Close × 13×14 and the range 254×16. The claimed 14 controls are not reproducible (11 rendered on Overview, 14 on Engine) |
| R-17-03 semantics | **PASS** | 5 `[role=tab][aria-selected]` + `[role=tabpanel]`; real `<meter>`×2 and `<progress>`×5 with aria-labels; `nav[aria-label="Activity pagination"]` with `aria-current="page"`; engine adapter row `aria-pressed` and no `aria-current` |
| R-17-04 Escape + focus return | **FAIL** | Escape closes the editor, but focus does **not** return to the chip: it lands on `BODY` and `HTMLElement.prototype.focus` is never called. Outside click does not close the editor at all. The settings sheet still closes on Escape (PASS) |
| R-17-05 captures + devtools record | **PASS** | `focus-1440.png` (1440×900) and `focus-390.png` (390×844) exist and show the chip ring; my own DevTools session records `OpenEditor`/`CloseEditor` and the focus command |

## Evidence per requirement

### R-17-01 — one focus language

Real `Input.dispatchKeyEvent` Tab presses, reading
`getComputedStyle(document.activeElement).outline*` after each press.

At 1440 (Overview, the page in the run's captures), all ink
`solid 2px rgb(17, 17, 17)`, `outline-offset: 2px`:

| control | outline | offset |
| --- | --- | --- |
| `button.router-shell-tab` (active tab) | solid 2px rgb(17,17,17) | 2px |
| `button.router-shell-action` "Refresh evidence" | solid 2px rgb(17,17,17) | 2px |
| `button.router-shell-action.router-shell-gear` "Router settings" | solid 2px rgb(17,17,17) | 2px |
| `ui-select-trigger > button` "Subagent scope" | solid 2px rgb(17,17,17) | 2px |
| `ui-select-trigger > button` "Main scope" | solid 2px rgb(17,17,17) | 2px |
| `button.router-chip` "Edit floorTps" | solid 2px rgb(17,17,17) | 2px |
| "Main model" (select trigger) | solid 2px rgb(17,17,17) | 2px |
| editor `button[aria-label="Close editor"]` | solid 2px rgb(17,17,17) | 2px |
| editor `input[type=range][aria-label="Edit floorTps"]` | solid 2px rgb(17,17,17) | 2px |
| editor Save | solid 2px rgb(17,17,17) | 2px |
| editor Cancel | solid 2px rgb(17,17,17) | 2px |
| pager `button.router-pager-button` "Next →" | solid 2px rgb(17,17,17) | 2px |
| `button.router-model-button` (Models) | solid 2px rgb(17,17,17) | 2px |

At 390 the same six Overview controls and the editor range reproduce the ink ring.

Counterexamples inside `[data-router-shell]` (my distinct-outline set is
`solid 2px #111 offset 2` + `solid 2px rgb(122,170,255) offset 0` +
`auto 2px rgb(122,170,255) offset 0`):

| control | where | outline |
| --- | --- | --- |
| `a.router-export` ("csv") | Activity | `solid 2px rgb(122, 170, 255)`, offset 0 — the DSH shell/vendor ring |
| `input.router-input` "Admin endpoint" | Engine | `auto 2px rgb(122, 170, 255)`, offset 0 — the UA ring |
| `input.router-input` "API key" | Engine | `auto 2px rgb(122, 170, 255)`, offset 0 — the UA ring |

The grouped rule covers `.router-pager button`, `.router-editor-popover button` and
the range, and those all pass. The rule names `.router-segment-button`, but **no
element in the repo uses that class** (grep: only in CSS); the live Engine adapter
segments are `span.router-segment-chip[role=button]` with `tabIndex === -1`, so the
segment family cannot receive focus and cannot show any ring.

### R-17-02 — targets

Selector used: every native interactive element plus `[role=button|tab|combobox]`
and `[tabindex]:not([tabindex="-1"])` inside `[data-router-shell]`, deduplicated.

| state | width | matched | rendered | below 24×24 |
| --- | --- | --- | --- | --- |
| Overview (editor closed) | 1440 | 12 | 11 | 0 |
| Overview (editor closed) | 390 | 12 | 11 | 0 |
| Activity (7 rows seeded) | 1440 | 27 | 18 | **6** |
| Activity (7 rows seeded) | 390 | 27 | 18 | **6** |
| Engine | 390 | 34 | 14 | 0 |
| Overview (editor open) | 1440/390 | 16 | 16 | **2** |

The six Activity controls below the minimum (identical at both widths):

| control | box |
| --- | --- |
| `button.router-chip` "Last 24 h" | 76.9 × 22 |
| `button.router-chip` "All decisions" | 101.3 × 22 |
| `button.router-chip` "All gates" | 76.9 × 22 |
| `a.router-export` "csv" | 39.2 × 22 |
| `button.router-pager-button` "← Previous" | 57.2 × 12 (disabled on page 1) |
| `button.router-pager-button` "Next →" | 34.3 × 12 (**enabled**, page 1 of 2) |

The two editor controls (inside `[data-router-shell]`, and named by R-17-01 as
interactive controls): `button[aria-label="Close editor"]` 13 × 14 and
`input[type=range]` 254 × 16.

Overflow at 390 (page loaded at 390 so the DSH sidebar is an overlay; the shell
element itself is 390 wide): `document.documentElement.scrollWidth === innerWidth
=== 390` on all five tabs, and no element inside the shell has a right edge past
390 on Overview/Models/Routing/Activity. On Engine one text node
(`span.router-footer-text`) has its right edge at 409, i.e. 19px is clipped by an
ancestor — the document does not scroll, but the footer text is cut.

The recorded "14 controls at 1440 and 14 at 390" is **not reproducible** for the
Overview page in the run's captures: I measure 12 matched / 11 rendered there at
both widths (5 tabs where only the active one is tabbable, Refresh, gear, 3 select
triggers, 1 chip, 1 control inside the closed settings popover). 14 rendered is the
count on the **Engine** tab.

### R-17-03 — semantics

At 1440, live DOM:

- `[role=tablist][aria-label="Router views"]`, 5 × `[role=tab]` with
  `aria-selected` `true`/`false`, roving `tabindex` `0`/`-1`, and
  `aria-controls="ui-sdk-tabs-1-panel-overview"` on the selected tab.
- `ui-tabs-panel[role=tabpanel][aria-labelledby="ui-sdk-tabs-1-tab-<tab>"]`.
- Real `<meter aria-label="Local headroom" max="3" value="3">` and
  `<meter aria-label="Concurrency ceiling" max="1" value="0">`.
- Real `<progress aria-label="{Scope|Residency|Headroom|Floor|Fallback} escapes">`
  ×5 (rendered by the Activity page once it has rows — I did not have to fall back
  to `EvidencePages.ts` for these; source lines 897/937 agree).
- `nav.router-pager[aria-label="Activity pagination"]` with
  `aria-current="page"` on "Page 1 of 2".
- Engine adapter row: `role=group[aria-label="Engine adapter"]` holding
  `span[role=button][aria-pressed=true|false]` ("oMLX · current" = true,
  "mtplx · later" / "mlx-serve · later" = false). No `[aria-current]` remains in
  the shell.

Note (not a requirement failure): the adapter chips are now `role=button` but have
`tabIndex === -1` — they are announced as buttons and are not keyboard operable
(they are display-only). Before the change they were `aria-current` on a plain
span. Also, the R-17-03 "tests" column names role/aria assertions on pager, bars
and segments, but the only added test asserts the engine `aria-pressed`; nothing
asserts the tabs, bars or pager.

### R-17-04 — Escape, focus return, settings sheet

Real CDP mouse click on `button[aria-label="Edit floorTps"]`, then real Tab
presses, then a real Escape key event.

1. Click the tps chip → popover 1, `document.activeElement` = the chip itself
   (`button[aria-label="Edit floorTps"]`).
2. Tab → `Close editor`, Tab → `input[type=range][aria-label="Edit floorTps"]`.
3. Escape → popover 0 (closes, correct), but `document.activeElement` is
   **`BODY`**; with `HTMLElement.prototype.focus` instrumented, **zero** focus
   calls are made. Reproduced from the range, from Save, on the previous instance,
   and again on the current one.
4. The DevTools log for that Escape shows the command *does* run:
   `seq3 Update OpenEditor`, `seq5 Update CloseEditor`, `seq7 CommandStarted
   HtmlCommand.focus started`, `seq8 Update EditorFocusReturned`,
   `seq9 CommandEnded`. So the update is wired, but the element ref resolves to
   nothing at runtime and no element receives focus.

The lead's E-17-02 ("a real click … focus on button[aria-label=Edit floorTps];
Escape closes it and focus is back on that same chip") reproduces only because a
mouse click never takes focus off the chip — that scenario cannot distinguish a
working focus command from a dead one. The scene test named for this behaviour
(`scene: closing the editor returns focus to the chip that opened it`) does
`s.resolve(HtmlCommand.Focus, { found: true })` and then asserts that a chip with
`aria-label="Edit floorTps"` still exists — the chip is always in the DOM, so the
test passes even though nothing is focused.

Outside click: with the editor open, a real click on an empty part of the page
(popover 1 → popover 1) leaves it open. `run.json` R-17-04 asks for "Escape and
outside click", acceptance "an outside click closes both"; only the Escape half
exists for the editor.

Settings sheet (unchanged by this run): gear click → `aria-expanded="true"`, panel
visible; Escape → `aria-expanded="false"`, panel hidden, focus on
`button[aria-label="Router settings"]`. Outside click also closes it. PASS.

### R-17-05 — captures and the DevTools record

- `docs/assets/runs/17-a11y-pass/focus/focus-1440.png` — PNG 1440×900, 89,747 B.
- `docs/assets/runs/17-a11y-pass/focus/focus-390.png` — PNG 390×844, 45,059 B.
  Both show the Overview page with the "30 tps" chip carrying the 2px ink ring
  and 2px offset, i.e. the claimed capture content.
- DevTools record produced by me on my own instance (server on 4774 with
  `--dispatch`, `localStorage.routerDevtools="1"`): session `mx1ayjqs-k1`
  logs `OpenEditor` → `SubscriptionStarted keydown` → `CloseEditor` →
  `SubscriptionStopped` → `HtmlCommand.focus started` → `EditorFocusReturned` →
  `HtmlCommand.focus ended`. The settings toggle is React state, not an Effect UI
  message, so it cannot appear in this log (the task only requires the
  OpenEditor/CloseEditor record).

## Discrepancies against the run record

1. **E-17-01 / R-17-01** — "every interactive control" is not one ring: the
   Activity `a.router-export` and the two Engine `input.router-input` fields keep
   the vendor/UA ring. All families the lead actually tabbed on Overview do match.
2. **E-17-03 / R-17-02 / DEC-17-01** — "14 controls, 0 below 24×24" is
   under-measured. Overview has 11 rendered controls (12 matched) and the count is
   not 14; the Activity tab (which only mounts with ledger rows, as the lead
   noted) has 6 controls below the 24×24 minimum, including the enabled pager
   button; the editor adds a 13×14 Close button and a 16px-high range. V-04 is
   therefore not "not reproducible" — it reproduces on the pagination controls the
   Run 11 finding named.
3. **E-17-02 / R-17-04** — "focus is back on that same chip" is an artefact of
   focus never leaving the chip. Escape from inside the editor puts focus on
   `BODY`; no `focus()` is called even though `HtmlCommand.focus` starts and ends.
4. **E-17-04 test claim** — the focus-return scene test forces
   `{ found: true }` and asserts the chip's `aria-label` exists, so it cannot
   fail; it does not test focus.
5. **R-17-01 CSS** — `.router-segment-button` (in the new rule) is dead CSS; the
   live segments are non-focusable `span.router-segment-chip[role=button]`.

## Limitations

- Activity/bars/pager were exercised by seeding `ledger.jsonl` in my own throwaway
  instance (documented startup load, no code change). No live routing request was
  produced; the seeded rows are labelled `req-0`…`req-6`.
- DSH chrome *outside* `[data-router-shell]` still uses the vendor blue ring
  (`solid 2px rgb(122,170,255)`); it is out of R-17-01's scope but means focus in
  the app as a whole is still not uniform.
- Resizing an already-loaded page down to 390 squeezes the DSH centre column to
  110px (DSH shell chrome, `.PIRFFq_*`); all 390 numbers above were taken after a
  fresh load at 390, which lays the Router page out at the full 390 (the state of
  the run's own 390 capture).
- I rebuilt the client bundle; it reproduced the committed file exactly, so the
  tree stayed clean.

---

# Re-verification — round 2 (commit `413f49e`)

Independent verifier: `run17-verifier` (same verifier as round 1, still not the author).
Verdict: **PASS for R-17-01, R-17-02 and R-17-04 as narrowed; F-17-01 confirmed
accurate.** Gates green. One new residual finding (F-R2-01: an outside click only
dismisses inside the router shell).

Commit verified: `413f49e88d09e476e138b33d685c5ee87db7fddd` (HEAD, tree clean;
round-1 report is part of this commit).

## Environment (round 2)

| item | value |
| --- | --- |
| repo / commit | `/Users/erik/DEV/dsh-local-router` @ `413f49e` (HEAD, tree clean) |
| node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | **port 52273** (52272 was already taken by another process), profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/router-r17-verify2`, `OMLX_*` unset |
| devtools server | started by me on 4774 with `--dispatch` for the F-17-01 confirmation |
| browser | headless Chrome 158.0.8127.89, CDP 9341, fresh profile `/tmp/r17-chrome2` |
| activity data | 7 rows seeded into `/tmp/router-r17-verify2/ledger/ledger.jsonl` (`r17v2-0`…`r17v2-6`, gates scope/residency/headroom/floor/fallback, mixed decisions) via the documented startup load, as in round 1. With those rows the Routing page also renders a current decision, so the escape bars mount live |
| devtools session | `mx1bktf7-k1` (Overview) |

## Gates (round 2, my run)

| gate | result |
| --- | --- |
| tsc source | `tsc-source-exit=0` |
| tsc test | `tsc-test-exit=0` |
| full suite | `tests 295 / pass 295 / fail 0` |
| client build | `wrote …/index.js 2313855 chars, 68080 lines`; `git status --porcelain` empty afterwards → committed bundle current/reproducible |
| run state | `valid` (S6 in_progress 0/1) |
| paper sync | `paper matches run.json (23 nodes)` |

The deleted tautological test is gone; `scene: an outside click closes the editor`
exists and passes (11/11 in `Overview.scene.test.ts`).

## Requirement results

### R-17-01 — one focus language: **PASS**

Real Tab presses on all five tabs; 31 distinct shell controls focused and read.
**One distinct outline set:** `solid 2px rgb(17, 17, 17)`, `outline-offset: 2px`.
The new/covered controls all reproduce it:

| control | where | outline |
| --- | --- | --- |
| `a.router-export` ("csv") | Activity | solid 2px rgb(17,17,17), offset 2px (was vendor blue, offset 0) |
| `input.router-input` "Admin endpoint" | Engine | solid 2px rgb(17,17,17), offset 2px (was UA blue, offset 0) |
| `input.router-input` "API key" | Engine | solid 2px rgb(17,17,17), offset 2px (was UA blue, offset 0) |
| `button.router-model-button` | Models/Activity | solid 2px rgb(17,17,17), offset 2px |
| `button.router-button` Retry/Test connection/Save | Models/Engine | solid 2px rgb(17,17,17), offset 2px |
| editor Close / range / Save / Cancel | Overview | solid 2px rgb(17,17,17), offset 2px |
| pager "Next →", filter chips, tabs, Refresh, gear, select triggers | all tabs | solid 2px rgb(17,17,17), offset 2px |

The dead `.router-segment-button` selector is gone from the rule. (The live Engine
adapter chips are still `span.router-segment-chip[role=button]` with
`tabIndex -1`, so they are not focusable — unchanged from round 1, not part of
this repair.)

### R-17-02 — every interactive target ≥24×24: **PASS**

Measured with data on every tab, at 1440 and 390 (the same selector as round 1:
native interactive elements plus `[role=button|tab|combobox]` and tabbable
elements inside `[data-router-shell]`).

| state | width | rendered controls | below 24×24 |
| --- | --- | --- | --- |
| Overview | 1440 | 11 | 0 |
| Models | 1440 | 11 | 0 |
| Routing (with a current decision) | 1440 | 7 | 0 |
| Activity (7 rows) | 1440 | 18 | **0** |
| Engine | 1440 | 14 | 0 |
| Activity (7 rows) | 390 | 18 | **0** |
| Overview editor open | 1440 / 390 | 16 | **0** |

The six round-1 violations and the two editor controls, re-measured:

| control | round 1 | round 2 |
| --- | --- | --- |
| `button.router-chip` "Last 24 h" / "All decisions" / "All gates" | 76.9×22 / 101.3×22 / 76.9×22 | **76.9×24 / 101.3×24 / 76.9×24** |
| `a.router-export` "csv" | 39.2×22 | **39.2×34** (min-height 24 plus the inline-flex padding) |
| `button.router-pager-button` "← Previous" / "Next →" | 57.2×12 / 34.3×12 | **57.2×24 / 34.3×24** |
| editor `button[aria-label="Close editor"]` | 13×14 | **24×24** |
| editor `input[type=range]` | 254×16 | **254×24** |

No horizontal overflow at 390: `document.documentElement.scrollWidth === innerWidth
=== 390` with the router page at its full 390 width (Activity and the editor-open
Overview both checked after a fresh load at 390). The round-1 observation persists
and is unchanged by this commit: on Engine one text node
(`span.router-footer-text`) still has its right edge at 409 (19px clipped by an
ancestor; the document itself does not scroll).

### R-17-04 — Escape and outside click close the editor: **PASS (narrowed scope)**, with residual finding

- **Escape** closes the editor from inside it (tested with focus on Cancel and on
  the range): popover 1 → 0. **PASS.**
- **Outside click inside the router shell** closes it: with the editor open, a real
  click on the page background (point 700,600 on a `span` inside
  `[data-router-shell]`) gives popover 1 → 0. **PASS — the round-1 defect is
  fixed.**
- Clicking **inside** the editor (the range) and clicking **the chip itself** do
  not close it (1 → 1), which is the right behaviour.
- A real click on the **DSH sidebar** (outside `[data-router-shell]`, point
  150,760 on `.kB3qhq_scrollArea`) leaves the editor open (1 → 1). The
  `router:close-editor` dispatch lives on the shell's root `onClick`, so clicks in
  the DSH chrome never reach it. See F-R2-01.
- Switching tabs while the editor is open closes it (1 → 0) and the tab switch
  works (Models selected).
- Settings sheet: Escape still closes it (`aria-expanded` true → false, panel
  hidden, focus on `button[aria-label="Router settings"]`). **PASS.**
- Focus is still not restored to the opener; the acceptance now carries that as
  F-17-01. Confirmed below.

### F-17-01 — focus return not delivered: **record confirmed accurate**

With the ref moved onto the chip builder, after a real chip click, Tab into the
popover, then Escape: popover 0, `document.activeElement` is **`BODY`**, and with
`HTMLElement.prototype.focus` instrumented **zero focus calls** occur (also zero
`focusin` events). DevTools session `mx1bktf7-k1` shows the command still runs:

```
seq3  Update            OpenEditor
seq4  SubscriptionStarted  document ["keydown"]
seq5  SubscriptionStarted  document ["router:close-editor"]
seq6  Update            CloseEditor
seq7  SubscriptionStopped  document ["keydown"]
seq8  SubscriptionStopped  document ["router:close-editor"]
seq9  CommandStarted    HtmlCommand.focus started
seq10 Update            EditorFocusReturned
seq11 CommandEnded      HtmlCommand.focus ended
```

So F-17-01's wording ("`HtmlCommand.focus(ref)` runs and ends without moving focus
(activeElement stays body)") matches what I observe. The tautological scene test is
gone.

### R-17-03 — semantics (regression check): **PASS, unchanged**

Live at this commit: 5 `[role=tab][aria-selected]` with roving tabindex and a
`[role=tabpanel]` carrying `aria-labelledby`; five real
`<progress aria-label="{Scope|Residency|Headroom|Floor|Fallback} escapes">` with
values once Routing has a decision; two real `<meter>` ("Local headroom",
"Concurrency ceiling"); `nav[aria-label="Activity pagination"]` with
`aria-current="page"`; Engine adapter `aria-pressed` true/false and no
`aria-current` on the adapter row (the only `aria-current` in the shell is the
pager's). No regression from the CSS changes.

## New / residual findings

| id | severity | finding |
| --- | --- | --- |
| F-R2-01 | medium-low | Outside-click dismissal only covers clicks that land inside `[data-router-shell]`. A real click on the DSH sidebar/top bar (outside the shell root) leaves the chip editor open (popover 1 → 1), although the page does subscribe to `router:close-editor` on the document while the editor is open. A document/window-level pointer listener, or dispatching from a capture listener, would close the remaining gap. If the intended scope is "any outside click", this is a residual R-17-04 acceptance gap; if the scope is "outside the editor, within the router page", it is met |
| O-R2-01 | info | The export link measures 34px tall, not the 24px its `min-height` implies (inline-flex + padding), so the repair is correct in effect but the recorded value would be 34 |
| O-R2-02 | info | Unchanged from round 1 and out of this repair's scope: the Engine adapter chips are `role=button` spans with `tabIndex -1` (announced as buttons, not keyboard operable); DSH chrome outside the shell still shows the vendor blue ring |

## Round-2 limitation

The outside-click test used real CDP mouse events at 1440; the DSH sidebar click
point was chosen in empty sidebar space (`.kB3qhq_scrollArea`) so no navigation was
triggered. The instance and browser were mine (52273 / 9341, fresh profile), not
the lead's 52271.

---

# Round 3 — commit `fdbfa72` (F-R2-01 fix + post-review corrections)

Independent verifier: `run17-verifier` (same verifier, still not the author).
Verdict: **PASS** — F-R2-01 fix confirmed; R-17-01 no regression; R-17-02 no
regression; R-17-03 segment semantics as corrected; gates green.

Commit verified: `fdbfa727de5de94c8e89464c97d3c21c31f3ee3d` (HEAD, tree clean). The
document-level outside-click listener landed in `6093a93`; `fdbfa72` carries the
record/scope corrections (segment role reverted, one focus rule, honest S6
attribution). Both are covered by this round.

## Environment (round 3)

| item | value |
| --- | --- |
| repo / commit | `/Users/erik/DEV/dsh-local-router` @ `fdbfa72` (HEAD, tree clean) |
| node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | **port 52273**, profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/router-r17-verify3`, `OMLX_*` unset |
| browser | headless Chrome 158.0.8127.89, CDP 9341, fresh profile `/tmp/r17-chrome3` |
| activity data | 7 rows seeded into `/tmp/router-r17-verify3/ledger/ledger.jsonl` (`r17v3-0`…`r17v3-6`) via the documented startup load; with them Routing renders a current decision and the five escape bars |
| devtools server | not used this round (no requirement needed it) |

## Gates (round 3)

| gate | result |
| --- | --- |
| tsc source | `tsc-source-exit=0` |
| tsc test | `tsc-test-exit=0` |
| full suite | `tests 295 / pass 295 / fail 0` |
| client build | `wrote …/index.js 2314247 chars, 68091 lines`; `git status --porcelain` empty afterwards → committed bundle current/reproducible |
| run state | `valid` (S6 done, S7 in_progress) |
| paper sync | `paper matches run.json (23 nodes)` |
| scene files | `22/22` (`Overview.scene.test.ts` + `EvidencePages.scene.test.ts`) |

## F-R2-01 — outside click from the DSH chrome: **PASS**

Real CDP mouse events, editor opened by a click on the tps chip:

| click | point / element | editor before → after |
| --- | --- | --- |
| **DSH sidebar** (the round-2 failure) | 150,760 on `.kB3qhq_scrollArea`, outside `[data-router-shell]`, not editor/chip | popover **1 → 0** |
| inside the editor | range input, `[data-router-editor]` | 1 → 1 (correctly stays open) |
| the chip itself | `.router-chip` | 1 → 1 (correctly stays open) |
| router page background | `div` inside `[data-router-shell]` | 1 → 0 |
| Escape | — | 1 → 0 |
| a tab while open | Models tab | editor closes **and** the tab switches (Models selected) |
| settings sheet | gear → Escape | opens; Escape closes, focus on `Router settings` — no regression |

The new listener is a document `click` (added/removed with the page's `useEffect`)
that dispatches `router:close-editor` unless the target is inside
`[data-router-editor]` or is a `.router-chip`; the page subscribes with
`onCustomEvent` only while the editor is open. No interference observed: opening
by chip, clicking the chip again, the range, the page background, tabs and the
settings sheet all behave as above.

## R-17-01 — focus language regression: **PASS (no regression)**

Real Tab presses across all five tabs; **32 focused shell controls**, one distinct
outline set: `solid 2px rgb(17, 17, 17)` with `outline-offset: 2px`.
The controls that previously relied on the deleted `EvidencePages.ts` rule all
still show it: `.router-button` (Retry / Test connection / Save), `.router-chip`
(filters), `.router-model-button`, `.router-pager-button`, `.router-export`,
`.router-input`, plus the shell tabs/actions, UI SDK select triggers and the
editor's Close/range/Save/Cancel.

Source check: exactly one `outline:` declaration remains in the shipped page CSS
(`RouterPage.ts:176`, the grouped `[data-router-shell] …:focus-visible` rule);
`EvidencePages.ts:278` is now a comment pointing at it. No `.router-filter`
elements exist in the UI, and `.router-segment-button` remains dead CSS that is no
longer part of the focus rule — both unchanged from round 2.

Scope note: with the page-local rule gone, any page mounted *outside*
`[data-router-shell]` would fall back to the UA ring. Every live mount is inside
the shell, so R-17-01 (scoped to the shell) holds; worth remembering if a settings
slot ever renders these pages.

## R-17-02 — target sizes regression: **PASS (no regression)**

| state | width | rendered controls | below 24×24 |
| --- | --- | --- | --- |
| Overview | 1440 | 11 | 0 |
| Models | 1440 | 11 | 0 |
| Routing (with a current decision) | 1440 | 7 | 0 |
| Activity (7 rows) | 1440 | 18 | 0 |
| Engine | 1440 | 11 | 0 |
| Activity (7 rows) | 390 | 18 | 0 |

Editor open: Close **24×24**, range **254×24**, Save 49.2×28, Cancel 60.8×28 — the
same at 1440 and 390, 0 below. Filter chips still 24 tall. At 390
`document.documentElement.scrollWidth === innerWidth === 390` with the shell at
390.

## R-17-03 — segment semantics (as corrected): **PASS**

`div[role=group][aria-label="Engine adapter"]` holds three `span.router-segment-chip`:

| chip | role | aria-pressed | data-current | data-future | tabIndex | text |
| --- | --- | --- | --- | --- | --- | --- |
| oMLX | none | none | true | — | -1 | "oMLX · current" |
| mtplx | none | none | false | true | -1 | "mtplx · later" |
| mlx-serve | none | none | false | true | -1 | "mlx-serve · later" |

Zero elements with `role=button` / `[aria-pressed]` inside the group; no
`aria-current` on the adapter row (the only `aria-current` in the shell is the
pager's `page`). R-17-03's "segments expose their selected state" is met by the
visible "current"/"later" text inside a labelled group, which is the appropriate
form for non-interactive chips — the round-1 defect (role=button on
non-focusable spans) is gone and is recorded as F-17-03 (info).

The rest of R-17-03 is unchanged: 5 `[role=tab][aria-selected]` + a
`[role=tabpanel]` with `aria-labelledby`; five real
`<progress aria-label="{Scope|Residency|Headroom|Floor|Fallback} escapes">` with
values (1/2, 1/2, 2/2, 2/2, 1/2); two real `<meter>` ("Local headroom",
"Concurrency ceiling"); `nav[aria-label="Activity pagination"]` with
`aria-current="page"` ("Page 1 of 2"). The renamed scene test
(`scene: the engine adapter row names its current entry and is a labelled group`)
asserts `data-current="true"`, the "current" text and `role=group`, and passes.

## Record note for the lead

`run.json` still carries the pointer that the F-R2-01 fix "needs a third verifier
round before this reads 'verified' at HEAD", and the S6 audit row says
"lead (self-verified, not the verifier)". Both were accurate at commit time; this
round supplies the missing verification, so `verification.verdict`/`note` and the
S6 audit row can now name round 3. Nothing else in the record contradicts what I
measured.

## Round-3 limitation

A transient client route reset was observed once while opening the page (the DSH
session view replaced the Router page with no click of mine); I reopened it and
every test above ran on the live Router page. It did not reproduce in the rest of
the round.

---

# Round 4 — commit `ddcc50d` (F-17-01 focus return)

Independent verifier: `run17-verifier` (same verifier, still not the author).
Verdict: **PASS** — focus return to the opening chip works on both the Escape and
the outside-click paths; the no-regression list holds; gates green. One new
interaction side effect is recorded as F-R4-01.

Commit verified: `ddcc50d6996d215e83059633c1d1e11143a3ff92` (HEAD, tree clean).
Mechanism as described: `CloseEditor` runs `AnnounceEditorClosed`, which
dispatches `router:editor-closed` with `{detail:{key}}` on the document and sends
`EditorFocusReturned`; the shell's document listener focuses
`[data-router-shell] [aria-label="Edit <key>"]`. The old `HtmlCommand.focus` call
and the chip refs are gone.

## Environment (round 4)

| item | value |
| --- | --- |
| repo / commit | `/Users/erik/DEV/dsh-local-router` @ `ddcc50d` (HEAD, tree clean) |
| node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | **port 52311** (52273/52275 were taken), profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/router-r17-verify4`, `OMLX_*` unset |
| browser | headless Chrome 158.0.8127.89, CDP 9341, fresh profile `/tmp/r17-chrome4` |
| activity data | 7 rows seeded into `/tmp/router-r17-verify4/ledger/ledger.jsonl` (`r17v4-0`…`r17v4-6`) via the documented startup load |

## Gates (round 4)

| gate | result |
| --- | --- |
| tsc source | `tsc-source-exit=0` |
| tsc test | `tsc-test-exit=0` |
| full suite | `tests 296 / pass 296 / fail 0` (the new announcement test included) |
| client build | `wrote …/index.js 2310427 chars, 67967 lines`; `git status --porcelain` empty afterwards → committed bundle current/reproducible |
| run state | `valid` (S7 in_progress; nextAction still says "reviewer APPROVE at fdbfa72, verifier round 3 PASS") |
| paper sync | `paper matches run.json (23 nodes)` |
| scene files | `23/23` (`Overview.scene.test.ts` + `EvidencePages.scene.test.ts`), incl. `scene: closing the editor announces the key so the shell can restore focus` |

## F-17-01 — Escape restores focus to the chip: **PASS**

Real click on the tps chip (focus lands on the chip), one real Tab (focus on
`button[aria-label="Close editor"]`), then a real Escape. `HTMLElement.prototype.focus`
was instrumented and its log reset immediately before the key press:

| observation | value |
| --- | --- |
| popover | 1 → 0 |
| `document.activeElement` | `BUTTON`, `aria-label="Edit floorTps"`, class `router-chip` |
| `focus()` calls after reset | **1**, argument `Edit floorTps` |
| `focusin` events | 1, target `Edit floorTps` |

The focus therefore comes from the shell's restore, not from the earlier click.

## F-17-01 — outside-click path: **PASS**

With the editor open and focus inside it (range), a real click on the page
background (700,600, a `span` inside the shell, not editor/chip): popover 1 → 0,
`document.activeElement` = `button.router-chip[aria-label="Edit floorTps"]`, one
instrumented `focus()` call for `Edit floorTps`. The same holds for the DSH sidebar
click (150,760 on `.kB3qhq_scrollArea`, outside the shell): 1 → 0 and focus on the
chip. Escape at 390 also restores to the chip (spot-check).

## No-regression check: **PASS**

| item | result |
| --- | --- |
| outside click from the DSH sidebar closes the editor | 1 → 0, focus to the chip |
| click inside the editor keeps it open | 1 → 1, focus stays on the range |
| click on the chip keeps it open | 1 → 1, focus on the chip |
| settings sheet returns focus to its toggle | clean path: opens (`aria-expanded=true`, panel visible), Escape closes it and focus is `button[aria-label="Router settings"]` — PASS |
| one focus ring | 22 distinct focused shell controls across five tabs → one distinct outline: `solid 2px rgb(17,17,17)`, offset 2px |
| 0 controls below 24×24 | 1440: Overview 11, Models 11, Routing 7, Activity 18, Engine 11 rendered — 0 below; 390: Activity 18 rendered, 0 below, `scrollWidth = innerWidth = 390`; editor controls 24×24 / 254×24 / 49.2×28 / 60.8×28 |

The one new behaviour found while checking the settings path is F-R4-01 below. It
does not contradict the listed checks (the clean settings path passes), but it is a
real interaction side effect of the new focus restore and should be a recorded
follow-up.

## New finding

| id | severity | finding |
| --- | --- | --- |
| F-R4-01 | medium-low | **The focus restore steals focus from the control the user clicked to dismiss the editor.** With the chip editor open, a real click on the settings gear makes the sheet open and immediately close: `aria-expanded` goes `true → false`, and the focus log is `Router settings → Edit floorTps` (the settings popover closes when focus leaves it — verified directly: opening settings and calling `chip.focus()` sets `aria-expanded=false`). A second click is needed to open settings. Same class on the Main scope select: the editor closes and its listbox opens, but focus is pulled to the chip, so the listbox cannot be keyboard-driven. The restore should probably run only for a keyboard (Escape) dismissal, or be skipped when the click target is itself a focusable control. Escape dismissal, the page-background click and the sidebar click are all correct |

| id | severity | note |
| --- | --- | --- |
| O-R4-01 | info | The restore selector `[aria-label="Edit <key>"]` matches only the floorTps chip in the live page: the Main scope / Main model statement chips are UI SDK selects labelled "Main scope" / "Main model" and never open the popover editor, so no other key is reachable today. If those editors ever become reachable, the restore needs matching labels |
| O-R4-02 | info | The new scene test asserts that the announcement command is resolved and the editor closes; it does not (and cannot, without mounting the shell) assert that the chip receives focus. That integration is covered by this live round |

## Record note

`run.json`'s `nextAction` still reads "reviewer APPROVE at fdbfa72, verifier round 3
PASS; Erik approval pending" and its `verification.note` still says the F-R2-01 fix
needs a verifier round; both are stale after this round (F-17-01 is now verified
delivered). F-17-01's follow-up entry (and the F-R2-01 refusal) can be closed, with
F-R4-01 added as the remaining interaction follow-up.

## Round-4 limitation

The chip editor popover overlays the statement below it, so one early probe aimed at
the "Main model" trigger actually hit the popover (the click target was a `DIV`
inside `[data-router-editor]`); every assertion above was taken from an
`elementFromPoint`-checked, unobstructed target.

---

# Round 5 — commit `d5585ed` (F-R4-01: restore focus only on a keyboard dismissal)

Independent verifier: `run17-verifier`. Verdict: **PASS** — F-R4-01 fixed on both
named paths; Escape still restores to the chip; outside/inside/chip clicks behave
as before; gates green.

Commit verified: `d5585ed0d0ed8e1fab900e3fd2b89065e54c1e06` (HEAD, tree clean).
Mechanism as described: `CloseEditor` now only evolves the editor closed (pointer
dismissal keeps focus where the user clicked); the Escape subscription sends the
new `ClosedEditorWithEscape`, which closes the editor and runs
`AnnounceEditorClosed`, so the shell restores focus only on a keyboard dismissal.

## Environment (round 5)

| item | value |
| --- | --- |
| repo / commit | `/Users/erik/DEV/dsh-local-router` @ `d5585ed` (HEAD, tree clean) |
| node | v24.21.0 (same runtime) |
| DSH instance | **port 52317**, profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/router-r17-verify5`, `OMLX_*` unset |
| browser | headless Chrome 158.0.8127.89, CDP 9341, fresh profile `/tmp/r17-chrome5` |
| activity data | 7 rows seeded (`r17v5-0`…`r17v5-6`) via the documented startup load |

## Gates (round 5)

| gate | result |
| --- | --- |
| tsc source | `tsc-source-exit=0` |
| tsc test | `tsc-test-exit=0` |
| full suite | `tests 296 / pass 296 / fail 0` |
| client build | `wrote …/index.js 2310773 chars, 67972 lines`; `git status --porcelain` empty afterwards |
| run state | `valid` |
| paper sync | `paper matches run.json (23 nodes)` |

## F-R4-01 — pointer dismissal keeps focus: **PASS**

With the chip editor open (real click on the tps chip), a real click on the
settings gear (hit confirmed: `button[aria-label="Router settings"]`, not inside
the editor):

| observation | value |
| --- | --- |
| editor popover | 1 → 0 (closed) |
| settings sheet | `aria-expanded=true`, panel visible — **stays open** (was `true → false` at `ddcc50d`) |
| focus after the click | the settings toggle itself (`button.router-shell-settings-action`), **not** the chip |
| instrumented focus() calls | 1, the settings toggle |

Then Escape closes the sheet and returns focus to `Router settings` — the clean
settings path is unchanged.

Main scope select (unobstructed, elementFromPoint checked): with the editor
open, a real click on the select closes the editor **and** the listbox opens with
focus on the select trigger (`button[aria-label="Main scope"]`, 2 visible popups,
zero focus() calls) — the round-4 "editor closes, focus pulled to the chip"
behaviour is gone.

## Escape focus return: **PASS**

Real chip click → one real Tab (focus on `Close editor`) → real Escape:
popover 1 → 0, `document.activeElement` = `button.router-chip[aria-label="Edit floorTps"]`,
**one** instrumented focus() call for `Edit floorTps` — the keyboard path
still restores to the chip.

## No regression

| item | result |
| --- | --- |
| outside click on the page background | popover 1 → 0; focus stays where clicked (`BODY` for the span hit), zero focus() calls — no restore on a pointer dismissal |
| DSH sidebar click | popover 1 → 0; focus stays where clicked (`BODY`), zero focus() calls |
| click inside the editor | 1 → 1, stays open |
| click on the chip | 1 → 1, stays open |

The Escape-only restore is exactly the scope the round-4 finding asked for;
everything else from rounds 3-4 (one focus ring, 0 below 24x24, settings sheet
behaviour) is unchanged and was not re-swept this round.

## Round-5 limitation

Short round as requested: the full five-tab focus-ring and target-size sweeps from
rounds 3-4 were not repeated; the change only touches the CloseEditor/Escape
wiring, which was exercised directly.

