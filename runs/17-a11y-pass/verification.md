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
