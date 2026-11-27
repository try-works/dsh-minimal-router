# UI style check against Paper

This is the required evidence for any UI change. It is both a code check and a
visual check. "It looks close" is not a result.

## 1. Pin the design target

- Record the Paper page, artboard and node IDs (for this run: D1 `2VD-0`,
  D4 `3I4-0`).
- Capture the board at 2x: `mcp__paper__get_screenshot`.
- Read computed styles for the nodes being matched:
  `mcp__paper__get_computed_styles` — do not estimate values from a screenshot.
- Save the board capture under the run's `ui/` directory as `paper-<screen>.jpg`.

## 2. Make a code-to-design table

Write this into S4 or a style-check scratch section:

| Paper node | Property | Paper value | Code selector | Code value | Match |
|---|---|---|---|---|---|
| D1 chip `2Y1-0` | font-size | 13px | `.router-chip` | 13px | yes |
| D1 chip `2Y1-0` | font-family | Geist Mono | `.router-chip` | Geist Mono | yes |
| D4 popover `3OA-0` | width | 310px | `ui-select-content` | 360px | delta |

Every visual property that carries the look — type, colour, border, radius,
padding, gap, width, line-height, chevron, shadow — gets a row. A mismatch is a
finding, not something to explain away.

## 3. Build the actual app

Use a separate `dsh web` profile and port. Never use a preview harness as
acceptance evidence.

## 4. Capture matching states

- 1440×900 reading
- 1440×900 open/editing
- 390×844 reading
- 390×844 open/editing

Use the same state and viewport as the Paper screen. The capture must show the
whole DSH shell when the design includes the shell.

## 5. Make the side-by-side artifact

Compose a single image with the Paper board on the left and the actual live
capture on the right, at the same scale, with labels naming the board/node IDs:

```text
docs/assets/runs/<run>/ui/compare-paper-live-1440.png
```

Do the same for D4/editing. Put the image on the run page (R7c) and cite it from
R6/S7. A comparison that exists only in a chat message is not evidence.

## 6. Review and verdict

The reviewer must open the live app and the Paper board, not just the code or the
author's screenshots. The verdict lists:

- matching properties;
- deltas with measured values;
- fixes applied;
- remaining, explicitly waived deviations.

No side-by-side artifact = no UI approval. Code tests and preview screenshots do
not substitute. The final user approval remains separate from the reviewer's
verdict.
## 7. Traceability and review register

A UI style check is not complete on its own. Update the run's R0 requirements
matrix with the UI requirement IDs and named captures/tests, and R6b with every
review verdict. A visual match with no R0/R6b mapping is not reviewable; see
WORKFLOW §17.
