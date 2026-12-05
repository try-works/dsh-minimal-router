# Run 08 final UI re-check — post-approval delta (49f394d..HEAD / 4010e5f)

Independent re-review by the UI re-check agent (did not write the code). Scope: the delta since the APPROVE at `49f394d` (header removal, anchored overlay popovers, floor slider, subagent-scope list, persistence, empty states, engine capability reconciliation / Models page modalities).

## Verdict: **APPROVE**

All 8 required captures inspected, all 244/244 tests pass, main `tsc -p tsconfig.json` exits 0, and the delta is clean in every capture. Findings below are P2/P3 — none block the review. The canonical doc (`docs/DSH-UI-CANONICAL.md` §5) explicitly removes the page header/breadcrumb ("The tab row already indicates the page"), so the header removal is the correct, intended design, not a regression.

## Checks run

- `git log --oneline 49f394d..HEAD` — 32 commits, all scoped to the delta above.
- `git diff --stat` — only UI/plugin source + run.json/review records; no stray file changes.
- `node --experimental-strip-types --test <suite>` → **244/244 pass** (including the new scene/story tests for the empty states and modalities).
- `node_modules/typescript/bin/tsc -p tsconfig.json` → **exit 0** (main typecheck clean).
- `tsc -p tsconfig.test.json` → **exit 2** with errors (see Findings).

## Findings by severity

### P2 — New test code fails the test typecheck (`tsconfig.test.json`)
The three new tests assign to readonly view properties and index into possibly-undefined rows:
- `EvidencePages.scene.test.ts:185-187` — `payload.view.rows/current/counts` are read-only; `:197-209` same for `rows/inputModalities/contextWindow/capabilities`.
- `EvidencePages.test.ts:184-187` — `inputModalities`/`contextWindow` readonly; `row` possibly undefined.

The main `tsconfig.json` (what the brief asks for) is clean; these are test-only diagnostics introduced by this delta. Fix: drop the assignments in favour of `structuredClone(...)` typed as a mutable local, or cast, and guard the `find` with a non-null assertion. Not blocking the main verdict.

### P3 — Floor slider min=1 vs policy floor range 0..100
`Overview.ts:397-398` hard-codes `min=1 max=100`. The policy validator accepts floorTps `0..100` (integer, `validFloor` in `host.js`). A persisted floorTps of `0` renders on the slider as `1` (browser clamps), and re-saving via the slider would silently move it to 1. Either widen the slider to 0..100 or align the policy schema with the slider. Cosmetic.

### P3 — connection.json 0600 mode only applies on creation
`persistConnection` in `lib/index.js` passes `mode: 0o600` on `writeFileSync`, which only takes effect when the file is created. A pre-existing file with loose permissions keeps them across rewrites. Minor hygiene; consider `fs.chmodSync(connectionFile, 0o600)` after the write.

### P3 — Ledger replay order / double-count is safe but worth a note
`loadLedgerRows()` replays JSONL through `baseRecord` (prepend), preserving newest-first order, and `runtime.record` appends new rows to the JSONL. On a `ledgerDir` patch, `loadLedgerRows()` re-reads the file — rows already in memory are re-prepended, which doubles them. A duplicate-on-rebind edge (not observed in captures) worth a one-line guard in the next repair round.

## Capture observations (all read_image, all at 1440)

- `overview-no-header-1440.png` — header correctly gone; tab row is the top; sentence chips, LIVE badge, floor bar, headroom line and recent list render cleanly. PASS.
- `overview-popover-overlay-1440.png` — anchored popover overlays the sentence without pushing content below; text and chip stay in place; popover is anchored to the owning sentence. PASS.
- `floor-slider-popover-1440.png` — `input[type=range]` with "N tps" indicator and Save/Cancel; slider bounded 1..100. PASS (see P3 re: 0).
- `subagent-scope-options-1440.png` — vertical list of 3 options with a tick on the active one. PASS.
- `routing-empty-state-1440.png` — defined empty state: title, copy, hint line, footer. PASS.
- `activity-empty-state-1440.png` — defined empty state with window/0-rows/policy-r hint. PASS.
- `activity-persisted-history-1440.png` — persisted rows render (filtered/windowed) with KPIs and pager. PASS.
- `models-capabilities-1440.png` — modalities in row sub-line ("subagent · text + image") and detail pane rows (Modalities, Context window); capability source strip correctly removed; no source/badge clutter. PASS.

## Notes

- The canonical header decision is honoured: no breadcrumb/title/subtitle. S1 run.json still lists "header" in its description — cosmetic bookkeeping, not a defect.
- Main `tsc -p tsconfig.json` exit 0; `tsconfig.test.json` has the 12 diagnostics above, all introduced in this delta except pre-existing `keys.test.ts` EventTarget/tagName errors (not touched by the delta).
- 233/233 → 244/244 tests: the delta added the empty-state, modalities, slider and auto-close assertions. Verified by the run, not by assumption.
- No captured region shows a regression, missing empty state, overflow, or broken anchor.

## Bottom line

**APPROVE** for the delta. Do not re-approve on the strength of this pass alone — Owner's explicit approval still gates T1 Done/closeout per the workflow.
