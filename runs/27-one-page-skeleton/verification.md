# Run 27 — one-page-skeleton · independent verification (S6)

Verifier: **ver27** (not the author, not the lead). Round 1 (2026-11-29T17:17Z,
tree **d6be7dd**) returned "pass with findings"; **round 2** (re-verification at
2026-11-29T17:41Z, repair **91618e7**, HEAD 8ad6caa) closes all three findings.

Verdict (round 2): **verified.** All five tabs share the frame; at 1440 the
footer is still one line; at 390 Engine is 390/390 with both footer labels fully
visible on two wrapped lines (no clipping); the rail is proven with rows and
still ends exactly on the footer (1408/1408); the suite is 345/345 through the
fixed script with the three guards running inside it; and the repaired
`verify-ui` harness produces the rail, sessions and mobile it previously could
not. The round-1 record is kept below for history.

| Acceptance item | Round 2 |
|---|---|
| All five tabs share the frame at 1440 | **pass** — 32px gutter on all five, one visible frame, footer right 1408 everywhere |
| No content-box overflow at 1440 or 390 | **pass** — Engine@390 frame now 390/390, footer wraps to 2 lines, spans not clipped; body 390/390 on all five |
| verify-ui report attached | **pass** — verifier-run report: ledgerRows 5, empty false on Routing/Activity/Engine, Routing rail 357.3/1408, 18 DevTools sessions, mobile populated |

## Round 1 record (d6be7dd)

## Environment

| Fact | Value |
|---|---|
| Instance | fresh `dsh --profile router-test --no-open --port 52330` |
| Data dir | `DSH_ROUTER_DATA_DIR=/tmp/r27v` (rm -rf'd first), `OMLX_*` unset |
| DevTools | already up on 4774 with `--dispatch` (pid 82978) |
| Browser | headless Chrome, CDP 9390, fresh `--user-data-dir` |
| Page flag | `localStorage.routerDevtools = "1"`, then reload |
| Ledger | 4 seeded rows in `/tmp/r27v/ledger/ledger.jsonl` |
| Node | bundled runtime `.../dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` (no `node` on PATH) |

The seeded rows use the host's real schema (`packages/plugin/lib/host.js`
`validateRow`, read by `packages/plugin/lib/index.js` `loadLedgerRows`):
`omlxRequestId: null` and `agentId: null` are **required keys**. Rows without
them are rejected as `{ invalid: true }` and silently dropped — this is why the
lead's instances showed an empty Routing page (see F-V27-03).

## Commands

```bash
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
cd /Users/erik/DEV/dsh-local-router
rm -rf /tmp/r27v
$NODE docs/assets/runs/27-one-page-skeleton/verify/boot.mjs --port 52330 --cdp 9390
$NODE docs/assets/runs/27-one-page-skeleton/verify/measure.mjs            # 1440 + 390, report.json
$NODE docs/assets/runs/27-one-page-skeleton/verify/probe.mjs              # engine overflow + footer captures
$NODE docs/assets/runs/27-one-page-skeleton/verify/probe-engine-footer.mjs
$NODE docs/assets/runs/27-one-page-skeleton/verify/devtools-evidence.mjs  # get_state -> dispatch -> wait -> diff_state

# gates
$NODE node_modules/typescript/bin/tsc -p tsconfig.json                 # 0
$NODE node_modules/typescript/bin/tsc -p tsconfig.test.json           # 0
$NODE scripts/build-client.mjs                                         # byte-identical
$NODE --experimental-strip-types --test <package.json test list>      # 329/329
$NODE --experimental-strip-types --test <all 33 test files>            # 344/344
$NODE scripts/run-state.mjs runs/27-one-page-skeleton/run.json        # valid
$NODE scripts/paper-sync.mjs check runs/27-one-page-skeleton/run.json # 8 nodes
```

## 1. Ledger rows are present and the Routing page renders them

The seed reached the server model, not just the file:

```
GET /api/router/activity  -> 200, rows = 4
GET /api/router/routing   -> 200, total = 4, current = verify-27-4, policyRev = 1
Routing page text         -> "Current decision", "verify-27:4",
                             "Remote · deepseek-flash", "Escapes · 2 of 4 · 50%"
```

`.router-rail` exists on Routing (it is only rendered when rows exist).
Capture: `routing-1440.png`.

## 2. The frame at 1440 (viewport 1440×900)

One **visible** frame per tab (three mounted, two hidden by the tab wrapper —
`visibleFrames = 1` on every tab).

| Tab | variant | padding-left | frame width | content right | footer right | rail/detail right | body overflow | frame overflow |
|---|---|---|---|---|---|---|---|---|
| Overview | railless | **32px** | 1160 | 1408 | 1408 | — | no | no |
| Models | split | **32px** | 1160 | 1408 | 1408 | detail 1408 | no | no |
| Routing | split | **32px** | 1160 | 1408 | 1408 | **rail 1408** | no | no |
| Activity | split | **32px** | 1160 | 1408 | 1408 | rail 1408 | no | no |
| Engine | railless | **32px** | 1160 | 1408 | 1408 | — | no | no |

- Computed `padding-left` is byte-identical `32px` on all five tabs; the footer
  right edge is 1408 on all five (frame 1440 - 32 gutter).
- Routing rail: `getBoundingClientRect().right = 1408`, footer right = 1408,
  **delta 0px** (`railOk: true`). Rail width 357.34, main width 714.66.
- Split grid computed: `grid-template-columns: 714.656px 357.344px`, gap 24px —
  a 2.0 ratio = the canonical 8/4 tracks (787/393 normalised), no px basis.
- Capture with footer under the rail: `routing-footer-1440.png`.

## 3. The frame at 390 (viewport 390×844)

| Tab | padding-left | frame width | page-body grid | body scrollW/clientW | frame scrollW/clientW |
|---|---|---|---|---|---|
| Overview | **20px** | 390 | — (railless) | 390/390 | 390/390 |
| Models | **20px** | 390 | `350px` (one track) | 390/390 | 390/390 |
| Routing | **20px** | 390 | `350px` (one track) | 390/390 | 390/390 |
| Activity | **20px** | 390 | `350px` (one track) | 390/390 | 390/390 |
| Engine | **20px** | 390 | — (railless) | 390/390 | **409/390** |

- Gutter is 20px on all five tabs and the split tabs collapse to a **single
  column** (350px = 390 - 2×20).
- No body/document horizontal overflow on any tab at 390
  (`scrollWidth == clientWidth == 390`).
- **Engine at 390 overflows its own frame box**: frame `scrollWidth = 409` vs
  `clientWidth = 390`. Cause: the frame footer's right label
  (`.page-frame-footer-text`, `white-space: nowrap`) ends at x=409.3 while the
  frame ends at 390. The shell clips it, so the page does not scroll. Details in
  F-V27-01. Capture: `engine-footer-390.png` (label clipped after "rea").

## 4. Bundle literals

```
width: 340px        -> 0
width: 264px        -> 0
flex: 0 0 328px     -> 0
flex: 0 0 760px     -> 0
any "328px"         -> 0
```

## 5. DevTools evidence (get_state -> dispatch -> wait -> diff_state)

Session **`mx23n6qb-k1`**, instance **0**, path **/Overview** (connected and
controllable immediately after a fresh mount):

| Step | Result |
|---|---|
| `get_state` | `at=3`, `model.editor = null` |
| `dispatch` `[{"_tag":"OpenEditor","key":"floorTps","value":"50"}]` | `{"outcomes":[{"_tag":"Updated","seq":4}],"applied":1,"of":1}` |
| `wait` `{since:3, timeout:8000}` | `{"settled":true,"last":10}` |
| `get_state` | `at=10`, `model.editor = {"key":"floorTps","draft":"50"}` |
| `diff_state` `{seq:4, from:3}` | `changed ["editor"]: null -> {"key":"floorTps","draft":"50"}` |
| `get_entry` seq 4 | `Update`, `source: Dispatch`, message `OpenEditor` |
| Visual cross-check | `overview-editor-1440.png`: the Floor editor popover is open at **50 tps** |

The sequence is 3 → 4 (Update) → 5–9 (Commands) → 10. Raw record:
`devtools.json`.

Note: the server drops a session's control socket when the tab remounts, so the
dispatch must target the session that is live right after a fresh mount; a
stale session reports `connected: false, controllable: false` and refuses
dispatch. This is a DevTools characteristic, not a Run 27 regression.

## 6. Gates (run by the verifier)

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` | **0 errors** |
| `tsc -p tsconfig.test.json` | **0 errors** |
| `scripts/build-client.mjs` | wrote 2,313,607 chars; sha256 **50e073f4b994f78d2f571161299f4d3ea32298f287e9981633bfa528b7f3be66** before **and** after — byte-identical to the committed bundle, `git diff` empty |
| full suite via `package.json` | **329 tests, 329 pass, 0 fail** (`tail`: `pass 329, fail 0`) |
| all 33 test files (3 unlisted) | **344 tests, 344 pass, 0 fail** |
| `run-state.mjs runs/27-one-page-skeleton/run.json` | **valid** (S1/S2A/S2B done 1/1, S3 in_progress) |
| `paper-sync.mjs check ...` | **paper matches run.json (8 nodes)**, exit 0 |

The 15-test gap is F-V27-02: `packages/ui/src/PageFrame.test.ts` (2),
`scripts/bundle-literal.test.mjs` (1) and `scripts/ui-evidence.test.mjs` (12)
are not in the `test` script. Run separately they all pass. The run's own
evidence (E-27-03) claims 342 — neither 329 nor 344.

## Acceptance items

1. **All five tabs share the frame in a live 1440 capture — PASS.** One visible
   frame each; computed padding-left 32px identical; footer right 1408
   identical; the frame is the only page box on every tab.
2. **No tab overflows its content box at 1440 or 390 — PASS at body level, one
   strict exception.** Body/document scrollWidth == clientWidth on all five
   tabs at 1440 and 390. At 390 the Engine frame's own content box overflows
   (frame 409 vs 390; footer label) — F-V27-01. If the item is read strictly,
   Engine@390 does not meet it.
3. **verify-ui report attached — PASS, weak.** The file
   `docs/assets/runs/27-one-page-skeleton/verify-ui/report.json` exists, but its
   seeded rows were rejected (F-V27-03), it records no gutter/rail numbers, and
   `mobile` is empty because the harness writes the report before its 390 pass.
   This verification supplies the measurements that report lacks.

## Findings

- **F-V27-01 (medium) — Engine@390 footer overflows the frame box.** The frame
  footer's two `.page-frame-footer-text` spans are `white-space: nowrap` and
  `justify-content: space-between` with no shrink/wrap: on Engine the left label
  is long ("snapshot 17:16 · local backend oMLX 0.8.3"), so the right label ends
  at x=409.3 while the frame is 390 wide (frame `scrollWidth 409` >
  `clientWidth 390`; content right 370). The shell clips it, so there is no body
  scrollbar, but the label is visibly cut ("rea…")*. Repro:
  `probe-engine-footer.mjs` → `probe-engine-footer.json` + capture
  `engine-footer-390.png`. Fix belongs in `PageFrameCss`: allow the footer to
  wrap or shrink/ellipsis at narrow widths (e.g. `flex-wrap: wrap` +
  `min-width: 0` + `overflow: hidden` or a media rule).

  * The capture also has the Effect UI DevTools badge (opt-in, bottom-right) over
  that corner; the 409.3px DOM measurement is independent of the badge.

- **F-V27-02 (medium) — the new guards are not in the suite.** `package.json`'s
  `test` list omits `packages/ui/src/PageFrame.test.ts` (R-27-02/R-27-03's source
  guard) and `scripts/bundle-literal.test.mjs` (R-27-03's built-bundle guard),
  plus `scripts/ui-evidence.test.mjs`. They exist and pass (15 tests) but
  `pnpm test` never runs them: 329 by script, 344 when all files are passed
  explicitly. R-27-02/03 claim these as their named tests, so the requirement is
  only covered if the files are wired in. The run's E-27-03 count (342) matches
  neither number.

- **F-V27-03 (medium) — `scripts/verify-ui.mjs` cannot show a rail.** Its seed
  rows omit `omlxRequestId` and `agentId`; `validateRow` (host.js) rejects any
  row whose those keys are not null/string, and `loadLedgerRows` (index.js:368)
  drops failures silently. So its "5 seeded rows" render nothing (the lead's
  E-27-06 note "no ledger rows" is this bug), and the two-pane split is never
  exercised. Two smaller defects in the same harness: `report.json` is written
  before the 390 pass, so `mobile: {}` is always empty; and its DevTools
  `list_sessions` POST sends no MCP session header, so the report records
  `"MCP-Session-Id header is required"` instead of sessions. Fix: add
  `omlxRequestId: null, agentId: null` (and a valid `surface`) to the seed, move
  the report write after the 390 pass, and use an initialize/session-header
  helper (as `scripts/devtools-mcp-call.mjs` does).

## Captures (docs/assets/runs/27-one-page-skeleton/verify/)

1440: `overview-1440.png`, `models-1440.png`, `routing-1440.png`,
`activity-1440.png`, `engine-1440.png`, `routing-footer-1440.png`,
`overview-editor-1440.png`.
390: `overview-390.png`, `models-390.png`, `routing-390.png`,
`activity-390.png`, `engine-390.png`, `routing-footer-390.png`,
`engine-footer-390.png`.
Data: `report.json`, `probe.json`, `probe-engine-footer.json`,
`devtools.json`. Harnesses: `boot.mjs`, `measure.mjs`, `probe.mjs`,
`probe-engine-footer.mjs`, `devtools-evidence.mjs`.

## Limits of this verification

- The frame's below-the-fold footer was captured by `scrollIntoView` on the
  shell's inner scroll container (`.PIRFFq_centerCol`); `captureBeyondViewport`
  alone does not page the shell, so there is no single full-page image.
- The DevTools dispatch used `OpenEditor` (the task's example), which opens the
  editor but does not POST a policy write; the policy-write path is not part of
  this run's acceptance.
- The 390 content-box overflow is clipped by the DSH shell; I did not test a
  real device or a different shell chrome.
- Headless Chrome only; no manual browser session.

## Independence

I did not author Run 27 and did not see the lead's working notes. All numbers
above are from my own instance, my own Chrome, and my own scripts; the gates were
re-run on tree d6be7dd (working tree otherwise clean except this verification's
new untracked evidence).

## Round 2 — re-verification (repair 91618e7)

Re-verified on a **new** fresh instance: port 52330, `/tmp/r27v` rm -rf'd again,
CDP 9390, `OMLX_*` unset, DevTools 4774 `--dispatch`, 4 schema-valid seeded
rows. Commands:

```bash
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
rm -rf /tmp/r27v
$NODE docs/assets/runs/27-one-page-skeleton/verify/boot.mjs --port 52330 --cdp 9390
$NODE docs/assets/runs/27-one-page-skeleton/verify/measure.mjs              # five tabs, 1440 + 390
$NODE docs/assets/runs/27-one-page-skeleton/verify/probe-footer-round2.mjs  # footer at 1440 and 390
$NODE scripts/verify-ui.mjs --run runs/27-one-page-skeleton/run.json --port 52340 --cdp 9400
$NODE node_modules/typescript/bin/tsc -p tsconfig.json && $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json
$NODE scripts/build-client.mjs
# the exact package.json test body (pnpm is not on this agent's PATH):
export PATH=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH
sh -c "$(python3 -c 'import json;print(json.load(open("package.json"))["scripts"]["test"])')"
```

### F-V27-01 — CLOSED

Engine at 390 after the fix: frame **scrollWidth 390 == clientWidth 390**
(was 409/390), footer `flex-wrap: wrap`, **two lines**, height 81, content right
370.

| 390 Engine footer span | left | right | width | scrollW/clientW | ellipsized |
|---|---|---|---|---|---|
| "snapshot 17:37 · local backend oMLX 0.8.3" | 20 | 266.84 | 246.84 | 247/247 | no |
| "read-only · five tabs" | 20 | 146.44 | 126.44 | 126/126 | no |

`clipped: []`, `allSpansWithinFrame: true` — the right label is **fully
visible** (wrapped onto its own second line), not clipped, and the ellipsis
rule is present but not triggered at this text length. Capture:
`engine-footer-390-round2.png`.

At 1440 Engine and Routing the footer is unchanged: `flex-wrap: nowrap`,
`lines: 1`, frame 1160/1160, spans end 558.84/1408 and 468.55/1408,
`clipped: []`. Captures: `engine-footer-1440-round2-engine.png`,
`engine-footer-1440-round2-routing.png`. The rest of the round-1 numbers
reproduce exactly: 32px gutters, rail right 1408 (delta 0), grid
714.656px/357.344px gap 24, 20px gutter and one 350px track at 390.

### F-V27-02 — CLOSED

`package.json` now runs
`node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*" | sort)`.
I executed exactly that body (with the runtime node first on PATH):

- **33 test files** discovered, including `packages/ui/src/PageFrame.test.ts`,
  `scripts/bundle-literal.test.mjs`, `scripts/ui-evidence.test.mjs`.
- **345 tests, 345 pass, 0 fail** (the old explicit list gave 329).
- The guards ran inside that same run: "the frame footer wraps and shrinks at
  narrow widths" ×1, "content CSS defines no page frame, gutter, width or rail
  layout" ×1, "the built client bundle carries no fixed rail width" ×1, plus the
  ui-evidence checks.
- tsc 0/0; `scripts/build-client.mjs` byte-identical at the new bundle sha256
  `74560c50efe64051f8160f5821a1063fa0c58fa8403ee1ce62b106f5ee68c6f3`; the four
  rail/detail literals remain 0 matches.

### F-V27-03 — CLOSED

Verifier-run `scripts/verify-ui.mjs --run ... --port 52340 --cdp 9400`:
`PASS — three tabs rendered on a new instance`; the served client contains the
committed bundle at offset 1719798. `report.json` now has:

| Field | Value |
|---|---|
| ledgerRows | 5 |
| results.Routing | clicked true, rail `{width: 357.3, right: 1408}`, empty **false** |
| results.Activity | clicked true, empty **false**, rail 0 (see below) |
| results.Engine | clicked true, empty **false**, rail 0 (no rail; see below) |
| devtools | flag "1", sessionCount **18**, sessionId `mx2458b1-kd`, real MCP payload (`{"result":[…18 sessions]}`) |
| mobile | Routing/Activity/Engine populated, each 390/390 `overflows: false` |
| buildChecks / failures / consoleErrors | `[]` / `[]` / `[]` |

The **Activity (and Engine) rail reads 0** because the harness locator
`document.querySelector('.router-rail, .router-detail')` returns the first match
in *document order*: tabs stay mounted, so when Activity is active the first
match is Routing's hidden rail (Engine has no rail). This is a harness
evidence-display quirk (recorded as F-27-03, low), **not an app layout defect**:
my CDP measurement of Activity's own `.router-rail` is right 1408 / width
357.34 at 1440 (round 1), and `measure.mjs` shows no overflow at 390. It does
not affect the acceptance item, which requires an attachable report with the
Routing rail; that now exists. Low follow-up: scope the locator to the visible
`[data-page-frame]`.

### Round 2 gates

run-state and paper-sync were re-run after the run.json update and are recorded
in E-27-18 (valid; 8 nodes). Round-2 artifacts: `probe-footer-round2.mjs`,
`probe-footer-round2.json`, `engine-footer-390-round2.png`,
`engine-footer-1440-round2-*.png`, and the regenerated
`verify-ui/report.json` + captures from the verifier-run harness. The round-1
tab captures in `verify/` were re-taken on the repaired tree by the same
`measure.mjs`; `engine-footer-390.png` remains the pre-fix round-1 finding
capture.
