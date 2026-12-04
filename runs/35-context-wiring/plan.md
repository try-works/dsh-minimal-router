# Run 35 — plan (S2B)

Scope cuts (provisional, confirm at Review):
- DEC-35-02: tool subset via agent/created -> agent.ctx.tools.restrict({allow}); page states the limitation (inherited global tools only; scoped tools stay visible; run_code cannot be named). Page tool list corrected to real DSH tools.
- DEC-35-03 (option a): lazy-summary is an inline plugin feature over pruner-touched results, using the block's model/reserve/perResult; the page is relabelled to say exactly that.

## Slice A — pruner wiring (R-35-01)
Red: index.js registers tools/post-execute; a document with prune.enabled=false must register no hook (or a no-op), mode 'off' must not prune, an unknown mode must warn and disable, trigger decides whether the hook prunes on exec or on result, and the audit row must record the effective mode instead of always 'off'.
Green: read enabled/mode/trigger from settingsStore.context (config.prune only as fallback), validate mode against the pruner's MODES, log one warning for an unsupported mode, and 'summary' becomes a real mode only if the inline summariser exists (otherwise it is rejected from the page list, DEC-35-01).

## Slice B — subagent tool subset (R-35-02)
Red: agent/created with a saved subset calls tools.restrict({allow}) once, with exactly the saved ids that exist in the tool view; no subset = no call; unknown ids are ignored with a warning.
Green: index.js hooks agent/created, resolves the view via the tools service, calls restrict; logs ignored ids.

## Slice C — lazy summary (R-35-03, option a)
Red: with the block enabled the pruner summarises a touched result through the block's model (agent|local|remote), honours reserve (skip when under the token floor) and perResult; disabled means no summariser call.
Green: new lib module (summariser) called from the pruner path; records which model produced the summary; never blocks the tool result on failure.

## Slice D — the page tells the truth (R-35-04)
Red: the Context payload carries an 'effective' block (prune: {enabled, mode, trigger, reason}, subset: {supported, limitation}, summary: {supported, model}) and the page renders it; a control that cannot be applied shows why.
Green: evidence/context view + SettingsPages Context tab render the effective state; copy matches DEC-35-02/03 limitations.

## Gates
Both typechecks, the full suite (5 known external failures), build-client, layout-check at 20 widths, verify-ui. Live row/evidence check after the DSH restart. Independent verifier before Review.
