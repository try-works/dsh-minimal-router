# Run 10 review — UI SDK parity

Reviewer: run10-reviewer (independent). Scope: commits 7c06326 and 8561c6e.

## Verdict: REVISE

## Evidence
- 254/254 tests pass (node --experimental-strip-types --test). Both tsc configs clean.
- Captures: docs/assets/runs/10-ui-sdk-parity/overview-ui-sdk-1440.png, overview-ui-sdk-390.png (committed f64540a).
- R-10-01: ScopeSelect/ModelSelect mount ui-select inline in the statement row; scene/mount assert tag + aria-label. But no keyboard, aria or dismissal test beyond existence; no Scene interaction step (open, arrow, select, Escape) recorded.
- R-10-02: mainScope/mainModel now use ui-select; custom list branches removed. No control inventory test asserting every shipped-primitive control is a ui-select; only the three chips are checked.
- R-10-03: custom popover path and associated custom lists removed; .router-scope-chip/router-scope-help CSS remains and is used. Run 08 custom list CSS appears clean.

## Findings (by severity)
1. (High) verification.md missing — review-brief asks to read it; only run.json/verification-brief.md exist. Live verification evidence (separate instance, captures, pick flow) is asserted in run.json evidence E-10-03/E-10-04 but no verification.md records commands/results. Cannot confirm the live pick path.
2. (High) No keyboard/dismissal Scene coverage for the ui-select — the three scene tests only assert existence (tag/aria-label). Keyboard, aria and dismissal are part of R-10-01; no open/arrow/select/Escape step is recorded.
3. (Medium) No control inventory test — R-10-02 says every control with a shipped primitive uses it, but only subagentScope/mainScope/mainModel are asserted. Other controls (e.g. floor editor, chips) not inventory-checked.
4. (Medium) verification.md referenced as missing; run.json says captures at 1440/390 but does not state capture viewports/instance in reviewable form.
5. (Low) Client bundle index.js is a committed build artifact; reviews must verify it matches Overview.ts (it does at f64540a). No reproducibility check.

## Gate
Do not close S4/S7 until verification.md exists and keyboard/aria/dismissal scene coverage is added. Tests and tsc pass; captures committed.
