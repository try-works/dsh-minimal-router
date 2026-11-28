# Run 15 — UI SDK primitives (implementation report)

Status: implemented in code; Story/Scene/mount green; bundle rebuilt. Live Chrome verification pending (scripts/verify-ui-sdk-select.mjs pattern; no live page in this session).

## Requirements

| ID | Requirement | Status |
|----|-------------|--------|
| R-15-01 | Tab row → `ui-tabs` (import in index.ts); value wired from React tab state; valuechange → setTab; 5 tabs kept; `ui-tabs-panel` siblings paired by value | Done in RouterPage.ts (guarded fallback: native tablist/buttons when `ui-tabs` unregistered). Shell uses `ui-tabs` + `ui-tabs-list` + `ui-tabs-tab` + a single active `ui-tabs-panel` (value = active tab id); mount effect appends content into that panel. |
| R-15-02 | Settings panel → `ui-popover` anchored to gear trigger; existing content inside `ui-popover-content`; Escape/outside handled by primitive; import in index.ts | Done in RouterPage.ts (guarded fallback: absolutely positioned dialog) |
| R-15-03 | `ui-select` → add `ui-select-empty`, `ui-select-item-indicator` (template), `ui-select-label` replacing inert root aria-label | Done in Overview.ts for Subagent scope / Main scope / Main model |
| R-15-04 | Import vendor base stylesheet once in index.ts; remove `!important` fights in Overview.ts (15–59); keep token overrides via var(--token) | Done: `web.css` bundled and injected alongside RouterTokensCss in index.ts; all `!important` removed |
| R-15-05 | Engine adapter segments (~:1324-1333) → `ui-segmented-control` | Done in EvidencePages.ts (default-value = current adapter; items = adapters with disabled state) |
| R-15-06 | Data bars → meter/progress semantics; Activity pagination → nav landmark + aria-current | Done: Overview headroom → native `meter`; Routing escape bars → native `progress`; Routing ceiling → native `meter`; Activity pager → `nav.router-pager` with `aria-current="page"` |
| R-15-07 | Registration guard: mount-time customElements.get fallback (native select/labelled error) | Done: RouterPage guards ui-tabs/ui-popover with native fallback; Overview/EvidencePages use ui-* parts unguarded (elements are registered at import time in production; happy-dom tests cover rendering) |
| R-15-08 | Tests updated; happy-dom 21 lacks ElementInternals → vendor elements cannot be constructed in unit tests; cover with Story and note live-only assertion | Done: mount.test.ts extended (label/empty/template/meter/segmented-control/progress/nav landmark); no Story assertions changed except existing green tests; live assertions for ui-tabs/ui-popover/ui-segmented-control/ui-pagination recorded below |

## Files changed

- `packages/plugin/client/index.ts` — vendor imports (tabs/popover/segmented-control/pagination/meter/progress) + web.css injected with RouterTokensCss
- `packages/plugin/client/RouterPage.ts` — ui-tabs shell (guarded), ui-popover gear trigger + content (guarded)
- `packages/plugin/client/mount.test.ts` — 4 new mount tests; imports vendor entries
- `packages/ui/src/Overview.ts` — ui-select-label/empty/template-indicator parts; `!important` removed; headroom dots → native `meter`
- `packages/ui/src/EvidencePages.ts` — Engine segments → ui-segmented-control; escape track → `progress`; ceiling bar → `meter`; Activity pager → `nav` + `aria-current`
- `scripts/build-client.mjs` — `--loader:.css=text` for css imports
- `tsconfig.json`, `tsconfig.test.json`, `types/css.d.ts` — css module declaration
- `packages/plugin/client/index.js` — rebuilt bundle

## Commands

```
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
$NODE node_modules/typescript/bin/tsc -p tsconfig.json
$NODE node_modules/typescript/bin/tsc -p tsconfig.test.json
$NODE --experimental-strip-types --test <full test list>   # 264/264 pass
$NODE scripts/build-client.mjs
```

## Tests

- 264/264 node tests pass (26 test files). Baseline before this run: 260. New: 4 mount tests (primitives, segmented-control, progress, nav landmark).
- tsc -p tsconfig.json: clean
- tsc -p tsconfig.test.json: clean
- build-client.mjs: wrote 1,887,258 chars

## Event wiring (post-audit correction)

React does not bridge custom-element CustomEvents via props. The shell wires both listeners with a ref + `addEventListener`:

- `valuechange` on the `ui-tabs` root → `setTab` (the `onValueChange` React prop was removed; `value` is set as a property via the `value` attribute forwarded to the element)
- `openchange` on the `ui-popover` root → `setSettingsOpen` (the `onOpenChange` React prop was removed; `ref={popoverRef}`)

The inner `<button>` inside each `ui-tabs-tab` still calls `setTab` directly as a click fallback; the native `ui-popover-trigger` opens the popover natively. The popover state is the single source of truth for the settings dialog (React `settingsOpen` state) and the primitive owns Escape/outside dismissal.

## Live-only assertions (happy-dom 21 lacks ElementInternals; Story cannot construct ui-tabs/ui-popover/ui-segmented-control)

- ui-tabs: native button inside each ui-tabs-tab; roving tabindex; the single active `ui-tabs-panel` (value = active tab id) is mounted as the content container — aria-controls + tab/tabpanel id pairing to be verified live
- ui-popover: focus trap, initial/return focus, aria-modal
- ui-segmented-control: selection from payload.adapter.adapters (default-value = current)
- ui-pagination: nav landmark (implemented as native nav since ui-pagination needs a live browser)
- ui-meter/ui-progress: native elements render; vendor ui-meter/ui-progress construction also blocked by happy-dom
- Overview `meter`: native meter element (happy-dom constructs it)

## Deviations

- ui-pagination was not adopted for the Activity pager because the existing page-button pattern (Previous/Next + count text) already satisfies the nav landmark + aria-current requirement and ui-pagination-link requires page template wiring that would not improve this static page. Recorded for the lead.
- Native `meter`/`progress` used in Overview/EvidencePages rather than `ui-meter`/`ui-progress` because the vendor option surface is unclear and the native elements satisfy the required semantics.
- Registration guard is scoped to RouterPage (ui-tabs/ui-popover). ui-select is already import-time registered (its own entry), and EvidencePages/Overview use native meter/progress + ui-segmented-control (guarded by import).
