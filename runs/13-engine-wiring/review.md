# Run 13 review — Engine wiring (final re-audit)

Reviewer: run13-reviewer (independent; no code changes)
Date: 2026-11-28
Commits reviewed: 25d9607, 007db40, 356b8b0, 391fcd6, 7a943ec, 0ea798e
Verdict: **APPROVE** (one Low nit remains; not blocking)

## Evidence gathered

- Full node suite after repairs: **260/260 pass** (`node --experimental-strip-types --test …`, tail shows ℹ tests 260, pass 260, fail 0).
- tsc: `tsconfig.json` and `tsconfig.test.json` both clean (exit 0).
- Diff: `git show 7a943ec` (3 story tests), `git show 0ea798e` (record), `git show 391fcd6` (P0 fix).
- Grep: `saveEngineConnection` — 1 hit in RouterPage.ts (the import line); no usages.
- `runs/13-engine-wiring/verification.md` §4.4 confirms 1440px and 390px captures (1440b 88,820 bytes, 390 36,682 bytes).
- verification.md §4.5 is **stale** (it records the pre-7a943ec state: "story gap NOT closed", "257/257", "dead import remains"); run.json (0ea798e) is the current accurate record.

## Findings

1. **[Low] Dead import remains** — `saveEngineConnection` is still imported and unused at `RouterPage.ts:7`. The record claims "dead import removed"; it is not. Tree-shaken from the bundle but should be dropped from source. Not blocking (cosmetic).
2. **[Low] Settle delay is a heuristic** — `setTimeout(retry, 500)` (`RouterPage.ts:352-357`) is not a true save-completion signal; a POST slower than 500ms still races the refetch. Accepted as a pragmatic tradeoff (lead-documented); a stronger design would have the shell await the page's saved/pending state or have the Command dispatch the refetch.
3. **[Low] verification.md §4.5 stale** — records the pre-7a943ec state; the 390 capture and story-test additions are not reflected there. run.json is the current accurate record. Cosmetic documentation debt; does not affect acceptance.
4. **[Note] `EngineProbe` remains a no-op Command** — emits `ProbeStarted`; real probe is shell-driven via `data-router-probe` + retry. Accepted by lead as intentional (documented in review.md, run.json, and verification.md).

## Prior findings — final status

- P0 (key round-trip): **FIXED** — `serializeKey` uses `Redacted.value`; confirmed real key recovers, `String(redacted)` still prints `<redacted>`.
- P1 (Engine Story tests): **FIXED** — 3 story tests added in 7a943ec: save success (pending true→false, error null), save failure (server message), redacted model (value recovers, String prints <redacted>). Suite 260/260.
- P1 (probe no-op): **ACCEPTED** — documented limitation; shell-driven probe.
- P2 (race + dead import): **PARTIAL** — race mitigated by 500ms delay; dead import NOT removed (Low).
- P2 (390 capture): **FIXED** — verification.md §4.4 confirms both viewports.

## Requirements coverage (final)

- R-13-01 (Commands, no DOM scrape): PASS — key round-trips; no querySelector of inputs.
- R-13-02 (Redacted key, server-driven status): PASS — `keyDraft` Redacted, recovered only at the POST/input boundary; `saved` now read.
- R-13-03 (segments, no dead flags): PASS — native disabled/aria-pressed; `saved`/`probeRequested` gone.
- R-13-04 (Story + Scene save/probe): PASS — 3 story tests (save success, failure, redacted key) + scene probe-resolve; suite 260/260.
