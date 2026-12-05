# p-G-0 state-board audit — 2026-11-28 (Paper cleanup goal, round 1)

Canonical page p-G-0, file 01M886MM65ERCVH3JBN3RP81N8. No edits were made to SM1/SM2/SM4 in this audit;
changes below are proposed and need Owner's approval.

## SM1 · Routing decision (GK9-0)
Code checked: packages/domain/src/routing.ts (gates `scope → residency → headroom → floor → fallback`,
MIN_HEADROOM_RATIO 0.15, pressure ok, floorTps) and lib/routing.js.
Board rows match the code: requested→scope→residency→headroom→floor gates, localSelected/remoteSelected/fallback,
headroom guard "ratio<0.15 or pressure!=ok", floor guard, decision tests routing.test.ts.

Findings:
1. Header GKG-0 still says "Run 04 implemented; run R1s mirrors this board." — stale but not false; propose adding the audit date + gate list.
2. Layout drift: the floor row GMI-0 is 3040×893 and its cells GMJ-0/GMK-0/GML-0 are 160×880, while every other row is 27px high. This is a layout defect on the canonical board, not a semantic error.

Proposed canonical edits (approval needed):
- GKG-0: "Canonical decision lifecycle (audited 2026-11-28 against routing.ts: scope → residency → headroom → floor → fallback; headroom ratio 0.15 + pressure ok)."
- GMI-0 row: collapse to the standard 27px row height (or move the source note below the table).

## SM2 · Host route application (GKA-0)
Code checked: packages/plugin/lib/route-application.js (selection applied/deferred, ledger applied:true/false, record not applied, no-route / no-agent / select-unavailable limitations).
Board rows present: selectionApplied, applied/deferred, deferredTo next-step, record not applied, ledger applied:true/false.
No semantic drift found. Header GND-0 still cites Route mapping identity (Run B) only.

Proposed: GND-0 add "audited 2026-11-28; statuses selectionApplied / deferred / record not applied match route-application.js".

## SM3 · Evidence and UI states (GKB-0)
Updated in the earlier cleanup: addendum for Run 08 persistence. Capability states now live on SM5.

## SM4 · Policy write (GKC-0)
Code checked: policy-api.ts (If-Match expectedRev, 409 conflict, validate before write).
Board rows present: current→validating→conflict→stale expectedRev, policy-api.ts references. No semantic drift found.

Proposed: GSI-0 add "audited 2026-11-28 against policy-api.ts (If-Match / 409 conflict)".

## SM5 · Engine capability states (N12-0)
Created earlier in this cleanup (Run 09 gap). Covers fresh / partial / stale-drift / invalidated / image / unavailable.

## Residual (not in this audit)
- p-2-0 / p-4-0 design-system sync was not re-verified here.
- T-003 on T5 has only a title; T-011/T-012 are undefined stubs (flagged on the cards).

## Evidence-reference check (2026-11-28)
- docs/assets/runs contains 01, 04, 05, 08, 09.
- Runs 02, 03, 06, 07 have no capture directory because their run.json evidence is code/tests/commits, not images; checked entry by entry.
- Run 10 has no evidence yet (status ready).

## Applied with Owner approval (2026-11-28)
- GKG-0 (SM1 header): now "Canonical decision lifecycle (audited 2026-11-28 against routing.ts: scope → residency → headroom → floor → fallback; headroom ratio 0.15 + pressure ok)."
- GND-0 (SM2 header): now "Canonical DSH selection lifecycle. audited 2026-11-28; statuses selectionApplied / deferred / record not applied match route-application.js."
- GSI-0 (SM4 header): now "Canonical If-Match policy write lifecycle; single writable object. audited 2026-11-28 against policy-api.ts (If-Match / 409 conflict)."
- SM1 floor-row layout fix: moved GN5-0 (source note), GN6-0, GMM-0, GMR-0, GMY-0 out of row GMI-0 into a new below-table frame N3K-0 ("SM1 floor row detail"); GMI-0 is 27px again and cells GMJ-0/GMK-0/GML-0 are 14px. Screenshot after: SM1 table rows aligned, detail panel below the table.

