# Run 34 · P2 — the Overview and the evidence pages (T-039)

Run: **34-ui-audit-kit** · phase **P2** · area **Overview + evidence pages** · implementer: i34-kit-pages · date 2026-12-03
Design source: Paper **p-1B-0** "DSH router — pages v2" (Overview 1440/390, Models, Routing, Activity, Engine;
approved as part of DEC-34-12) + **p-1A-0** board **13RS-0** (kit set, the Meter's three states) and **13RR-0** (tokens).
Audit rows closed here: kit-usage rows 10–18 (Overview chips, chip editor, status area), 22 (headroom meter), 27
(Models rows), 40 (Activity ledger rows), 44–45 (Engine endpoint/API key).

Requirement mapping: **F-34-16** (two select grammars → the kit Select), **F-34-17** (vendored kit unused →
Meter/Popover/Select/ListNavigation/Field/Input now render on the pages), **F-34-19** (hand-built editor and
dismissal plumbing → kit Popover), plus the design rules **DEC-34-06** (floor is a tick on the ENGINE STATUS
meter, not a slider) and **DEC-34-11** (one status graphic; slot occupancy is text in the meter's status line).

## What changed

| File | Change |
|---|---|
| `packages/ui/src/Overview.ts` | hand-built chip editor → kit **Popover + Positioning** (the Popover's positioner); three `ui-select` chips → kit **Select** (chip-shaped trigger, hidden kit label); status area → kit **Meter**; deleted `ScopeStyle` (~110 lines of `!important` vendor overrides), `ScopeSelect`/`ModelSelect`, `AnnounceEditorClosed`, `ClosedEditorWithEscape`, `EditorFocusReturned`, the Escape subscription and the `router:close-editor` subscription; added `engineStatus()` and a 38-line `OverviewCss` with no `!important` |
| `packages/ui/src/Overview.test.ts` | +3 tests for the meter's value/floor/readout and unavailable state (13 → 16) |
| `packages/ui/src/Overview.scene.test.ts` | 4 implementation-pinning tests replaced (UI SDK select, Escape listener, outside-click event, key announcement); +kit Select contract, kit Popover dialog contract, popover-ownership guard, meter value/floor, meter danger state (16 → 17) |
| `packages/ui/src/EvidencePages.ts` | kit **ListNavigation** on the Models catalogue rows and the Activity ledger rows (ArrowUp/Down/Home/End move the selection, Enter keeps the joined record); Engine endpoint + API key → kit **Field + Input**; no other markup/copy changed |
| `packages/ui/src/EvidencePages.scene.test.ts` | +3 tests: Models keyboard contract, Activity keyboard contract, Engine Field/Input pair (14 → 17) |
| `packages/plugin/client/mount.test.ts` | 3 mount tests rewritten from the removed `ui-select`/native-`meter` semantics to the kit semantics (Select combobox named by its hidden label, listbox/options, role=meter) |
| `packages/plugin/lib/evidence.js` | the overview projection carries `engineTps`, `engineTpsSource`, `headroomRatio` from the telemetry snapshot (the Meter's observed-throughput data source); 3 fields, no shape change |
| `packages/plugin/lib/evidence.test.js` | the overview route test pins `engineTps 64.5`, `engineTpsSource "live"`, `headroomRatio 0.6` |
| `packages/plugin/client/index.js` | rebuilt (`node scripts/build-client.mjs`); see §4 |

Not changed: the React shell `packages/plugin/client/RouterPage.ts` (per the task, its now-dead listener is a
follow-up, §9.1), `PageFrame.ts`, `packages/ui/src/tokens.ts`, any copy string, `runs/34-ui-audit-kit/run.json`, Paper.

---

## 1 · TDD — RED, then GREEN

### RED (before the implementation)

```
$ node --experimental-strip-types --test packages/ui/src/Overview.test.ts packages/ui/src/Overview.scene.test.ts packages/ui/src/EvidencePages.scene.test.ts
ℹ tests 35
ℹ pass 22
ℹ fail 13
```

13 failures, all for the asked-for reason (kit absent / semantics absent), not import errors:

1. scene: the kit ListNavigation keys move the Models catalogue selection and Enter keeps it
2. scene: the kit ListNavigation keys move the Activity ledger selection and Enter keeps the joined record
3. scene: the engine endpoint and API key are kit Field + Input pairs
4. scene: the scope chip is the kit Select combobox named by its hidden label
5. scene: the main model chip is a kit Select offering the discovered models
6. scene: the main scope chip is a kit Select with the two approved scopes
7. scene: the floor chip opens the kit Popover as a labelled dialog
8. scene: headroom and recent decisions come from the overview payload
9. scene: the meter's floor tick follows the policy floor
10. scene: Escape, outside press and focus return belong to the kit Popover, not the page
11. scene: the engine status area is the kit Meter with the approved value, floor tick and readout
12. scene: an engine below the floor reads the danger state on the meter
13. `Overview.test.ts` failed at import: `engineStatus` did not exist

### GREEN (after the implementation)

```
$ node --experimental-strip-types --test packages/ui/src/Overview.test.ts packages/ui/src/Overview.scene.test.ts packages/ui/src/EvidencePages.test.ts packages/ui/src/EvidencePages.scene.test.ts
ℹ tests 64 · pass 64 · fail 0
```

---

## 2 · What the kit controls are now

### 2.1 The chip is the kit Select (rows 10–12)

- `SelectChip` renders `select.label` as a visually-hidden div, `select.trigger` as the chip button
  (`role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, named by the hidden label),
  `select.value` carrying the domain projection's sentence text (copy unchanged), `select.icon` with the 8×6
  chevron from the board, then `select.positioner` → `select.popup` → `select.item`/`itemText`/`itemIndicator`.
- Values are controlled by the page: `RequestedOpenSelect`/`RequestedCloseSelect` store `selectOpen`,
  `PickedSelectChoice` validates and commits through the same `PickedOption`/`SavePolicy` path as before.
- Deleted: `ScopeSelect`/`ModelSelect` custom elements, `ScopeStyle` and its ~110 `!important` rules, the
  `ui-select-label/-empty/-list/-item/-indicator` markup.

### 2.2 The chip editor is the kit Popover + Positioning (rows 14–18)

- `EditorChip` is a kit `Popover` whose trigger is the chip (`aria-haspopup="dialog"`), whose `portal` is a
  `<dialog>` in the top layer and whose `positioner` is the kit's Positioning part (`side: "bottom"`,
  `align: "start"`, `sideOffset: 6`). The page renders the body in the consumer closure (title via
  `popover.title`, close via `popover.close`, the floor range via `popover.initialFocus`).
- The page stores only what `RequestedOpen`/`RequestedClose` ask for; Escape, outside press and focus return are
  owned by the kit's Dialog mount. `AnnounceEditorState` remains only for the shell's refresh decision
  (remount vs in-place refresh, R-20-01).

### 2.3 The status area is the kit Meter (rows 21–22, DEC-34-06/11)

- `engineStatus()` derives everything from the payload: observed throughput (`engineTps`), the floor from the
  policy, headroom % (`headroomRatio`), slots used / open. No value is invented: with no snapshot the readout is
  `— tps` and the status line says `headroom unavailable`.
- `Meter` renders `role="meter"` with `aria-valuemin/max/now/valuetext`, the label part naming it, the value
  part as the mono readout, a 6px track (#DFDFDD, pill), a 2px white floor tick at `floorTps% - 1px`, and the
  indicator at `engineTps%` (ink, or `--color-danger` below the floor).
- The old floor scale (0–100 line + dot), its two captions, the explanatory paragraph and the native
  `<meter>` are deleted; slot occupancy is text in the meter's status line.

### 2.4 ListNavigation on the evidence rows (rows 27, 40)

- Each Models catalogue row button and Activity ledger row button handles keydown with
  `ListNavigation.isKey` / `ListNavigation.target(..., { orientation: "vertical", loop: "none" })`;
  ArrowUp/Down/Home/End move the selected row (detail panel / joined record follow), Enter keeps the current
  selection instead of re-picking the row that still holds DOM focus. `preventDefault` stops the page scroll.

### 2.5 Field + Input on the Engine rows (rows 44–45)

- `Field` generates the control id, points the label at it, and reports `data-filled`; `Input` holds the value and
  sends `onUpdate`. The 38px `.router-input` look, the password type and the placeholder are unchanged.

---

## 3 · Gates (exact)

| Gate | Command | Result |
|---|---|---|
| typecheck | `node_modules/.bin/tsc -p tsconfig.json` | **0 errors** |
| typecheck (tests) | `node_modules/.bin/tsc -p tsconfig.test.json` | **0 errors** |
| build | `node scripts/build-client.mjs` | exit 0 · build-id `bcde8d4a272c9b926ba299fd89dbc63e76806c513eef3322723815024c75cd4b` · 2,634,983 chars / 76,027 lines; re-run byte-identical (sha256 `6c3da0fb856d3092580257711d84577d38f1e1fd34373642ed3567c2a6a3d75b`) |
| suite | `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)` | tests **693** · pass **691** · fail **0** · skipped **2** |

Test delta in my files: Overview.test 13→16, Overview.scene 16→17, EvidencePages.scene 14→17, mount.test 9→9
(three rewritten). The workspace also carries concurrent P2 sibling edits (SettingsPages/tokens/verify-ui and
their tests); the counts above are the union at the time of the run, and the bundle rebuild includes them.

---

## 4 · DevTools gate (Effect UI DevTools MCP + CDP on the running host)

Host: `node scripts/devtools-session.mjs --port 52310 --cdp 9421 --tab Overview` (DevTools 4774 `--dispatch`,
profile `router-test`). Sessions used: Overview `mx7kbqyl-k3`, Models `mx7khgpn-k9`, Routing `mx7kht2o-kf`,
Activity `mx7khxoo-kj`, Engine `mx7kigyo-kn`. Raw values: `phases/P2/pages/measure-controls.json`.

### 4.1 Meter — `get_state` → `dispatch` → `wait` → `diff_state` → `get_chain` → CDP

```
get_state instance=0            → overview.engineTps=null, headroomRatio=null (no oMLX snapshot), floorTps=30
dispatch [RefreshedOverview {headroom:{used:0,atFloor:3,engineMax:8}, engineTps:64.5, engineTpsSource:"live", headroomRatio:0.85, ...}]
                                → { outcomes: [{ _tag: "Updated", seq: 75 }], applied: 1, of: 1 }
wait                            → { settled: true, last: 76 }
diff_state seq=75 from=74       → overview.headroom.used null→0, headroom.engineMax null→8,
                                  overview.engineTps null→64.5, engineTpsSource null→"live", headroomRatio null→0.85
get_chain seq=75                → [Dispatch → Update RefreshedOverview]   (no Command)
```

CDP computed styles after the dispatch (1440):

| Probe | Value |
|---|---|
| `[role=meter]` | aria-valuenow **64.5**, aria-valuetext **64.5 tps**, aria-valuemin 0, aria-valuemax 100, `aria-labelledby` → label id |
| label | `engine status`, Geist Mono **9.5px / 12px**, letter-spacing **0.57px** (0.06em), uppercase, `rgb(95,95,95)` |
| indicator | `width: 706.906px` = **64.5%** of the 1096px track, `rgb(17,17,17)`, radius 999px |
| floor tick | `left: 327.797px` = **29.9%** (30% − 1px), 2px wide, white |
| track | **6px** high, `rgb(223,223,221)`, radius 999px |
| status line | `engine 64.5 tps · floor 30 tps · headroom 85% · 0 of 8 local slots used · 3 open at this context` (mono 12/16, meta) |

Host state (before the dispatch): `aria-valuenow 0`, `aria-valuetext — tps`, status line
`engine — tps · floor 30 tps · headroom —% · — of 3 local slots used · — open at this context` — the meter never
fabricates a throughput.

### 4.2 Popover — open, Escape, outside press, focus return

```
dispatch [OpenEditor {key:"floorTps", value:"30"}] → seq 10 Updated
diff_state seq=10 from=9       → editor null→{key:"floorTps", draft:"30"}
get_chain seq=10               → Update OpenEditor → Command AnnounceEditorState {open:true} started →
                                 Update EditorStateAnnounced → AnnounceEditorState ended (8ms)
```

CDP after the dispatch: `<dialog>` present in the top layer, `aria-labelledby` = title id; popup
**288px**, padding **12px**, gap **10px**, radius **10px**, border **rgb(223,223,221)**, shadow
**rgba(17,17,17,0.1) 0 8px 24px**, white; title **Floor** mono 9.5/12 caps meta; the floor range has
`autofocus`, value 30 and **focus is on it**; the chip has `aria-expanded="true"` and `aria-controls` = portal id.

Then, in the real browser:

| Step | Result |
|---|---|
| real mouse click on the chip (582,195) | dialog opens, `aria-expanded=true`, focus enters the slider |
| `Input.dispatchKeyEvent` Escape | dialogs **0**, popup hidden, `aria-expanded=false`, focus back on `button[aria-label="Edit floorTps"]`, `get_state` editor **null** |
| reopen, real mouse click outside (1200,700) | dialogs **0**, popup hidden, `aria-expanded=false`, focus back on the chip |

That is the kit's Dialog mount doing Escape / outside-press / focus return — the page has no listener for it (§1
ownership guard test).

### 4.3 Select — open, pick, save

```
dispatch [RequestedOpenSelect {key:"mainModel"}] → seq 77 Updated; wait settled; diff_state seq 89 from 84:
   instance 6 (Select[mainModel]): mounted false→true, placement {side:"bottom", align:"start"}
   page: selectOpen "mainModel", aria-expanded true, aria-controls=popup id, options rendered
real mouse click option "DeepSeek-V4.1-Flash" (555,276)
entries after seq 84: 85 EnteredItem, 86 PressedItem, 88 ClickedItem, 89 Update PickedSelectChoice,
   90 RequestedCloseSelect, 91 PropsChanged, 92 CommandStarted SavePolicy, 95 Update PolicySaved,
   96 CommandEnded SavePolicy, 98 AnnounceEditorState started, 100 ended
get_chain seq=89 → ClickedItem → Update PickedSelectChoice → Command SavePolicy
   { key:"mainModel", value:"deepseek-flash", expectedRev:1 } → started (92) → Update PolicySaved (95) → ended (96)
diff_state seq=89 from=84 → selectOpen "mainModel"→null, pending false→true
get_state after             → policy.rev 1→2, mainModel {deepseek-official, deepseek-flash, DeepSeek-V4.1-Flash},
                              selectOpen null, pending false, saveError null
```

CDP: the chip now reads **DeepSeek-V4.1-Flash**, `aria-expanded=false`, border `rgb(223,223,221)` (the danger
border left with the value). The policy write is real (host POST, rev 2).

### 4.4 ListNavigation — Models and Activity

| Page | Key | Model/DOM evidence |
|---|---|---|
| Models (`mx7khgpn-k9`) | ArrowDown | `model.selected`: `deepseek-flash` → `deepseek-v4-pro`; selected row `data-selected=true`, detail title follows |
| Models | Enter | stays `deepseek-v4-pro` (does not revert to the focused row) |
| Models | Home | back to `deepseek-flash` |
| Activity (`mx7khxoo-kj`) | ArrowDown | `selectedId`: `dt-3` → `dt-2`; joined record `12:58 · devtools:2` |
| Activity | Enter | stays `dt-2` (kept) |
| Activity | End | `dt-1`; joined record `12:57 · devtools:1` |

### 4.5 Field + Input — Engine

`get_state` Engine (`mx7kigyo-kn`): `endpointDraft "http://127.0.0.1:8000"`, `keyDraft` redacted.
CDP: `label[for]` === `input[id]` for both rows (Field-generated), endpoint `data-filled` present,
API key `type=password`; both **38px** high, radius **6px**, border **rgb(223,223,221)**. Typing
`127.0.0.1:9000/admin/api` through real key events updated `model.endpointDraft` and the input value.

---

## 5 · Visual verification — captures from the running host

Full-page captures (viewport fitted to the content, app shell included), `runs/34-ui-audit-kit/phases/P2/pages/`
(`captures.json` lists dimensions and the state each capture shows):

| Page | 1440 | 390 |
|---|---|---|
| Overview (served document) | `overview-1440.png` 1440×900 | `overview-390.png` 390×900 |
| Overview (meter specimen: 64.5 tps / floor 30 / 85%) | `overview-meter-1440.png` 1440×813 | `overview-meter-390.png` 390×844 |
| Models | `models-1440.png` 1440×900 | `models-390.png` 390×900 |
| Routing (unchanged, captured for the set) | `routing-1440.png` 1440×900 | `routing-390.png` 390×900 |
| Activity | `activity-1440.png` 1440×900 | `activity-390.png` 390×900 |
| Engine | `engine-1440.png` 1440×900 | `engine-390.png` 390×900 |

The served-document captures show policy rev 2 (the select write) and the honest unavailable meter: this
`router-test` host has no oMLX endpoint, so `engineTps`/`headroomRatio` are null. The specimen captures show
the approved 13RS-0 Meter state injected through the real `RefreshedOverview` message on the same running host.

What the captures show that the board does not (deliberate, listed in §9): the LIVE/STALE badge (pinned by
existing tests), the app's tab bar wrapping at 390 (shell, P3), and the sentence copy (out of scope: the
DEC-34-08/09/10 rewrite is not this phase).

---

## 6 · Deleted (refactor)

- `ScopeStyle`: ~110 lines of `!important` overrides for `ui-select` and its parts (the audit's (d) item).
- `ScopeSelect` and `ModelSelect` custom-element bindings.
- `AnnounceEditorClosed`, `ClosedEditorWithEscape`, `EditorFocusReturned` and the `router:editor-closed` event.
- The Escape `onDocument("keydown")` subscription and the `router:close-editor` subscription.
- The hand-built editor overlay: absolute positioning, z-index, inline shadow/border/padding, the `×` button
  and the Save/Cancel inline styles (now Popover parts + 5 classes).
- The floor scale (track + dot), the two floor captions, the explanatory paragraph and the native `<meter>`
  (DEC-34-06/11).
- `overview`'s now-unused local `headroom`/`floorLeft` variables.

---

## 7 · Tests added (names)

**Overview.test.ts**
- `status: the meter reads observed throughput against the policy floor`
- `status: a throughput below the floor turns the meter danger`
- `status: without a telemetry snapshot the meter reads unavailable, never a fabricated number`

**Overview.scene.test.ts**
- `scene: the scope chip is the kit Select combobox named by its hidden label`
- `scene: the main model chip is a kit Select offering the discovered models`
- `scene: the main scope chip is a kit Select with the two approved scopes`
- `scene: the floor chip opens the kit Popover as a labelled dialog`
- `scene: Escape, outside press and focus return belong to the kit Popover, not the page`
- `scene: closing the editor still announces the open state the shell's refresh decision reads`
- `scene: the engine status area is the kit Meter with the approved value, floor tick and readout`
- `scene: an engine below the floor reads the danger state on the meter`

**EvidencePages.scene.test.ts**
- `scene: the kit ListNavigation keys move the Models catalogue selection and Enter keeps it`
- `scene: the kit ListNavigation keys move the Activity ledger selection and Enter keeps the joined record`
- `scene: the engine endpoint and API key are kit Field + Input pairs`

Updated in place: `scene: headroom and recent decisions…`, `scene: the meter's floor tick…`, the mount tests
(three) — each now asserts the kit semantics instead of the removed markup, with the same behaviour pinned.

---

## 8 · Why Escape / focus return are proven live, not in a Scene

The kit's Popover is a Dialog; its Escape, outside-press and focus-return logic lives in `TrackDialog`, a
`Mount.makeStream`, and Effect UI's testing docs are explicit: **mounts never run in TestHost** (Scene/Play).
A Scene cannot therefore exercise those paths, and the kit's own events cannot be clicked through (a Scene does
not run a child's update). The unit tests pin the page's side (the chip is the Popover trigger, the dialog is
labelled, closed only by the kit's RequestedClose, and the page carries no Escape/outside/focus listener); the
behaviour itself is in the DevTools transcript §4.2 (real mouse + real Escape + focus measurement).

---

## 9 · Left open (and the follow-ups)

1. **React shell cleanup (not touched, as instructed).** `packages/plugin/client/RouterPage.ts` still
   dispatches `router:close-editor` on an outside click and listens for `router:editor-closed` /
   `router:editor-state` (lines ~740–791). With this phase, `router:close-editor` and `router:editor-closed`
   have no listener/producer; `router:editor-state` is still produced and consumed (the refresh decision), so
   only the first two are dead. `@ui-sdk/web/select` is also now unused by the pages (it is imported in
   `client/index.ts`). Removing those is a shell follow-up (one file, plus the bundle rebuild).
2. **Roving focus for ListNavigation.** Arrow keys move the selection, but DOM focus stays on the focused row
   button, so Enter deliberately *keeps* the selection instead of opening the focused row. Focus-follow needs
   either a mount on the list (which would force every Scene of Models/Activity to acknowledge it) or working
   refs for array rows — both are their own change; recorded here rather than half-done.
3. **LIVE/STALE badge.** The approved board has no badge; the existing tests pin `LIVE`/`STALE · showing last
   known`, so it stays until the states phase (P4) gives freshness a home in the one status line.
4. **Meter at 390** wraps its status line naturally (`· — of 3 local slots used · — open at this context` on
   two lines); the board splits the line after `slots used`. Cosmetic; P3/P4 can align the break.
5. **Host data for the meter** is `snapshot.observedTps` / `snapshot.headroomRatio`, already in the telemetry
   snapshot. This `router-test` host has no oMLX, so the live page reads unavailable; the 64.5 tps specimen is
   the 13RS-0 state (and the host test fixture value).
6. **P1 alias kept for the guard.** `.router-statement` still consumes `--type-sentence-size/-line` so
   `tokens.test.ts`'s P1 consumer contract stays green; P3/P5 retires those aliases with the page CSS.
7. **Build parity.** The client bundle was rebuilt and is byte-identical to a fresh build at the time of
   writing; concurrent sibling P2 edits (SettingsPages/tokens/verify-ui, `SettingsPages.play.test.ts`) landed
   in the same worktree, so the lead's final integration gate must rebuild once after the last sibling edit.
8. **The `[aria-invalid]` recipe** still applies to the Field/Input rows only through the token sheet's global
   selector; Engine has no invalid field today, so nothing renders it.

---

## 10 · Evidence manifest

| Artifact | Path |
|---|---|
| this report | `runs/34-ui-audit-kit/phases/P2-overview-evidence.md` |
| CDP/DevTools measurements | `runs/34-ui-audit-kit/phases/P2/pages/measure-controls.json` |
| capture index (dims, state per capture) | `runs/34-ui-audit-kit/phases/P2/pages/captures.json` |
| visual proof, five pages + meter specimen, 1440/390 | `runs/34-ui-audit-kit/phases/P2/pages/*.png` (12 files) |
| kit controls | `packages/ui/src/Overview.ts` (`SelectChip`, `EditorChip`, `Meter` block, `engineStatus`) |
| kit rows + fields | `packages/ui/src/EvidencePages.ts` (Models/Activity `move`, Engine `Field`/`Input`) |
| meter data source | `packages/plugin/lib/evidence.js` (`engineTps`, `engineTpsSource`, `headroomRatio`) |
---

## 11 · Layout regression repair (integration-gate finding, 2026-12-03)

**Finding.** `node scripts/verify-ui.mjs --run runs/25-context-page/run.json --settings` failed its
layout stage: `layout FAIL — 561px/560px/390px Overview: 4 element(s) overflow`.

**Diagnosis (measured, not guessed).** I ran `scripts/layout-check.mjs --run runs/25-context-page/run.json`
and then reproduced its exact predicate (`el.scrollWidth > el.clientWidth + 2 && !isEllipsis(el)`) against the
live Overview wrapper with a CDP probe that also dumped each element's text, box and computed style. The same
four elements overflow at **every** width, 1440 included — not only at the narrow ones:

| Element | Why it was flagged (before) |
|---|---|
| `div.router-chip-label` (3×, the kit Select's hidden label: "Subagent scope", "Main scope", "Main model") | 1px visually-hidden box, `white-space: nowrap`, `overflow: hidden` but **no** `text-overflow`: scrollWidth **135 / 95 / 96px** vs clientWidth **1px** |
| `span` (text `x`) inside `.router-meter` — the kit **Meter's own** visually-hidden NVDA label (`nvdaLabel`) | scrollWidth **7px** vs clientWidth **1px**, same missing ellipsis marker |

The lead's narrow-width symptom is real as a *latent* defect too: the chip trigger/value had no `min-width:`,
`max-width:` or ellipsis, so a long model id could not shrink or truncate inside the sentence.

**Fix** (only `OverviewCss` in `packages/ui/src/Overview.ts`; `tokens.ts` needed no recipe change):

| Rule | Change |
|---|---|
| `.router-chip-anchor` | `min-width: 0; max-width: 100%` |
| `.router-chip` | `min-width: 0; max-width: 100%` |
| `.router-chip-value` | `min-width: 0; overflow: hidden; text-overflow: ellipsis` (a long model id truncates) |
| `.router-chip-icon` | `flex: 0 0 auto` (the chevron never collapses) |
| `.router-chip-label` | `min-width: 0; max-width: 100%; text-overflow: ellipsis` (hidden text is marked deliberately clipped) |
| `.router-meter > span[role="presentation"]` | `text-overflow: ellipsis` (the kit Meter's NVDA label) |
| `.router-select-item` / new `.router-select-item-text` (on `select.itemText`) | `min-width: 0` + `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` — the same shrink/truncate contract for a Select popup, including any select used inside an editor popup (the floor editor currently hosts the range input) |

**Before / after measurement.**

| Probe | Before | After |
|---|---|---|
| my CDP overflow probe, 1440 | 4 elements (`DIV.router-chip-label` ×3, `SPAN.`) | **0** |
| my CDP overflow probe, 390 | 4 elements (same) | **0** |
| `layout-check` Overview, each of 20 widths (1440, 1361 … 561, 560, 390) | `overflowCount 4`, gate FAIL on all 20 | `overflowCount 0`, `overflowing []` on all 20 |
| whole gate (5 tabs × 20 widths) | exit 1, failures on Overview | **`failures: []`, 100 probes, exit 0** |

**Gate output after the fix (the exact command `verify-ui` runs for its layout stage):**

```
$ node scripts/layout-check.mjs --run runs/25-context-page/run.json
layout PASS — 100 probes in the active tab wrapper at 1440/1361/1360/1280/1181/1180/1101/1100/1024/1000/929/901/900/761/760/621/620/561/560/390 · report: runs/25-context-page/evidence/layout/layout.json
```

`layout.json` after (21:25): `failures: []`, 100 probes, every Overview probe `overflowCount: 0` at 1440,
1361, 1360, 1280, 1181, 1180, 1101, 1100, 1024, 1000, 929, 901, 900, 761, 760, 621, 620, **561, 560, 390**; the
other four tabs are unchanged (0 overflow). The gate also regenerated its own captures under
`runs/25-context-page/evidence/layout/`.

**Re-captured from a fresh host after the fix** (profile `router-test`, :52312, CDP 9423, rebuilt bundle):

| Capture | Result |
|---|---|
| `phases/P2/pages/overview-1440.png` | 1440×900, overflow probe **0**, chips unchanged visually |
| `phases/P2/pages/overview-390.png` | 390×900, overflow probe **0**, `no model selected` chip fits |

Gates after the repair: `tsc` both configs 0 errors, owned tests 73/73 pass, full suite and build parity as
recorded in the lead's integration run. No other page and no copy changed; the meter specimen captures are
visually unaffected (only an invisible label's clipping marker changed).