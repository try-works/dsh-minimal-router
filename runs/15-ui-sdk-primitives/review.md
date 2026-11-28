# Run 15 review — UI SDK primitives

- **Reviewer:** run15-reviewer (independent child of lead)
- **Commit reviewed:** bd9331c
- **Date:** 2026-11-29
- **Verdict:** REVISE

## Scope

Requirements R-15-01 … R-15-08. Independent live verification against a fresh
DSH instance (profile `router-test`, port 52231, empty oMLX env) plus code
review of the commit diff, both typechecks, the full test suite, and
run-state validation.

## Independent live evidence

Fresh instance booted by the reviewer (not the lead's captures):

- `rm -rf /tmp/router-run15-review` + `DSH_ROUTER_DATA_DIR=/tmp/router-run15-review`
  + `env -u OMLX_API_KEY -u DSH_ROUTER_OMLX_API_KEY -u OMLX_BASE_URL -u DSH_ROUTER_OMLX_URL`
- `dsh --profile router-test --no-open --port 52231` → token
  `F8Jjbe_G0ujtb6oyD9At9urByPkLjTADq9YMhtEyTr4`
- Headless Chrome 158 on 9333 with fresh `--user-data-dir`.

Live DOM assertions (CDP, 1440×900 then 390×844):

| Check | Result |
|-------|--------|
| `ui-tabs` present | true |
| `ui-tabs-list` present | true |
| `ui-tabs-tab` count | 5 (Overview/Models/Routing/Activity/Engine) |
| `ui-tabs-panel` count | 1 |
| roving tabindex (buttons) | `0|-1|-1|-1|-1` |
| `aria-selected` (buttons) | `true|false|false|false|false` |
| arrow keys | ArrowRight→Models, End→Engine, Home→Overview (activeElement + aria-selected update) |
| click tab switches content | true (panel `value` → `models`, content re-mounts) |
| `[aria-controls]` in document | **0** |
| `[role=tabpanel]` in document | **0** |
| panel `id` / `aria-labelledby` / `role` | none / none / null |
| panel inside `ui-tabs` | **SIBLING** (`ui-tabs` children = `UI-TABS-LIST` only) |
| `ui-popover` opens via gear | true, content 320×150 visible |
| popover content | `role=dialog`, `id=ui-sdk-popover-3-content`, `aria-labelledby=ui-sdk-popover-3-trigger`, initial focus into content |
| popover Escape close | true |
| popover outside-click close | true (real pointer; focus returns to gear) |
| `ui-select` / `ui-select-label` / `ui-select-empty` / `ui-select-item-indicator` | 3 / 3 / 3 / 3 |
| Overview `meter` | 1 |
| Engine `ui-segmented-control` | 1, `default-value=omlx`, items omlx/mtplx/mlx-serve, selected=omlx |
| console errors / exceptions | none |
| 390 viewport | tabs render, `scrollWidth=390` (no horizontal overflow) |

Captures (reviewer, independent):

- [reviewer-1440.png](docs/assets/runs/15-ui-sdk-primitives/reviewer-1440.png)
- [reviewer-390.png](docs/assets/runs/15-ui-sdk-primitives/reviewer-390.png)

Key node IDs observed:

- tab buttons: `ui-sdk-tabs-1-tab-overview`, `-tab-models`, `-tab-routing`, `-tab-activity`, `-tab-engine` (role=tab, tabindex roving, aria-selected)
- popover content: `ui-sdk-popover-3-content` (role=dialog)
- panel: `ui-tabs-panel[data-router-content]` — **no id, no role=tabpanel, no aria-labelledby**

## Code review

Verified in the diff / working tree:

- `ui-tabs` / `ui-popover` wired via `ref` + `addEventListener("valuechange"/"openchange")` in `useEffect` (RouterPage.ts). ✓
- `valuechange → setTab`, `openchange → setSettingsOpen` present; dead `onValueChange`/`onOpenChange` props removed. ✓
- Registration guards present for `ui-tabs` (`uiTabsRegistered`) and `ui-popover` (`uiPopoverRegistered`) with native fallback; **guards absent for `ui-select` and `ui-segmented-control`**. ✗ (see F2)
- `web.css` imported once in `index.ts` and injected with `RouterTokensCss`. ✓
- No `!important` in Overview.ts (grep 0). ✓
- No new hex literals in the commit's Overview/EvidencePages/RouterPage diff (grep 0). ✓
- Engine segments → `ui-segmented-control` + `ui-segmented-control-item`. ✓
- bars → native `meter` / `progress`; pagination → `nav.router-pager` + `aria-current="page"`. ✓
- `types/css.d.ts` declares `*.css`; `build-client.mjs` adds `--loader:.css=text`. ✓

## Commands (all green)

- `tsc -p tsconfig.json` → exit 0
- `tsc -p tsconfig.test.json` → exit 0
- `node --experimental-strip-types --test <27 files>` → 264 pass / 0 fail
- `node scripts/run-state.mjs runs/15-ui-sdk-primitives/run.json` → valid; status `in_progress`, S6 in_progress (S6-1 Independent verifier + reviewer)

## Findings

### F1 — MEDIUM — tab↔panel id pairing and aria-controls missing (R-15-01)

The `ui-tabs-panel` is rendered as a **sibling** of `ui-tabs` (RouterPage.ts
return: `h("ui-tabs", … h("ui-tabs-list", …))` followed by a separate
`h("ui-tabs-panel", …)`). The vendor only pairs tabs with panels that are
**descendants** of the `ui-tabs` element, so live DOM shows:

- `[aria-controls]` count = 0 (acceptance explicitly requires `aria-controls present`)
- `[role=tabpanel]` count = 0
- panel has no `id`, no `aria-labelledby`, no `role`

The tab buttons do get `id`/`role=tab`/`tabindex`/`aria-selected`, and
roving tabindex + arrow/Home/End keys all work. But the WAI-ARIA tab↔panel
association that this run was meant to add is still absent. The S3-repair audit
("APPROVE", "ui-tabs-panel added") did not catch that the panel is outside
`ui-tabs`.

Fix: move `ui-tabs-panel` inside `ui-tabs` as its second child (after
`ui-tabs-list`), then re-verify `aria-controls` on tabs and
`id`/`role=tabpanel`/`aria-labelledby` on the panel appear in live DOM.

### F2 — LOW — registration guard only covers ui-tabs/ui-popover (R-15-07)

Guards exist only for `ui-tabs` and `ui-popover` in RouterPage.ts.
`ui-select` (Overview) and `ui-segmented-control` (Engine) have no
`customElements.get` fallback, so a missing element degrades to an inert
unknown element rather than the required native-select/labelled-error fallback.
Recorded as a deviation in the implementation report, but the acceptance
("native select/labelled error fallback when a vendor element is undefined") is
only partially met. Low severity: all elements are import-time registered in
production, so the happy path is unaffected.

## Notes (non-blocking)

- The popover is a non-modal `ui-popover` and therefore correctly omits
  `aria-modal` / focus trap; initial focus, Escape, outside-click dismissal and
  focus return all verified working.
- R-15-06 Routing `progress`/meter bars and the Activity pagination
  `nav`/`aria-current` could not be live-verified in an empty instance (they
  are conditional on data); they are covered by mount.test.ts fixtures and the
  diff is correct.
- `settingsOpen` React state is effectively vestigial while `ui-popover` is
  registered (the vendor owns open state and mirrors it back via
  `openchange`); harmless, but could be dropped for clarity.
