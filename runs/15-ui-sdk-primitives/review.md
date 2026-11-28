# Run 15 review — UI SDK primitives

- **Reviewer:** run15-reviewer (independent child of lead)
- **Commits reviewed:** bd9331c (original), e2bc03b (F1 fix)
- **Date:** 2026-11-29
- **Verdict:** APPROVE

## Scope

Requirements R-15-01 … R-15-08. Independent live verification against a fresh
DSH instance (profile `router-test`, port 52233, empty oMLX env) plus code
review of the commit diffs, both typechecks, the full test suite, and
run-state validation.

## Independent live evidence (fresh instance, not the lead's captures)

Booted `dsh --profile router-test --no-open --port 52233` with fresh data dir +
empty oMLX env (token `mnuGPzG…`); drove it over CDP on headless Chrome 158.

### Round 1 (commit bd9331c)

- ui-tabs present; 5 tabs; 1 panel; roving tabindex + arrow/Home/End keys all work; click switches content
- No `[aria-controls]`, no `[role=tabpanel]` (panel was a sibling) — F1
- 3/3/3/3 selects / labels / empties / indicators; 1 Overview meter; Engine ui-segmented-control with 1 item set; 1 popover; no console errors
- Captures: `reviewer-1440.png`, `reviewer-390.png` (both viewports)

### Round 2 (commit e2bc03b, F1 fix)

Fresh instance on 52233. After F1 fix:

| Check | Result |
|-------|--------|
| ui-tabs children | `UI-TABS-LIST|UI-TABS-PANEL` (panel is a child) |
| `[aria-controls]` count | 1 (active tab) |
| `[role=tabpanel]` count | 1 |
| Active tab `aria-controls` | `ui-sdk-tabs-1-panel-overview` |
| Panel `id` | `ui-sdk-tabs-1-panel-overview` (matches) |
| Panel `role` | `tabpanel` |
| Panel `aria-labelledby` | `ui-sdk-tabs-1-tab-overview` (matches active tab) |
| After clicking Engine | panel `id` → `ui-sdk-tabs-1-panel-engine`, `value` → `engine`, `aria-labelledby` → `ui-sdk-tabs-1-tab-engine`, aria-controls on active tab only (1) — pairing updates correctly |
| Console errors | none |

Node IDs (live): tab buttons `ui-sdk-tabs-1-tab-overview`, `-tab-models`, `-tab-routing`, `-tab-activity`, `-tab-engine`; panel `ui-sdk-tabs-1-panel-overview` → `ui-sdk-tabs-1-panel-engine` on switch; popover content `ui-sdk-popover-3-content`.

## Code review (both commits)

- `ui-tabs` / `ui-popover` wired via `ref` + `addEventListener("valuechange"/"openchange")` in `useEffect`. ✓
- Registration guards for `ui-tabs` and `ui-popover` (native fallbacks). ✓
- `web.css` imported once in `index.ts` and injected with `RouterTokensCss`. ✓
- No `!important` in Overview.ts; no new hex literals in the diff. ✓
- Engine segments → `ui-segmented-control` + items. ✓
- bars → native `meter`/`progress`; pagination → `nav.router-pager` + `aria-current="page"`. ✓
- `types/css.d.ts` declares `*.css`; build adds `--loader:.css=text`. ✓
- F1 fix (e2bc03b) moves `ui-tabs-panel` inside `ui-tabs` as the second child; fallback path renders `div[role=tabpanel]` when unregistered. ✓

## Commands (green)

- `tsc -p tsconfig.json` → exit 0
- `tsc -p tsconfig.test.json` → exit 0
- Full test suite → 264/264 pass
- `node scripts/run-state.mjs runs/15-ui-sdk-primitives/run.json` → valid; status `in_progress`, S6 in_progress

## Findings

### F1 — MEDIUM — tab↔panel id pairing and aria-controls — RESOLVED

F1 (panel as sibling, 0 `aria-controls`/`role=tabpanel`) is resolved in e2bc03b. Live evidence: active tab `aria-controls` = panel `id`; panel `role=tabpanel`; `aria-labelledby` matches active tab; pairing updates on tab switch.

### F2 — LOW — registration guard only covers ui-tabs/ui-popover — REMAINING (documented deviation)

`ui-select` and `ui-segmented-control` have no `customElements.get` fallback; documented in the implementation report and the run's S3-repair audit. All vendor elements are import-time registered in production, so the happy path is unaffected; the acceptance "native select/labelled error fallback" is partially met. Non-blocking.

## Notes

- The popover is correctly non-modal (no `aria-modal`); initial focus, Escape, outside-click dismissal and focus return all verified.
- R-15-06 Routing/Activity semantics (`progress`/`meter` bars, `nav`+`aria-current`) are conditional on data; only fixture-tested in this run. Code diff is correct; not live-verified in an empty instance.
- `settingsOpen` React state is vestigial while `ui-popover` is registered; harmless.

## Verdict

**APPROVE** — F1 resolved (verified live); F2 remains a documented, non-blocking deviation.
