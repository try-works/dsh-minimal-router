# c36-host handoff (Run 36, host wiring slice)
Files touched: NONE - stopped in read/analysis phase, no edits, no tests run.
Red test written: NONE. Green: nothing new.
Unfinished: all of host.js, index.js, settings-store.js, evidence.js + their tests (scopeless policy, LOAD_GATES, tool descriptions, seed strip, ledger row logging, probe wiring, maxDepth read-sync, evidence four gates).

Integrator notes (what I verified in the tree at stop time):
1. git clean at 34c9def; routing.js still exports GATES with scope (b36-routing owns it) - host.js must not hardcode gates; keep importing GATES and add LOAD_GATES locally.
2. telemetry.js has NO createSpeedProbe / SPEED_SAMPLE_TTL_MS / BELOW_FLOOR_REPROBE_MS yet (d36-probe running). index.js probe wiring must import those names once they land; guard the import or wait for that slice.
3. host.js:11-25 SCOPES/MAIN_SCOPES/initialPolicy carry scopes; PATCH_KEYS host.js:15; write() scope checks 113-118, 135-136; tool descriptions 207-213 (router_policy), 294-300 (router_ledger), 373-378 (router_route).
4. host.test.js:25-29,69-70,81 assert mainScope/subagentScope - they will fail once write() rejects them; rewrite with the red tests.
5. index.js:61-76 already strips stale policy keys with warn-once precedent (staleModelKeys) - extend for subagentScope/mainScope; loadLedgerRows 468-492 drops invalid rows silently (use runtime.load + ctx.logger.warn).
6. applyL3Depth exists at index.js:976-1031 (write side: enabled->2, disabled->1, reports not-applied). MISSING: read-side derivation of roles.l3.enabled from DSH subagent.maxDepth (>=2 enabled, 1 disabled) and settings-store.js normalise-on-load.
7. evidence.js:18-25 GATE_DESCRIPTIONS/GATE_SOURCES carry scope; routingView 441-513 emits scope in policy (466-472). domain evidence.ts (RoutingViewSchema scopeless) is a36-domain's.
8. Lead's second coord: role enum must accept l1|l2|l3|advisor|unknown in validateRow and the router_ledger schema (roleOf now returns 'unknown').
9. createRouteApplication is constructed at index.js:417-438; add options.speedFor when the probe lands (b36-routing passes { role, chain, speedFor } into decide()).
10. Test cmd: export ELECTRON_RUN_AS_NODE=1; '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness' --experimental-strip-types --test <file>. Baseline 754/747; known-external fail: scripts/model-config.test.mjs.
Paper scratch (RT2 block 1AF0-0): not written - stopped on lead order before it; this file is the record.
