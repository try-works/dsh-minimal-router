# Run 36 — plan (S2B)

Backend first; domain + host ship in ONE commit (routing.js:1-7 forbids a half-migrated host).

## Slice 1 — domain contract (red first)
Red: domain/routing.test.ts (four gates; no scope field on Decision; floor reasons name tps and floor; every route ends in a decision), ledger.test.ts (gate enum without 'scope'; scope stays optional for legacy rows; notAppliedReason replaces deferredTo), Policy.aggregate.test.ts (Story: scope commands/events gone), policy.node.test.ts (sentence rewritten model-only or deleted), evidence.test.ts (RoutingViewSchema.policy scopeless).
Green: policy.ts, routing.ts, ledger.ts, Policy.aggregate.ts, evidence.ts, evidence.test.ts fixtures.
Files: packages/domain/src/{policy,routing,ledger,Policy.aggregate,evidence}.ts + 5 tests.

## Slice 2 — host mirror (same commit as slice 1)
Red: routing.test.js (gate order; below-floor -> remote naming tps/floor; isPolicy accepts a scopeless policy; unknown tps -> remote 'no local speed sample yet' naming the model), host.test.js (scopeless initialPolicy; write rejects subagentScope as unknown; tool descriptions name four gates and no 'deferred'; a gate:'scope' row on disk still loads), route-application.test.js (delete mainScope/remoteOnly tests; each null path records a decision + notAppliedReason: agent-not-ready, model.select unavailable, model.select threw, step mismatch), evidence.test.js (order = 4; view.policy scopeless).
Green: routing.js (GATES, decide, delete policyForScope/LOCAL_ONLY_SUFFIX, fix isPolicy, buildDecisionRow stops writing scope and writes notAppliedReason), host.js (initialPolicy/PATCH_KEYS/write/validateRow with LOAD_GATES = GATES + 'scope'; tool descriptions), route-application.js (remove scope plumbing; replace the four null returns with decision+reason), evidence.js (GATE_DESCRIPTIONS/SOURCES), index.js (strip scope from the config seed with the staleModelKeys precedent; log dropped ledger rows instead of dropping silently).
Files: packages/plugin/lib/{routing,host,route-application,evidence,index}.js + tests.

## Slice 3 — UI + client bundle (independent)
Red: EvidencePages.test/scene (four gates in GATE_ORDER and the stepper; no provider column but a resident/remote state marker; a legacy gate:'scope' row renders by name; the outcome cell reads 'not applied · reason'; no 'deferred' string), mount.test.ts (scopeless noModelPolicy), fixtures.
Green: EvidencePages.ts (409-416, 738-812, 925-926, 930-957, 1149-1152, 1197, 1310-1316), client/index.ts:242, client/mount.ts:59-66, evidence.fixtures.ts; delete scripts/verify-ui-sdk-select.mjs (dead since DEC-34-13); rebuild via scripts/build-client.mjs in the same commit (build-id moves; Run 30 handshake).

## Slice 4 — scripts, docs, Paper
Seeds: verify-ui.mjs:51-60, layout-check.mjs:43-54, devtools-session.mjs:31-33 and -390.mjs:26-28 (no gate:'scope' seeds; if a legacy-row test needs one, keep it only in the legacy test).
Docs: STORY-UX.md (sentence), DSH-UI-CANONICAL.md:119, DSH-UI.md:178, ARCHITECTURE.md, AGENTS.md (decision order).
Paper: p-G-0 SM1/SM2/SM4 (Erik-owned - blocked until he acts), p-3-0 blueprint, run page R1 mirrors.
Gates: both typechecks, full suite, layout-check (20 widths), verify-ui against the rebuilt bundle.

## Slice 2b — model speed probe (DEC-36-06, R-36-07)
Red: telemetry.test.js — a model without a sample is probed; a probe failure records unknown with the error and never blocks; the sample carries a timestamp and expires; the decision records tpsSource.
Green: telemetry.js (probe runner: tiny prompt, max tokens, timeout, per-model sample store with TTL), index.js (background probe on boot + on catalogue change; on-demand probe in the floor branch), routing.js (floor reads the newest sample and reports its source), evidence.js (Models rows carry tps + source), EvidencePages.ts (throughput column shows the measured value and a 'probing' state while unknown).
Boundaries: local engines only — remote models have no local tps; a probe is never sent to a remote model.

### Probe policy (final)
Healthy sample TTL 15 minutes, refreshed by traffic. Below-floor models are re-probed every 10 minutes with no time limit. Boot sweep and catalogue-change sweep only otherwise; never in a request. An expired sample is unknown and cannot skip a model.

### Fallback order (DEC-36-08)
The role's configured chain, in order: primary -> fallback 1 -> fallback 2 ... A candidate that cannot serve is skipped to the next; exhaustion is one "no usable model" decision listing the skips.

## Slice 2c — role attribution (R-36-08, DEC-36-12)
Red: routing.test.js - a depth-2 session records role l3 and selects the L3 chain; depth-1 records l2; a session with no depth records 'unknown' and the policy default (never l1); Activity/CSV carry the role.
Green: routing.js roleOf() returns 'unknown' instead of defaulting to l1 and the callers pass that through; route-application.js/policyForRole treat 'unknown' as "policy default, no role chain"; evidence.js and the ledger carry role: unknown; EvidencePages shows it.
Also verify against the live ledger: after the change, new rows for a subagent session must show l2/l3 rather than null.

## Slice 2d — assistants = subagent.maxDepth (R-36-09, DEC-36-13)
Red: the Roles page derives l3.enabled from maxDepth (2+/1); toggling writes maxDepth; an external change is reflected on load; roles.l3.enabled mirrors it; an unavailable settings service reports not-applied.
Green: index.js (read maxDepth when projecting the settings document, write it on save, keep roles.l3.enabled as the mirror), settings-store.js (normalise l3.enabled from maxDepth on load), EvidencePages/SettingsPages (the switch reads and writes the synced value and reports failure), plus the existing subagent.maxDepth mapping kept as the single writer.

## Slice 2e — per-role fallback chains INSIDE decide() (DEC-36-14/15, extends R-36-02)
Red: routing.test.js - each role walks its own chain in order (L1 = mainModel then l1.fallbacks; L2; L3 only when enabled; Advisor), a skip records the role and the reason, an exhausted chain is a 'no usable model' for that role, and no role ever borrows another role's model.
Green: routing.js (per-role chain resolution beside policyForRole; decide() walks the chain), route-application.js (pass the role chain through), settings-store.js (expose the configured fallbacks per role), evidence.js (the row carries role + skips).

DECIDE RETURNS THE WHOLE DECISION (DEC-36-15):
- signature: decide(policy, telemetry, { role, chain }) -> { model, target, gate, skips[], reason, floorTps, observedTps, tpsSource }
- the chain walk happens here, so the ledger row IS the decision; route-application only applies it and records notAppliedReason when the host refuses.
- the Fallback gate's meaning becomes 'the request goes to the next model in this role's chain'; the Routing page renders model + gate + skips from the row.
