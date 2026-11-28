# Run 13 review — Engine wiring

Reviewer: run13-reviewer (independent; no code changes)
Date: 2026-11-28
Scope: packages/ui/src/EvidencePages.ts, packages/plugin/client/RouterPage.ts, tests
Commits reviewed: 25d9607 (feat), 007db40 (fix), 356b8b0 (docs)
Verdict: **REVISE**

## Evidence gathered

- Full node suite: **257/257 pass** (`node --experimental-strip-types --test …`).
- tsc: `tsconfig.json` and `tsconfig.test.json` both clean (exit 0).
- Diff inspection: `git show 25d9607 007db40 356b8b0`.
- Runtime check: `serializeKey(Redacted.make("sk-secret-123"))` returns `"<redacted>"`; correct accessor `Redacted.value` returns `"sk-secret-123"`.
- `runs/13-engine-wiring/verification.md` is **absent** at review time; only two 1440px captures exist (no 390px capture).

## Findings by severity

### P0-1 — API key never round-trips (`serializeKey` cannot read `Redacted`)
`packages/ui/src/EvidencePages.ts:1293-1303` (`serializeKey`) checks `value.value`, but Effect's `Redacted` stores its payload in an internal WeakMap and exposes only `label` — there is no `.value` property (`vendor/effect/dist/Redacted.js:77-84`). Confirmed at runtime: `serializeKey(Redacted.make(...))` returns the literal string `"<redacted>"`; the correct accessor is `Redacted.value`.
Consequences:
- The Save Command POSTs `{ endpoint, apiKey: "<redacted>" }` (`RequestedSave` at `EvidencePages.ts:1361-1369`), so the real key is never transmitted.
- The host persists `"<redacted>"` as the key: it is non-empty and not the `•••` mask, so `nextKey = providedKey` (`packages/plugin/lib/index.js:515-520`). Subsequent telemetry reads send `Authorization: Bearer <redacted>`.
- The API-key input also renders `"<redacted>"` as its value (`EvidencePages.ts:1434`), not empty/placeholder.
Fix: `Redacted.value($.model.keyDraft)`. This defeats the run's core goal (typed Commands carrying the key) and must be repaired before approval.

### P1-2 — Engine Story tests were deleted, not replaced
R-13-04 acceptance ("Story + Scene cover save success and probe/failure paths") is unmet. The prior Engine story test was removed from `packages/ui/src/EvidencePages.test.ts` and no replacement Story test exercises `RequestedSave`/\`SaveSucceeded`/\`SaveFailed`. `run.json` E-13-02 claims "3 Engine story tests" — there are zero. Only the scene probe-resolve line (`EvidencePages.scene.test.ts:127-128`) remains. This also leaves P0-1 untested.

### P1-3 — `EngineProbe` is a no-op Command
`EngineProbe = Command.make("EngineProbe", { args: {} }, () => Effect.succeed(ProbeStarted()))` (`EvidencePages.ts:1339-1344`) carries no typed args and performs no probe fetch. The real probe is still driven by the React shell through the `data-router-probe` attribute + `probeWanted` ref + `retry()` (`RouterPage.ts:347-350`). The goal "Make Engine Probe a real Effect UI Command" is not met for probe.

### P2-4 — Save→refresh race + dead import
The shell `[data-router-save]` handler now calls `retry()` immediately (`RouterPage.ts:352-357`) without awaiting the Command's POST, so the post-save evidence GET can read the pre-save connection (the prior code awaited `saveEngineConnection` before retrying). `saveEngineConnection` is now unused in `RouterPage.ts` but still imported at line 7.

### P2-5 — Independent verification incomplete
`runs/13-engine-wiring/verification.md` is missing and only 1440px captures exist (no 390px). The author's unit tests are not verification per AGENTS.md; the live `dsh web` UI-review evidence (1440 + 390, code-to-design) is not yet recorded.

## Non-blocking notes

- `SaveSucceeded` carries an unused `saved: Boolean` payload (`EvidencePages.ts:1371`).
- The current (enabled) adapter segment has no click handler, so it is neither handled nor visibly inert (`EvidencePages.ts:1394-1402`).

## Requirements coverage

- R-13-01 (Commands, no DOM query for endpoint/key): PARTIAL — endpoint/key no longer DOM-scraped (querySelector removed); Save is a typed Command, but the key arg is wrong (P0-1) and Probe is a stub (P1-3).
- R-13-02 (Redacted key, server-driven status): FAIL — `keyDraft` is Redacted but serialization is broken (P0-1).
- R-13-03 (honest segments, no dead controls): PASS — `disabled`/\`aria-pressed`/\`aria-disabled` added; `saved`/`probeRequested` flags removed.
- R-13-04 (Story + Scene save/probe): FAIL — Story coverage absent (P1-2).
