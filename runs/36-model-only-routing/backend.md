# Run 36 backend handoff (i36-backend, 2026-12-04)

Fan-out stopped at Owner's order (oMLX saturation). Slices A/B/D + route-application landed green before the stop; slice C (host wiring) + probe wiring + maxDepth sync are UNFINISHED. Do not run heavy gates until the machine is free.

| slice | files | red test | green | unfinished |
|---|---|---|---|---|
| 1 domain | packages/domain/src/{policy,routing,ledger,Policy.aggregate,evidence}.ts + 5 tests | routing.test.ts (4 gates, scopeless decision, floor names tps+floor, unknown tps does not skip); ledger.test.ts (load gate union keeps legacy 'scope'); Policy.aggregate.test.ts (scope commands gone); policy.node.test.ts (model+role sentence); evidence.test.ts (scopeless RoutingView policy) | 55 pass / 0 fail | none |
| 2 decision machine | packages/plugin/lib/routing.js + routing.test.js | routing.test.js: GATES=4, decide(policy,telemetry,{role,chain,speedFor}) returns whole decision, roleOf 'unknown', chain walk + skipped[], exhausted 'no usable model', buildDecisionRow writes notAppliedReason/skipped/tpsSource, never scope/deferredTo | 22 pass / 0 fail | none |
| 2 seam | packages/plugin/lib/route-application.js + .test.js (i36-backend) | rewritten: decide() owns the chain walk (DEC-36-15), per-role chains (DEC-36-14), notAppliedReason replaces deferredTo, no scope plumbing | 21 pass / 0 fail | none |
| 2b probe | packages/plugin/lib/telemetry.js + telemetry.test.js | SPEED_SAMPLE_TTL_MS 15min, BELOW_FLOOR_REPROBE_MS 10min, createSpeedProber (sampleFor/speedFor/sweep/reprobeDue), expired sample = unknown never skips | 18 pass / 0 fail (verified after stop; d36-probe's closing 'no edits' report is stale - the tree is green) | index.js wiring NOT done |
| 2c host wiring | host.js, index.js, settings-store.js, evidence.js + tests | NOT WRITTEN (c36-host stopped in analysis; handoff scratch/c36-host.md) | none | ALL: scopeless initialPolicy/PATCH_KEYS/write, LOAD_GATES disk rows + log dropped rows, tool descriptions (4 gates, no scope/deferred, role enum + advisor/unknown), index.js seed strip + probe wiring + speedFor, evidence.js GATE_DESCRIPTIONS 4 gates + scopeless routingView.policy |
| 2d maxDepth sync | index.js/settings-store.js read-side | NOT WRITTEN | none | read-side derivation roles.l3.enabled from subagent.maxDepth (>=2/1); write side applyL3Depth already exists |
| host/policy-api.ts | scopeless patch | NOT WRITTEN | none | still imports ScopeSchema/MainScopeSchema from Policy.aggregate.ts which child A deleted -> typecheck FAILS until fixed |

Integration state: git tree dirty (16 files, +2175/-1441); stash@{0} holds an earlier route-application.js draft (superseded by the working-tree version - drop or keep, your call). Baseline was 754 tests / 747 pass (5 known-external scripts/model-config.test.mjs fails). Test cmd: export ELECTRON_RUN_AS_NODE=1; "/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness" --experimental-strip-types --test <file>.

Known breakages to fix first (in order): (1) host/policy-api.ts imports deleted ScopeSchema/MainScopeSchema; (2) host.js still scope-shaped (SCOPES/initialPolicy/PATCH_KEYS/write checks/tool descriptions); (3) evidence.js GATE_DESCRIPTIONS + routingView.policy carry scope; (4) index.js: no probe wiring, no seed strip for scope keys, loadLedgerRows silent-drop, no speedFor into createRouteApplication; (5) route-application.test.js expects route-application to pass { role, chain, speedFor } into decide() - verify against final routing.js decide() context shape.

Roster: a36-domain (slice 1, done), b36-routing (slice 2, done), d36-probe (slice 2b lib, done), c36-host (slice 2c/2d, NOT done - analysis only), i36-backend (seam route-application + integration, partial).
