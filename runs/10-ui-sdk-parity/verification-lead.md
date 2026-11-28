# Run 10 verification — lead appendix (2026-11-28)

The independent verifier (run10-verifier) reported PARTIAL: its isolated instance never rendered the Router view (its browser session stayed on the workspace landing; 0 ui-select after clicking Router), so it could not exercise live checks. Report: verification.md.

## Lead live check (Chrome DevTools, instance 52216, repo client bundle)
Command: node /tmp/keyboard-check.mjs <token url>

Observed output:
- selects: 3
- labels: Subagent scope|Main scope|Main model
- open: true
- options open: true
- options closed: false  (after Escape, the option labels are gone)
- trigger aria-expanded: false

Captures:
- docs/assets/runs/10-ui-sdk-parity/ui-sdk-select-open-1440.png (open list)
- docs/assets/runs/10-ui-sdk-parity/ui-sdk-select-escape-1440.png (after Escape)

## Step coverage / harness limitation
- Story: CommittedScope message updates the policy sentence (Overview.test.ts).
- Scene: Overview renders ui-select with aria-labels for all three controls; mount test asserts 3 ui-select, native button triggers, and no "Set …" option buttons.
- Keyboard/dismissal of the vendor component cannot be driven through HtmlScene/happy-dom: the ui-select implementation is registered but its popup does not open under happy-dom (probe: trigger click leaves options absent, aria-expanded null). Escape/dismissal is therefore verified in the real browser above.
