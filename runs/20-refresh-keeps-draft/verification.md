# Run 20 verification — T-025 (20-refresh-keeps-draft)

Independent verifier: `ver20` (not the author, not the lead).
Verdict: **VERIFIED** — R-20-01's two live pairs pass on a separate instance, all gates are green, and the F-20-01 repro reproduces.
Commit verified: `36ff4796fe1277ffa0bccd89a5d2d2b877a66d5c` (HEAD; working tree clean apart from the pre-existing untracked `.scratch/`).
Re-verified at `c695be6` (tree `a9e80e9`) — the repair round; see [Re-verification at c695be6](#re-verification-at-c695be6). Verdict for that round: **PASS**.

I re-ran every gate and drove both live paths myself in my own instance. The
author's captures and notes were read for orientation only; no result below is
copied from them.

## Environment

| item | value |
| --- | --- |
| repo / commit | `/Users/erik/DEV/dsh-local-router` @ `36ff479` (HEAD; `git status --porcelain` = `?? .scratch/` only) |
| node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | **port 52286**, profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/r20v` (removed first), `OMLX_API_KEY`/`DSH_ROUTER_OMLX_API_KEY`/`OMLX_BASE_URL`/`DSH_ROUTER_OMLX_URL` unset (verified before boot: no `OMLX_*` variable in the environment) |
| boot command | `dsh --profile router-test --no-open --port 52286` (the CLI shim at `…/runtime/cli/bin/dsh`) |
| served client | fetched from the running page: `@dsh-local-router/plugin/client.js` 2,315,189 chars / 68,049 lines incl. the loader wrapper (built file: 2,315,108 chars) and contains `router:editor-state` and `overview:ready:` → the live evidence is the current build |
| browser | headless Chrome **158.0.8127.89**, CDP **9360**, `--user-data-dir=/tmp/r20v-chrome`, 1440×900 |
| overview cache | 10 s (`packages/plugin/lib/evidence.js:925`); every POST→Refresh waited **12 s** |
| policy timeline | rev 1 floor 30 (boot) → rev 2 floor 44 (pair 1 POST) → rev 3 floor 30 (pair 2 POST) |

Verifier scripts are in the pre-existing untracked `.scratch/` and are not part of this commit.

## Gates (my run, on `36ff479`)

| gate | command | result |
| --- | --- | --- |
| tsc source | `node node_modules/typescript/bin/tsc -p tsconfig.json` | `SOURCE_EXIT=0` (3.05 s) |
| tsc test | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | `TEST_EXIT=0` (4.43 s) |
| client build | `node scripts/build-client.mjs` | `BUILD_EXIT=0`; `wrote … index.js 2315108 chars, 68047 lines`; `git status --porcelain` unchanged afterwards → committed bundle is the build of the current sources |
| full suite | the 30 test files after `--test` in `package.json` | exit 0; **tests 308 / pass 308 / fail 0**, duration 3135.95 ms (3 s wall) |
| mount hang check | `node --experimental-strip-types --test packages/plugin/client/mount.test.ts` alone | **process EXITS: exit 0**, real **0.95 s**, tests 9 / pass 9 / fail 0, duration 911.94 ms; no new node process after it (only the pre-existing 18:12 orphan pair below remained) |

## Requirement matrix

| req | verdict | basis |
| --- | --- | --- |
| R-20-01 — a Refresh that observes a real payload change keeps the open editor and its draft (or defers visibly) | **PASS** | pair 1 below: popover and `42 tps` draft survive while the rendered floor updates 30→44; pair 2: with no editor the rendered floor still updates 44→30 |
| acceptance: with an editor open and a payload whose data actually changed, the draft survives | **PASS** | pair 1: same popover node, range value `"42"`, popover text `"FLOOR \| × \| 42 tps \| Save \| Cancel"` after the change |
| acceptance: no silent data loss, the user can finish the edit | **PASS** | the popover, its draft and its Save/Cancel controls stayed live after the refresh; I did not click Save so as not to perturb the sequence |
| acceptance: covered by a Scene test | **PASS** | `packages/ui/src/Overview.scene.test.ts` → `scene: a refreshed payload keeps the open editor and its draft` asserts the slider plus `50 tps` and `44 TPS FLOOR` after `fireCustomEvent("router:overview-refreshed", …)`; it passes in the 308/308 suite |

## Live pair 1 — editor open (the R-20-01 core)

Setup: Router page open on the real DSH instance; click `button[aria-label="Edit floorTps"]`;
set the range control to `42` with a native setter + `input` event.

| step | observed |
| --- | --- |
| before (rev 1) | popover present; range `"42"`; popover text `"FLOOR \| × \| 42 tps \| Save \| Cancel"`; rendered `"30 TPS FLOOR"`; `"above 30 tps requests stay local — anything slower escalates to remote"`; `/api/router/overview` 200 `{rev:1, floorTps:30}` |
| real POST (page-context fetch, same-origin cookies) | `POST /api/router/policy {expectedRev:1, patch:{floorTps:44}}` → **200** `{"ok":true,"policy":{…,"floorTps":44,…,"rev":2}}` |
| wait | 12 s (past the 10 s overview cache) |
| Refresh | click `button[aria-label="Refresh evidence"]` |
| after | popover **present and the same DOM node**, same range node, range `"42"`, popover text unchanged `"FLOOR \| × \| 42 tps \| Save \| Cancel"`; rendered **`"44 TPS FLOOR"`**; `"above 44 tps requests stay local — anything slower escalates to remote"`; the page root is the same node (no remount) |

Poll during the refresh: `["30 TPS FLOOR","44 TPS FLOOR"]` — the change is observed, not a stale read.

Events recorded on `document`:

```
router:editor-state        {open:true}                              (when the editor opened)
router:overview-refreshed  {policy:{floorTps:30, rev:1}}            (on editor open; current payload)
router:overview-refreshed  {policy:{floorTps:44, rev:2}}            (3 ms after the Refresh click)
(no router:close-editor at any point)
```

**PASS both halves: the draft survives AND the floor value updates.**

Captures: [editor-open-before.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/editor-open-before.png)
(draft 42, floor 30) · [editor-open-after.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/editor-open-after.png)
(same popover and draft 42, floor 44). Seen visually, not only probed.

## Live pair 2 — editor closed (the case the earlier design broke)

| step | observed |
| --- | --- |
| close | `button[aria-label="Close editor"]` → `router:editor-state {open:false}`; popover absent; rendered `"44 TPS FLOOR"` (rev 2) |
| real POST | `POST /api/router/policy {expectedRev:2, patch:{floorTps:30}}` → **200** `{"ok":true,"policy":{…,"floorTps":30,…,"rev":3}}` |
| wait | 12 s |
| Refresh | click `button[aria-label="Refresh evidence"]` |
| after | popover absent; rendered **`"30 TPS FLOOR"`**; `"above 30 tps requests stay local — anything slower escalates to remote"`; the page root was replaced (the designed remount through the mount key) and no `router:overview-refreshed` event was dispatched after the click |

Poll during the refresh: `["44 TPS FLOOR","30 TPS FLOOR"]`.

**PASS: the rendered value updates with no editor open.**

Captures: [editor-closed-before.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/editor-closed-before.png)
(no popover, floor 44) · [editor-closed-after.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/editor-closed-after.png)
(no popover, floor 30).

## F-20-01 check

Repro: `node --experimental-strip-types docs/assets/runs/20-refresh-keeps-draft/vendor-teardown-repro.mjs`.

```
added: ["visibilitychange","probe:event"]
removed: ["visibilitychange"]
leaked: ["probe:event"]
CLEAN
REPRO_EXIT=0
```

Reproduced 3/3 runs, exit 0 (the script exits itself at 500 ms). The vendor
teardown gap is real for that shape of subscription.

Can the current design trigger it in production? The shipped subscription is
`model.editor !== null && HtmlSubscription.onCustomEvent("router:overview-refreshed", …)`,
so it does not exist at mount (which is why `mount.test.ts` exits above). I also
mounted the real `Overview` in happy-dom, opened the floor editor (popover
present, `range "50"`), then disposed with the editor still open:

```
logBeforeDispose: add visibilitychange, keydown, router:close-editor, router:overview-refreshed
logAfterDispose:  … remove keydown, router:close-editor, router:overview-refreshed, visibilitychange
leaked: []   CLEAN   childCount: 0
```

I then repeated the production unmount path in the real browser, on a second
fresh instance (same port, `DSH_ROUTER_DATA_DIR=/tmp/r20v-leak`), reading the
document listeners with the CDP console API (`getEventListeners(document)`):

| point | refresh subs | close-editor subs | keydown subs | shell |
| --- | --- | --- | --- | --- |
| Router mounted, no editor | 0 | 0 | 1 | present |
| floor editor open | **1** | **1** | 2 | present |
| click "Plugins" with the editor still open (RouterPage unmounts) | **0** | **0** | 1 | absent |
| back to Router | 0 | 0 | 1 | present, no stale popover |

So in the paths I exercised — including the real page unmount with an editor
open — the gated subscription detaches cleanly, and I did **not** find a
production path to the leak with the current design. The leak needs the
unconditional mount-time subscription the repro uses; the gate removes that
exposure. Limits of this check: I did not patch the tree to force the
unconditional counterfactual.

## Findings / discrepancies (none blocks R-20-01)

1. **Both live pairs PASS; no functional discrepancy with R-20-01.** Editor-open:
   draft kept and value updated. Editor-closed: value updated.
2. **F-20-01 production reachability is narrower than its wording.** The repro
   confirms the vendor bug, but the gated subscription was created only after an
   editor opened and was removed on dispose while still open — both in happy-dom
   (leaked `[]`) and in the real browser unmount (refresh subs 1→0 on leaving
   Router). "Still real, but avoided by the gated-subscription design" holds for
   the live trigger; the follow-up should say the leak is demonstrated only by
   the unconditional repro.
3. **Hygiene, pre-existing:** two orphaned `mount.test.ts` processes (PIDs
   `75066`/`75070`, parent 1, state S) started **2026-11-29 18:12:49** are still
   running; commit `74361d1` ("keep the refresh subscription unconditional")
   landed at 18:12:02, 47 s earlier. They pre-date my session (started 18:44) and
   my run of the current tree exits in 0.95 s without adding any. Not mine to
   kill; worth cleaning up.
4. **Informational:** the first editor-open after mount dispatches one
   `router:overview-refreshed` with the *unchanged* payload (observed
   `{floorTps:30, rev:1}`), because the shell's `lastOverviewPayload` starts
   `null`. It is harmless (same policy re-applied, no data loss), but it is an
   extra message/render on first open.
5. **Bookkeeping:** `run.json` still has `status: "ready"`, `S3`–`S7` `pending`,
   `evidence: []`, `reviews: []` while its `nextAction` says "Review — both live
   pairs verified" and the notes claim S3 committed. The lead should update
   run.json/Paper before Review/Done; I did not edit them.

## Limitations

- Single-user isolated instance on 52286 with its own `DSH_ROUTER_DATA_DIR`; the
  policy is an in-memory Ref, so the instance starts at rev 1.
- Live checks are DOM + pixel evidence from my own headless Chrome; no DevTools
  MCP session was needed for this behavior (the run does not change a design token).
- I did not exercise saving the surviving draft; the Save button and draft were
  present and the model/server revs matched (rev 2), but that is inspection, not
  a save run.
- The live teardown check in the F-20-01 section ran on a second fresh instance
  (`/tmp/r20v-leak`, same port/profile, `OMLX_*` unset), after the two pairs;
  the F-20-01 conversation is a follow-up note, not a Run 20 requirement.

---

# Re-verification at c695be6

Repair commit: `c695be6618c884aa98455dae1fd25267f38167f8`; tree HEAD `a9e80e9`.
The two commits after the repair are docs-only: `git diff c695be6 a9e80e9 -- packages/ scripts/ tsconfig.json tsconfig.test.json package.json`
is empty, so the code under test is the repair. This round answers rev20's
three checks with my own observations; the lead's independent pass E-20-09
corroborates pairs A/B.

## Environment (re-verification)

| item | value |
| --- | --- |
| instance | port **52286**, profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/r20v2` (removed first), `OMLX_*` unset |
| browser | headless Chrome 158.0.8127.89, CDP **9360**, `/tmp/r20v2-chrome`, 1440×900 |
| policy timeline | rev 1 floor 30 → rev 2 floor 37 (pair A) → rev 3 floor 30 (pair B) → rev 4 floor 44 (B2) |
| cache | 10 s (`packages/plugin/lib/evidence.js:925`); waited **12 s** before every Refresh |

## The served client is the repaired bundle

The page loaded the router module inside the settings-shell loader group
(`/plugins/??@deepseek-ai/dsh-client-ui-settings-shell/client.js,…,@dsh-local-router/plugin/client.js&rev=923506f2f61b`).
Fetched from the running page: 4,340,242 chars; the committed
`packages/plugin/client/index.js` (2,315,346 chars, sha256
`cd0c55c0bdcc5a87…`) occurs **byte-for-byte at offset 562,922** (the slice hash
equals the file hash), with `planOverviewRefresh` ×2 and
`lastOverviewSignature` ×0 in both. A standalone
`/plugins/??@dsh-local-router/plugin/client.js` URL 404s in this boot because
the router is grouped with the settings shell; the grouped payload is what the
browser actually runs.

## Gates (re-verification, on the a9e80e9 tree)

| gate | result |
| --- | --- |
| tsc source | `node node_modules/typescript/bin/tsc -p tsconfig.json` → `SOURCE_EXIT=0` |
| tsc test | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` → `TEST_EXIT=0` |
| client build | `node scripts/build-client.mjs` → `BUILD_EXIT=0`; `wrote … index.js 2315346 chars, 68048 lines`; sha256 before = after = `cd0c55c0bdcc5a877bd842d2fc3c45c1c92b850f301678310c04db2fdf21e79e` → **byte-identical** |
| full suite | package `test` script → **tests 315 / pass 315 / fail 0**, exit 0, 677.83 ms (re-run after the run.json record update: same 315/315) |
| run-state | `node scripts/run-state.mjs runs/20-refresh-keeps-draft/run.json` → `valid` |
| paper-sync | `node scripts/paper-sync.mjs check runs/20-refresh-keeps-draft/run.json` → `paper matches run.json (24 nodes)` |

## A — editor OPEN: same content node, draft kept, event observed, no close

Marked before the Refresh: the `[data-router-tab=overview]` wrapper **and** the
`.router-overview` page root inside it.

| step | observed |
| --- | --- |
| before (rev 1) | popover present, range `"42"`, text `"FLOOR \| × \| 42 tps \| Save \| Cancel"`, rendered `"30 TPS FLOOR"`; event log before Refresh = only `router:editor-state {open:true}` (no refreshed event on editor open — F-20-02 fix observed) |
| real POST (page-context fetch, same-origin) | `POST /api/router/policy {expectedRev:1, patch:{floorTps:37}}` → **200** `{"ok":true,"policy":{…,"floorTps":37,…,"rev":2}}` |
| wait | 12 s |
| Refresh | click `button[aria-label="Refresh evidence"]` |
| after | wrapper **same** node, page root **same** node, popover present, range `"42"`, popover text unchanged, rendered **`"37 TPS FLOOR"`**; poll saw `30→37` |
| events after the click | exactly **1** `router:overview-refreshed` `{floor:37, rev:2, models:2}`; **0** `router:close-editor` |

Captures: [reverify-editor-open-before.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/reverify-editor-open-before.png)
(draft 42, floor 30) · [reverify-editor-open-after.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/reverify-editor-open-after.png)
(same popover and draft 42, floor 37). Seen visually.

## B — editor CLOSED: root replaced, value updated

| step | observed |
| --- | --- |
| close | `button[aria-label="Close editor"]` → `router:editor-state {open:false}`; popover absent; rendered `"37 TPS FLOOR"` |
| mark | `[data-router-tab=overview]` wrapper + `.router-overview` page root |
| real POST | `POST /api/router/policy {expectedRev:2, patch:{floorTps:30}}` → **200** rev 3, floor 30 |
| wait | 12 s |
| Refresh | click `button[aria-label="Refresh evidence"]` |
| after | wrapper **same** (the per-tab slot is reused), page root **REPLACED**, popover absent, rendered **`"30 TPS FLOOR"`**; poll saw `37→30` |
| events after the click | **none** (no refreshed event, no close-editor; the remount path) |

Captures: [reverify-editor-closed-before.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/reverify-editor-closed-before.png)
(no popover, floor 37) · [reverify-editor-closed-after.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/reverify-editor-closed-after.png)
(no popover, floor 30).

Identity nuance: `[data-router-tab=overview]` is the shell's per-tab **slot**
(`ensureWrapper` reuses it, `disposeContent` empties it), so it survives a
remount by design. The node that answers "did the page remount?" is the
`.router-overview` page root inside the slot: same in A, replaced in B. Both are
reported above.

## C — B2 delta: late /api/router/models on a no-editor Refresh

Cheap enough to run with one CDP Fetch interception. No editor open, rev 3
floor 30; the real `/api/router/models` listed two models
(`DeepSeek-V4.1-Flash`, `DeepSeek-V4-Pro`). I enabled `Fetch` on
`*api/router/models*`, POSTed `floorTps 44` with `expectedRev 3` (rev 4),
waited 12 s, and clicked Refresh.

| step | observed |
| --- | --- |
| models request paused | at +52 ms after the click |
| overview settles (models still held) | page root **replaced** (remount), rendered `"44 TPS FLOOR"`; picker still listed only the two old models — the first mount used the old sibling |
| late response | after ~0.5 s I fulfilled the paused request with the real body **plus one extra `remoteModels` entry `Delayed Probe`** (declared synthetic, see below) |
| after the late settle | page root replaced again; `ui-select[aria-label="Main model"]` items became `DeepSeek-V4.1-Flash`, `DeepSeek-V4-Pro`, `Delayed Probe`; no refresh/close events (remount path) |

Capture: [reverify-b2-late-models-picker.png](../../docs/assets/runs/20-refresh-keeps-draft/verify/reverify-b2-late-models-picker.png)
— the open picker visibly lists the late `Delayed Probe` entry, floor 44.

Honesty note: the real models list is identical across a refresh, so a stale
picker would be indistinguishable from a current one. The extra entry was
injected **only** so the late sibling's arrival is observable; the response was
otherwise the real body. This proves the settings-shell wiring (a late models
change remounts the mounted page and the picker renders it), not a natural
model-list change.

## Agreement with E-20-09

My pairs A/B agree with the lead's E-20-09: editor open keeps the same page
root and renders the new floor (30→37 here, 30→44 there); editor closed
replaces it and renders (37→30 here, 44→30 there). This round additionally
measured the draft (`42` kept), the event counts (1 refreshed, 0
close-editor), and the B2 late-models delta that E-20-09 left open.

## Findings (re-verification; none blocks)

1. **Pairs A, B and C all PASS**; the served client is the committed repaired
   bundle byte-for-byte.
2. **The "root" wording needs the slot nuance:** `[data-router-tab=overview]`
   is reused across remounts (same in A and B); the page root
   `.router-overview` is the node that is same in A and replaced in B. Report
   the page root when naming the remount identity.
3. **F-20-06 is directly observed in C:** with no editor, a Refresh whose two
   fetches resolve separately remounts twice (overview settle, then models
   settle). The end state is correct; the extra mount is the recorded low
   finding.
4. **B2 evidence is controlled, not natural:** the late response carried the
   real body plus one injected model; a naturally changing model list was not
   available on this instance. Stated in the record so the proof is not
   overstated.
5. No disagreement with the lead's run; if anything, this round closes the (C)
   item E-20-09 left open.
