# Run 34 · Effect UI kit usage audit (kit-usage)

Audited 2026-12-03 against the working tree (Run 25 repair state, commit ~46d5041). Sources actually read, not recalled:

- **Vendored kit**: vendor/effect-ui-kit/src and node_modules/@effect/ui-kit/src (byte-identical — diff -rq clean). Pinned snapshot 0.0.0-snapshot.fb618d4 (vendor/VENDOR.json, SHA-256 4b7eafcf…). All 48 modules and their exports enumerated from src/*.ts + src/index.ts.
- **Kit catalogue**: https://ui.effect.website/#effect-ui-kit and https://ui.effect.website/article.md ("Effect UI Kit" section).
- **Current UI**: every file in packages/ui/src/*.ts (Overview.ts 969 ln, EvidencePages.ts 1504 ln, SettingsPages.ts 589 ln, PageFrame.ts, tokens.ts) and packages/plugin/client/*.ts (RouterPage.ts, index.ts, mount.ts, preview.ts, build-mismatch.ts, tab-mounts.ts, evidence-client.ts, keys.ts, build-id.ts, RouterIcon.ts), plus the @ui-sdk/web imports in index.ts.

## Headline

**@effect/ui-kit is not imported by a single shipping file.** A repo-wide grep for ui-kit in packages/ (including tests) returns NONE. The only references are the workspace dep (package.json: "@effect/ui-kit": "workspace:*"), the vendor pin, and scripts/check-single-instance.mjs (bundle guard). The kit is vendored, build-wired and smoke-tested — and never used. Every interactive control is a raw h.* primitive, a native form element, a hand-built control, an @ui-sdk/web custom element, or React createElement (the DSH shell).

**Runtime boundary that shapes every verdict below:** kit components are Effect UI components — called as Component(h, { props, onEmit, view }) inside an Effect UI view. The DSH shell (packages/plugin/client/RouterPage.ts, index.ts) is **React 18** (DSH host requirement); it cannot call kit components without re-platforming the shell. Shell rows are therefore NO-KIT-EQUIVALENT *for the React host* even where the kit "ships one" — @ui-sdk/web / DSH primitives are the correct primitive there (AGENTS: "UI SDK web components and @effect/ui-kit have disjoint roles"). Inside the Effect UI pages (packages/ui/src), SHOULD-USE-KIT applies.

## Kit inventory — what the vendored package actually ships (48 modules)

Accordion, AlertDialog, Autocomplete, Avatar, Button, Calendar, Checkbox, CheckboxGroup, Collapsible, Combobox, ContextMenu, DateField, DatePicker, Dialog, DirectionProvider, Drawer, Field, Fieldset, FileDrop, Form, Input, ListNavigation, Menu, Menubar, Meter, NavigationMenu, NumberField, OTPField, Popover, Positioning, PreviewCard, Progress, RadioGroup, RangeCalendar, ScrollArea, Select, Separator, Slider, Switch, Tabs, Toast, Toggle, ToggleGroup, Toolbar, Tooltip, Typeahead, VirtualKeyboard, VirtualList.

Kinds (from src/ exports): components + factories (makeSelect, makeCombobox, makeRadioGroup, makeTabs, makeToggleGroup); triggers exported inside their modules (DialogTrigger, MenuTrigger, PopoverTrigger, PreviewCardTrigger); providers (DrawerProvider, TooltipProvider, ToastProvider — Toast.ts ships only the provider, no standalone Toast view); parts wrappers (AlertDialog, ContextMenu); stateless **view functions** (Button, Input, Switch, Toggle, Separator — they return element builders from the parent h); namespaced utilities (Positioning.place/positionerStyle/arrowStyle, ListNavigation, Typeahead, VirtualKeyboard).

**Catalogue drift:** the published catalogue (ui.effect.website/article.md, updated Nov 27 2026) advertises **55 modules**, adding Dismissal, NavigationLinks, SortableList, Swipe, TimeField, Toaster, VirtualGrid. None of the seven exists in the pinned fb618d4 snapshot — the "kit fits" column below only ever names the 48 that actually ship.

## Usage table

62 rows · KIT-USED **0** · SHOULD-USE-KIT **32** · NO-KIT-EQUIVALENT **30**.

| # | Page | Element | Current implementation (file:line + component/primitive) | Kit component that fits | Verdict | Note |
|---|------|---------|----------------------------------------------------------|-------------------------|---------|------|
| 1 | Shell | Tab bar, 7 tabs | RouterPage.ts:819-915 ui-tabs / ui-tabs-list / ui-tabs-tab / ui-tabs-panel (@ui-sdk/web/tabs); fallback 917-967 nav role=tablist + button role=tab | Tabs (makeTabs) | NO-KIT-EQUIVALENT | React host cannot call Effect-UI kit; SDK custom element is the correct primitive here. |
| 2 | Shell | Health status dot + label | RouterPage.ts span.router-shell-status-dot (CSS 193-236 region; render in tabbar block ~845-850) | — | NO-KIT-EQUIVALENT | Decorative status text. |
| 3 | Shell | Refresh button | RouterPage.ts:853-862 React button (aria-label "Refresh evidence" :858) | Button (exists, Effect-UI only) | NO-KIT-EQUIVALENT | React host. |
| 4 | Shell | Settings popover (gear + panel + Escape + outside click) | RouterPage.ts:865-899 ui-popover / ui-popover-trigger / ui-popover-content role=dialog (@ui-sdk/web/popover); fallback button ~901-913; manual Escape :679; manual outside click :751-759 | Popover / PopoverTrigger / Positioning | NO-KIT-EQUIVALENT | React host → SDK is right; the no-SDK fallback path re-implements dismissal by hand. |
| 5 | Shell | Build-mismatch banner | build-mismatch.ts:16-39 div role=alert via document.createElement | Toast (transient — different semantics) | NO-KIT-EQUIVALENT | Persistent, non-dismissible by design (R-30-02); kit has no inline-banner module. |
| 6 | Shell (DSH Settings) | Endpoint / ledger / poll / advisory fields | index.ts:183-222 React input (text, number, checkbox) | Input / NumberField / Checkbox / Field | NO-KIT-EQUIVALENT | React DSH slot. |
| 7 | Shell (DSH Settings) | Save / Reset / Open Overview buttons | index.ts:226-227, 255-275 React buttons ("Open Overview" :274) | Button | NO-KIT-EQUIVALENT | React host. |
| 8 | Shell (model-picker slot) | Auto routing switch | index.ts:377-417 DSH Switch primitive preferred (:377-378); hand-built role=switch fallback | Switch | NO-KIT-EQUIVALENT | React host; DSH primitive is the right choice. |
| 9 | All pages | PageFrame skeleton + footer | PageFrame.ts:99-111 h.section + injected style element | — | NO-KIT-EQUIVALENT | Layout skeleton; the kit owns behaviour, not layout frames. |
| 10 | Overview | subagentScope sentence-chip select | Overview.ts:745-784 (ScopeSelect = Html.customElement("ui-select") def :129-138; ~110 lines of !important vendor overrides in ScopeStyle :7-127) | Select (makeSelect) | SHOULD-USE-KIT | (d) SDK→kit: kills the override CSS and the known inner-button 32px min-height leak; typed props/events in the component. |
| 11 | Overview | mainScope chip select | Overview.ts:786-818 (ScopeSelect at :788) | Select | SHOULD-USE-KIT | Same as row 10. |
| 12 | Overview | mainModel chip select | Overview.ts:820-858 (ModelSelect :140-149, used :831) | Select | SHOULD-USE-KIT | Same; the danger "no model selected" placeholder hack is simpler on a headless trigger. |
| 13 | Overview | Sentence chips opening the editor (floorTps etc.) | Overview.ts:862-886 h.button.router-chip | Button (view fn) | SHOULD-USE-KIT | Low; onPress + h.isRunning + focusableWhenDisabled. |
| 14 | Overview | Chip editor popover | Overview.ts:555-710 absolute div.router-editor-popover, manual position/z-index/shadow; Escape Overview.ts:398-407 region; focus return via AnnounceEditorClosed (def :297-298, sent :467-468); open/close state relayed to shell via AnnounceEditorState (:319-320) and doc events router:editor-closed / router:editor-state handled at RouterPage.ts:759, 771-783 | **Popover + PopoverTrigger + Positioning** | SHOULD-USE-KIT | **Top item.** Kit Popover absorbs 2 Commands, 2-3 custom events, the shell listener and the manual placement. |
| 15 | Overview | Editor close × button | Overview.ts:602-621 h.button ("×" :621) | Button | SHOULD-USE-KIT | Low. |
| 16 | Overview | Conflict notice + "Use reloaded value" button | Overview.ts:623-657 h.button in div.router-conflict-notice | Button | SHOULD-USE-KIT | Low; the notice itself stays hand-built. |
| 17 | Overview | Floor editor slider | Overview.ts:662-670 h.input type=range + manual value label | Slider | SHOULD-USE-KIT | Native range is accessible today; kit gives one slider grammar shared with Roles floors (row 59). |
| 18 | Overview | Editor Save / Cancel | Overview.ts:679-704 two h.button | Button | SHOULD-USE-KIT | Low; h.isRunning can replace the manual pending disable. |
| 19 | Overview | LIVE / STALE badge | Overview.ts:730 styled div text | — | NO-KIT-EQUIVALENT | Text state. |
| 20 | Overview | Save-error inline alert | Overview.ts:731-740 div role=alert | — (Toast is transient, different) | NO-KIT-EQUIVALENT | |
| 21 | Overview | Floor scale (track + dot) | Overview.ts:892-904 decorative divs | Meter (partial fit) | NO-KIT-EQUIVALENT | Custom labelled scale visual; keep hand-built. |
| 22 | Overview | Local headroom meter | Overview.ts:905-912 native h.el("meter") (:906) | Meter | SHOULD-USE-KIT | Low; @ui-sdk/web/meter is imported (index.ts:6) but never rendered anyway. |
| 23 | Overview | Recent decisions list | Overview.ts:930-962 div rows | — (VirtualList overkill at this size) | NO-KIT-EQUIVALENT | |
| 24 | Overview | Section hairline rules | Overview.ts:890, 929 borderTop divs | Separator (view fn) | SHOULD-USE-KIT | Cosmetic divider semantics; low. |
| 25 | Models | KPI strip | EvidencePages.ts:288-300 Kpis helper, used :630-647 — divs | — | NO-KIT-EQUIVALENT | No stat/KPI module in the kit. |
| 26 | Models | PRESSURE / HEADROOM / ACTIVE strip | EvidencePages.ts:648-666 spans (:662-663) | — | NO-KIT-EQUIVALENT | |
| 27 | Models | Model catalogue rows + selection | EvidencePages.ts:668-711 router-table flex div rows; select is h.button.router-model-button (CSS :65) | ListNavigation (arrowKeys/step) | SHOULD-USE-KIT | Catalogue navigation is mouse/click-only today; kit utility adds roving arrow-key focus on the same markup. |
| 28 | Models | Selected-model detail KV panel | EvidencePages.ts:712-744 div.router-detail | — | NO-KIT-EQUIVALENT | |
| 29 | Shared states | Loading skeleton / empty box / state card | EvidencePages.ts:429-443 (EvidenceStatus, def :392) | — | NO-KIT-EQUIVALENT | |
| 30 | Shared states | Retry / Reload / Refresh / Open Engine buttons | EvidencePages.ts:445-457, 489-491 h.button.router-button | Button | SHOULD-USE-KIT | Low. |
| 31 | Shared states | Stale / offline / partial notice | EvidencePages.ts:472-494 (EvidenceNotice) | — (Toast different) | NO-KIT-EQUIVALENT | Persistent banner. |
| 32 | Routing | Current-decision card + APPLIED/DEFERRED badge | EvidencePages.ts:817-838 div.router-decision-head | — | NO-KIT-EQUIVALENT | |
| 33 | Routing | Gate stepper | EvidencePages.ts:839-848 div.router-stepper spans | — | NO-KIT-EQUIVALENT | Kit ships no stepper. |
| 34 | Routing | Decision-order gate list | EvidencePages.ts:852-864 div.router-gates | — | NO-KIT-EQUIVALENT | Static evidence list. |
| 35 | Routing | Escape count bars | EvidencePages.ts:866-875, native h.el("progress") at :872 | Progress | SHOULD-USE-KIT | Low; headless, pixels unchanged. |
| 36 | Routing | Concurrency ceiling meter | EvidencePages.ts:912 native h.el("meter") | Meter | SHOULD-USE-KIT | Low. |
| 37 | Routing | Rail cards (Ceiling / Contract / Pinned) | EvidencePages.ts:877-951 div.router-card | — | NO-KIT-EQUIVALENT | |
| 38 | Activity | Filter chips (window / decision / gate cycling) | EvidencePages.ts:1045-1046 FilterChip = h.button aria-pressed; used :1114-1116 | Toggle / ToggleGroup | SHOULD-USE-KIT | Design decision (c): cycling one chip vs explicit option group changes the grammar. |
| 39 | Activity | CSV export link | EvidencePages.ts:1119-1123 a[download] | — | NO-KIT-EQUIVALENT | |
| 40 | Activity | Ledger table rows + selection | EvidencePages.ts:1136-1178 (table region; record rows shared CSS :146) | ListNavigation | SHOULD-USE-KIT | Keyboard movement absent, as Models. |
| 41 | Activity | Pager (prev / next / current) | EvidencePages.ts:1179-1200 h.nav.router-pager + h.button (← Previous :1187, Next → :1193) | none in kit | NO-KIT-EQUIVALENT | Kit never ships pagination; @ui-sdk/web/pagination is imported (index.ts:5) yet never rendered — the unused equivalent is SDK-side. |
| 42 | Activity | Joined-record rail | EvidencePages.ts:1203-1223 div.router-record | — | NO-KIT-EQUIVALENT | |
| 43 | Engine | Adapter segment chips (read-only group) | EvidencePages.ts:1408-1416 span.router-segment-chip in div role=group (:1408, :1411) | ToggleGroup (only if interactive) | NO-KIT-EQUIVALENT | Deliberately non-interactive (R-17-03). @ui-sdk/web/segmented-control is imported (index.ts:4) and mount.test.ts:133 asserts it never renders. |
| 44 | Engine | Admin endpoint field | EvidencePages.ts:1432-1439 label.router-field + input.router-input.router-input (38px class) | Field + Input | SHOULD-USE-KIT | Medium; Field wires label/error/description; headless keeps the 38px look. |
| 45 | Engine | API key (password) field | EvidencePages.ts:1440-1449 label.router-field + input.router-input type=password (:1443-1444) | Field + Input | SHOULD-USE-KIT | Medium; kit has no PasswordInput (SDK does) — reveal toggle is a separate call. |
| 46 | Engine | Test connection / Save buttons | EvidencePages.ts:1451-1462 h.button ("Test connection" :1456, Save :1462) + span.router-test-result :1463-1469 | Button | SHOULD-USE-KIT | Low; h.isRunning replaces manual pending. |
| 47 | Engine | Save-error alert | EvidencePages.ts:1471-1478 div role=alert | — | NO-KIT-EQUIVALENT | |
| 48 | Engine | Engine model list rows | EvidencePages.ts:1485-1494 div.router-engine-model | — | NO-KIT-EQUIVALENT | |
| 49 | Context | Section switches ×4 (toolSubset / prune / lazySummary + L3 via same renderer) | SettingsPages.ts:483-492 — h.button aria-pressed (:487) + 14px knob div (:490), 32×18 pill | **Switch** | SHOULD-USE-KIT | **#1 a11y:** no role=switch today — AT announces "button"; kit Switch is the view function that owns the semantics. |
| 50 | Context | Choice selects (prune mode/trigger, summary model/identifiers) | SettingsPages.ts:493-501 native h.select/h.option (:497-499) in a 26px FIELD (def :30) | Select | SHOULD-USE-KIT | Design decision (c): OS popup → styled listbox; also a **second, divergent select implementation** vs Overview's SDK select. |
| 51 | Context | Number fields (trimAbove / keepHead / keepTail / reserve / perResult) | SettingsPages.ts:502-509 h.input type=number (:505) | NumberField (+ Field) | SHOULD-USE-KIT | Medium; clamps/format move into the kit. |
| 52 | Context | Tool-subset read-only chips | SettingsPages.ts:476-482 span chips | — | NO-KIT-EQUIVALENT | Static tag display. |
| 53 | Context | Subset editor checkboxes (KnownTools) | SettingsPages.ts:540-556; h.input type=checkbox :544 | Checkbox / CheckboxGroup | SHOULD-USE-KIT | Medium. |
| 54 | Context | Subset editor Apply / Cancel | SettingsPages.ts:549-554 h.button | Button | SHOULD-USE-KIT | Low. |
| 55 | Context | "Edit subset" action row | SettingsPages.ts:524-531 full-width h.button (action kind; row def :65) | Button | SHOULD-USE-KIT | Low. |
| 56 | Context + Roles | Inline field error, footer hint, alert | SettingsPages.ts:557-559 (data-field error; association via issueIndex :456), hint :562-569, alert :586 | Field (validationProps wiring) | SHOULD-USE-KIT | Medium: kit Field carries description/error state per control. |
| 57 | Roles | L3 "active" switch | SettingsPages.ts:483-492 (same switch renderer) via rolesRows | Switch | SHOULD-USE-KIT | Same finding as row 49. |
| 58 | Roles | Model + fallback selects (one per role + fallback slot) | SettingsPages.ts:493-501 (same renderer) via rolesRows (fallback slot adds empty-string rows) | Select | SHOULD-USE-KIT | Highest-frequency edit surface; placeholder/"choose" maps to Select empty state. |
| 59 | Roles | Floor sliders (L1/L2/L3/Advisor) | SettingsPages.ts:510-523 h.input type=range (:517) + manual "tps" span (:521) | Slider | SHOULD-USE-KIT | Medium. |
| 60 | Roles | "+ add fallback" action row | SettingsPages.ts:524-531 (row def :131) | Button | SHOULD-USE-KIT | Low. |
| 61 | Roles / Context | Footer Reset + Save changes | SettingsPages.ts:570-578 h.button | Button | SHOULD-USE-KIT | Low. |
| 62 | Roles | Value / eyebrow / note rows | SettingsPages.ts:464-475 | — | NO-KIT-EQUIVALENT | |

## (a) Kit components already used, and consistency

**None.** Zero @effect/ui-kit imports anywhere in packages/ (shipping code or tests) despite it being vendored (vendor/effect-ui-kit, pinned fb618d4), a workspace dep, and covered by the single-instance bundle guard. There is also **no kit component already used in the same file** — kit availability is proven only by the vendor pin and package.json.

What *is* used instead: @ui-sdk/web custom elements (ui-select ×3 chips in Overview.ts; ui-tabs + ui-popover in the React shell) and raw/native/hand-built controls everywhere else. Consistency is poor:

- **Three select grammars**: SDK ui-select (Overview chips), native h.select (Context/Roles rows), React inputs (DSH Settings stub).
- **Two switch grammars**: hand-built aria-pressed button-with-knob (SettingsPages :483-492 — no role=switch), and DSH primitive + hand-built role=switch fallback (AutoRoutingItem, index.ts:377-417). Only the fallback even uses role=switch; the in-page switches do not.
- **Meter/progress**: SDK packages imported (index.ts:6-7) but native meter/progress elements rendered instead.
- **Buttons**: five hand-built button classes/inline styles across Overview (.router-chip, editor buttons), EvidencePages (.router-button, .router-pager-button, .router-model-button), SettingsPages (inline styles) — no shared behaviour (focusableWhenDisabled, isRunning-disable) anywhere.

## (b) Hand-built today with a kit equivalent — ranked by user-visible impact

1. **Overview chip editor → Popover + Positioning** (row 14). The flagship edit flow: placement, Escape, outside click and focus return are re-implemented across 2 Commands (AnnounceEditorClosed/State), custom doc events (router:close-editor, router:editor-closed/-state) and a shell listener, because no popover primitive exists (Run 17 R-17-04 / Run 20 plumbing).
2. **Settings switches → Switch** (rows 49, 57). Every Context section toggle and the L3 switch announce as plain buttons to assistive tech (aria-pressed, no role=switch).
3. **Roles/Context selects → Select** (rows 50, 58). The most-edited surface (role models + fallback chains) uses divergent native selects with a hand-rolled "choose" placeholder and manual error association.
4. **Overview chip selects → kit Select** (rows 10-12; also (d)). Currently SDK ui-select held into the 26px sentence by ~110 lines of !important overrides plus a recorded vendor leak (inner button 32px min-height).
5. **Models/Activity table keyboard navigation → ListNavigation** (rows 27, 40). Arrow-key movement across catalogue/ledger rows does not exist today.

Next tier: number fields → NumberField (51), field validation wiring → Field (44-45, 56), subset checkboxes → Checkbox/CheckboxGroup (53), sliders → Slider (17, 59), all buttons → Button (13, 15-16, 18, 30, 46, 54-55, 60-61), meter/progress/separator (22, 24, 35-36).

## (c) Kit components that need a design decision (visual/state grammar differs)

- **Switch vs the current 32×18 pill** — look is preserved (the kit is headless), but the state announcement changes (role=switch/aria-checked vs aria-pressed): Scene tests and AT output change on every row.
- **Select vs the 26px native field** (SettingsPages FIELD :30) — OS-styled popup becomes an in-page listbox with its own content CSS, typeahead and scroll; biggest visual jump in the audit.
- **ToggleGroup vs cycling filter chips** (Activity row 38) — a kit group shows all options explicitly; the current pattern is one chip cycling all→local→remote. Adopting ToggleGroup is a UX change, not a refactor.
- **Popover vs the in-flow editor** (row 14) — the editor renders inside the sentence statement (position absolute, participates in statement layout); kit Positioning floats it as an overlay. Z-order, Scene locators and open-state ownership (controlled props) change.
- **NumberField vs native input type=number** — native spinners disappear unless rebuilt.
- **Slider / Meter / Progress / Button / Separator** — headless; pixels can stay identical. Low-risk, mechanical.
- **Everything in the React shell** — the kit cannot be used there at all unless the shell is re-platformed to Effect UI. That is the one big decision the audit surfaces; today's SDK/DSH-primitive choices are correct under the current architecture.

## (d) Where @ui-sdk/web is used and the kit would be the better primitive

- **ui-select inside Overview.ts (ScopeSelect/ModelSelect, 3 chips)** — the only SDK usage *inside an Effect UI page*. Kit Select is better there: Schema-typed props/events in the component model, built-in Positioning, Story/Scene-native, and it deletes the ScopeStyle !important block plus the known "SDK select inner button carries a 32px min-height" leak (documented lesson; Overview.ts:29-71 exists to fight exactly that). Per the AGENTS convention, the kit/SDK meeting point (the chip) needs focus + dismissal tests either way.
- **ui-tabs / ui-popover in RouterPage.ts** — React host: kit unusable; SDK stays right. No change proposed.
- **Dead SDK imports** — @ui-sdk/web/segmented-control, /pagination, /meter, /progress are imported (index.ts:4-7) but never rendered (meter/progress are native elements; pager and segment row are hand-built; mount.test.ts:133 asserts segmented-control absence). Kit Meter/Progress give the Effect-UI-native path on the pages and let the meter/progress imports go; pagination/segmented have no kit equivalent and remain hand-built (or SDK) by design.

## Counts

- Table: **62 rows**.
- **KIT-USED: 0** · **SHOULD-USE-KIT: 32** · **NO-KIT-EQUIVALENT: 30** (of which 8 are React-host elements where the kit is structurally unusable, and several SHOULD-USE-KIT rows are native meter/progress/separator marked low priority).
- Kit actually shipped in the pinned snapshot: **48 modules** (list above); the published catalogue lists 55 — the extra 7 (Dismissal, NavigationLinks, SortableList, Swipe, TimeField, Toaster, VirtualGrid) are **not** in the vendored fb618d4 snapshot and were never counted as fits.
