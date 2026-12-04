# Run 36 — independent verification (36-model-only-routing)

| | |
|---|---|
| Verifier | v36-verify (independent; did not write Run 36 code) |
| Date | 2026-12-04 (Asia/Shanghai) |
| Repo state | HEAD `6f22a7c` (`run 36 A-36-14…`); last commit touching `packages/` is `eb2b42a`; working tree clean |
| Code under test | `packages/plugin/lib/*` (host/routing/route-application/telemetry/settings-store), `packages/domain/src/*`, `packages/ui/src/EvidencePages.ts` |
| Constraints honoured | no edits under `packages/**`, `scripts/**`, `docs/**`; the live app/profile was read only — **not restarted, not modified** |
| Method | copied the real ledger to a temp dir and booted the shipped `index.js` `apply()` against it; called the shipped exported functions directly; no behaviour claim below rests on a repo test |

Harness scripts live in `/tmp/v36/*.mjs` (ephemeral, outside the repo). Every command was run with
`PATH=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH`.

## Headline

* The real ledger loads **773/773 rows, 0 dropped** (580 of them carry the removed `gate:'scope'`); a rejected row **is** logged with its id and field name.
* `decide()` is genuinely model-only and concurrency-aware: 5 sessions / pool 40 / floor 30 → **remote, observedTps 8, gate `floor`**; at the ceiling → **gate `headroom`**.
* Two requirements are **PARTIAL** and one claim is a real defect: the registered **`router_route` tool records `role:"l1"` for a depth-2 agent and for an agent with no depth**, so R-36-08's "never a silent l1" does not hold on that surface (§5, risk 1). R-36-10's row does not record the ceiling, and R-36-06's no-model decision line is degenerate.
* The **running DSH process still executes the pre-change build** and cannot show this code until a restart (§6).
* Gates: typecheck **0 / 0**; suite **813 tests, 806 pass, 5 fail, 2 skipped** — all five failures are `scripts/model-config.test.mjs` (external profile drift), unrelated to Run 36 (§7).

## 1. Real ledger migration (R-36-03 / DEC-36-05)

Copied `~/.dsh/storages/dsh-local-router/ledger/ledger.jsonl` (md5 `2459ec7b93d446c59a1a5e71ea4451c4`) to a temp data dir and booted the shipped plugin (`apply(ctx,{dataDir,…})`, `/tmp/v36/boot-load.mjs`).

Command:

    node /tmp/v36/boot-load.mjs

Observed (frozen copy, 2026-12-04 22:16 local):

    totalNonEmptyLines: 773
    boot.loadedRowsViaToolList: 773
    boot.warnings: ["router evidence routes not mounted: ctx.webServer is unavailable"]
    independent.acceptedByValidateRow: 773
    independent.rejectedCount: 0
    distribution.gateCounts: { floor: 162, scope: 580, fallback: 31 }
    distribution.roleCounts: { "(absent)": 705, "l2": 68 }
    distribution.decisionCounts: { local: 37, remote: 736 }
    distribution.withScopeField: 773
    distribution.deferredToRows: 199

* **725-row premise drift**: the live ledger has grown to **773** rows since A-36-03 (the running app keeps appending: newest row `at 2026-12-04T14:14:30.688Z`). The proportions still hold (no row carries a role, 68 do not).
* No row is dropped, and the legacy `gate:'scope'` rows load (580 of them).
* Boot is not destructive: the copied ledger file still had 773 lines after boot (the loader does not re-append through the wrapped `record`), and a second boot did not duplicate rows (775 → 775).

**Drops are logged.** Appending six deliberately broken lines (`/tmp/v36/drop-logging.mjs`, 782 lines in, 775 rows out):

    router: dropped ledger line (invalid JSON)
    router: dropped ledger line (not a row object)      (×2: null, 42)
    router: dropped ledger row "bad-gate-1" (invalid gate)
    router: dropped ledger row "bad-role-1" (invalid role)
    router: dropped ledger row "missing-floor-1" (invalid floorTps)
    legacy row loaded: { id: "legacy-scope-1", gate: "scope", role: "unknown" }

6 of 6 rejected lines/rows are logged with a field name. The 7th "lost" row was a **duplicate id**, which the loader skips silently (`index.js:675` `if (existing.has(row.id)) continue` — no log). That is the only silent path left, and it cannot occur from generated ids in normal operation, but it is unlogged.

## 2. A legacy row is not a new write (R-36-03)

Command: `node /tmp/v36/legacy-and-roles.mjs` (real `createRouterRuntime` + real `router_ledger` tool).

| case | result |
|---|---|
| `runtime.load({gate:"scope"})` | accepted, list length 1 |
| `runtime.record({gate:"scope"})` | `{invalid:true, field:"gate", value:"scope"}`, list length unchanged |
| `router_ledger{action:"record", row.gate="scope"}` | `{ok:false, invalid:true, field:"gate", message:'invalid ledger row field "gate"'}` |
| roles `l1/l2/l3/advisor/unknown` | all accepted |
| role `l9` / `""` / `null` | rejected, `field:"role"` |
| gates `residency/headroom/floor/fallback` | accepted |
| gate `bogus` / `scope` | rejected, `field:"gate"` |
| `tpsSource` `measured/probe/unknown` | accepted |
| `tpsSource` `live` / `bogus` | **also accepted** — `validateRow` only checks "is a string" (`host.js:158-160`); the enum is advertised in the tool schema but not enforced on record |

## 3. Concurrency (R-36-10 / DEC-36-19/20)

Command: `node /tmp/v36/concurrency.mjs` (real `decide()`; policy floor 30, L1 = `local-a` then remote fallback `remote-b`, telemetry residents `["local-a"]`, headroom 0.6, pressure ok).

A — 5 active sessions, poolTps 40, ceiling 16:

    { target: "remote", provider: "remote-provider", model: "remote-b", gate: "floor",
      reason: "local local-a below floor: 8 tps effective (40 tps pool, 5 sessions); using remote remote-b (next in the l1 chain)",
      skips: [{ model: "local-a", reason: "local local-a below floor: 8 tps effective (40 tps pool, 5 sessions)" }],
      floorTps: 30, observedTps: 8, tpsSource: "measured", poolTps: 40, activeLocalSessions: 5,
      policyRev: 2, role: "l1" }

B — `activeLocalSessions == concurrencyCeiling` (5 of 5):

    { target: "remote", model: "remote-b", gate: "headroom",
      reason: "local pool at ceiling (5 of 5 sessions); using remote remote-b (next in the l1 chain)",
      observedTps: 64.5, poolTps: 40, activeLocalSessions: 5, role: "l1" }

C — one session (no contention): `target:"local", model:"local-a", observedTps:64.5` — the division only applies when `active > 1`.
D — every candidate at the ceiling with an empty fallback: one decision, `model:null, gate:"fallback"`, reason `"no usable model for l1: local-a (local pool at ceiling (16 of 16 sessions)); every local candidate is at the concurrency ceiling (16 of 16 sessions)"` — no queue, no pre-emption.
E — no load facts supplied: behaves as before (local, measured 64.5).
G — invalid ceilings (`undefined`, `0`, `-1`, `NaN`, `"8"`): **no headroom skip** in any case; with 20 active sessions the pool-contended floor still routes remote (`2 tps effective`).

## 4. Where the ceiling comes from (DEC-36-19/20)

* oMLX `GET /admin/api/global-settings` → `scheduler.max_concurrent_requests`, floored when a positive finite number, else `null` (`telemetry.js:141-146`); carried as `snapshot.engineMax` (`telemetry.js:238`); an unreachable endpoint leaves it `null` (`telemetry.js:388-394`).
* Host: `loadFactsNow()` → `concurrencyCeilingFor(record.engineMax)` (`index.js:573-589`). `concurrencyCeilingFor` returns the value when positive/finite, otherwise **`DEFAULT_CONCURRENCY_CEILING = 16`** (`routing.js:29-39`).
* Decision: `bindingCeiling()` accepts only a positive finite number; anything else is **`null` = no ceiling** (`routing.js:41-44`).

Measured:

    concurrencyCeilingFor(undefined|null|0|-3|NaN|"8") = 16    (documented default)
    concurrencyCeilingFor(8) = 8 ; concurrencyCeilingFor(2.9) = 2
    decide(load.activeLocalSessions=20, ceiling undefined|0|-1|NaN|"8") -> no headroom skip

So it is **never zero**, and at the decision layer an invalid ceiling is "no ceiling". Nuance: DEC-36-19 says a missing/invalid ceiling means *no ceiling*, while DEC-36-20 says *default 16* — both are true in different layers, but the practical result of a missing `engineMax` is a **16-session cap**, not "uncapped". An engine that explicitly reports `0` is indistinguishable from one that reports nothing (both become 16).

## 5. Role attribution (R-36-08 / DEC-36-12)

Commands: `node /tmp/v36/roles.mjs`, `/tmp/v36/applied-role.mjs`, `/tmp/v36/router-route-role.mjs`.

`roleOf()` / `decide()` (chain: l1 local-a floor 30, l2 local-b floor 25, l3 local-c floor 20, advisor remote-adv floor 40):

    depth 2 -> roleOf l3 -> model local-c  floor 20  role l3
    depth 1 -> roleOf l2 -> model local-b  floor 25  role l2
    depth 0 -> roleOf l1 -> model local-a  floor 30  role l1
    missing delegationDepth / no header / no session -> roleOf unknown
             -> model local-a floor 30, role "unknown",
                reason "role unknown: delegation depth unavailable; using the policy default local-a; …"

Applied path through the real boot (session-routing enabled, `agent/status` + `agent/inbox/claimed`):

    depth 2 agent   -> status decision role "l3", ledger row { surface:"agent/inbox/claimed", role:"l3", model:"flash-next" }
    no-depth agent  -> status decision role "unknown", ledger row { role:"unknown" }

**The agent-facing `router_route` tool fails the same test.** With a booted host and a depth-2 agent:

    route.execute({}, { agent: {id:"agent-d2", session:{header:{delegationDepth:2}}} })
    -> decision.role "l1", row { surface:"router_route", role:"l1", model:"local-a", gate:"fallback" }
    no-depth agent       -> decision.role "l1", row role "l1"

Cause: `createRoutingController.contextFor` defaults `role` to `"l1"` when the input has none (`routing.js:695`) and `host.js router_route` never passes `roleOf(agent)` even though it has `exec.agent`. Live ledger: 705 rows with no role field, 68 with `l2`, **0 with `l3`**, 0 with `null`; no live row uses surface `router_route` today (surfaces: agent/status 488, agent/inbox/claimed 253, pre-step 32), so this is latent, not yet in Erik's history.

## 6. Live surface (can the running app show this code?)

* Mount: `~/.dsh/profiles/desktop/package.json` declares `"@dsh-local-router/plugin": "file:/Users/erik/DEV/dsh-local-router/packages/plugin"` in `dsh.profile.bundles`; `~/.dsh/profiles/desktop/node_modules/@dsh-local-router/plugin` is a **symlink to the checkout** (`ls -la`), so the host reads the repo files at process start.
* Build id: repo `packages/plugin/lib/build-id.js` = `3361427f6240f3a27f5deddded03c19127a0ebd41ecacc6958e72577af89b684`; installed/aliased file identical (sha1 of both = `dd92e2b80a6758f6aa4ee1e0536d1d70daf4ef51`); `index.js`, `routing.js`, `client/index.js` are byte-identical too.
* The process serving this GUI is PID 15280, `/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness … /Users/erik/.dsh/profiles/desktop …`, started **Fri Dec 4 17:08:19 2026**, listening on `127.0.0.1:58103`. The Run 36 code was written at **21:59:18–22:01:15** (same day).
* Proof the running host is the **pre-change** build: its newest ledger rows (`14:13:52Z`, `14:14:14Z`, `14:14:30Z` = 22:13–22:14 +08) still carry `"scope":"localAndRemote"`. The current `buildDecisionRow` (`routing.js:583-634`) cannot write a `scope` field, and `decide()` cannot produce a scope gate.
* `GET http://127.0.0.1:58103/api/router/health` → **HTTP 401 unauthorized** (routes are mounted but the GUI requires auth), so the live build id could not be read over HTTP.

**Verdict: the running app cannot show this code yet. It needs a full DSH restart** (host modules are fixed at process start; reloading the browser/client bundle alone is not enough). I did not restart it.

## 7. Gates (re-run by me)

    ./node_modules/.bin/tsc -p tsconfig.json;          echo $?   ->  0   (no output)
    ./node_modules/.bin/tsc -p tsconfig.test.json;     echo $?   ->  0   (no output)
    node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)
        tests 813 | pass 806 | fail 5 | skipped 2 | exit 1

All five failures are in `scripts/model-config.test.mjs` (lines 32, 40, 98, 163, 190) and every failure message is `tensorfold provider missing` — the test reads Erik's live `~/.dsh/profiles/desktop/cordis.patch.yml`, which no longer declares a `tensorfold` provider. This is external profile drift, not a Run 36 regression: Run 36 touched no provider config. (813/806/5 matches A-36-12 exactly.)

## Requirement verdicts

| Requirement | Verdict | Command | Observed |
|---|---|---|---|
| R-36-01 scope gate removed | **PASS** | `node /tmp/v36/concurrency.mjs`; grep shipped code | `GATES = ["residency","headroom","floor","fallback"]`; no harness decision ever returned gate `scope`; the only `remoteOnly/localOnly` occurrences are legacy-row validation (`host.js:177`) and the legacy domain type (`ledger.ts:27-28`); no reason string names them |
| R-36-02 per-role chain walk | **PASS** | `node /tmp/v36/chain-and-seed.mjs`, `advisor-l2.mjs` | l1 candidates in configured order; skips recorded in order; l1/l2/l3/advisor each use their own model **and floor**; l3-off and empty-l2 fall to the policy default **with a note in the reason**; exhausted chain is one explicit decision. Caveat: without a probe sample every local candidate is judged by the same `telemetry.observedTps` pool number, so per-model differentiation depends on the prober |
| R-36-03 no policy scope; legacy rows load; scope write rejected | **PASS** | `boot-load.mjs`, `legacy-and-roles.mjs`, `chain-and-seed.mjs` | 773/773 real rows load incl. 580 `gate:'scope'`; `record`/`router_ledger` reject `scope` with field `gate`; config seed `{subagentScope,mainScope}` stripped with `router: config names scope (policy.subagentScope, policy.mainScope); these keys are ignored because routing is model-only`; legacy row renders by name via `GATE_COPY[gate]?.name ?? gate` (code + domain decode only — see limits) |
| R-36-04 UI speaks models/roles | **PARTIAL** | grep `packages/ui/src/EvidencePages.ts`; `node /tmp/v36/ui-helpers.mjs` | Models thead = State/Model/Role/Context (no provider column); Routing `GATE_COPY`/`GATE_ORDER` = exactly four; Activity thead has Role/Gate; CSV header `at,requestId,decision,role,gate,model,…` and a real row emits `…,remote,l2,floor,…`; no `remote models only`/`local and remote`/scope copy in `packages/ui/src`. **No live rendered verification** — the running app is the pre-change build and `/api/router/*` returns 401 |
| R-36-05 routing payload decodes without scope | **PASS** | `node --experimental-strip-types /tmp/v36/domain-decode.mjs` | scopeless payload decodes (`policy {floorTps,mainModel,rev}`, `role:"l3"`, `tpsSource:"measured"`); an old payload with `view.policy.subagentScope/mainScope` and `policy.subagentScope` decodes with the extra keys stripped; a ledger `gate:"scope"` row decodes and keeps its gate |
| R-36-06 no deferred / decision always stands | **PARTIAL** | `node /tmp/v36/outcome.mjs`; row keys from `row-fields.mjs` | new row keys contain no `deferredTo` and no `scope`; tool descriptions and `packages/ui/src` contain no `deferred`; `outcomeText` → `"not applied · agent was not ready"`; skips render. **But** `decisionDetail` on the accepted "no usable model" decision (row `model:""`) returns `" · l1 · remote · 65 tps"` — a dangling separator, no model, no "no usable model" text (the page renders this verbatim, `EvidencePages.ts:994-998`); and 199 historical ledger rows still carry `deferredTo`, which the host keeps on load (only the **domain** schema drops it) |
| R-36-07 probe at boot/catalogue; TTL; 10-min re-probe | **PASS** | `node /tmp/v36/probe.mjs`, `recovery.mjs`; code `index.js:359-383,499,719-725` | boot sweep probes missing models only (second sweep: `skipped: "has a sample"`); remote candidate `skipped: "remote"`; refused probe stored `{tps:null, source:"unknown"}`; TTL 900000 → `expired:true, tps:null`; due at 11 min, not 1 min, not when above floor; fresh probe 12 → remote `gate:"floor", tpsSource:"probe"`; failed probe → local still chosen from telemetry; recovered 61 → `target:"local"` again (no sticky penalty) |
| R-36-08 role attribution reliable | **PARTIAL** | `roles.mjs`, `applied-role.mjs`, `router-route-role.mjs` | `roleOf`/`decide` and the **applied** hooks are correct (depth 2 → l3, depth 1 → l2, missing → `unknown` + policy default). **But the registered `router_route` tool records `role:"l1"` for a depth-2 agent and for a no-depth agent** — the exact "silent l1" R-36-08 forbids (see risk 1) |
| R-36-09 Assistants switch == subagent.maxDepth | **PASS** | `node /tmp/v36/maxdepth-sync.mjs` | boot maxDepth 2 → GET `roles.l3.enabled:true`; PUT disable → `update("subagent",{maxDepth:1},rev 3)`; boot maxDepth 1 → `false`; PUT enable → `maxDepth:2`; no settings service → 200 with `issue:{field:"roles.l3.enabled", message:"subagent.maxDepth was not applied: the DSH settings service is unavailable"}` |
| R-36-10 concurrency in the decision | **PARTIAL** | `concurrency.mjs`, `row-fields.mjs` | Decision side PASS (see §3/§4). **The ledger row does not record the ceiling**: fields are `observedTps, poolTps, activeLocalSessions, gate` but no `concurrencyCeiling` (and the decision object has none), so own acceptance "the ledger row records … the ceiling" fails; the ceiling only appears inside the reason text when the headroom gate fired. Host-layer "no ceiling" is a 16 default, not uncapped (§4) |

## Decision register — what I could check (DEC-36-01..21)

| Decision | Verdict | Evidence |
|---|---|---|
| 01 scope gate removed, target enum kept | PASS | four gates; decisions still carry `target: local/remote` |
| 02 four-gate order; floor fallback names tps+floor | PASS | `"local local-a below floor: 8 tps effective (40 tps pool, 5 sessions)"`, gate `floor` |
| 03 no deferred; fall back, record skips; exhausted = no usable model | PASS (routing) / PARTIAL (display) | new rows have no `deferredTo`; skips recorded; the no-model row renders `" · l1 · remote · 65 tps"` |
| 04 Engine unchanged; Models keeps a state marker | PARTIAL | Models `State` column in code; Engine tab untouched in code; not rendered live |
| 05 LOAD_GATES for disk, GATES for writes; UI by-name fallback | PASS | §1/§2 (`gateName` fallback) |
| 06 probe on boot + catalogue change; no request-path probe; remote never probed | PASS | §7 evidence; `speedFor = sampleFor` is synchronous |
| 07 / 10 samples expire; below-floor re-probe every 10 min; no sticky penalty | PASS | TTL expiry → unknown; due only ≥10 min below floor; recovery preferred immediately |
| 08 fallback order = configured chain, never reordered | PASS | candidates evaluated in configured order |
| 09 model+role sentence; docs rewritten | NOT VERIFIED | Paper/docs content is outside this verification (and F-36-08 records that two sentence builders still coexist) |
| 11 local and remote both supported, configured freely | PASS | no scope restriction on candidates; target still resolved |
| 12 role attribution, unknown never l1 | PARTIAL | applied path correct; `router_route` tool silent l1 (§5) |
| 13 maxDepth ⇄ l3.enabled one setting | PASS | §R-36-09 |
| 14 per-role chains incl. advisor | PASS | l1/l2/l3/advisor each own model+floor |
| 15 chain inside decide, route-application only applies | PASS | `route-application.contextFor` passes role+chain+load; no model choice outside `decide()` |
| 16 / 17 children write scratch, lead owns Paper | NOT VERIFIED | Paper process decision, no code/data surface |
| 18 residency is pool-level | PASS | with residents `["local-a"]`, non-resident `local-b`/`local-c`/advisor were admissible |
| 19 fallback not queue/pre-empt; invalid ceiling = no ceiling | PASS (decide) / PARTIAL (host) | §3-G, §4 |
| 20 ceiling from engineMax, default 16, invalid at decision = none; pool/max(1,active) | PASS with the layer nuance | §4; single session uses the raw sample |
| 21 activeLocalSessions from turn lifecycle; leak biases remote; no pre-empt | PARTIAL | counter + turn/end decrement exist (`route-application.js:250-270,474-531,702-708`); I did not simulate a turn/end leak end-to-end, and no live row uses the tool surface |

## What I could not verify, and why

1. **Any rendered page.** The only running host (PID 15280, started 17:08:19) executes the pre-change modules and its `/api/router/*` routes answer **401**; the code on disk was written 21:59–22:01. R-36-04's "the UI shows models" and the "renders" half of R-36-03 therefore rest on source inspection + the shipped helper functions, not on a screenshot. A DSH restart (Erik's call) is required; I did not restart or modify the profile.
2. **The live oMLX ceiling value.** I did not call oMLX; §4 is the code path plus synthetic `engineMax` values. The running snapshot's real `engineMax` is unknown here.
3. **Paper / run-page content** (DEC-36-09/16/17) — outside this verification; I did not open Paper and was told not to edit it.
4. **A turn/end leak end-to-end** (DEC-36-21). I read the counter path and the decrement sites but did not drive a full local turn lifecycle through DSH; the leak direction (over-count → remote) is a design statement I could not falsify.
5. **Historical-row rendering of `gate:'scope'`.** Loaded and decoded correctly everywhere I could run, but the actual Activity/Routing paint needs the restart.
6. **Test adequacy.** Where a requirement's evidence in `run.json` is a repo test (e.g. "red test seeds each depth"), I did **not** treat that as verification; my verdicts come from direct calls with real data. Where a test asserts an internal constant (e.g. `concurrencyCeilingFor(null) === 16`), the test simply mirrors the code — it proves nothing by itself; I checked the behaviour instead.

## Findings (adversarial)

* **F-36-V1 (high) — `router_route` writes a silent `l1`.** Any subagent that calls the registered `router_route` tool gets the Controller's role, chain and floor (policy default) recorded with `role:"l1"`; a session with no readable depth gets `l1`, not `unknown`. This is the same mis-attribution class A-36-03/DEC-36-12 set out to end, and it writes into the same ledger the Activity page reads. Fix is one line in `host.js router_route` (pass `role: roleOf(agent)`) plus `contextFor`'s default (should be `unknown`, not `l1`, or the tool should pass the role explicitly).
* **F-36-V2 (medium) — the ceiling is not on the row** (R-36-10 acceptance 4): `observedTps`/`poolTps`/`activeLocalSessions` are, `concurrencyCeiling` is not, so a headroom decision is only explainable from the free-text reason.
* **F-36-V3 (medium) — no-model decision renders `" · l1 · remote · 65 tps"`** (R-36-06): the accepted "no usable model" state has `model:""` and the current-decision line leads with an empty part.
* **F-36-V4 (low) — `tpsSource` enum is not enforced** on `router_ledger` record: `"live"`/`"bogus"` are accepted even though the advertised schema is `measured|probe|unknown`.
* **F-36-V5 (low) — duplicate ids are skipped without a log** at boot (`index.js:675`); every other rejection is logged.
* **F-36-V6 (low) — two-layer ceiling semantics** (DEC-36-19 vs DEC-36-20): a missing/invalid `engineMax` becomes a 16-session cap at the host, not "no ceiling".
* **F-36-V7 (low) — per-model floor evidence is really per-pool** unless a probe sample exists: `resolveFloorSpeed` falls back to one `telemetry.observedTps` for every local candidate, so a multi-model chain is gated by the same number until the prober has sampled each model.

## Most important risk

**The router_route tool surface still attributes every step to L1** (F-36-V1). The run's whole justification is that 671/725 historical rows carried no role and assistants were routed and reported as the Controller; the applied path is fixed, but the agent-facing tool that records decisions into the same ledger re-introduces exactly that silent L1 — and a missing depth is recorded as `l1` rather than `unknown`. It is latent today (no live row uses `surface:"router_route"`), which is why it did not show up in the suite or in the ledger; it will show up the first time an agent inspects its own routing.
