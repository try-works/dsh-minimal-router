# Run 34 · P5 CSS hygiene — one injection, one class vocabulary (T-039)

Run: **34-ui-audit-kit** · phase **P5** · area **CSS hygiene** · owner: lead · implementer: i34-css · date 2026-12-04
Design source: Paper **p-1A-0** board **13RR-0** "T · Tokens" and **13RS-0** components, and the seven page
artboards on **p-1B-0**; tokens are the P1 layer in `packages/ui/src/tokens.ts`. No Paper node was edited.

Requirement mapping: closes **F-34-10** (token block and evidence sheet re-injected per mounted tab),
**F-34-15** (two styling strategies — Overview and SettingsPages inline — become token classes),
**F-34-06 / F-34-07** (every interactive control gets a hover and a focus-visible recipe; the inline
styles that masked them are gone), **F-34-08** (duplicate rule blocks inside one sheet) and **F-34-04**
(the sentence's absolute letter-spacing leaking into smaller inline children), and retires **all 48**
pre-P1 token aliases. This is the last code phase of the run. **F-34-11 is the one audit finding no phase was
assigned** (the Routing decision title is `Inter` where the T2 role is the prose family); it stays open and is
named with its one-line fix in §10 rather than being slipped into this phase.

## What changed

| File | Change |
|---|---|
| `packages/ui/src/tokens.ts` | All 48 legacy aliases deleted: the block now declares the 69 canonical roles and nothing else. New `injectRouterSheet(doc, key, css)` (idempotent, `<style data-router-sheet="key">`); the token sheet is injected once at module load; `injectRouterRecipes` delegates to it. The recipes sheet grew one class-list hover rule (14 classes) and one class-list focus rule (15), so all 19 interactive classes in the UI — the 16 here, the slider thumb and the three shell controls — carry both recipes; the hover recipe now yields to a pressed / checked / current / disabled control by specificity (`:where()`) and by attribute guards. |
| `packages/plugin/client/ShellCss.ts` | **new**. The shell stylesheet moved out of `RouterPage.ts` so it is injected once and testable without React. Canonical names only; one `[data-router-content]` rule (display + overflow + 60vh floor merged, F-34-08); hover + focus for the shell tab, action and settings action; the build-mismatch banner is a class, not an inline style string. |
| `packages/ui/src/PageFrame.ts` | No `<style>` child (the frame no longer injects tokens or its own CSS per mount); frame CSS injected once at module load; canonical hairline/colour names. |
| `packages/ui/src/StateComponent.ts` | No `<style>` child; the state sheet is injected once. |
| `packages/ui/src/EvidencePages.ts` | No `<style>` child and no `Styles(h)` helper; the evidence sheet is injected once. Five duplicate selector blocks removed (`.router-table`, the grouped transition rule folded into each control, `.router-kv-value`, the two 1100px blocks, the two 1180px blocks), the dead `.router-rule`/segment-button rules deleted; the Activity filter chip is its own class (`.router-filter-chip`, so it no longer collides with the Overview chip); every tracking literal is a token; the three inline-styled surfaces (pressure band, model head cell, Engine save error) are classes; `data-control` added to the filter chip, model buttons, pager buttons and the csv link. |
| `packages/ui/src/Overview.ts` | No `<style>` child; the overview sheet is injected once. The error lines and the recent-calls list are classes; only the meter's computed danger fill and the floor tick's computed position stay inline. The sentence chip and the value span declare `--tracking-none`, and the kit popup/options declare theirs, so no child inherits the sentence's -0.228px. |
| `packages/ui/src/SettingsPages.ts` | **The whole page is class-driven.** 47 inline `style()` calls → 0: rows, labels, notes, chips, the switch (track/knob/state), the select trigger/value/chevron/popover/options, the number field, the slider (track/indicator/thumb/value, reading the kit's two position variables), the row action, the subset editor and its buttons, the footer buttons' states, and both error placements. State rides `data-inert` / `data-open` / `data-empty` / `data-selected`; `SETTINGS_CSS` is exported as `SettingsCss` and injected once. Tracking literals are tokens; the row-label 150% line is `--leading-caption`. |
| `packages/plugin/client/RouterPage.ts` | Imports the shell sheet (side-effect import, one injection); its own `<style>` render and `ShellCss` constant are gone; it is the single `injectRouterRecipes` site. |
| `packages/plugin/client/index.ts` | Injects only the vendor cascade layer (`@layer ui-sdk-base`); the token block belongs to `tokens.ts` now. Canonical token names. |
| `packages/plugin/client/build-mismatch.ts` | The banner uses `.router-build-mismatch` (shell sheet), not an inline style string. |
| `packages/ui/src/hygiene.test.ts` | **new**, 9 tests (a–e below). |
| `packages/ui/src/tokens.test.ts` | The alias map and its four alias tests are replaced by the empty-alias guard; `ShellCss.ts` and `build-mismatch.ts` join the scanned sources; the recipes pins follow the new selectors and the `data-router-sheet` marker. |
| `packages/ui/src/OneFrame.test.ts`, `SettingsPages.test.ts`, `scripts/bundle-literal.test.mjs`, `packages/plugin/client/shell-gutter.test.ts` | Updated where they pinned a retired alias, an inline style, the old recipes selector, the shell source path, or the bundled alias text. |
| `packages/plugin/client/index.js` | rebuilt: **2,452,975 chars / 70,476 lines** (P4: 2,451,294 / 70,624). Build id unchanged (`7b76274b…a19d`, the 15-file host list). |
| `runs/34-ui-audit-kit/phases/P5/` | 14 full-page captures, `captures.json`, `cdp.json` (computed styles), `mcp.json` + `mcp-chain.json` (DevTools transcript). |
| `runs/25-context-page/evidence/layout/*` | regenerated by the layout gate. |

Not changed: `runs/34-ui-audit-kit/run.json` (its edit is the lead's), Paper, the domain, the policy write, copy,
behaviour. Nothing was committed.

## 1 · TDD

### RED (before the implementation)

`packages/ui/src/hygiene.test.ts` was written first and run against the pre-P5 sources. All 9 tests failed, each
for its own rule, not for an import error:

~~~
$ node --experimental-strip-types --test packages/ui/src/hygiene.test.ts
✖ F-34-10 · every stylesheet is one marked <style> per document, injected idempotently
    tokens.ts must export injectRouterSheet(doc, key, css)
✖ F-34-10 · every sheet has exactly one injection site and no page renders a <style> element
    tokens.ts must export RouterTokensCss … (the scan found per-mount style children)
✖ F-34-06/07 · every interactive class carries a hover and a focus-visible recipe
    every interactive class needs both recipes: router-chip:hover, router-chip:focus-visible,
    router-filter-chip:hover … router-shell-settings-action:focus-visible (37 missing)
✖ F-34-06/07 · the hover recipe never overrides a pressed, checked, current or active control
    the hover recipe excludes [aria-pressed="true"]
✖ F-34-08 · no stylesheet declares the same selector or the same at-rule block twice
    evidence declares a selector twice: .router-table, .router-model-button, .router-chip,
    .router-pager-button, .router-segment-button, .router-button, @media (max-width: 760px) >> .router-kv-value
✖ F-34-04 · letter-spacing is one token per role and never a literal
    evidence declares a literal letter-spacing: 0, 0, 0.04em, 0, 0.06em …
✖ F-34-04 · the sentence contains its own tracking: a child that changes step declares its own
    .router-sentence-value must not inherit the sentence tracking
✖ F-34-15 · the seven pages are class-driven; inline styles are only per-instance geometry
    packages/ui/src/EvidencePages.ts carries inline styles other than per-instance geometry
✖ F-34-15 · one base class has exactly one owner sheet
    router-rule <- evidence, overview | router-chip <- evidence, overview
ℹ tests 9 · pass 0 · fail 9
~~~

The existing guards also went red where the alias list was still pinned (the token count, the alias group test)
and were rewritten in the same change, as the brief requires.

### GREEN

~~~
$ node --experimental-strip-types --test packages/ui/src/hygiene.test.ts
ℹ tests 9 · pass 9 · fail 0

$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*" | sort)
ℹ tests 724 · suites 0 · pass 722 · fail 0 · cancelled 0 · skipped 2 · todo 0
~~~

Baseline at P4 exit: 715 tests (713 pass, 2 skipped). P5 adds 9 hygiene tests. The two skipped tests are the
pre-existing TensorFold endpoint checks (127.0.0.1:8090 is unreachable), unchanged.

That 722/722 GREEN run was taken before **06:58:54**, when the user's own desktop profile
(`~/.dsh/profiles/desktop/cordis.patch.yml`) was rewritten by something outside this phase.
`scripts/model-config.test.mjs` is **unmodified from HEAD** (`git status` and `git diff` are empty for it) and reads
that profile directly; its five tests now fail because the rewritten file no longer carries the `llm-pi-ai`
`tensorfold` providers entry (it mentions tensorfold only as a model `provider:` string). The file skips when the
profile is absent, so it is a machine guard, not a repo test. Re-running the suite without that one file:

~~~
$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*" | grep -v model-config | sort)
ℹ tests 717 · pass 717 · fail 0 · skipped 0
~~~

### Refactor (deleted, not rebuilt)

Deleted from `EvidencePages.ts`: `.router-rule`, `.router-segment-button` (three rules — the adapter chips are
spans, never buttons), the grouped transition rule, the duplicate `.router-table` / `.router-kv-value` rules, the
two 1100px and two 1180px media blocks, the `Styles` helper and its four call sites, the dead `FOOT`/`DISABLED`/
`DANGER` constants. Deleted from `Overview.ts`: the six recent-row/empty inline style objects and the two error
margins. Deleted from `SettingsPages.ts`: all thirteen style constants (the eight font/colour shorthands
`MONO`, `SANS`, `INK`, `MUTED`, `FAINT`, `HAIRLINE`, `NOTE`, `PLACEHOLDER` plus `CONTROL`, `CONTROL_WIDTH`, `LABEL`, `SUB`,
`ROWBAR`) — 47 inline `style()` calls and **0** remain. Deleted from `RouterPage.ts`: the
70-line `ShellCss` constant and the per-render `<style>` element. Deleted from `tokens.ts`: the 48 aliases and
their three group headers.

Grep proof:

~~~
$ grep -rn 'h.el("style")\|h("style"' packages/ui/src packages/plugin/client/*.ts | grep -v '\.test\.ts'
(no output; exit 1 — only the hygiene guard strings mention it)
$ grep -rnE 'var\(--(bg|surface|subtle|ink|body|body-2|muted|muted-label|muted-label-2|meta|dim|placeholder|disabled|danger|stroke|line|row-line|text-eyebrow|text-note|type-[a-z-]+|control-[a-z]+)\)' \
    packages scripts --include=*.ts --include=*.mjs
(no output; exit 1 — no source references a retired name; only docs/runs prose names them)
~~~

## 2 · One stylesheet per document (F-34-10)

Every sheet is one `<style data-router-sheet="<key>">` in `document.head`, injected at module load by the module
that owns the CSS, through one idempotent injector:

```ts
export const injectRouterSheet = (doc, key, css) => {
  if (doc.head === null) return null
  const existing = doc.head.querySelector('style[data-router-sheet="' + key + '"]')
  if (existing !== null) return existing
  const style = doc.createElement("style")
  style.setAttribute("data-router-sheet", key)
  style.textContent = css
  doc.head.appendChild(style)
  return style
}
```

| Sheet key | Owner module | Size injected |
|---|---|---|
| `tokens` | `ui/src/tokens.ts` | 5,095 chars, 1 rule |
| `recipes` | `ui/src/tokens.ts` via `injectRouterRecipes` (called once by `RouterPage.ts`, so it lands after the page sheets) | 2,630 chars, 13 rules |
| `frame` | `ui/src/PageFrame.ts` | 1,954 chars, 8 rules |
| `overview` | `ui/src/Overview.ts` | 5,285 chars, 33 rules |
| `evidence` | `ui/src/EvidencePages.ts` | 25,458 chars, 182 rules |
| `settings` | `ui/src/SettingsPages.ts` | 10,706 chars, 59 rules |
| `state` | `ui/src/StateComponent.ts` | 2,997 chars, 21 rules |
| `shell` | `plugin/client/ShellCss.ts` | 7,847 chars, 30 rules |
| `vendor` | `plugin/client/index.ts` | the `@layer ui-sdk-base` vendor CSS |

Proven on the live page with all seven tabs mounted (`cdp.json` → `census`): **9 marked style tags, exactly one per
sheet**, `:root {` occurs **once** in the whole document, `.router-empty` **0**, retired alias references **0**.
Total style tags on the page: 174 (165 belong to the DSH host, not the router). The audit measured 177 with
six token blocks and four copies of the evidence sheet; the per-mount copies are gone.

## 3 · The interaction vocabulary (F-34-06, F-34-07)

One hover recipe and one focus recipe per interaction, declared for the hook `[data-control]` **and** for the
interactive classes, so neither a new control nor a renamed class can miss them:

```css
[data-control]:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
:where([data-control]):hover:where(:not([aria-disabled="true"]):not(:disabled):not([aria-pressed="true"]):not([aria-checked="true"]):not([aria-current="page"]):not([data-current="true"])) { background: var(--color-subtle); color: var(--color-ink); transition: background 120ms ease; }
:where(.router-chip, .router-filter-chip, .router-button, .router-model-button, .router-pager-button, .router-export, .router-input, .router-select-item, .router-conflict-action, .router-footer-button, .router-select-trigger, .router-settings-action, .router-subset-button, .router-switch):hover:where(…same guards…) { background: var(--color-subtle); color: var(--color-ink); }
:where(…same classes + .router-interactive…):focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
```

The `:where()` wrapper contributes no specificity, so the hover fill cannot override a pressed chip, a checked
switch, a current segment or a primary button — those keep their own ground (they are `(0,2,0)` state rules) — and
the guards exclude disabled/current controls. The shell classes carry their own rules in `ShellCss.ts`
(`.router-shell-tab:hover:not([data-active="true"])`, `.router-shell-action:hover`,
`.router-shell-settings-action:hover`, plus the one focus list).

The Settings page is where the inline styles used to mask all of this: the switch's inline `background`, the select
trigger's inline ground and the action row's inline `background: transparent` beat any CSS hover. They are classes
now, so the recipes reach them.

## 4 · Tracking containment (F-34-04)

- The sentence role keeps `letter-spacing: var(--tracking-sentence)` on `.router-statement`.
- The two roles inside it that change the type step declare their own: `.router-chip` and
  `.router-sentence-value` are `--text-meta` with `--tracking-none`.
- The kit's select popup is a DOM child of the sentence (the kit renders it in place and lifts it in the top
  layer), so `.router-select-popup`, `.router-select-item`, `.router-settings-popup` and
  `.router-settings-option` declare `--tracking-none` too.
- No sheet carries a literal `letter-spacing` any more: every declaration is a `var(--tracking-*)` token
  (the raw `0`, `0.04em`, `0.06em` and `0.1em` values are gone).

Live proof (`cdp.json` → `tracking`), every element inside the five sentences:

~~~text
19px / -0.228px ×35   the sentence role (intended)
19px / normal    ×6
12px / normal   ×31   chips, values
13px / normal   ×32   popup options
leaks: []             no element renders a smaller size with the sentence's tracking
~~~

## 5 · One class, one owner; no duplicate blocks (F-34-08, F-34-15)

- The hygiene test parses every sheet with a real CSS reader (at-rule aware) and fails on a selector or an
  `@media` prelude declared twice in one sheet. Evidence went from 7 duplicated selectors + 2 duplicated media
  preludes to 0; the shell's three `[data-router-content]` rules collapsed to one content rule plus a direct-child
  layout rule.
- A base class (`.router-x { … }`) has exactly one owner sheet. That removed the two real collisions the audit's
  class census did not show: `.router-chip` (Overview sentence chip vs Activity filter chip — the filter chip is
  `.router-filter-chip` now, so the wrong recipe can no longer win by sheet order) and `.router-rule` (Overview
  hairline vs a dead Evidence rule, deleted).
- Inline styles survive only as per-instance geometry or a computed value: `Overview.ts` keeps exactly two
  (`background` for the meter's danger fill, `left` for the floor tick); `PageFrame.ts`, `StateComponent.ts`,
  `EvidencePages.ts` and `SettingsPages.ts` keep **zero**. The test pins the allowed key list per file, so a new
  inline style is a failure.

## 6 · Alias retirement (all 48)

Every pre-P1 name is deleted from `tokens.ts` and from every consumer, and its test expectation is deleted in the
same change. Nothing outside this repository consumed one (the grep over `packages` + `scripts` is the proof), so
the list is empty.

| Retired | Canonical | Retired | Canonical |
|---|---|---|---|
| `--bg` | `--color-bg` | `--surface` | `--color-surface` |
| `--subtle` | `--color-subtle` | `--ink` | `--color-ink` |
| `--body` | `--color-body` | `--body-2` | `--color-body` |
| `--muted` | `--color-meta` | `--muted-label` | `--color-meta` |
| `--muted-label-2` | `--color-body` | `--meta` | `--color-meta` |
| `--dim` | `--color-meta` | `--placeholder` | `--color-placeholder` |
| `--disabled` | `--color-disabled` | `--danger` | `--color-danger` |
| `--stroke` | `--color-line-panel` | `--line` | `--color-line-field` |
| `--row-line` | `--color-line-rule` | `--text-eyebrow` | `--color-meta` |
| `--text-note` | `--color-meta` | `--control-sm` | `--container-control-sm` |
| `--control-md` | `--container-control-md` | `--control-lg` | `--container-control-lg` |

The 26 type aliases (each `--type-<name>-size/-line`) map to the canonical step of the same role:
`--type-title-*` → `--text-title`/`--leading-title`; `--type-sentence-*` → `--text-sentence`/`--leading-sentence`;
`--type-body-*` → `--text-body`/`--leading-body`; `--type-small-*` and `--type-table-name-*` → `--text-label`/`--leading-label`;
`--type-meta-*` → `--text-meta`/`--leading-meta`; `--type-kpi-*` and `--type-ceiling-*` → `--text-kpi`/`--leading-kpi`;
`--type-detail-*` → `--text-detail`/`--leading-detail`; `--type-caption-*` and `--type-mono-meta-*` → `--text-caption`/`--leading-caption`;
`--type-mono-sub-*` and `--type-mono-fine-*` → `--text-caps`/`--leading-caps`.

The guard: the token block declares exactly the 69 canonical roles (`TOKENS.size === 69`), none of the 48 retired
names is declared, and no scanned source references one.

## 7 · Gates (exact)

| Gate | Command | Result |
|---|---|---|
| typecheck (app) | `./node_modules/.bin/tsc -p tsconfig.json` | **0 errors**, exit 0 |
| typecheck (tests) | `./node_modules/.bin/tsc -p tsconfig.test.json` | **0 errors**, exit 0 |
| build | `node scripts/build-client.mjs` | exit 0 · **2,452,975 chars / 70,476 lines** · build id `7b76274b…a19d` |
| suite | `node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*" | sort)` | tests **724** · pass **717** · fail **5** · skipped **2** — the 5 are the external profile guard, see the note; excluding it **717 / 717 / 0** |
| layout | `node scripts/layout-check.mjs --run runs/25-context-page/run.json` | **PASS** — 100 probes in the active tab wrapper at **20 widths** (1440 … 390) |
| verify-ui | `node scripts/verify-ui.mjs --run runs/25-context-page/run.json --settings` | **PASS** — failures [], layout PASS, forced **network / http401 / decode** all pass, Context + Roles DevTools cycles green, build identity match, 390 overflow none / gutter 0 offenders, 1728 centred |

verify-ui details (`docs/assets/runs/25-context-page/verify-ui/report.json`): `failures: []`; frame geometry
`maxWidth 1180 / padding 32 / gap 28 / minHeight 0` matching the other tabs; footer `["Reset", "Save changes"]`;
Context cycle `toggleChanged true, dirtyAfterToggle true, diffPaths ["draft.context.prune.enabled","dirty"],
savedStatus "saved", savedRev 2`, chain `SaveSettings started … SaveSucceeded … SaveSettings ended`; Roles cycle
`addedSlot true, blockedWhileInvalid true, editableApplied true`; 390 `overflows false, gutter offenders 0`;
build identity `host === client === 7b76274b…a19d`.

One deviation from the phase order is recorded honestly: the first full-suite run after the class migration failed
**1** test, `bundle-literal`'s "carries token definitions and no forbidden router literal", because that guard pinned
`--row-line: var(--color-line-rule)`, an alias P5 retires. The guard was updated in the same change (canonical
markers in; `--row-line:`, `--muted-label:`, `--type-meta-size:`, `--control-md:` and `data-router-recipes` now
forbidden) and the suite went green. Two earlier red runs were test-side only (the comma inside `:where()` was being
read as a selector boundary, and the recipes sheet was being counted before its entry call).

## 8 · DevTools transcript (Effect UI DevTools MCP + CDP on the rebuilt bundle)

Environment: the shared DevTools MCP on `4774` (dispatch on); a live `dsh --profile router-test` on **52310** with
headless Chrome CDP **9420**; the page loaded with `localStorage.routerDevtools = "1"` and reloaded after the phase
build. Evidence: `runs/34-ui-audit-kit/phases/P5/cdp.json` (style census, 19 defined forced-state probes — 18
present on the page plus the OFF switch the MCP cycle creates — and the tracking histogram), `mcp.json` (dispatch
cycle) and `mcp-chain.json` (the Command chain).

### Injection once (F-34-10), measured in the live DOM with all seven tabs mounted

~~~text
style[data-router-sheet] = 9   (tokens 1, recipes 1, frame 1, overview 1, evidence 1, settings 1, state 1, shell 1, vendor 1)
:root {                    = 1   (was 6)
.router-empty             = 0   (retired state grammar)
retired alias var() refs   = 0
total <style> tags         = 174 (165 are the DSH host's own; the router owns the 9)
~~~

### Recipes on a live page (computed styles under CDP `CSS.forcePseudoState`)

~~~text
.router-chip                       #FFFFFF → hover #F2F2F0 · focus 2px solid #111 offset 2px
.router-filter-chip (idle)          #FFFFFF → hover #F2F2F0, text #333 → #111
.router-filter-chip (pressed)       #111111 → hover #111111   (state keeps its ground)
.router-model-button                transparent → hover #F2F2F0 · focus ring ink
.router-export                      #FFFFFF → hover #F2F2F0, text #5F5F5F → #111
.router-button                      #FFFFFF → hover #F2F2F0
.router-input                       #FFFFFF → hover #F2F2F0
.router-select-trigger (enabled)    #FFFFFF → hover #F2F2F0
.router-select-trigger (inert)      #FAFAF9 → hover #FAFAF9   (no fill on a disabled control)
.router-switch (on)                 #111111 → hover #111111   (state keeps its ground)
.router-switch (off, MCP toggle)    #DFDFDD → hover #F2F2F0 · focus 2px solid #111 offset 2px
.router-settings-action             transparent → hover #F2F2F0
.router-footer-button               #FFFFFF → hover #F2F2F0
.router-slider-thumb                hover box-shadow 0 0 0 4px #F2F2F0;
                                    focus (inner input) 0 0 0 2px #FFFFFF, 0 0 0 4px #111111
.router-shell-tab (inactive)        text #5F5F5F → hover #111111
.router-shell-tab (active)          text #111111 stays; focus ring ink
every control above                 focus-visible outline 2px solid #111111, offset 2px
~~~

Probe caveat: the Activity fixture has one page of rows, so both pager buttons are disabled — no enabled pager
button exists to probe; the disabled button shows no hover fill and the `aria-current` page marker (which reuses
`.router-pager-button`) is a span, not a control. The harness probe therefore reports the span's state, not a
missing recipe: the class-list guard in the test is what proves the rule exists for `.router-pager-button`.

### Tracking containment (F-34-04), live

~~~text
inside the five sentences:  19px / -0.228px ×35   ·  19px / normal ×6
                            12px / normal ×31     ·  13px / normal ×32
leaks []   — no element renders a smaller size with the sentence's tracking
~~~

### MCP dispatch cycle (the pages still behave)

MCP handshake, `list_sessions` (14 sessions, 9 live/controllable: Overview, two EvidenceNotice, ModelsPage,
RoutingPage, ActivityPage, EnginePage and two SettingsPage roots), live SettingsPage session `mx85o3n2-kr`:

~~~text
get_state   → { pruneEnabled: true, dirty: false, status: "idle", docRev: 1, keepHead: 10000 }
dispatch    Toggled { path: "context.prune.enabled", value: false }
            → { outcomes: [ { _tag: "Updated", seq: 23 } ], applied: 1, of: 1 }
get_state   → { pruneEnabled: false, dirty: true }
diff_state  seq 23 → changes [ draft.context.prune.enabled true→false, dirty false→true ]
DOM         .router-switch[aria-checked="false"][role="switch"][data-control="context.prune.enabled"]
            → hover #F2F2F0, focus 2px solid #111 offset 2px   (the OFF switch the probe needed)
dispatch    ChangedNumber { path: "context.prune.keepHead", value: 10001 }
            RequestedSave
            → { outcomes: [ { _tag: "Updated", seq: 25 }, { _tag: "Updated", seq: 26 } ], applied: 2, of: 2 }
wait        → { settled: true, last: 30 }
get_state   → { status: "saved", dirty: false, docRev: 2, keepHead: 10001 }
get_chain   seq 26 → source Dispatch · Update RequestedSave · command SaveSettings { args { expectedRev: 1, … } }
                     · SaveSettings started seq 28 · Update SaveSucceeded seq 29 · SaveSettings ended seq 30 (4ms)
dispatch    ResetDraft  (restores the loaded document)
~~~

The toggle, its diff, the DOM switch state, the save (rev bump) and the Command chain all ran through the same
messages the page dispatches itself — the class migration changed no behaviour.

## 9 · Visual (from the same live host, 1440 and 390)

Full-page captures (app shell included, the whole page — the content column is fully expanded, no internal scroll,
no horizontal overflow), under `runs/34-ui-audit-kit/phases/P5/`; the manifest is `captures.json`.

| Page | 1440 | 390 |
|---|---|---|
| Overview | `overview-1440.png` (1440×912) | `overview-390.png` (390×900) |
| Models | `models-1440.png` (1440×912) | `models-390.png` (390×1221) |
| Routing | `routing-1440.png` (1440×1020) | `routing-390.png` (390×1677) |
| Activity | `activity-1440.png` (1440×912) | `activity-390.png` (390×1005) |
| Engine | `engine-1440.png` (1440×912) | `engine-390.png` (390×900) |
| Context | `context-1440.png` (1440×1111) | `context-390.png` (390×1285) |
| Roles | `roles-1440.png` (1440×1205) | `roles-390.png` (390×1389) |

14 captures. Every one was taken on the rebuilt bundle with all seven tabs already mounted (so the injection count in
§8 is the worst case). The visual deltas against P4 are the intended ones: the Settings rows are class-drawn (same
metrics: 30px controls, 6px radius, field hairline, drawn chevron), the row label/note lines now come from the type
scale (`--leading-caption` instead of `150%`), the subset buttons use the 24px control height instead of a 26px
one-off, and the caps tracking is the D4 token (`0.06em`) everywhere.

## 10 · What is left open

0. **F-34-11 — the Routing decision title is the one role still on the wrong family.** `.router-decision-title`
   (EvidencePages.ts:88) is `font-family: var(--font-ui)` at T2 20/24, while every other T2 label in the system is
   `var(--font-prose)`; the audit's fix is "set it to `var(--font-prose)` (or change the role in tokens, but not
   both)". It is a one-line change and a visual delta on Routing only, which is why it was left for the lead to decide
   in the closeout rather than made in the last minutes of the phase with captures already taken.
1. **The DSH Settings section is not class-driven.** `packages/plugin/client/index.ts` paints the Connection section
   with inline styles; P5 replaced its retired token names but did not move it onto classes, because it is not one of
   the seven pages (F-34-15 names Overview and SettingsPages) and it has no page sheet. It is the only remaining
   inline-styled surface in the plugin. If it should follow, the next change adds a small `SettingsSectionCss` sheet
   injected once and migrates those ~19 inline styles.
2. **The recipes sheet has one entry owner.** `RouterPage.ts` calls `injectRouterRecipes`; a module that imports a
   page without it gets the page sheet but not the recipes. That is deliberate (the recipes must land after the page
   sheets so the equal-specificity hover wins), but a new entry point must import `ShellCss.ts` or call the injector.
   The hygiene test names the single site, so a second one is a test failure, not a silent double injection.
3. **`.router-pager-button` is shared by two kinds of element** (a disabled button and the `aria-current` page span).
   The recipes are harmless on the span, and the disabled button keeps its disabled colour; a future cleanup could give
   the page marker its own class.
4. **The footer hairline uses the field hairline role.** P1's alias mapping sent `--line` to `--color-line-field`; P5
   replaced the name faithfully instead of re-deciding the role. F-34-01's role review is closed, but if the footer
   rule should read as a row rule it is a one-token change in `PageFrame.ts`.
5. **The build id did not change.** `lib/build-id.js` hashes the 15-file host list, not the client CSS, so the same id
   is correct for a CSS-only client change; the client-bundle identity check in verify-ui still proves the served
   bundle is this build.
6. **No commit was made** (the brief forbids it); the run's own `run.json` edit in the working tree is the lead's.
7. **The user's desktop profile changed under the suite.** `~/.dsh/profiles/desktop/cordis.patch.yml` was rewritten at
   06:58:54 (not by this phase: no repo file writes it), so `scripts/model-config.test.mjs` — a machine guard that
   reads it — now fails 5 tests. It is unmodified from HEAD and skips on a machine without the profile. If the desktop
   session rewrote the file deliberately, the guard needs its new shape; if not, restoring the `llm-pi-ai` `tensorfold`
   providers entry makes the full suite green again (717/717 without it).

## Files (new / changed / regenerated)

New: `packages/plugin/client/ShellCss.ts`, `packages/ui/src/hygiene.test.ts`,
`runs/34-ui-audit-kit/phases/P5/` (14 PNGs + `captures.json` + `cdp.json` + `mcp.json` + `mcp-chain.json`).
Changed: `packages/ui/src/tokens.ts`, `PageFrame.ts`, `StateComponent.ts`, `EvidencePages.ts`, `Overview.ts`,
`SettingsPages.ts`, their two test files plus `tokens.test.ts`, `packages/plugin/client/RouterPage.ts`, `index.ts`,
`index.js` (built), `build-mismatch.ts`, `shell-gutter.test.ts`, `scripts/bundle-literal.test.mjs`.
Regenerated by the gates: `runs/25-context-page/evidence/layout/*`, `docs/assets/runs/25-context-page/verify-ui/*`.

