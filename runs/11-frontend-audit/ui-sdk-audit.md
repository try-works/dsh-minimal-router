# Run 11 · R-11-02 — UI SDK audit

Auditor: audit-ui-sdk (independent subagent, read-only). Run: 11-frontend-audit. No feature code was changed.
Vendor: @ui-sdk/web 0.1.0-beta.17 + @ui-sdk/core 0.1.0-beta.17. node_modules/@ui-sdk/web and /core are pnpm symlinks to vendor/ui-sdk-web and vendor/ui-sdk-core, matching the AGENTS.md pin.

Files read: every file under packages/ui/src and packages/plugin/client (Overview.ts, EvidencePages.ts, RouterPage.ts, index.ts, mount.ts, keys.ts, evidence-client.ts, RouterIcon.ts, preview.ts, plus mount.test.ts and Overview.scene.test.ts), the vendor dist (select.js, define-element.js, popup.js, list.js, events.d.ts, package.json, docs/components/select.md, docs/state-and-events.md), the built client bundle (packages/plugin/client/index.js), scripts/build-client.mjs and scripts/verify-ui-sdk-select.mjs, and the Run 10 live capture docs/assets/runs/10-ui-sdk-parity/ui-sdk-select-open-1440.png.

## Counts

| Measure | Value |
|---|---|
| UI SDK public entry points shipped | 56 (55 components + overlays infra) |
| Documented component pages | 55 |
| UI SDK modules imported by the Router client | 1 (@ui-sdk/web/select) |
| UI SDK primitives actually used | 1 (ui-select), 3 instances |
| Html.customElement declarations | 2 (ScopeSelect, ModelSelect — both tag ui-select) |
| Hand-built interactive control families | 15 |
| Hand-built families with a like-for-like shipped primitive | 5 (tabs, popover/dialog, pagination, segmented-control, toggle) + 3 partial |
| Findings | 10 (3 high, 6 medium, 1 low) — §7 |
| Tests that exercise the vendor element | 0 |

## 1. Inventory — what the vendor ships

56 public entries in node_modules/@ui-sdk/web/dist/entries (each registers its elements on import):

accordion, alert-dialog, autocomplete, avatar, button, calendar, carousel, checkbox, collapsible, color-picker, combobox, command, date-input, date-picker, dialog, drawer, field, file-input, hover-card, image-cropper, input, label, listbox, menu, menubar, meter, navigation-menu, number-input, otp-input, overlays, pagination, password-input, popover, preferences, progress, radio, rating, resizable, scroll-area, segmented-control, select, separator, slider, switch, tabs, textarea, time-input, timeline, toast, toggle, token-input, toolbar, tooltip, tree, trigger-menu, waterfall.

Type surface: dist/events.d.ts (per-element interfaces and event maps, e.g. UiSelectElement at events.d.ts:1019-1032) and custom-elements.json. Docs: docs/components/*.md (55 pages), docs/state-and-events.md, docs/lists-and-menus.md, docs/styling-and-animation.md.

## 2. What the Router actually uses

| Primitive | Where | How | Instances |
|---|---|---|---|
| ui-select | packages/ui/src/Overview.ts:78-98 (declarations), rendered :386-460 | Html.customElement; properties items + value; event valuechange; parts ui-select-trigger / ui-select-value / ui-select-content / ui-select-list | 3 (Subagent scope, Main scope, Main model) |
| everything else | — | hand-built HTML/CSS in the pages, or a DSH host primitive | 0 |

Imports: packages/plugin/client/index.ts:1 and packages/plugin/client/preview.ts:1 are the only UI SDK imports in the repo (import "@ui-sdk/web/select"). The built bundle packages/plugin/client/index.js contains defineSelectElements (2 occurrences) and 52 ui-select strings, so the element is registered in the shipped client.

Evidence that it works live: scripts/verify-ui-sdk-select.mjs drives the real DSH host (selects === 3, labels Subagent scope|Main scope|Main model, Escape closes, aria-expanded="false"); frozen capture docs/assets/runs/10-ui-sdk-parity/ui-sdk-select-open-1440.png shows the popup open and positioned under the chip.

## 3. Bridge conformance (Html.customElement ↔ vendor element)

| Aspect | Router declaration | Vendor truth | Verdict |
|---|---|---|---|
| Tag | "ui-select" (Overview.ts:79, :90) | defineSelectElements (dist/select.js:32) registers the root part with tag owner = "ui-select" (:28, :35) | OK |
| Parts used | ui-select-trigger (:401), ui-select-value (:407), ui-select-content (:411), ui-select-list (:412) | select.js:135 (trigger), :141 (value), :118 (content), :120 (list) — all real parts; ui-select-list is documented (docs/components/select.md, docs/lists-and-menus.md) | OK |
| Properties written as properties, not attributes | items(:391), value(:396) → Html .prop → element.items / element.value | @effect/ui dist/html/internal/dom.js:599 assigns element[name]; items/value are real vendor properties (events.d.ts:1025-1028) | OK |
| items shape | Array<{value, label}> with 2-3 rows | ListData accepts {value,label} objects (docs/components/select.md "Items as Data") | OK |
| value shape | Schema.NullOr(Literal union of scope strings) | value is unknown; a string key is mapped through listbox.valueOf to the item's value (select.js:62-78; @ui-sdk/core/dist/foundation/lists/listbox-engine.js:441) so plain strings round-trip | OK for plain strings; fragile for rich items (see F-11-UI-04) |
| Event | valuechange, Schema.Struct({ value: NullOr(scope enum) }) (Overview.ts:84-86) | kernel option onValueChange: "callback" (@ui-sdk/core/dist/components/select/select.js:28) → CustomEvent("valuechange", detail {...rest, value}) (define-element.js:193-235); typed UiChangeEvent<unknown, SelectValueChangeReason> (events.d.ts:1019) | OK; extra reason/event keys are stripped by Struct decode |
| Event handling | .on("valuechange", ...) at :397-399, :428, :448 | Html.customElement decodes detail with the declared Schema; invalid detail logs console.error and sends no message (@effect/ui dist/html/Html.js:838-848) | OK, but silent-by-design failure mode |
| Root aria-label | .attr("aria-label", ...) on ui-select (:389, :421, :444) | select does not forward aria-* from the root to the trigger; only role and aria-disabled are part semantics (define-element.js:78); the root is display:contents, so its label is inert. The real label is the app's own button aria-label (:405, :434, :454) | Redundant attribute; tests assert the inert one |
| Rendering location | popup expected inside .router-scope-chip (ScopeStyle :15-59) | No ancestor portal → inheritedPortal returns null (define-element.js:354-362) so content renders in place (popup.js:42-46); this is why the descendant CSS applies | OK (relies on default, not on an explicit container attribute) |
| Styling | App re-specifies vendor parts: ui-select-list display:flex !important, ui-select-content width/overflow !important (Overview.ts:15-59) | Vendor sets part display itself and ships browser/web.css (87 KB) which the app does not import | Fragile coupling (F-11-UI-07) |
| Missing parts for existing states | No ui-select-empty, no ui-select-item-indicator, no ui-select-label | All three are shipped parts (select.js:169, :184, :132) | Gap (F-11-UI-06) |

## 4. Control inventory — shipped primitive vs what the page builds

| # | Control | Where | Shipped primitive | Used? | Verdict |
|---|---|---|---|---|---|
| 1 | Tab row (role=tablist, 5 role=tab buttons) | RouterPage.ts:384-401 | tabs (ui-tabs) | No | REPLACE — no arrow-key roving tabindex, no aria-controls/tab ids, all 5 tabs sit in the tab order; only digits/Cmd+R shortcuts exist (:314-337) |
| 2 | Settings popover (role=dialog, anchored to gear) | RouterPage.ts:421-434, 436-462 | popover / dialog | No | REPLACE — no focus trap, no initial/return focus, no aria-modal; Escape hand-wired (:288-296); outside click by root onClick (:340-345) |
| 3 | Auto-routing switch | index.ts:350-390 | switch (ui-switch); host PrimitiveSwitch preferred | Host primitive, hand-built fallback | PARTIAL — fallback duplicates a shipped primitive; both render a button/role=switch |
| 4 | Advisory checkbox | index.ts:189-194 | checkbox | No | LOW — native input is acceptable; primitive only for styling parity |
| 5 | Poll interval number field | index.ts:177-185 | number-input | No | LOW — native number input fine (min/max set) |
| 6 | Settings text fields (endpoint, ledger) | index.ts:158-173 | input / field / password-input | No | LOW — implicit label via row span + aria-label; no description/error wiring |
| 7 | Engine connection fields (endpoint, API key) | EvidencePages.ts:1349-1366 | input / field / password-input | No | PARTIAL — password input uses type=password but no field/error/description parts; aria-label duplicates the visible label |
| 8 | Activity filter chips (aria-pressed) | EvidencePages.ts:1077-1078, 1156-1158 | toggle (ui-toggle) | No | KEEP/LOW — the native button + aria-pressed is functionally correct; primitive would add consistency only |
| 9 | Activity pagination | EvidencePages.ts:1221-1237 | pagination | No | REPLACE — no nav landmark, no aria-current, no page-size control |
| 10 | Engine adapter segments | EvidencePages.ts:1324-1333 | segmented-control | No | MISUSE — three buttons, no click handler at all; the current one is focusable and does nothing, the others use aria-disabled="true" as a string |
| 11 | Model row / activity row selection buttons | EvidencePages.ts:689-692, 1200-1203 | listbox / tabs-less row pattern | No | PARTIAL — native button is fine, but selection is only visual (data-selected) with no aria-selected/aria-pressed and no keyboard row navigation |
| 12 | Progress/meter bars (headroom pips, pressure bar, escape bars) | Overview.ts:492-518; EvidencePages.ts:895-902, 937-941 | meter / progress | No | REPLACE for semantics — decorative divs with no role, no aria-valuenow; the numbers beside them carry the meaning |
| 13 | Buttons (Retry, Refresh, Save, Test connection, Open Engine) | EvidencePages.ts:459-467, 499-501, 1369-1381; RouterPage.ts:411-420 | button (ui-button) | No | JUSTIFIED — native button is the right primitive; ui-button is headless and adds only part/styling consistency |
| 14 | CSV export | EvidencePages.ts:1161-1165 | none needed | n/a | JUSTIFIED — anchor with download is correct |
| 15 | State notices / inline errors | EvidencePages.ts:482-520 | toast not applicable | n/a | JUSTIFIED — persistent page state, not transient feedback |

## 5. Client entry import coverage

* Every UI SDK element the Router uses is registered: ui-select via @ui-sdk/web/select (index.ts:1, preview.ts:1). Nothing else from the package is used, so the import list is complete today.
* Packaging: packages/plugin/package.json declares no dependencies (peer react only); the UI SDK is resolved from the root devDependency workspace link and inlined into the checked-in bundle packages/plugin/client/index.js (1.66 MB, built by scripts/build-client.mjs with esbuild; @deepseek-ai/dsh-client-ui-primitives is external). Consequence: the shipped client is reproducible only inside this workspace, and a published plugin would not declare what it bundles. Low severity for a workspace plugin, but it is the reason nothing verifies the vendor actually loads.
* The bundle is the only artifact that proves registration; source-level tests cannot (see §6).

## 6. Verification and test gaps

1. No test imports the vendor. Only index.ts and preview.ts import @ui-sdk/web; mount.test.ts and both Scene tests import mount.ts / Overview.ts only.
2. The element cannot even be constructed in the test environment: happy-dom 21 (the repo devDependency) has no ElementInternals. A direct probe (node + happy-dom + import of the vendor entry) throws: TypeError: this.attachInternals is not a function at vendor/ui-sdk-web/dist/define-element.js:462. So adding the import to a unit test today would fail, not pass.
3. Without registration the select fails silently. Probe with the same markup and no vendor import returns {registered:false, uiSelectItems:0, triggerValueText:"", ownPropertyItems:true, error:null} — no exception, no console warning, empty chip.
4. The existing assertions therefore cannot catch a missing import or a wrong property name: mount.test.ts:82-96 asserts 3 ui-select tags and a native button trigger; Overview.scene.test.ts:20-27, 55-74 assert tag and aria-label presence. All of that holds for an unregistered element.
5. No test covers item rendering, the selected value rendering in the trigger, or valuechange → policy write. The only proof is the Run 10 Chrome script, which checks open/Escape/aria-expanded, not the commit.

## 7. Findings (proposed follow-ups for FINDINGS.md)

| ID | Sev | Finding | Evidence | Proposed follow-up |
|---|---|---|---|---|
| F-11-UI-01 | HIGH | Tab row is hand-built and incomplete for keyboard/ARIA (no arrow keys, no roving tabindex, no aria-controls, no tab/tabpanel id pairing) | RouterPage.ts:384-401, 314-337 | Adopt ui-tabs via Html.customElement, or add roving tabindex + Left/Right/Home/End + id/aria-controls |
| F-11-UI-02 | HIGH | Settings "dialog" is a hand-built absolute panel: role=dialog without aria-modal, focus trap, initial or return focus; Escape and outside-click are ad-hoc | RouterPage.ts:436-462, 288-296, 340-345 | Adopt popover (anchored) or dialog (modal) primitive; keep the gear as the anchor |
| F-11-UI-03 | HIGH | valuechange commit is optimistic and silent: CommittedScope and PickedOption bump policy.rev locally and swallow every error (no rollback, no 409 reload); SaveEditor reports 409 but still commits locally | Overview.ts:153-165, 167-188, 192-229 | Route all three writes through one command with Result handling: on failure revert, re-read server rev, render the conflict notice; add a Scene test with a failing fetch |
| F-11-UI-04 | MEDIUM | The event Schema is strict over a vendor-typed unknown payload, so a future rich-value item turns the chip into a silent no-op (invalid detail only logs console.error) and nothing tests it | Overview.ts:84-86; dist/html/Html.js:838-848; events.d.ts:1019 | Decode defensively (accept unknown and narrow at use), assert with one live/Play check, and add a fallback log at warn level |
| F-11-UI-05 | MEDIUM | Registration is implicit: packages/ui never imports the vendor, there is no customElements.get guard and no visible fallback; the select degrades to an inert empty chip with no error | Overview.ts (no vendor import); probe result in §6.3 | Add a mount-time guard that renders a native select fallback (or a labelled error) when ui-select is not defined, and import the vendor from the page module |
| F-11-UI-06 | MEDIUM | Shipped parts for states the pages already have are unused: no ui-select-empty (empty model list renders an empty popup), no ui-select-item-indicator (no selected marker), no ui-select-label (root aria-label is inert on display:contents) | Overview.ts:411-414, 446; select.js:132, 169, 184; capture §2 shows no checkmark | Use ui-select-empty for the model list, ui-select-item-indicator for selection, ui-select-label (or ui-field) for naming |
| F-11-UI-07 | MEDIUM | App CSS fights vendor internals (display:flex !important on ui-select-list, width/overflow !important on ui-select-content) while the shipped browser/web.css is not imported, so part styling is re-implemented and upgrade-sensitive | Overview.ts:15-59; vendor/browser/web.css exists, not imported | Import the vendor base stylesheet once in the client entry and keep only token-level overrides |
| F-11-UI-08 | MEDIUM | Engine adapter segments look like a control but are inert buttons (current one focusable, no handler; aria-disabled as a string on the others) | EvidencePages.ts:1324-1333 | Either make it a real ui-segmented-control (selection is already in payload.adapter.adapters) or render non-button chips |
| F-11-UI-09 | MEDIUM | Data bars carry no accessible semantics (headroom pips, pressure bar, escape bars are decorative divs) and pagination has no nav landmark or aria-current | Overview.ts:492-518; EvidencePages.ts:895-902, 937-941, 1221-1237 | Adopt meter/progress for the bars with aria-valuenow/min/max; adopt pagination or add nav + aria-current |
| F-11-UI-10 | LOW | Host primitive contract is unverified: require("@deepseek-ai/dsh-client-ui-primitives").Switch is called with {checked,onChange,label} but the package is bundled external and was not inspectable in this environment; a mismatch silently drops to the hand-built fallback | index.ts:12-17, 350-355, 356-390; scripts/build-client.mjs external list | Verify the host Switch signature against the DSH client package, then delete the fallback switch or keep it as a documented degrade path |

## 8. Out of scope / notes

* Visual styling of the popup (spacing, item typography, selected-state visuals) is covered by the tokens audit and the visual audit, not here.
* No UI SDK primitive exists for a "sentence chip" (a policy token rendered inline in prose); the ui-select bridge is the correct composition, so chips are not a replacement defect by themselves.
* The Router deliberately prefers a DSH host primitive for the model-menu switch (index.ts:10-11 comment). That is a valid reason to deviate from ui-switch; the finding above only concerns verifying that preference.
