# Run 10 review — UI SDK parity (re-audit after repairs e740d90, 61a7fde)

Reviewer: run10-reviewer (independent). Scope: 7c06326, 8561c6e + repairs e740d90, 61a7fde.

## Verdict: APPROVE (technical parity; Owner approval still required at the gate)

## Evidence re-checked
- 255/255 tests pass; both tsc configs clean (tsconfig.json + tsconfig.test.json).
- New inventory mount test (e740d90): 3 ui-select with labels Subagent scope / Main scope / Main model, native button trigger per select, zero button[aria-label^="Set "] — covers R-10-02 and R-10-03 negative path.
- verification.md now exists (verifier: tests/types PASS; live check PARTIAL — its isolated instance never rendered Router).
- verification-lead.md (61a7fde): lead Chrome check on instance 52216 confirms 3 ui-select, labels correct, open shows options, Escape closes (option labels gone, trigger aria-expanded=false).
- Captures committed: ui-sdk-select-open-1440.png and ui-sdk-select-escape-1440.png (both valid 1440x900 PNG).

## Remaining findings (non-blocking)
1. (High, process) Independent verifier PARTIAL — its isolated instance never rendered the Router view, so the live keyboard/dismissal evidence was produced by the lead (the author), not the independent verifier. This is the "verifier cannot reach the surface" case; the run stays in Review until Owner approves. Record the verifier/author separation gap explicitly on R6b.
2. (Medium) No 390 mobile capture in this repair round — mobile parity (overview-ui-sdk-390.png) is still the pre-repair state; open/escape behavior not re-captured at 390.
3. (Medium) The live keyboard/dismissal check runs from /tmp/keyboard-check.mjs, which is not committed; the evidence is not reproducible from the tree.
4. (Low) verification.md still says "PARTIAL" and does not reconcile with the lead's successful live check; final status should be updated to a reconciled PASS for the record.
5. (Low) Inventory test asserts 3 ui-select but does not assert the Main model select's value reflects policy (cosmetic coverage gap).

## Gate
APPROVE for technical parity. Remaining actions before Done are process: update verification.md to reconciled status, commit the keyboard-check script (or note it as scratch), and obtain explicit Owner approval (reviewer APPROVE is not Owner approval).
