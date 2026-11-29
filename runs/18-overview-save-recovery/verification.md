# Run 18 — independent verification (18-overview-save-recovery)

- **Verifier:** run18-verifier (independent subagent; not the author)
- **Commit under test:** `d225111` ("fix(run18): save recovery, honest API errors, draft validation and tab keep-alive (#T-022)")
- **Date:** 2026-11-29
- **Verdict:** **VERIFIED** for the behaviour of R-18-01…R-18-04, with one traceability discrepancy (R-18-04's named test does not exist — see §5).

## 1. Environment (my own, not the lead's)

| Piece | Value |
|---|---|
| Repo | `/Users/erik/DEV/dsh-local-router`, HEAD `d225111` + uncommitted run.json/paper-snapshot.json (S3→S4 update) |
| Node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | `DSH_ROUTER_DATA_DIR=/tmp/router-r18-verify2`, `--profile router-test --no-open --port 52262`, `OMLX_*` unset (no OMLX variables exist in this environment) |
| DSH token file | printed by the CLI at start: `http://127.0.0.1:52262/?token=q8BNBU…` |
| DevTools server | already running on `127.0.0.1:4774` (`--dispatch`), `curl` → 200; not restarted |
| Browser | headless Chrome 158, `--remote-debugging-port=9334`, `--user-data-dir=/tmp/r18v-chrome` (fresh, no collision with the lead's profile) |
| DevTools session (mine) | **`mx13wkfu-k1`** — Overview, /Overview, connected, 20 entries by the end |
| Second session (expected) | `mx13z5tk-k5` — ModelsPage, created by the Models tab visit |
| Stale sessions in the registry | `mx13o9w8-k5`, `mx13pkqj-k1`, `mx13pmez-k5`, `mx13s0yh-k1`, `mx13s5qi-k5` — the lead's earlier instances, all `connected:false`; "one Overview session" below counts connected sessions only |
| Captures | `docs/assets/runs/18-overview-save-recovery/verification/` (this verification's own screenshots) |

Policy started at `{subagentScope: localAndRemote, mainScope: remoteOnly, floorTps: 30, mainModel: deepseek-v4-pro, rev: 1}`; the page answered `/api/router/overview`, the Models list resolved 3 models.

## 2. Gates (all run by me, in this checkout, after `git status` showed only the run.json/paper-snapshot edits)

| Gate | Command | Exit | Output |
|---|---|---|---|
| Source typecheck | `node node_modules/typescript/bin/tsc -p tsconfig.json` | **0** | clean |
| Test typecheck | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | **0** | clean |
| Full suite | `node --experimental-strip-types --test` + the 28 files in `scripts.test` | **0** | `tests 272 / pass 272 / fail 0` (duration 702 ms) |
| Client build | `node scripts/build-client.mjs` | **0** | `index.js 2297331 chars, 67658 lines` (matches E-18-04; the rebuilt bundle is byte-identical to the committed one — `git status` unchanged) |
| Run state | `node scripts/run-state.mjs runs/18-overview-save-recovery/run.json` | **0** | `valid`, S1/S2A/S2B/S3 done, S4 in_progress |
| Paper sync | `node scripts/paper-sync.mjs check runs/18-overview-save-recovery/run.json` | **0** | `paper matches run.json (23 nodes)` |
| Paper live spot check | `get_node_info` on `QHF-0`, `QH5-0` | – | `QHF-0` = "S4 — record evidence and sync; then S6 independent verification…", `QH5-0` = "✓ S3 Implementation" — matches run.json, so the match is not only snapshot-vs-json |

Suite includes the new tests: "story: a failed save keeps the editor and its draft", "story: an invalid draft dispatches no SavePolicy and sets saveError", "command mapping: a rejected value carries the server field and message" — all pass.

## 3. Code reading of the diff (is each requirement implemented?)

- **R-18-01** — `SaveEditor` (Overview.ts) no longer evolves `editor: null`; it evolves `{saveError: null, pending: true}` and dispatches; `PolicySaved` closes the editor; `PolicySaveFailed` leaves `editor` untouched. Implemented.
- **R-18-02** — `PolicySaveFailed` gained `field`/`message` (Nullable string); `saveResult` parses `body.error.field/message`; the view prefers `message`, then `field`, then the status fallback. Implemented.
- **R-18-03** — `draftError(key, draft)` runs in `SaveEditor` before dispatch and sets `saveError` instead of dispatching; `validFloorDraft` mirrors the domain `validFloor` (0..100, integer — the domain rule is 0..100, not 1..100 as the run.json description says). Implemented.
- **R-18-04** — `RouterPage` keeps one wrapper per tab (`data-router-tab`), hides inactive wrappers with `hidden`/`display:none`, remounts only when a semantic signature changes, and disposes wrappers only when the page unmounts. Implemented.

## 4. Per-requirement evidence

### R-18-01 — failed save keeps the editor, draft and error — **PASS (live)**

Forced a real 409: editor opened at `floorTps`/`30` (log seq 7), then a second writer bumped the server revision from the page origin
(`POST /api/router/policy {expectedRev:1, patch:{floorTps:31}}` → 200, rev 2), then `SaveEditor` was dispatched.

```
8  Update          SaveEditor
9  CommandStarted  SavePolicy started   (causedBy 8)
10 Update          PolicySaveFailed
11 CommandEnded    SavePolicy ended
```

Resulting model: `editor: {key:"floorTps", draft:"30"}`, `pending:false`, `saveError:"Policy changed elsewhere — the latest policy has been loaded"`, policy updated to the conflict policy (rev 2, floorTps 31). DOM: `.router-editor-popover` = 1, range = "30", `.router-save-error` visible (`role="alert"`). Capture: `04-conflict.png`.

Control: a *successful* save closes the editor — `SetDraft "40"` + `SaveEditor` → `editor:null`, `saveError:null`, policy rev 3 `floorTps 40`, popover = 0, page text "40 tps". So "editor stays open" is tied to failure, not to a sticky editor.

### R-18-02 — the API's field/message reach the model and the UI — **PASS (live, with a caveat)**

Direct probe from the page origin: `POST /api/router/policy {expectedRev:2, patch:{floorTps:999}}` → **400** `{"ok":false,"error":{"field":"floorTps","message":"invalid policy value"}}`.

Then, through the real client `SavePolicy` Command, `PickedOption{key:"floorTps", value:"999"}` (seq 12 → CommandStarted 13 → PolicySaveFailed 14 → CommandEnded 15):
model `saveError:"invalid policy value"` (not "Could not save floorTps (status 400)"), DOM `.router-save-error` text "invalid policy value", visible, `role="alert"`. Capture: `06-api-400.png`.

Caveat: no UI control can produce an out-of-rule value any more (the slider is 1..100 and the client now validates), and the `CommittedScope` message schema itself rejects a bad scope at dispatch time, so a live 400 has to be injected through the log. The request, the API response and the client mapping are real; only the trigger value is synthetic. The pure mapping is additionally covered by the passing unit test "command mapping: a rejected value carries the server field and message" and the Story "a failed save keeps the editor and its draft" (which asserts the server message reaches the model).

### R-18-03 — out-of-rule draft rejected before any request — **PASS (live)**

With the editor open, `SetDraft "999"` + `SaveEditor`:

```
4 Update SetDraft      (changed)
5 Update SaveEditor    (changed)
```

`count_entries` before/after the second run: `{Update:10, CommandStarted:2}` → `{Update:12, CommandStarted:2}` — **no new CommandStarted/CommandEnded**, i.e. no request. Model: `editor {key:"floorTps", draft:"999"}`, `pending:false`, `saveError:"Floor must be a whole number between 0 and 100"`. DOM: popover = 1, popover text "999 tps", `.router-save-error` visible. Capture: `07-invalid-draft.png`.
(The second `SaveEditor` at seq 18 re-confirms the same, after the 400 test.)

### R-18-04 — a tab switch does not discard the open editor — **PASS (live)**

With the editor open (draft "999", error visible) I marked the live nodes (`data-vmark="r18v-range"` on the range, `data-vmark="r18v-pop"` on the popover) and kept a reference to the `.router-overview` element, then clicked **Models** and back to **Overview**:

| Check | After Models | After Overview |
|---|---|---|
| `[data-router-tab="overview"]` | `hidden:true`, `display:none` | `hidden:false`, `display:block` |
| popover / range inside the overview wrapper | 1 / 1 | 1 / 1 |
| `data-vmark` markers | "r18v-pop" | "r18v-range", "r18v-pop" |
| same `.router-overview` node (`window.__overviewRef === …`) | – | **true** |
| popover visible (`offsetParent`) | – | **true** |
| connected Overview sessions | 1 (`mx13wkfu-k1`) | 1 (`mx13wkfu-k1`), entries continuous 5 → 20 |

No second Overview session was created; the Models tab created exactly one `mx13z5tk-k5` ModelsPage session. The page was hidden, not unmounted. Capture: `03-after-tab-roundtrip.png`.

## 5. Discrepancies / findings

1. **R-18-04's named test does not exist.** run.json lists `tests: ["RouterPage scene: editor survives a tab round-trip"]` and `status: "covered"`, but no test file references `RouterPage` (`grep -rln RouterPage packages --include=*.test.*` → nothing; no "tab round-trip"/"keep-alive" assertions anywhere). run.json's own notes admit "no RouterPage unit test exists". So the acceptance item "Every fix is covered by a Story test" is unmet for R-18-04 and "covered" overstates traceability (code + review would still be missing the test). Either add the test or record an explicit waiver on R-18-04 before Review.
2. **Client validation only covers `SaveEditor`.** `PickedOption` (and `CommittedScope`, which is enum-guarded by its schema) dispatch `SavePolicy` without `draftError`; `PickedOption{floorTps:"999"}` really sent the request and got a 400. The code comment "an invalid value never reaches the write endpoint" is therefore only true for the editor path. Not an R-18-03 failure (that requirement is scoped to `SaveEditor`), but the comment overclaims.
3. **409 UX is slightly split.** The conflict response loads the latest policy, so the page sentence jumps to "31 tps" while the popover keeps the draft "30 tps"; the error is rendered at the top of the page (above the sentence), not inside the popover. The requirement ("editor open, draft intact, error visible") holds; the two-value state is worth a design note.
4. **Slider/text mismatch on injected drafts.** For a dispatched draft "999" the `input[type=range]` clamps its value to "100" while the popover text shows "999 tps". Cosmetic, only reachable by dispatch (the UI slider is 1..100).
5. **run.json description says "integer 1..100 floorTps"** for R-18-03; the actual domain rule (`Policy.aggregate.ts:92-93`) and the client mirror are **0..100**. The implementation matches the domain; the prose is off by one.
6. **Validated tree note:** run.json and paper-snapshot.json are uncommitted (S3→S4 update after `d225111`); I validated that working-tree state and spot-checked the live Paper nodes, which match. The Paper file the boards live in is currently named `dsh-concurrency-scheduler` (Paper file id `01M886MM65ERCVH3JBN3RP81N8`, page p-T-0) — worth confirming that is the intended file.

## 6. Verdict

All four requirements are **implemented and behave as claimed in a separate instance** (own DSH on 52262, own Chrome profile, own DevTools session `mx13wkfu-k1`), gates are green (0/0/272-272/0 plus valid run state and exact Paper sync). The only material defect is traceability, not behaviour: **R-18-04 has no test despite being recorded as "covered"** — fix or waive before Review.

---

# Re-verification (commit `427c864`)

- **Verifier:** run18-verifier, again in a fresh instance (not the lead's, not the previous verifier instance)
- **Commit:** `427c864` "fix(run18): extract the tab-mount planner with tests; guard PickedOption (#T-022)" on top of `d225111`
- **Scope:** finding A (tab-lifetime planner + tests), finding B (`PickedOption` guard), the R-18-03 prose fix, and one R-18-01 regression repeat. Nothing else re-litigated.
- **Verdict:** **finding A PASS · finding B PASS · R-18-01 regression PASS**, with one new traceability nit (N1) and one behaviour observation (N3).

## Environment (fresh, mine)

| Piece | Value |
|---|---|
| Git | HEAD `427c864`, working tree clean before and after my runs; `package.json` test list now ends with `packages/plugin/client/tab-mounts.test.ts` |
| DSH | `DSH_ROUTER_DATA_DIR=/tmp/router-r18-verify3`, `--profile router-test --no-open --port 52263` (new port, new data dir; previous verifier instance on 52262 stopped) |
| DevTools | server already on `127.0.0.1:4774` (`--dispatch`), unchanged |
| Browser | headless Chrome 158, `--remote-debugging-port=9335`, fresh `--user-data-dir=/tmp/r18v2-chrome` |
| Session (mine) | **`mx14a7xb-k1`** — Overview, /Overview (2 entries at mount, 6 after the tab round-trip) |
| Other sessions | `mx14bebn-k5` ModelsPage (created by the Models tab), later `mx14c043-k7` (ModelsPage after Refresh) and `mx14c1tp-k9` (Overview after the Refresh test) — see N3. All lead/previous sessions in the registry are `connected:false` and are excluded from every count below |

## Gates (all re-run by me at `427c864`)

| Gate | Exit | Output |
|---|---|---|
| `grep ^import packages/plugin/client/tab-mounts.ts` | – | **NO IMPORTS** (the module is dependency-free as claimed) |
| `tsc -p tsconfig.json` | **0** | clean |
| `tsc -p tsconfig.test.json` | **0** | clean |
| `node --experimental-strip-types --test packages/plugin/client/tab-mounts.test.ts` | **0** | `tests 9 / pass 9 / fail 0` |
| Full suite (the list after `--test` in scripts.test, now 29 files) | **0** | `tests 282 / pass 282 / fail 0` (272 + 9 planner + 1 new Story = 282) |
| `node scripts/build-client.mjs` | **0** | `index.js 2299259 chars, 67711 lines`; `git status` clean afterwards (rebuilt bundle identical to the committed one); the bundle contains `signatureForTab`/`planTabs` (3 markers) |
| `node scripts/run-state.mjs runs/18-overview-save-recovery/run.json` | **0** | `valid`; S1–S5 done, S6/S7 pending |
| `node scripts/paper-sync.mjs check runs/18-overview-save-recovery/run.json` | **0** | `paper matches run.json (23 nodes)` |

The new Story test ("story: a picked option is validated before SavePolicy") is present and green in the full suite.

## Code check of the extraction

- `tab-mounts.ts` exports `signatureOf`, `signatureForTab`, `planTabs`, `planDispose` and **imports nothing**.
- Encodings match the rule the page used at `d225111`: overview → `signatureOf({overview, models, policyError})` (revision and the evidence view ignored, same literal key order); evidence tab → `String(revision) + "|" + signatureOf(view)`.
- `RouterPage.ts` builds the same inputs (`view: tab === "overview" ? LOADING_VIEW : views[tab] ?? LOADING_VIEW`) and keeps the DOM guard the planner cannot know about: the `activate` branch still re-creates and re-fills a wrapper when `!content.wrapper.isConnected`, and unmount disposal goes through `planDispose`.
- The overview/evidence fetch effects are **byte-identical** to `d225111` (same `[tab, revision]` deps) — `diff` of the two files' effect bodies printed `OVERVIEW-EFFECT-IDENTICAL`.
- `PickedOption` now runs `draftError(key, value)` before dispatching and returns `$.evolve({ saveError: invalid })` on a bad value; the mis-stated comment was corrected.

## Finding A — tab-lifetime planner + tests: **PASS**

Live, with the floor editor open (draft `42`, marked in the DOM) in my instance: Overview → **Models** → **Overview**.

| Check | After Models | After Overview |
|---|---|---|
| `[data-router-tab="overview"]` | `hidden:true`, `display:none` | `hidden:false`, `display:block` |
| popover / range in the overview wrapper | 1 / 1 | 1 / 1 |
| markers `data-vmark` | "v2-pop" | "v2-range", "v2-pop" |
| same `.router-overview` node | – | **true** |
| connected Overview sessions | 1 (`mx14a7xb-k1`) | 1 (`mx14a7xb-k1`, entries 2 → 6) |

The editor and its draft survived; no second Overview session; the Models visit created exactly one ModelsPage session (`mx14bebn-k5`). Capture: `verification/14-after-tab-roundtrip.png`.

Planner paths exercised live: **hide** (overview), **mount** (models, first activation), **activate** (models re-opened without a new session on the second visit — `mx14bebn-k5` was still the only live ModelsPage before Refresh), and **dispose+mount** (Refresh changed the data revision → `mx14bebn-k5` dead, `mx14c043-k7` live). So the extraction did not turn "activate" into "remount" or vice versa.

## Finding B — `PickedOption` guarded: **PASS**

Live, with the floor editor open (draft `42`) and the subagent-scope `ui-select` clicked open, I dispatched
`{"_tag":"PickedOption","key":"mainScope","value":"localOnly"}` (invalid for `mainScope`, valid for `subagentScope`):

```
seq 6  Update  PickedOption  (changed)
count-before {Update:3, CommandStarted:0} -> count-after {Update:4, CommandStarted:0}
```

`list_entries filter=commands` → **total 0** (no command at all in this session before or after). Model: `policy` unchanged (`mainScope:"remoteOnly"`, `rev:1`), `saveError:"Main scope must be local and remote, or remote only"`, `pending:false`; the open floor editor kept `{key:"floorTps", draft:"42"}` and the DOM kept popover = 1, range = "42". The inline reason is visible (`.router-save-error`, `role=alert`). Captures: `verification/12-invalid-pick.png`, `verification/13-invalid-pick-editor.png`.

Not over-blocking: a *valid* pick `{key:"mainScope", value:"localAndRemote"}` still dispatched (`CommandStarted`, 6 commands total after), the policy advanced to `rev 3`, and `saveError` cleared.

Note: clicking the `ui-select` chip did not visibly open its listbox in headless Chrome (the popup needs pointer events), so "select state unchanged" is evidenced by the unchanged chip text, the `ui-select` count and the model state rather than by an open dropdown.

## R-18-01 regression repeat: **PASS**

With the editor open (draft `42`), a second writer bumped the server revision (`POST /api/router/policy {expectedRev:1, patch:{floorTps:55}}` → 200, rev 2), then `SaveEditor`:

```
7  Update          SaveEditor
8  CommandStarted  SavePolicy started  (causedBy 7)
9  Update          PolicySaveFailed
10 CommandEnded    SavePolicy ended
```

Model: `editor {key:"floorTps", draft:"42"}` kept, `pending:false`, `saveError:"Policy changed elsewhere — the latest policy has been loaded"`, policy loaded to rev 2. DOM: popover 1, range "42", error visible. Capture: `verification/15-conflict.png`. Same behaviour as at `d225111`.

## New findings

1. **N1 (traceability, still open) — run.json R-18-04 still names a test that does not exist.** `tests: ["RouterPage scene: editor survives a tab round-trip"]` is unchanged at `427c864`; the test that now exists is `packages/plugin/client/tab-mounts.test.ts` (9 planner tests), and `notes` still says "no RouterPage unit test exists". The substance is repaired, the pointer is not: the R-18-04 row should cite `tab-mounts.test.ts: …` (planner-level) and the `notes` line should be dropped or rewritten, otherwise Review is still reading a phantom test name.
2. **N2 (cosmetic, prose) — R-18-03 description fixed.** Now "whole number 0..100 floorTps", matching `validFloor` and the client mirror. Confirmed, no further action.
3. **N3 (observation, not a regression) — a Refresh remounts the Overview on its next activation.** After the R-18-01 repeat I dispatched a valid pick (which closes the editor by design), clicked Models, clicked **Refresh**, then returned to Overview: a **new** Overview session `mx14c1tp-k9` appeared (and `mx14a7xb-k1` went dead), i.e. the data revision changed, the overview refetched on activation, its signature changed and the planner chose dispose+mount. Because the editor had already been closed by the valid pick, this step says nothing about editor loss; the effects involved are byte-identical to `d225111`, so the behaviour is unchanged, not introduced by the extraction. Still worth knowing for R-18-04's spirit: an explicit Refresh after a data change is a remount, and only that.
4. **N4 (scope of the guard, note only).** `draftError` returns `null` for keys it does not know (e.g. `mainModel`), so `PickedOption{key:"mainModel"}` is still not client-validated; the server accepts any string for `mainModel`, so no 400 is reachable there. `CommittedScope` remains enum-guarded by its message schema (I re-confirmed the dispatch layer rejects a bad scope before the update runs). No action requested.
