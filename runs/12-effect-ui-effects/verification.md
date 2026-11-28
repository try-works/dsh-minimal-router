# Run 12 verification — Effect UI policy writes as Commands

- Verifier: run12-verifier (subagent, independent of author)
- Date: 2026-11-28 17:48–18:00 +08:00 (Asia/Shanghai)
- Final tree verified: **c1394f2** "fix(run12): testable Command mapping, 409 recovery, pending guard" (2026-11-28 17:52:34 +0800), clean working tree apart from this file.
- Also verified in the first pass: **dc8b979** (feature) + **27b84ed** (docs), i.e. the tree the review brief named; the same PASS holds there, and c1394f2 was re-verified end-to-end after it landed mid-run (see *Tree timeline*).
- Live instances: separate profile `router-test` on **127.0.0.1:52222**, `DSH_ROUTER_DATA_DIR=/tmp/router-verify-run12`, no `OMLX_*` exported, both killed afterwards.
- Method: no code changes; repo writes limited to this file. Raw artifacts in `/tmp` (paths + SHA-256 below).

**Verdict: PASS for R-12-01, R-12-02, R-12-03** at dc8b979 and again at final HEAD c1394f2. Findings V-12-02..V-12-07 remain (none blocks the requirement set; V-12-07 is an acceptance-wording decision for the lead).

## Tree timeline (read this with the verdicts)

| Time (+08) | Tree | Suite | tsc | Live |
| --- | --- | --- | --- | --- |
| 17:49–17:50 | **dc8b979** / 27b84ed, clean | **258/258 pass** | main 0, test 0 | yes, 1440 captures `/tmp/run12-*` |
| 17:51–17:52 | uncommitted edit by another agent (Overview.ts +43/−16, both UI test files) | 259 tests, **257 pass / 2 fail** | main 0, test 0 | not run (bundle stale) |
| 17:52:34 → | **c1394f2** (the same edit, committed and completed), clean | **258/258 pass** | main 0, test 0 | yes, 1440 captures `/tmp/run12b-*` |

The intermediate red state was real: `model.pending` was set on every write and never cleared, so the second write was dropped, and two Story tests failed. c1394f2 clears `pending` in both `PolicySaved` and `PolicySaveFailed`, so the guard is safe; I re-ran everything against it rather than certifying the intermediate tree.

## Step 1 — suite + both typechecks

```sh
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
cd /Users/erik/DEV/dsh-local-router
"$NODE" --experimental-strip-types --test <27 files from package.json scripts.test>
"$NODE" node_modules/typescript/bin/tsc -p tsconfig.json
"$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json
```

dc8b979 (17:49, clean tree):

```
ℹ tests 258   ℹ pass 258   ℹ fail 0   ℹ duration_ms 566
MAIN_EXIT=0   TEST_EXIT=0
```

c1394f2 (17:54, HEAD c1394f2):

```
ℹ tests 258   ℹ pass 258   ℹ fail 0
MAIN_EXIT=0   TEST_EXIT=0
```

## Step 2 — purity greps (c1394f2)

| Check | Command | Result |
| --- | --- | --- |
| fetch in Overview | `grep -n 'globalThis.fetch' packages/ui/src/Overview.ts` | exactly one, line 152, inside `SavePolicy` body (`Command.make("SavePolicy"` at :145). Same single hit at dc8b979 (line 129). Nothing in `init` or any `update` handler. |
| CustomEvent in Overview | `grep -rn 'CustomEvent\|addEventListener\|dispatchEvent' packages/ui/src` | no matches. |
| old untyped bridge | `grep -rn 'policy-save-failed' .` | only docs/runs (run.json, briefs, run 11 audit, run 08 report). No hit in `packages/**` source or the built bundle. `git show dc8b979 -- packages/plugin/client/RouterPage.ts` deletes the 8-line useEffect/listener. |
| bundle freshness | `shasum -a 256 packages/plugin/client/index.js` | dc8b979 build `d33e8c51…` (mtime 17:47); c1394f2 build `f2466673bd5bbe14e8592a8e444d41dd8bf2279dbec1355ff3ddceb20b8077e0` (mtime 17:52, contains `saveResult`, `policy-save-failed` count 0) — the linked profile bundle matches each commit, so the live runs exercised the reviewed code. |
| write handlers are Commands | read Overview.ts:215–252 | `CommittedScope`, `PickedOption`, `SaveEditor` all `$.evolve(...).run(SavePolicy.make({ …, expectedRev: $.model.policy.rev }))`; `init` is a pure object. |

## Step 3 — live write through the UI (Command executed, not optimistic)

Boot (as briefed, both runs):

```sh
rm -rf /tmp/router-verify-run12 && mkdir -p /tmp/router-verify-run12
unset OMLX_*
export DSH_ROUTER_DATA_DIR=/tmp/router-verify-run12
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  --profile router-test --no-open --port 52222
# dsh web: http://127.0.0.1:52222/?token=<redacted>
```

There is no on-disk policy in this build (`packages/plugin/lib/index.js:43` `createRouterRuntime(config.policy ?? initialPolicy())`; persistence covers only connection.json / session-routing.json / ledger), so each instance starts at rev 1 and any rev increment is the Command's own.

Baseline (`GET /?token=…` → 303 + `dsh-auth` cookie, then `GET /api/router/policy`):

```json
{"policy":{"subagentScope":"localAndRemote","mainScope":"remoteOnly","floorTps":30,"mainModel":"deepseek-v4-pro","advisoryModel":null,"rev":1}}
```

Driven through Chrome CDP on 9333 at 1440×900: click Router → open the Subagent scope `ui-select` (`aria-label="Subagent scope"`) → click the `UI-SELECT-ITEM` "Remote models only".

```
chip-before: "Local and remote models"
open: clicked
options: ["Local and remote models","Local models only","Remote models only"]
option-click: clicked:UI-SELECT-ITEM
chip-after: "Remote models only"
save-failed-events: 0
save-error-node: none
net request:  POST http://127.0.0.1:52222/api/router/policy
              {"expectedRev":1,"patch":{"subagentScope":"remoteOnly"}}
net response: 200
```

Server after the UI write:

```json
{"policy":{"subagentScope":"remoteOnly","mainScope":"remoteOnly","floorTps":30,"mainModel":"deepseek-v4-pro","advisoryModel":null,"rev":2}}
```

Exactly one POST (no duplicate, no retry loop); the body carries the mount policy's `expectedRev`; the 200 result replaces the model policy with the server's rev 2; the chip changes only after the response.

- dc8b979 capture: `/tmp/run12-verify-policy-command-1440.png` — 1440×900, sha256 `0315f371656552821d927c3c989742ea1bc19dcb2918d00b6f93f612b94d58ef`
- c1394f2 capture: `/tmp/run12b-verify-policy-command-1440.png` — 1440×900, sha256 `3d3b71dc45535ccce27d028bbdb69bf5e46cb86c783e5df79c016bc2c6ef7f3a`
- author's committed capture `docs/assets/runs/12-effect-ui-effects/policy-command-write-1440.png` (sha256 `5381483d…`) shows the same post-write state at 1440×900.

### Additional live probe — 409, recovery and retry (c1394f2)

Out-of-band `curl POST {"expectedRev":2,…}` moved the server to rev 3 while the page still held rev 2; the same selector then picked "Local models only":

```
POST {"expectedRev":2,"patch":{"subagentScope":"localOnly"}} → 409
     body: {"ok":false,"conflict":true,"policy":{…,"subagentScope":"localAndRemote",…,"rev":3}}
inline copy: "Policy changed elsewhere — the latest policy has been loaded"
chip-after-409: "Local and remote models"          (adopted the server policy from the conflict body)
untyped events: 0
retry (same option):
POST {"expectedRev":3,"patch":{"subagentScope":"localOnly"}} → 200
     body: {"ok":true,"policy":{…,"subagentScope":"localOnly",…,"rev":4}}
chip-after-retry: "Local models only"; error cleared; server rev 4
```

Capture 1440: `/tmp/run12b-verify-409-1440.png` — 1440×900, sha256 `1e6f0640fe17d7e52ff341a77de0a5df5e7abeb3e83a398ecd5728bc5b4f5387`.

At dc8b979 the same probe showed the pre-recovery contract: 409 kept the chip and the model at rev 2 (retry still sent `expectedRev:2`, proving no optimistic drift; capture `/tmp/run12-verify-409-1440.png`, sha256 `0075073…`). Both contracts avoid optimistic drift; they differ in what happens after the failure (see V-12-07).

## Requirement verdicts (final HEAD c1394f2; dc8b979 identical for R-12-01/03)

| Req | Acceptance | Verdict | Evidence |
| --- | --- | --- | --- |
| R-12-01 | Policy writes are Commands; init/update pure | **PASS** | single fetch in the `SavePolicy` body (Overview.ts:145–170); `init` pure; all three write handlers issue `$.evolve(...).run(SavePolicy.make(...))`; Story "issuing CommittedScope does not call fetch"; live traffic is the Command path only |
| R-12-02 | Typed success/failure; server policy replaces local; 409 inline error; no rev drift | **PASS** (with V-12-07 on wording) | live 200 → server rev 2 adopted, chip changes only after the response; live 409 → typed inline copy, no optimistic change, recovery adopts the server's rev 3 (c1394f2) / holds rev 2 (dc8b979); Story covers success, 409-with-null-policy (rev stays 1) and the `saveResult` mapping (`ok`, conflict, invalid) |
| R-12-03 | Untyped `router:policy-save-failed` removed | **PASS** | no source/bundle hit; RouterPage listener deleted in dc8b979; live probe armed `window`+`document` `router:policy-save-failed` listeners and counted 0 across one success, one 409 and one retry (both commits) |

## Findings

| ID | Sev | Finding |
| --- | --- | --- |
| V-12-01 | RESOLVED | The tree moved mid-verification (uncommitted Overview.ts + tests at 17:51–17:52) and was red at that instant: 259 tests / 257 pass / 2 fail, because `pending` was set and never cleared. Committed as c1394f2 17:52:34, which clears `pending` in `PolicySaved`/`PolicySaveFailed`; re-verified green (258/258, tsc 0/0) and re-run live. No action beyond noting the run's evidence timestamps. |
| V-12-02 | MEDIUM (coverage) | At c1394f2 there is still **no Scene test for the Command-failure render**: the old duplicate prop test was removed, but nothing sends `PolicySaveFailed` in `Overview.scene.test.ts` (it imports `OverviewMessage`/`SavePolicy` without using them). The `model.saveError` node (`.router-save-error`, Overview.ts:404–411) is asserted only by Story (`s.model.saveError`) and by the live 409 captures. R-12-02's "Scene asserts the error render" is satisfied only through the `policyError` prop (:42), not through a Command result. |
| V-12-03 | RESOLVED | `patchFor` / `saveResult` now have a unit test (Overview.test.ts:50–69: floorTps/mainModel/advisoryModel mapping, ok, conflict, invalid body). |
| V-12-04 | LOW (a11y) | `.router-save-error` still has no `role="alert"`/`aria-live`, so the 409/offline copy is not announced (live-checked: `role=null`, `aria-live=null`). Not an R-12 acceptance item. |
| V-12-05 | INFO | The shell still uses the untyped `router:open-overview` CustomEvent (Run 11 F-29). Out of R-12-03's scope (which names only policy-save-failed), but the "untyped event bridge" is only gone for the failure channel. |
| V-12-06 | INFO | Isolation note: `DSH_ROUTER_DATA_DIR` relocates only connection/session-routing/ledger; policy is in memory per instance, so rev 1 → 2 is not inherited state. The empty `/tmp/router-verify-run12` after a run is expected (no ledger writes, no settings writes). |
| V-12-07 | LOW (acceptance wording) | c1394f2's 409 recovery adopts the conflict policy: with a `conflict:true` body the model moves rev 2 → 3 (the server's value) and rewrites the chip; only the null-policy case keeps rev (Story :24–32). That re-sync is sensible, but R-12-02 says the 409 "does not advance rev", so the acceptance text and the behavior disagree — either reword the requirement to "never advances optimistically; on a conflict it re-syncs to the server's rev" or drop the recovery. Related edge: the copy "the latest policy has been loaded" is unconditional, yet the Story test with `policy: null` asserts that same copy while the stale policy is kept — false in that case. |

## Cleanup

- Both instances killed; `curl http://127.0.0.1:52222/` → connection refused afterwards. `pgrep -fl 'router-test'` shows only the pre-existing author instance on 52221 (PID 43684), untouched.
- Left behind for the lead/reviewer: `/tmp/router-verify-run12` (empty), `/tmp/run12-cookies.txt`, `/tmp/run12-verify-*.mjs`, `/tmp/run12b-verify-*.mjs`, and the four 1440 captures listed above.
- Repo change from this verification: this file only (`git status` → `?? runs/12-effect-ui-effects/verification.md`, HEAD c1394f2).
