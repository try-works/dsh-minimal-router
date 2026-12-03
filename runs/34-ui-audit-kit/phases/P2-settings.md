# Run 34 · P2 settings — the kit controls on Context and Roles (T-039)

Run: **34-ui-audit-kit** · phase **P2** · area **settings** · owner: lead · implementer: i34-kit-settings · date 2026-12-03
Design source: Paper **p-1A-0** board **13RS-0** "C · Components" (switch / select / number field / slider / field
recipes, with their five states), **13RU-0** "04 · States" (the error role), and page **p-1B-0** boards
**15UY-0 / 1678-0** (Context 1440/390) and **16BI-0 / 16NZ-0** (Roles 1440/390). Tokens: `packages/ui/src/tokens.ts` (P1).

Requirement mapping: kit-usage rows **49, 50, 51, 57, 58, 59** (SHOULD-USE-KIT → KIT-USED) and row **56**
(the Field error role), closing F-34-16 (three select grammars), F-34-17 (two switch grammars; 32×18
aria-pressed pill), F-34-18 (name the 30px control height) at the settings surface. No copy changed.

## What changed

| File | Change |
|---|---|
| `packages/ui/src/SettingsPages.ts` | the four kit controls replace the hand-built/native ones; `openSelect` Model field + `RequestedOpenSelect` / `RequestedCloseSelect` messages; the row error uses the recipe class; dead inline control styles deleted |
| `packages/ui/src/SettingsPages.test.ts` | 24 → **27** Story tests (+3: open-select Model state, page change closes the popup, the source guard) |
| `packages/ui/src/SettingsPages.scene.test.ts` | 23 → **28** HtmlScene tests (the 23 behaviours kept, 5 kit-semantics tests added, child-driven controls now driven by `childEmit` of the kit event a Scene cannot run) |
| `packages/ui/src/SettingsPages.play.test.ts` | **new**, 7 HtmlPlay tests: the real user gestures on the kit controls |
| `packages/ui/src/tokens.ts` | one recipe block for the kit controls that the base hook cannot reach: `.router-select-trigger` ground (a `<button>` has no white UA ground) and the drawn slider thumb's hover halo + focus ring (`:has(input:focus-visible)`), all token-bound |
| `packages/ui/src/tokens.test.ts` | the P1 census assertion became a floor (P1 consumers stay; P2 adds more) — P1 shipped radii+fonts as the only consumed roles *until* P2 |
| `packages/plugin/client/shell-gutter.test.ts` | the 390 gutter guard now pins the kit Select trigger's `maxWidth: 100%` + ellipsizing value instead of the retired `h.select` |
| `scripts/verify-ui.mjs` | the spill-switch inert probe accepts the native `disabled` the kit Switch reports (it never sets `aria-disabled`) |
| `packages/plugin/client/index.js` | rebuilt (2,634,983 chars / 76,027 lines; build id `ad2deeb7…65126c4`, a hash of host/domain sources — unchanged by UI work by design) |

### The controls (board recipes, read from 13RS-0 with `get_jsx`)

- **Switch** — `Switch` (view function). `role="switch"` + `aria-checked`, no `aria-pressed`. Track 32×18,
  `--radius-pill`, 1px `--color-line-field` border, `--color-line-panel` off / `--color-ink` on /
  `--color-surface` + `--color-disabled` knob disabled. 12px `--radius-round` thumb (18 − 2 border − 2 pad
  each side = 12; the board's 12px thumb is what its 2px padding assumes).
- **Select** — `Select` (headless, controlled). Trigger 30md / 6px / `--color-line-field`, white ground,
  drawn 9×6 chevron in `--color-meta` 1.2px round, placeholder option kept ("choose" on an empty fallback
  slot, in `--color-placeholder`), disabled recipe = `--color-surface` + `--color-line-rule` + placeholder
  text, invalid recipe = `--color-danger` edge. One popup grammar: white, `--color-line-panel` hairline,
  6px, `--elevation-popover`, 26px rows, selected row on `--color-subtle` with an ink tick, `role="listbox"` /
  `role="option"` from the kit's own Positioning + typeahead. `alignItemWithTrigger: false` so it opens
  below the trigger, `modal: false` so it doesn't lock the page scroll.
- **NumberField** — `NumberField` wrapped by `Field` (the Field names the input with label/for and owns the
  state, so the page writes no aria wiring). The kit input is `type="text"` + `inputmode="numeric"`, so it
  carries `role="spinbutton"` and `aria-valuenow` explicitly — the semantics the native `type=number` had.
  30md / 6px / hairline, `--color-bg`, mono T6, right aligned, `useGrouping: false` so a value reads as the
  page always showed it. The kit's hidden `type=number` form value stays `aria-hidden`.
- **Slider** — `Slider` (headless). 4px `--color-line-rule` track, ink fill, 14px `--radius-round` thumb with
  a 2px ink ring on `--color-bg`, disabled on `--color-disabled`, T6 mono "N tps" label kept. The kit lays
  its native `input[type=range]` (role slider, `aria-valuenow`, keys) inside the thumb; the thumb carries
  the board's focus ring and hover halo because the input is clipped (recipe, above).

## 1 · TDD

### RED (before the implementation)

```
$ node --experimental-strip-types --test packages/ui/src/SettingsPages.test.ts packages/ui/src/SettingsPages.scene.test.ts packages/ui/src/SettingsPages.play.test.ts
ℹ tests 62 · pass 33 · fail 29
```

The 29 failures, all for the right reason (missing kit components / Model field):

1–6. play: switch writes the draft · Select opens and picks · ArrowDown opens · Escape closes · slider key ·
   a disabled switch is inert (no kit control to press).
7–26. scene: the 20 control-behaviour tests now assert `role=switch`/`aria-checked`, `role=combobox` +
   listbox + option, `role=spinbutton` + `aria-valuenow`, and `role=slider` + `aria-valuenow` — the old
   aria-pressed button, native selects and native number/range inputs do not match.
27–29. story: `openSelect` is undefined (no Model field), `RequestedOpenSelect` is not a message, and the
   source guard finds `h.select` / `type=number` / `type=range` / `aria-pressed`.

### GREEN

```
$ node --experimental-strip-types --test packages/ui/src/SettingsPages.test.ts packages/ui/src/SettingsPages.scene.test.ts packages/ui/src/SettingsPages.play.test.ts
ℹ tests 62 · pass 62 · fail 0
```

### Refactor

Deleted: the `FIELD` inline control style, every `h.select`/`h.option`, the `type=number` input and its
`accentColor`/range style, the hand-built 32×18 aria-pressed button + knob div, and the `disabled()`/`aria-pressed`
wiring the kit now owns. The row error switched from a bespoke inline style to the approved
`.router-field-error` recipe (13/18, danger) and lost the Field's `role="alert"` so the footer stays the one
live region for an invalid draft (the Field's error role is chained away *after* the part, which is what wins).

## 2 · Gates (exact)

| Gate | Command | Result |
|---|---|---|
| typecheck | `tsc -p tsconfig.json` | **0 errors**, exit 0 |
| typecheck (tests) | `tsc -p tsconfig.test.json` | **0 errors**, exit 0 |
| build | `node scripts/build-client.mjs` | exit 0 · build id `ad2deeb708077e6872e6a29a2a3e5b0bbcec26e471c8f5e3d1353094b65126c4` · **2,634,983 chars / 76,027 lines** |
| suite (after) | `node --experimental-strip-types --test <54 files>` | tests **693** · pass **691** · fail **0** · skipped **2** |
| settings surface | the three Settings test files | tests **62** · pass **62** · fail **0** (27 + 28 + 7) |
| tokens + gutter | `tokens.test.ts` + `shell-gutter.test.ts` | 27/27 |

Baseline before this phase: suite 671 (P1 exit), Settings 47 (24 + 23). After: Settings **62**
(+15: +3 story, +5 scene, +7 play) and the suite is **693**.

## 3 · DevTools transcript (Effect UI DevTools MCP, build above)

Host: `scripts/devtools-session.mjs --port 52337 --cdp 9477 --tab Context`; the page loaded with
`localStorage.routerDevtools = "1"`; DevTools MCP on 4774. Evidence: `runs/34-ui-audit-kit/phases/P2/settings/devtools.json`.
Sessions: `SettingsPage` context `mx7kl57o-k7`, roles `mx7klgks-kb` (instance `/SettingsPage`).

**Switch (Context) → get_state → dispatch → wait → diff_state**

```
get_state       dirty=false prune.enabled=true openSelect=null
dispatch        Toggled { path: "context.prune.enabled", value: false }  → Updated seq 22
wait            settled
diff_state(22)  draft.context.prune.enabled  true → false
                dirty                        false → true
get_state       dirty=true prune.enabled=false
```

**NumberField (Context) → dispatch → wait → diff_state**

```
dispatch        ChangedNumber { path: "context.lazySummary.perResult", value: 0 } → Updated seq 25
wait            settled
diff_state(25)  draft.context.lazySummary.perResult  1 → 0
                dirty                                 false → true
                status                                idle → blocked
                field                                 null → context.lazySummary.perResult
                message                               null → "at least one per turn"
get_state       status=blocked field/message set
```

**Select (Roles) → dispatch open → dispatch pick → wait → diff_state**

```
dispatch        RequestedOpenSelect { path: "roles.l1.model" } → Updated
get_state       openSelect="roles.l1.model" dirty=false      (interaction state, not a draft edit)
dispatch        PickedOption { path: "roles.l1.model", value: "deepseek-v4-pro" } → Updated
diff_state      draft.roles.l1.model  deepseek-flash → deepseek-v4-pro
                dirty   false → true
                status  idle → blocked   (this catalogue only serves two ids, so v4-pro
                         duplicates fallback 1 — the domain rule still fires)
                field   null → roles.l1.fallbacks.0
                message null → "already in this chain"
                openSelect "roles.l1.model" → null
```

**Empty fallback slot (Roles)** — `ActionPressed { path: "roles.l3.fallbacks" }` adds `""`: diff
`draft.roles.l3.fallbacks[1] added ""`, `field=roles.l3.fallbacks.1`, `message="choose a model"`; the
select renders its placeholder option in placeholder grey with the danger edge.

**Slider (Roles) — the real control, not a dispatch** — CDP focuses `[data-floor="l1"]` and sends a real
`ArrowRight`: `aria-valuenow 36 → 37`, model `draft.roles.l1.floorTps = 37`, dirty true.

**Save path → get_chain (a Command runs)**

```
dispatch   RequestedSave → Updated seq 37
wait       settled (last 40)
chain      Update RequestedSave
           SaveSettings started
           Update SaveSucceeded
           SaveSettings ended (7ms)
get_state  status=saved dirty=false rev=2 → 3 floorTps=37
```

**CDP computed styles (cross-check, on the same live page)**

| Control | Proves |
|---|---|
| switch off | `role="switch" aria-checked="false"` (no `aria-pressed`), 32×18, radius 999px, 1px #DFDFDD border, track #DFDFDD, knob 12×12 50% #FAFAF9, border-box |
| switch on | track #111111, same 12px #FAFAF9 knob |
| select (enabled) | `role="combobox" aria-haspopup="listbox"`, 30×146, radius 6px, 1px #DFDFDD, #FFFFFF ground, 13px ink, drawn chevron present, popup `role="listbox"` in the top layer (156×64, #FFFFFF, 1px #DFDFDD, radius 6, `0 8px 24px rgba(17,17,17,.10)`), 2 options with `aria-selected` |
| select (disabled) | natively `disabled`, #FAFAF9 ground, #EAEAEA edge, #AAAAAA text, `cursor:not-allowed` |
| select (empty slot) | `data-placeholder`, text "choose" in #AAAAAA, border #B4261A, `aria-invalid="true"` |
| number (invalid) | `role="spinbutton" aria-valuenow="0" aria-invalid="true"`, 30×146, radius 6, border #B4261A, #FFFFFF ground, mono 12, right aligned; row error `data-field` + `.router-field-error` with **no** role, the footer is the only `role="alert"` |
| slider | `input[type=range] min=0 max=100 step=1 aria-valuenow=37`, thumb 14×14 50% with a 2px #111111 ring |

Also asserted after the dispatch: the section switch turned off natively disables the prune selects and
numbers (the board's disabled recipe), and the page footer reads "unsaved changes".

## 4 · Visual (from the same running host, 1440 and 390)

| Capture | Size | Shows |
|---|---|---|
| `runs/34-ui-audit-kit/phases/P2/settings/context-1440.png` | 1440×1180 | Context: 4 kit switches, 4 kit Selects, 5 kit NumberFields (prune rows disabled — this host reports no window) |
| `runs/34-ui-audit-kit/phases/P2/settings/context-390.png` | 390×1280 | the same at 390; `scrollWidth = 390`, no horizontal overflow |
| `runs/34-ui-audit-kit/phases/P2/settings/roles-1440.png` | 1440×1180 | Roles: 6 kit Selects (four models + the two L1 fallbacks the host serves), 4 kit Sliders, the L3 kit Switch, "saved · rev 3" |
| `runs/34-ui-audit-kit/phases/P2/settings/roles-390.png` | 390×1280 | the same at 390; `scrollWidth = 390`, no horizontal overflow |
| `runs/34-ui-audit-kit/phases/P2/settings/roles-popup-1440.png` | 1440×1180 | design aid: the open kit Select in the top layer — white, hairline, shadow, selected row + tick, no UA focus ring |

Deltas from the approved board, all outside this phase's scope and already owned elsewhere:
- **No section cards / row grouping** — P3 (one frame) + P4 (states). The page still paints plain rows.
- **Row label/sub type** — `LABEL` 13/500 and `SUB` in the mono caption step are the pre-P2 recipes;
  the board uses 13/400 for the name and 13/18 for the sub. P5 typography.
- **Prune rows render disabled** because this dev host reports no model window (`windowTokens = null`);
  the board assumes a known window. This is host state, identical to the P1 captures, not the kit swap.
- **Hover** on the switch is not drawn: its background is inline state, so the shared
  `[data-control]:hover` recipe cannot apply (same as the pre-P2 switch). The select/number/option hover
  does apply. A per-control hover recipe is P5 (§06).

## 4b · Scope guard

`runs/34-ui-audit-kit/run.json` and Paper were not touched (run.json already shows the lead's own edit in the
working tree; none of it is from this phase). Nothing was committed to git. No copy changed.

## 5 · What is left open

1. **`scripts/verify-ui.mjs --settings` was not run here** — it is the run-level gate (boots its own
   instance + Chrome and walks every tab). This phase verified the same MCP path directly (above) and
   adapted the script's one settings probe; the lead should run it at closeout on the final build.
2. **Catalogue-dependent pick** — the dev host serves only `deepseek-flash` / `deepseek-v4-pro`, so a
   pick that collides with an existing fallback is the only pick available there; the empty-slot and
   duplicate paths are both recorded. No behaviour changed.
3. **NumberField steppers are not drawn** — the approved page board shows plain fields, and the
   kit's stepper buttons are mount-driven (they do not run under TestHost). Keyboard ↑/↓ still steps.
   If the design wants visible steppers, that is a separate visual decision.
4. **Kit Select popup width** follows the trigger (`--anchor-width`), min 146; a very long model id
   clips with an ellipsis in the trigger and wraps in the option row. No overflow at 390.
5. **`packages/plugin/client/index.js` and `packages/plugin/lib/build-id.js` are shared build artifacts** —
   this rebuild also carries the other P2 areas' in-flight source. The lead's final rebuild is the one to
   verify at closeout; the bundle here is current as of 21:07 (all sources older).
6. **Scope left untouched deliberately:** the subset-editor checkboxes (Checkbox/CheckboxGroup, a separate
   kit decision), the action rows / footer buttons (Button), the eyebrow/note type and the missing
   section cards. Recorded here so the audit's rows 53–56, 60–61 stay open for P3/P5.