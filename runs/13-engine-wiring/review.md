# Run 13 review — Engine wiring (final)

Reviewer: run13-reviewer (independent; no code changes)
Date: 2026-11-28
Commits reviewed: 25d9607, 007db40, 356b8b0, 391fcd6, 7a943ec, 0ea798e, 6483d1e, 7661acf
Verdict: **APPROVE**

## Evidence gathered

- Full node suite after all repairs: **260/260 pass** (`node --experimental-strip-types --test …`, ℹ tests 260, pass 260, fail 0).
- tsc: `tsconfig.json` and `tsconfig.test.json` both clean (exit 0).
- Dead import: **removed** — `7661acf` deletes the `saveEngineConnection` line from `RouterPage.ts`; grep returns no matches.
- `verification.md` §4.4: 1440px (88,820 bytes) + 390px (36,682 bytes) captures confirmed by verifier.
- `verification.md` §4.5 is stale (records the pre-7a943ec state); `run.json` (d1b986e, REV-13-02) is the current accurate record.
- run.json `review` block: verdict approved, userApproval pending (Erik approval remains separate).

## Findings — final status (all resolved or accepted)

- P0 (key round-trip): **FIXED** — `serializeKey` uses `Redacted.value`; real key recovers; `String(redacted)` still prints `<redacted>`.
- P1 (Engine Story tests): **FIXED** — 3 story tests in 7a943ec (save success, failure, redacted model); suite 260/260.
- P1 (probe no-op): **ACCEPTED** — documented limitation; real probe is shell-driven.
- P2 (save→refresh race): **MITIGATED** — `setTimeout(retry, 500)`; a heuristic, not a true completion signal (accepted tradeoff).
- P2 (390 capture): **FIXED** — both viewports captured and recorded (verification.md §4.4).
- P2 (dead import): **FIXED** — removed in 7661acf, grep-confirmed.

## Requirements coverage (final)

- R-13-01 (Commands, no DOM scrape): PASS — key round-trips; no querySelector of inputs.
- R-13-02 (Redacted key, server-driven status): PASS — `keyDraft` Redacted, recovered only at the POST/input boundary; `saved` read.
- R-13-03 (segments, no dead flags): PASS — native disabled/aria-pressed; `saved`/`probeRequested` gone.
- R-13-04 (Story + Scene save/probe): PASS — 3 story tests + scene probe-resolve; suite 260/260.

## Sign-off

APPROVE. All review findings are resolved or explicitly accepted. Erik approval remains a separate gate (run.json userApproval: pending).
