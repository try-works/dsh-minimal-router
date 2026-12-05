# Run 34 — S2B plan (R1b)

Source of truth for the work: `runs/34-ui-audit-kit/analysis/alignment.md` (F-34-01..22) and
`runs/34-ui-audit-kit/analysis/kit-usage.md` (62 rows, KIT-USED 0 / SHOULD-USE-KIT 32).

Every phase is TDD: a red test that pins the rule, the implementation, then the verification that
proves it on the running host. Phases 1–5 are code; phase 6 is the Paper recreation (R-34-03/04).

## P1 · Token roles (closes F-34-01, F-34-02, F-34-03, F-34-05, F-34-14, F-34-18)
- Red: a token test asserting exactly one token per border role (row / line / stroke), one
  micro-label recipe (size/line/tracking/colour), one chip recipe, no line-height literals outside
  the scale, and a named control-height scale (no 30/33/34/38 one-offs).
- Green: collapse the three greys to their roles; replace the four micro-label recipes; one chip;
  line-heights only from tokens; `--control-*` heights; delete unused tokens (`--radius-modal`,
  `--type-display-*`).
- Verify: computed-style histogram per page shows one value per role.

## P2 · Kit adoption (closes F-34-16, F-34-17, F-34-19)
- Order: Switch (settings ×4) → Select (all seven tabs) → NumberField → Slider → Popover +
  Positioning (chip editor) → ListNavigation (Models/Activity rows) → Field/Input → Toolbar.
- Red: mount tests assert each control's kit component and its states (focus ring, disabled,
  aria); a guard test forbids `@ui-sdk/web` imports that render nothing and `h.select` reuse.
- Green: swap component by component; delete the ~110 lines of `!important` vendor overrides with
  `ui-select`; remove dead segmented-control/pagination/meter/progress imports.
- Verify: DevTools (get_state/dispatch/wait/diff_state) on every replaced control; keyboard pass
  (Tab order, Escape, focus return) with captures.

## P3 · One frame (closes F-34-09, F-34-20, F-34-21, F-34-22)
- Red: a frame test asserting Context/Roles mount inside the same PageFrame (gutter, min-height,
  gap, footer contract) and that no page hardcodes the tab-bar height.
- Green: move Context/Roles into the frame; use a measured `--tabbar-height` token; one opener
  grammar for the seven pages.
- Verify: seven tabs at 1440/390 with equal gutters and identical header/footer structure.

## P4 · States (closes F-34-12, F-34-13)
- Red: a state test asserting one grammar for empty/loading/error and one error-copy role across
  the seven pages (no weight-600 one-off, no borrowed table-type).
- Green: single state component usage on every page.
- Verify: forced empty/error states captured at 1440 and 390.

## P5 · CSS hygiene (closes F-34-04, F-34-06, F-34-07, F-34-08, F-34-10)
- Red: a test that counts injected style tags per mount (must be 1 per source), asserts every
  interactive control has a focus-visible rule and a hover rule, and that no rule block is
  duplicated; a letter-spacing containment test for the sentence.
- Green: inject once; add focus/hover recipes from tokens; delete duplicate blocks.
- Verify: all seven tabs, computed styles, keyboard focus walk with captures.

## P6 · Paper recreation (R-34-03, R-34-04)
- The canonical design-system page (tokens, components, skeleton, states) — built by d34-system,
  then approved by Owner before it replaces p-4-0.
- Seven page artboards at 1440 and 390, each assembled from that system and the kit component set.
- ui-reviewer compares Paper against the running app; any delta is fixed or explained.

## Standing rule: three-part verification on every phase
Owner, 2026-12-03: "you should implement with tdd and verify with devtools and visually in the browser".
A phase counts only when all three are recorded:
1. **TDD** - a red test that fails for the right reason, then the green suite (exact counts).
2. **DevTools** - the Effect UI DevTools MCP (get_state -> dispatch -> wait -> diff_state, get_chain
   for Commands) plus CDP computed styles on a real page proving the change is applied.
3. **Visual** - full-page captures from the running host at 1440 and 390 for every affected page,
   saved under runs/34-ui-audit-kit/phases/P<phase>/ and listed in the report.

## Standing rule: every rebuild is re-verified with DevTools
A rebuild is not done until the DevTools pass passes on it. After `node scripts/build-client.mjs`
(and any lib/domain change):
1. Start the DevTools server with `--dispatch` and boot `scripts/devtools-session.mjs` on a fresh
   port; the page must load with `localStorage.routerDevtools = "1"`.
2. For every control the phase touched: `get_state` -> `dispatch` the real message -> `wait` ->
   `diff_state` (and `get_chain` where a Command runs), plus a DOM cross-check.
3. `node scripts/verify-ui.mjs --run runs/25-context-page/run.json --settings` must PASS (it drives
   Context and Roles through the same MCP and asserts the Model, the chain and the DOM).
4. Captures at 1440 and 390 for the touched pages; the report and the evidence JSONs are the record.
Owner, 2026-12-03: "you also need to test with devtools after rebuilding".

## Verification gates for the run
Both typechecks, full suite, verify-ui (layout + DevTools), 1440/390 captures per page, an
independent ui-reviewer, and Owner's approval before the canonical pages are promoted.
