# Run 19 verification — T-023 (19-overview-ux-followups)

Independent verifier: `run19-verifier` (not the author, not the lead).
Verdict: **VERIFIED** — R-19-01…R-19-05 all reproduce on a separate instance; gates green.
Commit verified: `3d8b74f1746a549d6c070ce87e12008dbfc63874` (HEAD, tree clean after my own rebuild).

I re-ran every gate and reproduced every requirement myself. The lead's evidence
(port 52264, sessions `mx17971s-k1`/`mx17a6f1-k3`) was not trusted or reused.

## Environment

| item | value |
| --- | --- |
| repo / commit | `/Users/erik/DEV/dsh-local-router` @ `3d8b74f` (HEAD) |
| node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | **port 52265**, profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/router-r19-verify`, `OMLX_*` unset (`no OMLX_* env` printed before boot) |
| devtools server | existing on 4774 (`curl / → 200`), used read/write via `scripts/devtools-mcp-call.mjs` |
| browser | headless Chrome 158 via `--remote-debugging-port=9337 --user-data-dir=/tmp/r19-chrome` |
| devtools flag | `localStorage.routerDevtools='1'` then reload; Router opened from the DSH sidebar |
| devtools session (initial mount) | `mx17hrig-k1` |
| devtools session (used for R-19-01…05) | `mx17jagg-k5` (created by the deliberate resync refresh below) |
| policy rev timeline | 1 (fixture) → 2 (valid pick) → 3 (restored pick) → 4 (out-of-band bump, floorTps 44) |

## Gates (lead's exact commands, my run)

| gate | command | result |
| --- | --- | --- |
| tsc source | `node node_modules/typescript/bin/tsc -p tsconfig.json` | `SOURCE_EXIT=0` |
| tsc test | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | `TEST_EXIT=0` |
| full suite | the 31 test files after `--test ` in package.json | `tests 289 / pass 289 / fail 0` |
| client build | `node scripts/build-client.mjs` | `wrote … index.js 2301639 chars, 67769 lines`, `BUILD_EXIT=0`; tree clean afterwards → committed bundle is current |
| run state | `node scripts/run-state.mjs runs/19-overview-ux-followups/run.json` | `valid` |
| paper sync | `node scripts/paper-sync.mjs check runs/19-overview-ux-followups/run.json` | `paper matches run.json (25 nodes)` |
| single instance | `node scripts/check-single-instance.mjs` | `single framework instance: ok` |

The five run-19 tests are in the passing run:
`story: a 409 keeps the editor and shows the in-editor conflict notice`,
`story: SetDraft normalises the floor draft and keeps non-numeric text verbatim`,
`story: an unknown mainModel dispatches no command and sets saveError`,
`signature: a fetchedAt-only change does not change the signature`,
`signature: a headroom change does change the signature`, plus `validFloor` boundaries.

## Requirement matrix

| req | verdict | basis |
| --- | --- | --- |
| R-19-01 409 in-editor conflict | **PASS** | real HTTP 409 forced by out-of-band rev bump; editor kept, `conflict {rev:4, field:"floorTps", value:"44"}`, notice inside the popover with "use the reloaded value" + "Use 44" |
| R-19-02 draft normalisation | **PASS** | live dispatch: 999 → `100` (range+label agree), 42.6 → `43` (range+label agree), "abc" kept verbatim. Residual boundary note below |
| R-19-03 shared rules | **PASS** | `validFloor` defined once in `packages/domain/src/policy.ts`, imported by `Policy.aggregate.ts` and `packages/ui/src/Overview.ts`; bundle has one `var validFloor` and one framework copy (build guard + check:single) |
| R-19-04 unknown mainModel | **PASS** | `PickedOption mainModel not-a-model-xyz` → `saveError "Unknown model"`, only an `Update` entry, no `CommandStarted`; policy unchanged. Control: a valid pick did dispatch and save |
| R-19-05 Refresh keeps editor | **PASS** | wrapper, page root and popover are the same nodes after Refresh (tags intact), range still 42, no new devtools session (same `mx17jagg-k5` connected) |

## Evidence per requirement

### R-19-01 — 409 keeps the editor and reports in the editor

Setup (out of band, not through the page): `POST /api/router/policy` with the
session cookie from the token URL:

```
curl -X POST -H 'Cookie: <dsh-auth-…>' -d '{"expectedRev":3,"patch":{"floorTps":44}}' /api/router/policy
HTTP/1.1 200 OK  {"ok":true,"policy":{…,"floorTps":44,…,"rev":4}}
```

The page still held rev 3, editor `{key:"floorTps", draft:"42"}`. Dispatch
`SaveEditor`:

```
dispatch SaveEditor → CommandStarted(SavePolicy) → PolicySaveFailed
get_state model: editor {"key":"floorTps","draft":"42"}
                conflict {"rev":4,"field":"floorTps","value":"44"}
                saveError "Policy changed elsewhere — the latest policy has been loaded"
                policy {"floorTps":44,"rev":4}
list_entries: seq6 CommandStarted · seq7 Update PolicySaveFailed · seq8 CommandEnded
diff_state seq7: policy.floorTps 30→44, policy.rev 3→4,
                 saveError null→"Policy changed elsewhere …",
                 conflict null→{rev:4,field:"floorTps",value:"44"}, pending true→false
                 (editor absent from changes = draft preserved)
```

DOM of the open editor (real page, not the DevTools model):

```
.popoverPresent true, .noticeInsidePopover true, .rangeValue "42"
.router-conflict-notice text: "Policy changed (rev 4) — use the reloaded value? | Use 44"
.router-save-error (page top): "Policy changed elsewhere — the latest policy has been loaded"
```

The offer is actionable: clicking `Use 44` → editor draft `"44"`, notice gone,
popover still open; a following `SaveEditor` dispatched, got `PolicySaved`
(no-op patch 44→44 returns the same rev by design, `policy-api.ts:62-65`) and closed the
editor. Server contract cross-check: a stale `POST` answers `HTTP 409` with
`{"ok":false,"conflict":true,"policy":{…,"rev":4}}`.

### R-19-02 — SetDraft normalises the floor draft

Live, on the open floor editor (dispatch, then read the model **and** the DOM):

```
SetDraft "999"  → model draft "100"    DOM range "100"  label "100 tps"
SetDraft "42.6" → model draft "43"     DOM range "43"   label "43 tps"
SetDraft "abc"  → model draft "abc"    label "abc tps"  (verbatim, as specified)
```

Observed residual (see F-1): `SetDraft "0"` gives model draft `"0"` while the
range input renders `1` (its `min="1"`), so label "0 tps" and slider disagree at
the lower boundary. The three behaviours R-19-02 names (999/42.6/abc) all hold.

### R-19-03 — one floor rule, shared

```
packages/domain/src/policy.ts:7      export const validFloor = (floorTps) => Number.isFinite… 0..100
packages/domain/src/policy.ts:1      import { Schema } from "effect"        (only import)
Policy.aggregate.ts:3,5              imports validFloor and re-exports it; used at :105
packages/ui/src/Overview.ts:4,202    imports validFloor; draftError uses it
Overview.ts:205                      subagent scope literals now come from shared `scopes`
bundle: grep -c "var validFloor" packages/plugin/client/index.js → 1  (inlined from policy.ts)
```

`scripts/build-client.mjs` refuses a second framework copy before and after esbuild;
it passed, and `check-single-instance.mjs` prints `single framework instance: ok`.

### R-19-04 — unknown mainModel is refused before dispatch

```
dispatch PickedOption {key:"mainModel", value:"not-a-model-xyz"}
model: saveError "Unknown model", pending false, policy.mainModel "deepseek-v4-pro" (unchanged)
list_entries: only seq9 Update(PickedOption) — no CommandStarted
control: PickedOption "deepseek-flash" → seq11 CommandStarted → PolicySaved, mainModel deepseek-flash, rev 2
         (then restored to deepseek-v4-pro, rev 3)
```

### R-19-05 — Refresh does not remount while the editor is open

Resync step first (honest disclosure): the page still held rev 1 in its raw
overview payload, so the first Refresh legitimately saw changed facts and
remounted — exactly the documented residual F-19-01. That produced a new devtools
session (`mx17hrig-k1` disconnected, `mx17jagg-k5` connected) and proved a remount
is observable this way.

Then, on `mx17jagg-k5`: dispatch `OpenEditor floorTps 30` + `SetDraft 42`, tag
the wrapper `[data-router-tab=overview]`, the page root `.router-overview` and the
popover `.router-editor-popover`, remember the node identities on `window`, click
`button[aria-label="Refresh evidence"]`, wait 4 s:

```
sameWrapper true, wrapperConnected true, wrapperTag "r19"
samePageRoot true, pageRootTag "r19"
samePopover true, popoverTag "r19", rangePresent true, rangeValue "42"
label "FLOOR | × | 42 tps | Save | Cancel"
list_sessions: no new Overview session, mx17jagg-k5 still connected, entries still 4
```

Signature cross-check, independent of the committed test: importing
`signatureForTab` directly gives
`{clockOnlySameSignature:true, dataChangedSignature:true, floorFieldChangedSignature:true}`
— `fetchedAt`/`staleAt` only changes keep the signature; headroom and the overview
`floorTps` still change it.

## Discrepancies / findings (none blocks the five behaviours)

- **F-1 (low, residual):** an injected floor draft `0` (a valid domain floor per
  `validFloor`) leaves the range input at `1` (`min="1"`, Overview.ts:519) while the
  label reads `0 tps`; `abc` likewise shows the range's fallback position while the
  label is verbatim. This is narrower than run.json's R-19-02 acceptance bullet
  "an injected draft cannot produce a slider/label mismatch" but it is outside the
  named 999/42.6/abc behaviours, which pass. Fix options: `min="0"` or refuse 0.
- **F-2 (low, traceability):** run.json R-19-03 lists
  `packages/domain/src/policy-limits.test.ts` (and the plan "policy-limits.ts
  imported by both"). Neither file exists; the actual module is `policy.ts` and the
  actual test lives in `packages/domain/src/policy.node.test.ts` ("validFloor is
  exported with the same boundaries as the aggregate"). Correct run.json/Paper
  before Review so code + named test + review line up.
- **F-3 (low, residual mirror):** the subagent scope literals are shared via
  `scopes`, but mainScope validation is still written twice — `MainScopeSchema` in
  `Policy.aggregate.ts:11` and the inline `draft === "localAndRemote" || draft ===
  "remoteOnly"` in `Overview.ts:208`. The floor rule itself is now single.
- **F-4 (informational):** `packages/plugin/lib/host.js` keeps its own
  dependency-free `validFloor`/`SCOPES` port (host runtime entry, untouched by
  3d8b74f). "One definition" therefore holds for the TS/browser import graph, not
  for the plain-JS host port.
- **F-5 (informational):** saving a value that equals the current policy is a 200
  no-op that keeps the current rev (`policy-api.ts:62-65`), so "accept 44 → save"
  leaves rev 4. Not a defect; it explains why the rev does not advance in that step.

## Limitations

- Verification ran against my own instance on 52265; the policy is an in-memory Ref
  so `DSH_ROUTER_DATA_DIR` isolates config/ledger, not policy state.
- No browser screenshot was taken; the DOM/innerText and DevTools observations above
  are the evidence (the requirement asks for the notice in the DOM).
- run.json/Paper were not edited by me (verifier); S6/S7 and the traceability fix are
  the lead's to fold in.

## Re-verification 2 — F-1 / F-3 repair round (uncommitted working tree on top of `3d8b74f`)

Round-2 scope: only what changed since round 1. Working tree touched
`policy.ts`, `Policy.aggregate.ts`, `Overview.ts`, `Overview.test.ts`,
`Overview.scene.test.ts`, the rebuilt `packages/plugin/client/index.js` and
`run.json` (F-2 traceability fix + verification/stageAudit records). I read the
diff first, then re-ran every gate and the live checks on a fresh instance/browser.

| item | value |
| --- | --- |
| commit base | `3d8b74f` (HEAD) + uncommitted repair diff |
| DSH instance | port **52265**, `DSH_ROUTER_DATA_DIR=/tmp/router-r19-verify2`, `OMLX_*` unset |
| browser | headless Chrome 158, **9337**, fresh `/tmp/r19-chrome2` |
| devtools session | `mx17xj7x-k1` (connected, used for every dispatch) |

### Gates (round 2)

| gate | result |
| --- | --- |
| tsc source / test | `SOURCE_EXIT=0` / `TEST_EXIT=0` |
| full suite | **290/290 pass** (289 + the new floor-range Scene test) |
| `scripts/build-client.mjs` | `wrote … index.js 2302013 chars, 67776 lines`, `BUILD_EXIT=0` |
| bundle freshness | sha256 before rebuild = after rebuild (`e2e5d6d8…2732494`) → working-tree bundle is the build of the current sources |
| `scripts/run-state.mjs` | `valid` |
| `scripts/paper-sync.mjs check` | `paper matches run.json (25 nodes)` |
| `scripts/check-single-instance.mjs` | `single framework instance: ok` |

### F-1 — floor control and label agree (PASS)

Diff claims confirmed in code: `packages/ui/src/Overview.ts` has
`min="0"`/`max="100"`, the range is driven by the new
`export const floorSliderValue = (draft, committedFloor) => …` (numeric draft →
rounded/clamped; non-numeric → the committed floor), the label still prints
`model.editor.draft` verbatim, and the input handler's empty-value fallback is
now `"0"`. `Overview.test.ts` asserts `floorSliderValue("0",50)==="0"`,
`("999",50)==="100"`, `("abc",42)==="42"`; `Overview.scene.test.ts` asserts the
slider is `min 0`/`max 100` and the label matches.

Live, with the floor editor open on the real page:

```
DOM after open:        min "0"  max "100" range "30"  label "30 tps"
SetDraft "0"   → model draft "0"    DOM range "0"   label "0 tps"
SetDraft "abc" → model draft "abc"  DOM range "30"  (committed floor) label "abc tps"
SetDraft "42" + SaveEditor → CommandStarted → PolicySaved, editor closed,
                             policy.floorTps 42, rev 2   (a valid save still works)
```

Residual at the edge (**F-6**, low, new): `SetDraft ""` stores the verbatim
empty draft but `floorSliderValue("")` returns `"0"` because
`Number("") === 0`, so the range sits at 0 while the label prints `"tps"`.
Only an injected dispatch can produce an empty draft (the range control cannot);
fix = treat `draft.trim() === ""` as non-numeric in `floorSliderValue` and fall
back to the committed floor. The two cases this round targeted (0 and abc) pass.

### F-3 — one mainScope rule (PASS)

```
packages/domain/src/policy.ts:5    export const mainScopes = ["localAndRemote","remoteOnly"] as const
packages/domain/src/policy.ts:6    export type MainScope = (typeof mainScopes)[number]
Policy.aggregate.ts:3,11           imports mainScopes; MainScopeSchema = Schema.Literals(mainScopes)
packages/ui/src/Overview.ts:4,221  imports mainScopes; ".includes(draft)" replaces the inline comparison
bundle                             var mainScopes = ["localAndRemote","remoteOnly"]; mainScopes.includes(draft)
```

No inline `"localAndRemote" || "remoteOnly"` duplication remains (grep over
`packages/ui/src` + `packages/domain/src` is empty). Live sanity through the new
path: `PickedOption mainScope "everything"` → `saveError "Main scope must be local
and remote, or remote only"`, `pending false`, no `CommandStarted`; the valid
`"remoteOnly"` pick dispatched a no-op 200 and got `PolicySaved` with rev unchanged.
Minor consistency nit: `policy.ts:14` still writes
`mainScope: Schema.Literals(["localAndRemote","remoteOnly"])` inside
`PolicySchema` instead of reusing `mainScopes` — same module, so the "one module"
rule holds, but the literals are textually repeated there (and pre-exist for
`subagentScope` the same way).

### Spot check — R-19-01 still holds (PASS)

Bumped rev out of band (rev 2 → 3, `floorTps 44`) then opened the floor editor
(draft `41` at rev 2) and dispatched `SaveEditor`:

```
model: editor {"key":"floorTps","draft":"41"}  (kept)
       conflict {"rev":3,"field":"floorTps","value":"44"}
       saveError "Policy changed elsewhere — the latest policy has been loaded"
       policy floorTps 44, rev 3
diff_state seq16: policy.floorTps 42→44, rev 2→3, saveError null→…, conflict null→{rev:3,…}, pending true→false
DOM: .router-conflict-notice inside .router-editor-popover,
     "Policy changed (rev 3) — use the reloaded value? | Use 44", range still "41"
     page-top .router-save-error present
```

F-2 was also corrected in run.json (R-19-03 now names `policy.node.test.ts`),
so the round-1 traceability finding is closed.

### Round-2 verdict

| item | verdict |
| --- | --- |
| F-1 floor control/label (0, abc, valid save) | **PASS** (empty-draft edge = F-6) |
| F-3 shared mainScope rule | **PASS** |
| R-19-01 409 notice spot check | **PASS** |
| gates | all green (290/290, both tsc, bundle current, run-state, paper-sync, single-instance) |

Round-2 limitations are the same as round 1 (own 52265 instance, no screenshots,
verifier does not edit run.json/Paper).

