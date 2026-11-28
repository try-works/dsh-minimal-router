# Run 14 — Token layer review

Reviewer: run14-reviewer (independent)
Commit: ac96f67
Date: 2026-11-28

## Verdict: APPROVE

## Findings

### P1 (none)

### P2 / minor

1. **Token declaration count mismatch (minor).** The goal and implementation report claim "22 declarations"; tokens.ts actually declares 25 ($bg, --surface, --line, --ink, --muted, --danger, --muted-label, --muted-label-2, --meta, --placeholder, --stroke, --hairline, --row-line, --subtle, --dim, --body, --body-2, --radius-chip, --radius-button, --radius-card, --radius-popover, --radius-large, --font-prose, --font-ui, --font-mono). Acceptance said "six canonical + supporting grays + radii + 3 type stacks"; 6 canonical + 11 grays + 5 radii + 3 stacks = 25. Update run.json/reports to 25 (or reconcile the claim).
2. **Live computed-style check is unverified by the reviewer.** run.json E-14-03 reports "sentence 19px/24px Geist; chip Geist Mono 4px radius --radius-chip" from implementer capture; this review did not re-launch the live DSH instance to re-measure. Treat the live evidence as implementer-reported, not independently verified.
3. **run.json is stale at review time**: REV-14-01 still verdict "pending"/commit PENDING; reviewRegister empty; S6 in_progress. Lead must record this verdict and close S6/S7.
4. **Hex/literal check is clean**; rgba() control affordances (switch shadow, host-adaptive 127,127,127 borders) intentionally left as-is, documented in implementation report.

## Verification evidence

- git show ac96f67: token layer + literal replacement, 10 files, 781+/379-, tree clean at HEAD.
- Full suite: 260/260 pass.
- tsc -p tsconfig.json and tsconfig.test.json: clean.
- Bundle packages/plugin/client/index.js rebuilt (1,678,391 chars) and committed.
- Validator (scripts/run-state.mjs runs/14-token-layer/run.json): status review, valid; S6 in_progress.
- tokens.ts: 25 declarations (see finding 1).
- Four files scanned: zero hex literals; only documented rgba control/host-adaptive affordances remain.
- docs/assets/runs/14-token-layer/tokens-overview-1440.png (1440x900) present and visually consistent with the token theme.
