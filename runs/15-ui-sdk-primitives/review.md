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

## Post-Done repair (2026-11-29, commit 3a927c1)

Owner found a visual regression in the live UI after the run was approved. Neither the lead verification nor this review inspected the rendered sentence/tabbar against p-2-0; both checked element presence and attributes only.

What broke and the fix:

1. Overview sentence chips oversized / overlapping (1440): the vendor base stylesheet (vendor/ui-sdk-web/browser/web.css) was injected globally and the chip !important part overrides had been removed in R-15-04. Fix: vendor CSS now in @layer ui-sdk-base so unlayered app scoped rules win; chip ui-select constrained to width:auto; ui-select-label made sr-only.
2. Tab labels jammed: React className on ui-tabs-list is shadowed by a vendor property, so .router-shell-tabbar never applied. Fix: tabbar layout targets ui-tabs-list by tag with !important.
3. Engine adapter segments overflowed at 390 with overlapping label: ui-segmented-control did not shrink. Fix: responsive non-button chips (R-15-05 alternative), data-current / data-future styled, ellipsis at narrow widths.

Evidence: docs/assets/runs/15-ui-sdk-primitives/post-fix/.

Process gap: the workflow requires a visual review of the running app at 1440 and 390 against the approved Paper design; this run substituted DOM assertions for that review. Run reopened in Review pending Owner re-approval.
