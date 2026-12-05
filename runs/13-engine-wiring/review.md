# Run 13 review — Engine wiring (final)

Reviewer: run13-reviewer (independent; no code changes)
Date: 2026-11-28
Commits reviewed: 25d9607, 007db40, 356b8b0, 391fcd6, 7a943ec, 0ea798e, 6483d1e, 7661acf, f84dc58
Verdict: **APPROVE**

## Evidence gathered (residuals re-audit, f84dc58)

- Full node suite after residuals fix: **260/260 pass** (`node --experimental-strip-types --test …`, ℹ tests 260, pass 260, fail 0).
- tsc: `tsconfig.json` and `tsconfig.test.json` both clean (exit 0).
- Bundle rebuilt and verified: `index.js` carries `router:engine-refresh` (1), `?probe=1` (2), `ProbeSucceeded` (3), and **0** `setTimeout(retry` occurrences (timer fully removed).
- Captures present: `engine-probe-event-refetch-1440.png`, `engine-save-event-refetch-1440.png` (plus the earlier 1440/390 verifier captures).
- run.json REV-13-03 records the residuals fix (verdict approve) with live network evidence E-13-05 (probe ?probe=1 → refetch) and E-13-06 (save POST → refetch).

## Residuals — final status

1. **500ms heuristic refetch → FIXED.** `setTimeout(retry, 500)`, `probeWanted`, and the `data-router-probe`/`data-router-save` shell handlers are gone. `EngineSave`/`EngineProbe` Command bodies dispatch a typed `CustomEvent` (`ENGINE_REFRESH_EVENT = "router:engine-refresh"`); `RouterPage.ts` registers a listener and refetches via `setRevision`. No timer anywhere.

2. **EngineProbe no-op → FIXED.** `EngineProbe` now performs `GET /api/router/engine?probe=1` and returns `ProbeSucceeded { status, latencyMs }` / `ProbeFailed { message }`; a successful probe also fires the refresh event. Field names match `EngineHealthSchema` (`status`, `httpStatus`, `latencyMs`, `message`). Save and probe both carry the model's typed args / server-driven payload (no DOM scrape).

3. **Dead import → FIXED (7661acf).** `saveEngineConnection` no longer imported in `RouterPage.ts`.

## Non-blocking notes

- `ProbeSucceeded` carries `status`/`latencyMs`, but `ProbeSucceeded: ($) => $.evolve({ pending: false, saveError: null })` ignores them. The lead's caveat explains this: the page remounts on the shell refetch, so the transient inline probe result is not shown and success is reflected by the fresh payload. Carried-but-unread field — cosmetic, not a defect.
- `announceEngineRefresh` swallows errors and no-ops when `CustomEvent` is absent; irrelevant in the browser (live evidence confirms dispatch) and the Command is `resolve`-intercepted in Story/Scene tests, so it never runs there.
- run.json `REV-13-03.commit` is `"PENDING"` — should be `f84dc58`.

## Requirements coverage (final)

- R-13-01 (Commands, no DOM scrape): PASS — EngineSave carries endpoint/apiKey; EngineProbe performs the real probe; shell listens for a typed event, no querySelector/timer.
- R-13-02 (Redacted key, server-driven status): PASS — `keyDraft` Redacted; `serializeKey` uses `Redacted.value`; save/probe result drives pending/error.
- R-13-03 (segments, no dead flags): PASS — native disabled/aria-pressed; `saved`/`probeRequested` gone.
- R-13-04 (Story + Scene save/probe): PASS — 3 story tests + scene probe-resolve; suite 260/260.

## Sign-off

APPROVE. All review findings are resolved or explicitly accepted. Owner approval remains a separate gate (run.json `userApproval: pending`).
