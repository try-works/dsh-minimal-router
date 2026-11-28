# Run 13 review — Engine wiring (final)

Reviewer: run13-reviewer (independent; no code changes)
Date: 2026-11-28
Commits reviewed: 25d9607, 007db40, 356b8b0, 391fcd6, 7a943ec, 0ea798e, 6483d1e
Verdict: **APPROVE**

## Evidence gathered

- Full node suite after all repairs: **260/260 pass** (`node --experimental-strip-types --test …`, tail shows ℹ tests 260, pass 260, fail 0).
- tsc: `tsconfig.json` and `tsconfig.test.json` both clean (exit 0).
- `git log` on `RouterPage.ts`: 6483d1e touched only `runs/13-engine-wiring/review.md` — **no source change in 6483d1e**.
- Grep `saveEngineConnection` in `RouterPage.ts`: still **1 hit** (line 7, the import line).
- `verification.md` §4.4: 1440px (88,820 bytes) + 390px (36,682 bytes) captures confirmed by verifier.
- `verification.md` §4.5: stale (records pre-7a943ec state); run.json (0ea798e) is the current accurate record.

## Prior findings — final status

- P0 (key round-trip): **FIXED** — `serializeKey` uses `Redacted.value`; real key recovers; `String(redacted)` still prints `<redacted>`.
- P1 (Engine Story tests): **FIXED** — 3 story tests in 7a943ec (save success, failure, redacted model); suite 260/260.
- P1 (probe no-op): **ACCEPTED** — documented limitation; shell-driven probe.
- P2 (race): **MITIGATED** — `setTimeout(retry, 500)`; not a true save-completion signal (accepted tradeoff).
- P2 (390 capture): **FIXED** — both viewports captured and recorded.
- P2 (dead import): **NOT FIXED** — 6483d1e claimed removal but only touched review.md; `saveEngineConnection` is still imported (and unused) at `RouterPage.ts:7`. Tree-shaken from the bundle; source still has it. Cosmetic; not blocking.

## Requirements coverage (final)

- R-13-01 (Commands, no DOM scrape): PASS — key round-trips; no querySelector of inputs.
- R-13-02 (Redacted key, server-driven status): PASS — `keyDraft` Redacted, recovered only at the POST/input boundary; `saved` read.
- R-13-03 (segments, no dead flags): PASS — native disabled/aria-pressed; `saved`/`probeRequested` gone.
- R-13-04 (Story + Scene save/probe): PASS — 3 story tests + scene probe-resolve; suite 260/260.

## Sign-off

APPROVE. The one remaining cosmetic nit (dead `saveEngineConnection` import at `RouterPage.ts:7`) does not block Erik approval; it is a one-line source cleanup that can be folded into the next commit.
