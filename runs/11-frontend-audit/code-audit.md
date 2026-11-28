# Run 11 — Effect UI code audit

**Scope:** every frontend component and its tests, read line by line: `packages/ui/src/Overview.ts`, `EvidencePages.ts`, `packages/plugin/client/index.ts`, `RouterPage.ts`, `mount.ts`, `keys.ts` plus `RouterIcon.ts`/`preview.ts` and all `packages/ui/src/*.test.ts` / `packages/plugin/client/*.test.ts`.
**Auditor:** audit-effect-ui (independent; no code or test was changed). **Date:** 2026-11-28.
**Reference rules used:** `vendor/effect-ui/AGENTS.md` (Component/Command/Subscription/Mount model, message naming, state ownership, custom elements), `vendor/effect-ui/src/html/Html.ts:2159-2296` (custom-element bridge), run 11 brief, `run.json` R-11-01.

## Baseline (measured, not assumed)

| Check | Command | Result |
|---|---|---|
| Typecheck (src) | `node_modules/typescript/bin/tsc -p tsconfig.json` | exit 0, no output |
| Typecheck (tests) | `tsc -p tsconfig.test.json` | exit 0, no output |
| Unit/Story/Scene suite | `node --experimental-strip-types --test <7 frontend test files>` | **47 pass, 0 fail** |
| Unused locals | `tsc -p tsconfig.json --noUnusedLocals --noUnusedParameters` | **10 errors, all in the two audited UI files** |
| Effect UI primitives in frontend | `grep -rn 'Command\.\|Query\.\|subscriptions:\|onMount\|HtmlSubscription' packages/ui/src packages/plugin/client` | **no matches** — zero Commands, Queries, Subscriptions, Mounts |

The suite is green, so every finding below is a gap the tests do not catch, not a red build.

---

## Findings by file

### packages/ui/src/Overview.ts (574 lines — the Story UX sentence)

| ID | Sev | Finding | Evidence (file:line) |
|---|---|---|---|
| F-01 | **P0** | Network I/O lives inside `update`: `CommittedScope`, `PickedOption` and `SaveEditor` call `fetch("POST /api/router/policy")` directly, then bump `rev` optimistically. Effect UI: "Side effects are Commands and Subscriptions that the runtime runs for you". Consequences: the write is unreachable from Story (`s.resolve`/`s.fail` impossible), every error is swallowed by `.catch(() => {})`, and after one failed/conflicted write the local `rev` no longer matches the host, so every later edit 409s until remount. | Overview.ts:153-165, 167-188, 192-229; `.catch` at 163, 186, 227; `rev + 1` at 164, 187, 228 |
| F-02 | **P1** | The `advisoryModel` chip is rendered as an edit affordance but cannot be edited. Every non-editable chip opens the editor (`OpenEditor` with its own key), yet `SaveEditor` only maps `floorTps`/`mainScope`/`mainModel`, so an advisory save posts an empty patch and still bumps `rev`; the editor body is always the floor range input, and the heading falls through to "Main model". Verified by probe (below): click "Edit advisoryModel" → a slider `aria-label="Edit floorTps"` appears; Save → `{"expectedRev":1,"patch":{}}`. | Overview.ts:192-204, 297-302, 318-335, 461-483; domain/src/policy.ts:81-86 |
| F-03 | **P1** | `overview` is copied into the Model in `init` and never re-read, and is not named `initial*` like `initialPolicy`. The documented rule: "A prop read only in `init` is a seed, not a mirror… Name it `initial*`". The page only shows fresh data because the shell tears it down and remounts on every payload change (F-31); if DSH ever re-renders it with new props, headroom/recent/LIVE stay frozen at the first snapshot. | Overview.ts:109-128, 138-151, 246-255 |
| F-04 | **P2** | `PickedOption({ key, value })` multiplexes four different policy facts behind a view-written literal key. Rule: "a payload the view writes as a literal is choosing between two facts, which is the tag's job". Two of its branches are unreachable (`subagentScope` is sent as `CommittedScope`; `floorTps` goes through `SaveEditor`), and `CommittedScope` duplicates the same write path for one of the four keys. | Overview.ts:100-107, 167-188, 397-399, 428, 448 |
| F-05 | **P2** | The policy is merged through `...(patch as Partial<typeof policy>)` and passed to `$.evolve`. Documented: "TypeScript checks the keys written in the fields literal, not those of an object built elsewhere and passed in: a misspelt key there is copied onto the Model." `Number(draft)` on an empty/whitespace field yields `0`/`NaN`, which the schema never re-checks. | Overview.ts:164, 187, 199-200, 228 |
| F-06 | **P2** | Message and Schema naming breaks the house convention (`Set*`, `Update*` and bare imperatives such as `Save` are out; view-handler messages are verb-first past tense). `SetDraft`, `OpenEditor`, `CloseEditor`, `SaveEditor`; `OverviewViewSchema` instead of `OverviewProps`. | Overview.ts:100-107, 109-128 |
| F-07 | **P2** | The chip editor is a hand-built absolute popover: no Escape dismissal, no outside-press dismissal, no focus move into the editor, no focus return to the chip, no `aria-expanded`/`role`, and no `subscriptions` entry anywhere in the file. The kit/Effect UI answer is Subscriptions (`HtmlSubscription.onDocument`) plus the kit Popover/Positioning primitives. | Overview.ts:256-368, 463-472 |
| F-08 | **P2** | Cross-boundary side channel: on a failed save the update dispatches an untyped `CustomEvent("router:policy-save-failed")` on `globalThis`, and only `SaveEditor` does it. Scope/model picks fail silently, so the shell's conflict banner (RouterPage.ts:298-304) is unreachable for the two chips the user actually commits with. | Overview.ts:205-227 |
| F-09 | **P3** | Duplicated code: the chip-button branch at 461-473 and the fallback at 474-483 are byte-for-byte identical, and the three select markups (trigger + content + list) are repeated for scope/main scope/main model. One branch is dead weight. | Overview.ts:388-458, 461-483 |
| F-10 | **P3** | `.router-chip` has no rule in `ScopeStyle`; the chips are styled only inline. The class styles them only when an EvidencePages sheet happens to be mounted, which is a cross-component style dependency that reads as intentional. | Overview.ts:6-74, 464, 474 vs EvidencePages.ts:124 |
| F-11 | **P3** | `type Policy` is imported and never used; the `editorOverlay` block is mis-indented at 256; the LIVE/STALE rule is evaluated only from the payload (`fetchedAt > staleAt`, matching host `isStale`) with no clock and no refresh timer, and no test covers the STALE branch. | Overview.ts:4, 249-255, 256 |
| F-12 | **P3** | Two `Html.customElement` bindings share the tag `ui-select` with different property Schemas, and `items([...])` is a fresh array on every render — the documented bridge writes a changed property every render ("a new array on every render is written on every render"), so the option list is re-written on every Model change, including each keystroke in the editor. | Overview.ts:78-98, 391-395, 423-426, 446; vendor/effect-ui/src/html/Html.ts:2174-2177 |

### packages/ui/src/EvidencePages.ts (1418 lines — Models/Routing/Activity/Engine + shared states)

| ID | Sev | Finding | Evidence (file:line) |
|---|---|---|---|
| F-13 | **P0** | `EnginePage`'s two write messages are no-ops: `RequestedSave` only sets `saved: true` (so the button reads "Saving…" forever and nothing is saved), `RequestedProbe` sets a flag nothing reads. The real save is performed by the React shell, which reads the input values out of the DOM (RouterPage.ts:360-376) — so the component's Model (`endpointDraft`, `keyDraft`) is a second, unused copy of the same state. Effect UI: "Never write a no-op message"; a component that renders controls must own or emit their behaviour. | EvidencePages.ts:1282-1287, 1301-1306, 1375-1381, 1348-1366 |
| F-14 | **P1** | The API key is held in the Model as a plain `Schema.String` (`keyDraft`). Documented rule: carry secrets as `Schema.Redacted` so history restore and the page state never serialise them ("A secret goes too"). `EnginePage` has no `restore` opt-out and no redaction anywhere in the message/Model path. | EvidencePages.ts:1275-1280, 1297, 1357-1366 |
| F-15 | **P1** | Dead interactive controls: `EvidenceStatus` and `EvidenceNotice` render Retry / Open Engine buttons while declaring `message: Schema.Never`, so the buttons only work when the React shell's delegated `closest()` handler is present (they are invisible to Story/Scene); the Engine adapter segment buttons render as `<button aria-disabled>` with **no handler and no data attribute at all**, so the adapter switcher does nothing for any adapter, and `aria-disabled` (not `disabled`) leaves them focusable and clickable. | EvidencePages.ts:458-468, 496-503, 1324-1333 |
| F-16 | **P2** | Ten unused symbols across the two audited UI files (measured with `--noUnusedLocals`): `num` (348), `policy` in `modelCatalog` (542), `kpis` in the `ModelsPage` view (626), `gates` (1148), `capabilityGap`/`capabilityDrift` (1313-1314), the type imports `ActivityPayload`/`EnginePayload`/`RoutingPayload` (9-12), and `Policy` in Overview.ts:4. | EvidencePages.ts:9-12, 348, 542, 626, 1148, 1313-1314 |
| F-17 | **P2** | The capability source strip is not rendered at all: `capabilityReport`/`capabilitySources` feed only the two dead locals above. The Scene test named "renders modalities and the capability source strip" sets `view.capabilities` and then asserts only `"text + image"`, so the missing feature is certified by a test that does not test it. | EvidencePages.ts:1311-1315; EvidencePages.scene.test.ts:204-218 |
| F-18 | **P2** | CSV export is vulnerable to spreadsheet formula injection: `csvCell` only quotes on `",\n`, so a `reason`/`requestId` beginning with `=`, `+`, `-` or `@` executes as a formula in Excel/Sheets. The whole filtered CSV is also rebuilt and `encodeURIComponent`-ed into a `data:` href on every render. | EvidencePages.ts:1030-1056, 1161-1165 |
| F-19 | **P2** | Selection and page are derived at render time and never normalised into the Model: `page = min(max(1, model.page), pageCount)` and `selected = rows.find(...) ?? visible[0]` are rendered, while `model.page` keeps an out-of-range value and `model.selectedId` stays `null` — two representations of the same state, changed by rendering rather than by a message. | EvidencePages.ts:1126-1129, 1197, 1226-1234 |
| F-20 | **P2** | `PageCss` declares the same selectors up to three times (base, "Canonical design system overrides", "R7f A two-pane split"), so correctness depends on source order and the earlier declarations are dead: `.router-detail` 71/253/300, `.router-kpi-value` 52/246/302, `.router-body` 54/296, `.router-panel` 106/269/301, `.router-table` 55/299, media blocks 199/286/317, `.router-kv-value` 212/231. Every page re-injects the whole sheet through `Styles(h)`. | EvidencePages.ts:42-324, 326, 443, 634, 821/839, 1107/1154, 1317 |
| F-21 | **P3** | The gate order/labels are duplicated from the domain: `GATE_ORDER`/`GATE_COPY` re-declare `gates`/`GateSchema` (domain/src/routing.ts:19-21); a new or renamed gate would not reach this page. | EvidencePages.ts:386-394, 1418 |
| F-22 | **P3** | `EvidenceTab` exists twice: a Schema-derived type here and a hand-written union in the client. They can drift silently. | EvidencePages.ts:400-401 vs plugin/client/evidence-client.ts:22 |
| F-23 | **P3** | Schema naming: `EvidenceStatusSchema`/`EvidenceNoticeSchema` should be `<Component>Props` (the convention is `<Component>Props`, `<Component>Model`, `<Component>Message`); `ModelsPageModel`/`ActivityPageModel` are fine. | EvidencePages.ts:412, 476, 603, 995 |

### packages/plugin/client/mount.ts / keys.ts

| ID | Sev | Finding | Evidence (file:line) |
|---|---|---|---|
| F-24 | **P1** | The mount boundary erases every type: `component: unknown, props: unknown` cast to `never` before `BrowserHost.mount`. This is the single place where props are handed to a component, and it is unchecked — which is why the shell can pass `{ tab, state, message }` to `EvidenceStatus` and mismatched payloads to pages without a compile error, while all Story/Scene tests are fully typed. | mount.ts:7-14 (also RouterPage.ts:241-245, 263-280) |
| F-25 | **P2** | `isTypingTarget` only knows `INPUT`/`TEXTAREA`/`SELECT`/contenteditable. The UI SDK `ui-select` list, its trigger and any custom element with `role="textbox"`/`role="combobox"` are not guarded, so the shell's global `1`–`5` tab shortcut fires while a select popup is open or focused (see F-28). Only the pure function is tested; the event path is not. | keys.ts:2-7; keys.test.ts:5-15 |
| F-26 | **P3** | `mountRouter` falls back to `fixturePolicy` when `/api/router/overview` failed, so a host outage renders the *fixture* sentence as if it were the live policy (the only signal is elsewhere on the page). `dispose` duplicates the caller's `replaceChildren` and returns a promise every caller drops with `void`. | mount.ts:24-38, 15-21; RouterPage.ts:283-285 |

### packages/plugin/client/RouterPage.ts (465 lines — the React shell)

| ID | Sev | Finding | Evidence (file:line) |
|---|---|---|---|
| F-27 | **P1** | The shell reaches into the mounted Effect UI DOM to read state: `element?.querySelector('input[aria-label="Admin endpoint"]')?.value` and the same for the API key, then POSTs them itself. Together with F-13 this makes the page Model and the DOM two sources of truth for the same fields, and it is exactly the "ad-hoc DOM listeners mutating state" pattern the brief forbids. Effect UI's answer is a Mount or a Command fed by the component's own message. | RouterPage.ts:340-377 (queries 362-363) with EvidencePages.ts:1348-1366 |
| F-28 | **P1** | Hidden mutable state outside React state: `probeWanted` (a ref) is set in the click handler and consumed/reset inside the fetch effect, and `lastGood` (a ref) carries offline payloads. A probe click while a fetch is already in flight is dropped (the effect does not re-run), and there is no typed message equivalent to `RequestedProbe`. | RouterPage.ts:159-161, 163-169, 355-359 |
| F-29 | **P1** | Untyped global events are the only channel between the shell and the mounted page. `window.addEventListener("router:policy-save-failed")` and `"router:open-overview"` carry no Schema'd payload; the producer is `update` (Overview.ts:212-227) or the settings pane; nothing type-checks the event name on either side. | RouterPage.ts:298-304, 306-312 |
| F-30 | **P2** | Global keyboard hijack: `Cmd/Ctrl+R` calls `preventDefault()` and replaces browser reload with "go to Overview"; `1`–`5` switch tabs whenever the target is not a native text control (so from inside an open `ui-select`, destroying the page and all its Model state). No `aria-keyshortcuts`, no discoverability, no test. | RouterPage.ts:314-337; keys.ts:2-7 |
| F-31 | **P2** | Mount churn: the mount effect depends on `view` and `overview` object identity (they are replaced by every fetch), and each run does `element.replaceChildren()` before remounting. Every tab switch/refresh therefore destroys and recreates the page and its Model — Activity filters, Models selection and Engine drafts cannot survive a refresh, which is the reason F-03 is currently masked. | RouterPage.ts:236-286 (239, 283-285) |
| F-32 | **P2** | Two hand-rolled fetchers with no shared client: `/api/router/overview` and `/api/router/models` are fetched here with only a `cancelled` flag (no AbortController), `.json()` failures collapse to `null`/`[]`, and the identical `/api/router/overview` fetch is repeated in the settings pane (index.ts:42-48). | RouterPage.ts:196-234; index.ts:42-48 |
| F-33 | **P2** | Settings popover accessibility: `role="dialog"` with no focus move on open, no focus trap and no focus restore to the toggle; `aria-controls` points at an element that only exists while open; Escape is a window listener; outside-press dismissal is folded into the same root `onClick` that also runs retry/probe/save. | RouterPage.ts:288-296, 436-462, 340-345 |
| F-34 | **P3** | `healthFor` reports "healthy" for a ready-but-stale/partial payload, contradicting the EvidenceNotice rendered directly below it; `pageFor` casts four payloads with `as` after a `kind` check; `onClick` casts `event.target as HTMLElement` and calls `.closest` with no Element guard. | RouterPage.ts:143-149, 96-110, 340-343 |

### packages/plugin/client/index.ts (454 lines — plugin registration, settings, Auto routing)

| ID | Severity | Finding | Evidence (file:line) |
|---|---|---|---|
| F-35 | **P1** | `openOverview` drives the host shell by synthesising a `MouseEvent("click")` on `document.querySelector("[data-router-icon]")?.closest('button, [role="button"], a')`, then dispatches `router:open-overview` twice — immediately and again after a hard-coded 80 ms `window.setTimeout` with no cancellation. Three separate ad-hoc DOM/event bridges for one navigation action, none typed, none testable. | index.ts:100-118 |
| F-36 | **P2** | `AutoRoutingItem` polls `/api/router/session-routing` every 1500 ms for as long as it is mounted (the comment claims "while the menu is open", nothing gates it), duplicating the initial fetch, with no `cancelled` guard inside the interval callback, no backoff and no visibility check. The optimistic `toggle` can be overwritten by the next poll. | index.ts:259-304, 306-321 |
| F-37 | **P3** | `SettingsStub` (a full settings editor despite the name) keeps drafts in component state and validates nothing: `Number(event.target.value)` turns an empty field into `0` and the `min`/`max` attributes do not stop typed input; the disabled "stored only" fields are still part of `draft` and are sent by Save; status text is not announced (`aria-live`). | index.ts:19-98, 148-250 |
| F-38 | **P3** | Module-level mutable `PrimitiveSwitch` loaded through a `declare function require` shim inside `try/catch`, typed `any`. In an ESM client the reference throws, is swallowed, and the host primitive silently disappears. | index.ts:9-17 |

### Tests

| ID | Sev | Finding | Evidence (file:line) |
|---|---|---|---|
| F-39 | **P1** | `Overview.test.ts` is one Story test covering 1 of the 6 messages. `OpenEditor`, `CloseEditor`, `SetDraft`, `SaveEditor` and `PickedOption` have no Story coverage; the test passes only because `fetch("/api/…")` throws `TypeError: Failed to parse URL` under Node and `.catch(() => {})` swallows it (verified), so the assertion on `rev === 2` certifies optimistic local state, not a confirmed write. | Overview.test.ts:8-15 |
| F-40 | **P2** | `Overview.scene.test.ts`: 6 of 8 assertions are render-only (existence of `ui-select`/labels), and the 2 clicks both open the same floor editor. No test drives the `ui-select` `valuechange` → `CommittedScope` path (the only wired policy edit), no `type()`/`fireElement` anywhere, no Escape/outside-press test, no STALE render, no console-error assertion. The test named "the stale badge reads staleAt as a deadline" asserts only the fresh case. | Overview.scene.test.ts:20-27, 29-40, 55-74, 76-85 |
| F-41 | **P2** | `EnginePage` Scene test clicks "Test connection" and asserts nothing afterwards — an unacknowledged Effect UI effect (the acknowledgement rule requires the send to be accounted for). Nothing asserts the "Saving…" state or the endpoint input path. The "capability source strip" test asserts unrelated text (see F-17). | EvidencePages.scene.test.ts:109-127 (click 125), 204-218 |
| F-42 | **P2** | `EvidenceStatus`/`EvidenceNotice` Story tests assert `s.model` deep-equals `{}` for every state — render-only, no state change to test because the components have no messages; `RoutingPage` Story likewise (`model` is `{}`). Three of the seven components (`ModelsPage`, `ActivityPage`, `Overview`) have Story tests that change state; the rest do not. | EvidencePages.test.ts:79-84, 168-181 |
| F-43 | **P2** | Zero coverage for the entire shell: `RouterPage.ts`, `index.ts`, `RouterIcon.ts`, `preview.ts` have no test file. Every shell behaviour (tab row, retry/probe/save delegation, settings popover, keyboard shortcuts, Auto-routing toggle) is untested; no `HtmlPlay`/integration test exists anywhere. | `packages/plugin/client/*.test.ts` = keys, mount, evidence-client only |
| F-44 | **P3** | `mount.test.ts` depends on fixed 20 ms sleeps (26, 46, 51, 63, 78, 86) — flaky under load; it asserts interrupt semantics for one component (33-35) and never tests a second mount on the same container or dispose while an update is in flight. | mount.test.ts:22-97 |

**Severity counts: P0 = 2 · P1 = 10 · P2 = 20 · P3 = 12 · total 44.**

---

## Top 10 issues

1. **F-01 (P0) — `update` performs network writes.** Three handlers POST policy changes and bump `rev` optimistically with all errors swallowed. This is the product's only write path (`AGENTS.md`: "The policy is the only writable object"), and it cannot be tested, retried, or reconciled. Evidence: Overview.ts:153-229; probe below. *Fix: one `Command.Service` per policy command, success/failure messages, Model updated from the result; Story resolves the command.*
2. **F-13 (P0) — Engine Save/Probe are stubs; the shell scrapes the DOM.** `RequestedSave` sets a flag and renders "Saving…" forever; the actual POST reads the input values out of the DOM from React. The component's Model and the DOM now disagree, and the run's R-11-01 acceptance ("no ad-hoc state or untyped messages") fails on the page whose job is configuration. Evidence: EvidencePages.ts:1301-1306, 1375-1381; RouterPage.ts:340-377.
3. **F-02 (P1) — The advisory chip opens the wrong editor and saves nothing.** Click "Edit advisoryModel" → the floor slider appears (probe: slider `aria-label="Edit floorTps"`, heading "Main model"); Save → `{"expectedRev":1,"patch":{}}` and a bogus `rev` bump. A user-visible defect in the primary Story UX. Evidence: Overview.ts:192-204, 297-302, 318-335, 461-483.
4. **F-14 (P1) — API key in plaintext inside the Model.** `keyDraft: Schema.String`; documented rule is `Schema.Redacted` for secrets because Models restore into `history.state` and the message log. Evidence: EvidencePages.ts:1275-1280, 1297, 1357-1366.
5. **F-24 (P1) — the mount boundary is untyped.** `component: unknown, props: unknown` → `as never`. All shell↔page prop passing is unchecked, which is how the other findings stay invisible to `tsc`. Evidence: mount.ts:7-14.
6. **F-15 (P1) — three dead interaction surfaces.** Retry/Open Engine render inside `message: Schema.Never` components (only the shell's `closest()` makes them work), and the Engine adapter segments have no handler at all yet are presented as the adapter control. Evidence: EvidencePages.ts:458-468, 496-503, 1324-1333.
7. **F-35 (P1) — host-shell navigation by synthetic DOM click + magic timer.** `openOverview` clicks the sidebar button it finds by `[data-router-icon]` and dispatches the same CustomEvent twice, 80 ms apart, with no cleanup. Evidence: index.ts:100-118.
8. **F-28/F-29 (P1) — hidden refs and untyped global events as the shell↔page protocol.** `probeWanted`/`lastGood` refs lose a probe click that races a fetch, and `router:policy-save-failed`/`router:open-overview` are the only feedback channel, with no Schema on either side. Evidence: RouterPage.ts:159-169, 298-312, 355-359.
9. **F-39/F-43 (P1/P2) — the write paths and the shell are untested.** Overview's Story covers 1 of 6 messages and its green result depends on a swallowed `TypeError`; the whole React shell has no test file; there is no `HtmlPlay` and no `fireElement` anywhere. Evidence: Overview.test.ts:8-15; `packages/plugin/client` test list.
10. **F-20/F-26/F-31/F-32 (P2) — duplicated ownership of UI state and styles.** The shell remounts pages on every payload (destroying filters/selection), re-fetches the same endpoints in two places, and each page re-embeds a ~280-line stylesheet whose selectors are declared three times. Evidence: RouterPage.ts:196-286; index.ts:42-48; EvidencePages.ts:42-324.

## Coverage gaps (Story + Scene, per component)

| Component | Story | Scene | Meaningful state change? |
|---|---|---|---|
| `Overview` | 1 test, 1 of 6 messages (CommittedScope) | 8 tests, 2 interactions (both open one editor) | **partly** — no save/draft/close/pick path; no scope `valuechange` |
| `ScopeSelect`, `ModelSelect` | none | exercised only through Overview render | **no** |
| `EvidenceStatus` | 1 loop over 3 states, asserts `{}` | 3 render assertions | n/a (no messages) but recovery buttons unverified |
| `EvidenceNotice` | 1 loop over 3 states, asserts `{}` | 3 render assertions | n/a; Retry/Open Engine unverified |
| `ModelsPage` | 1 (PickedModelRow) | 3, 1 row click | **yes** |
| `RoutingPage` | 1 (asserts `{}`) | 2 render assertions | **no** (read-only by design) |
| `ActivityPage` | 1 covering 5 messages | 2, 3 filter/row clicks | **yes** |
| `EnginePage` | 1 covering 4 messages, 2 of them no-ops | 1 render + 1 unacknowledged click | **no** |
| `RouterPage` (shell) | — | — | **no tests at all** |
| `SettingsStub`, `AutoRoutingItem`, `RouterIcon` | — | — | **no tests at all** |
| `mountEffectPage`/`mountRouter` | — | 5 mount tests (fixed sleeps) | mount/dispose only |

Cross-cutting: no `HtmlPlay`, no `fireElement`, no `s.sent`/acknowledgement, no subscription tests, no SSR test, no test for any keyboard path, no console-error assertions. Four of the seven components (`EvidenceStatus`, `EvidenceNotice`, `RoutingPage`, `EnginePage`) have no Story test that changes state, and no component's write path (policy commit, engine save, probe) is covered end to end — R-11-01's "state changes, not only render" bar is met by three.

## Method and evidence

- Read every in-scope file end to end (Overview 574, EvidencePages 1418, RouterPage 465, index 454, mount/keys/tests ~1,000 lines) plus the domain contracts they render (`policy.ts`, `evidence.ts`, domain `routing.ts`) and the vendored bridge docs (`vendor/effect-ui/AGENTS.md`, `src/html/Html.ts:2159-2296`).
- Ran typecheck (both configs), the 47-test frontend suite, the unused-locals check, and three read-only probes with happy-dom/HtmlScene (no repo files written).
- Probe 1 (chips/editor): `Edit advisoryModel: true`; after click, `slider Edit floorTps: true`.
- Probe 2 (intercepted `globalThis.fetch`): advisory Save → `/api/router/policy {"expectedRev":1,"patch":{}}`; floor Save → `{"expectedRev":1,"patch":{"floorTps":50}}`.
- Probe 3 (Node): `fetch("/api/router/policy")` → `TypeError: Failed to parse URL`, i.e. every `update` fetch rejects under Node and is swallowed — which is why the green Overview Story proves nothing about the write.
- Limits: no browser session was used, so this audit makes no visual claim (that is the visual auditor's scope); `evidence-client.ts` was read for boundary behaviour but is covered by its own 208-line test file and is not re-scored here.
