# Run 34 · P1 — the token layer (T-039)

Run: **34-ui-audit-kit** · phase **P1** · owner: lead · implementer: i34-tokens · date 2026-12-03
Design source: Paper **p-1A-0** "DSH router — design system v2", board **13RR-0** "T · Tokens"
(approved 2026-12-03) + `p-1A-0` Paper token list (`get_tokens`, contentHash 168b8494).

Requirement mapping: **R-34-04** (a canonical design system whose every value matches the
implemented CSS custom properties) implemented here as the token table; **R-34-01** findings closed
*at the token layer*: F-34-01 (three hairlines → three roles), F-34-02 (one micro-label colour),
F-34-03 (one chip), F-34-05 (every role declares its line), F-34-07 (one `[data-control]` focus
rule), F-34-14 (declared-but-unused steps deleted), F-34-18 (named control heights). Page-level
adoption is P2/P3/P5; **no page component changed in this phase**.

## What changed

| File | Change |
|---|---|
| `packages/ui/src/tokens.ts` | rewritten: 68 canonical declarations + 48 legacy aliases + `RouterRecipesCss` + `injectRouterRecipes(doc)` |
| `packages/ui/src/tokens.test.ts` | 10 → 24 tests pinning the approved table, the aliases, the census and the recipes |
| `packages/plugin/client/index.ts` | one call: `injectRouterRecipes(document)` at module load (head owner) |
| `packages/plugin/client/RouterPage.ts` | one call: `injectRouterRecipes(document)` at module load (shell owner) |
| `scripts/bundle-literal.test.mjs` | bundle literals moved to the canonical table; retired tokens added to the forbidden list |
| `packages/plugin/client/index.js` | rebuilt (2,375,430 chars / 69,027 lines, build id `ad2deeb7…65126c4`) |

Not changed: `PageFrame.ts`, `EvidencePages.ts`, `Overview.ts`, `SettingsPages.ts` (no token
reference had to change — the aliases carry the pages), and no component structure anywhere.

---

## 1 · TDD

### RED (before the implementation)

```
$ node --experimental-strip-types --test packages/ui/src/tokens.test.ts
ℹ tests 24
ℹ pass 6
ℹ fail 18
exit 1
```

The 18 failures, all assertion failures against the old token block (not import errors):

1. P1 · tokens.ts exports the canonical block and the recipes sheet, in that order
2. P1 · colour roles are the twelve approved roles with their single value
3. P1 · the three hairlines are three roles wired through the legacy names
4. one hairline value per role; no near-duplicate grey
5. tokens.ts carries the Run 25 row-error red
6. the disabled chip uses --disabled #D6D6D3
7. P1 · the type table pins size, line and tracking for six canonical and four dense steps
8. tokens.ts names the six canonical type steps
9. P1 · the spacing scale is the eight approved steps and nothing else
10. tokens.ts names the canonical radius roles and retires the modal step
11. P1 · control heights are sm 24 / md 30 / lg 38 with a 44px row
12. P1 · the page geometry is the measured container and breakpoint set
13. P1 · elevation is one flat rule and one float, declared as CSS variables
14. P1 · every legacy alias resolves to a canonical role and names its removal phase
15. P1 · the declared table is exactly the approved table (68 canonical declarations)
16. P1 · declared-but-unconsumed tokens are only the P1 primitives
17. P1 · the recipes sheet declares focus, hover, disabled and invalid from tokens
18. P1 · the recipes sheet is injected once per document

### GREEN

```
$ node --experimental-strip-types --test packages/ui/src/tokens.test.ts
ℹ tests 24   ℹ pass 24   ℹ fail 0
```

### Gates (exact)

| Gate | Command | Result |
|---|---|---|
| typecheck | `node_modules/.bin/tsc -p tsconfig.json` | **0 errors**, exit 0 |
| typecheck (tests) | `node_modules/.bin/tsc -p tsconfig.test.json` | **0 errors**, exit 0 |
| build | `node scripts/build-client.mjs` | exit 0 · build-id `ad2deeb708077e6872e6a29a2a3e5b0bbcec26e471c8f5e3d1353094b65126c4` · wrote 2,375,430 chars / 69,027 lines |
| suite (baseline, before) | `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' \| sort)` | tests **657** · pass **655** · fail **0** · skipped **2** |
| suite (after) | same | tests **671** · pass **669** · fail **0** · skipped **2** (+14: tokens.test.ts 10→24) |

---

## 2 · The canonical table (68 declarations)

Board §01–§05 plus the two CSS-only depth variables and one tracking token (see §10.1).

### §01 colour — 12 roles

| Token | Value | Role |
|---|---|---|
| `--color-bg` | #FFFFFF | page ground, card ground |
| `--color-surface` | #FAFAF9 | inset panel, table head, state well |
| `--color-subtle` | #F2F2F0 | hover fill, tag fill, disabled fill |
| `--color-ink` | #111111 | titles, values, focus ring, primary fill |
| `--color-body` | #333333 | labels, control text, prose |
| `--color-meta` | #5F5F5F | micro-labels, table meta, footer, copy |
| `--color-placeholder` | #AAAAAA | unset value inside a control |
| `--color-disabled` | #D6D6D3 | disabled label and icon |
| `--color-danger` | #B4261A | error text, invalid border, destructive |
| `--color-line-rule` | #EAEAEA | **row divider / table rule / header rule** |
| `--color-line-panel` | #DFDFDD | **card / notice / chip edge** |
| `--color-line-field` | #DFDFDD | **input / select / button border** |

Three hairline roles even where panel and field share a value, so a field edge can later be
strengthened without moving a panel edge (board §01, F-34-01).

### §02 type — six canonical steps + four dense exceptions, each a triple

| Step | size | leading | tracking | role |
|---|---|---|---|---|
| T1 `--text-display` | 30px | `--leading-display` 34px | `--tracking-tight` -0.02em | page title (unused on pages) |
| T2 `--text-title` | 20px | `--leading-title` 24px | `--tracking-snug` -0.01em | section / state / decision title |
| T3 `--text-sentence` | 19px | `--leading-sentence` 24px | `--tracking-sentence` -0.012em | the Overview sentence only |
| T4 `--text-body` | 14px | `--leading-body` 20px | `--tracking-none` 0em | prose, descriptions, empty copy |
| T5 `--text-label` | 13px | `--leading-label` 18px | `--tracking-none` 0em | form labels, row names, error text |
| T6 `--text-meta` | 12px | `--leading-meta` 16px | `--tracking-none` 0em | data cells, table meta, mono labels |
| D1 `--text-kpi` | 18px | `--leading-kpi` 22px | `--tracking-snug` -0.01em | KPI value, concurrency ceiling |
| D2 `--text-detail` | 17px | `--leading-detail` 22px | `--tracking-snug` -0.01em | record title, detail heading |
| D3 `--text-caption` | 10.5px | `--leading-caption` 14px | `--tracking-caption` 0.01em | KPI caption, chip sm, table sub-cell |
| D4 `--text-caps` | 9.5px | `--leading-caps` 12px | `--tracking-caps` 0.06em | record head, table heads, caps labels |

Families: `--font-prose` "Geist", "Inter", system-ui, sans-serif · `--font-ui` "Inter", system-ui,
sans-serif · `--font-mono` "Geist Mono", ui-monospace, monospace.

### §03 spacing — 4px base, eight steps

`--spacing-1` 4 · `--spacing-2` 8 · `--spacing-3` 12 · `--spacing-4` 16 · `--spacing-5` 20 ·
`--spacing-6` 24 · `--spacing-7` 28 · `--spacing-8` 32

### §04 radii + depth

`--radius-chip` 4px · `--radius-input` 6px · `--radius-card` 8px · `--radius-popover` 10px ·
`--radius-pill` 999px · `--radius-round` 50% · `--elevation-flat` none ·
`--elevation-popover` `0 8px 24px rgba(17,17,17,.10)` (CSS-only: Paper has no shadow token type)

### §05 control heights + row

`--container-control-sm` 24px · `--container-control-md` 30px · `--container-control-lg` 38px ·
`--container-row` 44px

### geometry

`--container-page` 1180px · `--container-gutter` 32px · `--container-gutter-sm` 20px ·
`--container-measure` 720px · `--breakpoint-sm` 760px · `--breakpoint-md` 1100px ·
`--breakpoint-lg` 1440px

Census, verified from the file (test "the declared table is exactly the approved table"):
**12 colour · 3 font · 10 size · 10 line · 6 tracking · 8 spacing · 8 container · 6 radius ·
3 breakpoint · 2 elevation = 68 canonical + 48 aliases = 116 declarations**. The 65 Paper tokens
are the 68 minus the two elevation variables and the one tracking token (§10.1).

---

## 3 · Aliases kept, and why

The seven pages consume 48 pre-P1 names. Each is now `var(--role)` and each group carries the
header naming the phase that deletes it (`P3 removes — colour aliases (board §01)`,
`P5 removes — type aliases (board §02)`, `P3 removes — control-height aliases (board §05)`).
No page source had to change, and the unit test fails if an alias stops resolving to a canonical
role or drifts out of its phase group.

Why aliases instead of editing the pages: P1's contract is the token layer. P3 unifies the page CSS
and P5 does the CSS/type hygiene pass; until then the old names are the stable seam. Marking each
group with its removal phase keeps the debt visible and testable.

### Colour aliases (19) — live resolution measured in the running host

| alias | resolves to | before P1 | delta | live (probe element) | check |
|---|---|---|---|---|---|
| `--bg` | `var(--color-bg)` = rgb(255,255,255) | rgb(255,255,255) | same | rgb(255,255,255) | ok |
| `--surface` | `var(--color-surface)` = rgb(250,250,249) | rgb(250,250,249) | same | rgb(250,250,249) | ok |
| `--subtle` | `var(--color-subtle)` = rgb(242,242,240) | rgb(242,242,240) | same | rgb(242,242,240) | ok |
| `--ink` | `var(--color-ink)` = rgb(17,17,17) | rgb(17,17,17) | same | rgb(17,17,17) | ok |
| `--body` | `var(--color-body)` = rgb(51,51,51) | rgb(51,51,51) | same | rgb(51,51,51) | ok |
| `--body-2` | `var(--color-body)` = rgb(51,51,51) | rgb(68,68,68) | **changed** | rgb(51,51,51) | ok |
| `--muted` | `var(--color-meta)` = rgb(95,95,95) | rgb(119,119,119) | **changed** | rgb(95,95,95) | ok |
| `--muted-label` | `var(--color-meta)` = rgb(95,95,95) | rgb(85,85,85) | **changed** | rgb(95,95,95) | ok |
| `--muted-label-2` | `var(--color-body)` = rgb(51,51,51) | rgb(102,102,102) | **changed** | rgb(51,51,51) | ok |
| `--meta` | `var(--color-meta)` = rgb(95,95,95) | rgb(95,95,95) | same | rgb(95,95,95) | ok |
| `--dim` | `var(--color-meta)` = rgb(95,95,95) | rgb(118,118,118) | **changed** | rgb(95,95,95) | ok |
| `--placeholder` | `var(--color-placeholder)` = rgb(170,170,170) | rgb(170,170,170) | same | rgb(170,170,170) | ok |
| `--disabled` | `var(--color-disabled)` = rgb(214,214,211) | rgb(214,214,211) | same | rgb(214,214,211) | ok |
| `--danger` | `var(--color-danger)` = rgb(180,38,26) | rgb(180,38,26) | same | rgb(180,38,26) | ok |
| `--stroke` | `var(--color-line-panel)` = rgb(223,223,221) | rgb(223,223,221) | same | rgb(223,223,221) | ok |
| `--line` | `var(--color-line-field)` = rgb(223,223,221) | rgb(234,234,234) | **changed** | rgb(223,223,221) | ok |
| `--row-line` | `var(--color-line-rule)` = rgb(234,234,234) | rgb(240,240,240) | **changed** | rgb(234,234,234) | ok |
| `--text-eyebrow` | `var(--color-meta)` = rgb(95,95,95) | rgb(180,180,180) | **changed** | rgb(95,95,95) | ok |
| `--text-note` | `var(--color-meta)` = rgb(95,95,95) | rgb(163,163,163) | **changed** | rgb(95,95,95) | ok |

10 aliases are transparent (identical value); 10 change **by design**: F-34-01 (row rule
#F0F0F0→#EAEAEA, field edge #EAEAEA→#DFDFDD) and F-34-02 (six quiet greys collapse onto
ink #111 / body #333 / meta #5F5F5F). Nothing here is accidental drift.

### Type aliases (26) — the F-34-14 folds

| alias | resolves to | before P1 | delta | live |
|---|---|---|---|---|
| `--type-title-size` | `var(--text-title)` = 20px | 20px | same | 20px |
| `--type-title-line` | `var(--leading-title)` = 24px | 24px | same | 24px |
| `--type-sentence-size` | `var(--text-sentence)` = 19px | 19px | same | 19px |
| `--type-sentence-line` | `var(--leading-sentence)` = 24px | 24px | same | 24px |
| `--type-body-size` | `var(--text-body)` = 14px | 14px | same | 14px |
| `--type-body-line` | `var(--leading-body)` = 20px | 20px | same | 20px |
| `--type-small-size` | `var(--text-label)` = 13px | 13px | same | 13px |
| `--type-small-line` | `var(--leading-label)` = 18px | 18px | same | 18px |
| `--type-meta-size` | `var(--text-meta)` = 12px | 12px | same | 12px |
| `--type-meta-line` | `var(--leading-meta)` = 16px | 16px | same | 16px |
| `--type-kpi-size` | `var(--text-kpi)` = 18px | 18px | same | 18px |
| `--type-kpi-line` | `var(--leading-kpi)` = 22px | 22px | same | 22px |
| `--type-detail-size` | `var(--text-detail)` = 17px | 17px | same | 17px |
| `--type-detail-line` | `var(--leading-detail)` = 22px | 22px | same | 22px |
| `--type-table-name-size` | `var(--text-label)` = 13px | 12.5px | **changed** (T5) | 13px |
| `--type-table-name-line` | `var(--leading-label)` = 18px | 16px | **changed** | 18px |
| `--type-caption-size` | `var(--text-caption)` = 10.5px | 10.5px | same | 10.5px |
| `--type-caption-line` | `var(--leading-caption)` = 14px | 14px | same | 14px |
| `--type-mono-meta-size` | `var(--text-caption)` = 10.5px | 10px | **changed** (D3) | 10.5px |
| `--type-mono-meta-line` | `var(--leading-caption)` = 14px | 13px | **changed** | 14px |
| `--type-mono-sub-size` | `var(--text-caps)` = 9.5px | 9.5px | same | 9.5px |
| `--type-mono-sub-line` | `var(--leading-caps)` = 12px | 12px | same | 12px |
| `--type-mono-fine-size` | `var(--text-caps)` = 9.5px | 9px | **changed** (D4) | 9.5px |
| `--type-mono-fine-line` | `var(--leading-caps)` = 12px | 12px | same | 12px |
| `--type-ceiling-size` | `var(--text-kpi)` = 18px | 22px | **changed** (D1) | 18px |
| `--type-ceiling-line` | `var(--leading-kpi)` = 22px | 25px | **changed** | 22px |

Every alias was resolved from the live document via a probe element and matches its role exactly
(26/26 ok). 22 of 26 are value-identical; four size folds and three line folds are the board's
F-34-14 ("14 declared roles → 10 bound").

### Control-height aliases (3)

`--control-sm` → `var(--container-control-sm)` 24px · `--control-md` → `var(--container-control-md)`
30px · `--control-lg` → `var(--container-control-lg)` 38px. Live: `--control-md` computes to
**30px** and `--container-row` to **44px** in the running page.

---

## 4 · Deletions (P1 refactor)

Deleted only where nothing references them; verified with `grep -R` over `packages/` before deleting.

| Deleted token | Was | References | Why |
|---|---|---|---|
| `--radius-modal` | 12px | **0** (only tokens.test.ts pinned it and bundle-literal) | F-34-14: no surface renders a 12px frame; board §04 has six radius roles |
| `--type-display-size` | 30px | **0** | F-34-14 + board §02: T1 display is `--text-display`; the tab names the page |
| `--type-display-line` | 34px | **0** | same |

`grep -R "--radius-modal\|--type-display" packages scripts` before the change: only `tokens.ts`
(the declarations) and the two guard tests that pinned them — both updated to the canonical table.
No alias was created for the three deleted names (the plan explicitly retires them).

Everything else stayed: 45 of the old names are referenced by the six sources, so they became the
aliases in §3.

---

## 5 · The one recipes sheet (§06)

`RouterRecipesCss` — four recipes, one selector each, every value from a token:

```css
[data-control]:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
[data-control]:hover:not([aria-disabled="true"]), .router-interactive:hover { background: var(--color-subtle); transition: background 120ms ease; }
[data-control][aria-disabled="true"] { color: var(--color-disabled); background: var(--color-surface); cursor: not-allowed; }
[aria-invalid="true"] { border-color: var(--color-danger); }
.router-field-error { font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-danger); }
```

`injectRouterRecipes(doc)` is guarded by a `data-router-recipes` marker and called at module load by
the two browser entries that own the document head (`plugin/client/index.ts`, and
`plugin/client/RouterPage.ts` for the shell/page module). It is **not** called by `PageFrame`
(which still injects the token block per mount — F-34-10 stays a P5 item).

### Live proof (CDP, fresh instance, 1440)

| Recipe | Synthetic `[data-control]` probe | Real control |
|---|---|---|
| focus | rule present, 1 of 3 `[data-control]` rules in CSSOM | real keyboard Tab on `context.toolSubset.enabled` (a settings switch): `matches(':focus-visible') = true`, computed `outline: 2px solid rgb(17, 17, 17)`, `outline-offset: 2px` — **F-34-07 closed** |
| hover | mouse moved over the probe: `background-color: rgb(242, 242, 240)` (= `--color-subtle`), `matches('[data-control]:hover:not([aria-disabled=true])') = true` | inline `background` on settings controls still wins (P2/P3 move them to classes) |
| disabled | `aria-disabled="true"`: color `rgb(214, 214, 211)`, background `rgb(250, 250, 249)`, cursor `not-allowed` | same masking note |
| invalid | `aria-invalid="true"`: border-color `rgb(180, 38, 26)` (= `--color-danger`); CSSOM rule `[aria-invalid="true"] { border-color: var(--color-danger); }` | no element in the host currently carries `aria-invalid` (0 total, 0 outside the router) → the global selector leaks nothing today (§10.5) |

Style-sheet census in the live DOM: `style[data-router-recipes]` = **1** at every tab and both
widths (the token block is still re-injected per mount: 1 head-tagged + 2…6 page-inline copies —
that is F-34-10, scheduled for P5, not a P1 regression).

---

## 6 · DevTools gate (Effect UI DevTools MCP, DEC-34-01)

Fresh instance: `node scripts/devtools-session.mjs --port 52296 --cdp 9416 --tab Context`
(ready: `clicked=1 rendered=true`, DevTools server 4774 with `--dispatch`).

Sessions after boot — the two **connected/controllable** sessions are the new instance:
`mx7jommu-k3` (Overview) and `mx7jopps-k7` (SettingsPage). The older `mx6*` sessions are
disconnected leftovers.

```
list_instances session=mx7jopps-k7
→ [{ "instance": 0, "path": "/SettingsPage", "component": "SettingsPage" }]

get_state session=mx7jopps-k7 instance=0            (at entry #2)
→ model.doc.rev=1 · model.page="context" · draft.context.prune.enabled=true · dirty=false

dispatch session=mx7jopps-k7 instance=0
  messages=[{ "_tag": "Toggled", "path": "context.prune.enabled", "value": false }]
→ { "outcomes": [{ "_tag": "Updated", "seq": 3 }], "applied": 1, "of": 1 }

diff_state session=mx7jopps-k7 instance=0 seq=3 from=2
→ changes: [ draft.context.prune.enabled  true → false,
             dirty                        false → true ]

get_chain session=mx7jopps-k7 seq=3
→ [ { "step": "source", "source": { "_tag": "Dispatch" } },
    { "step": "entry", "seq": 3, "is": "Update Toggled" } ]

DOM cross-check (CDP): [data-control="context.prune.enabled"].aria-pressed = "false"
dispatch ResetDraft → { "_tag": "Updated", "seq": 4 } → get_state: dirty=false, prune.enabled=true
```

So: the token change did not disturb mounting, props, the model, message decoding or the update
path; the dispatched state is visible in both the Model and the DOM, and the draft is restored.

---

## 7 · CDP computed styles (the tokens are actually applied)

Method: `Runtime.evaluate` + `getComputedStyle` in the live page, scoped to the **visible**
`[data-router-tab]` (hidden tabs stay mounted). Full data: `phases/P1/measure-1440-390.json`.

### Tokens resolve on `:root` (1440 and 390, every tab)

`--color-line-rule` #EAEAEA · `--color-line-panel` #DFDFDD · `--color-line-field` #DFDFDD ·
`--bg` = `var(--color-bg)` → `rgb(255,255,255)` · `--ink` → `rgb(17,17,17)` ·
`--stroke` → `rgb(223,223,221)` · `--line` → `rgb(223,223,221)` ·
`--row-line` → `rgb(234,234,234)` · `--muted` → `rgb(95,95,95)` ·
`--type-small-size` → `13px` · `--text-label` → `13px` · `--leading-label` → `18px` ·
`--control-md` → `30px` · `--container-row` → `44px` (probe elements).

### One value per role, per page (1440)

| Page | border-top histogram (≥280px wide, i.e. rules/edges) | field borders | control heights |
|---|---|---|---|
| Overview | `1px solid rgb(234,234,234)` ×3 (sentence + rows), `1px solid rgb(223,223,221)` ×3 (frame/footer edge) | — | 24 ×3, 26 ×1 |
| Models | `1px solid rgb(234,234,234)` ×10 (rows), `1px solid rgb(223,223,221)` ×4 (cards) | — | 34 ×3 (P2 target md 30) |
| Routing | `1px solid rgb(223,223,221)` ×7 (cards/notice) | — | 34 ×1 |
| Activity | `1px solid rgb(223,223,221)` ×8 | — | 24 ×5, 30 ×3 |
| Engine | `1px solid rgb(223,223,221)` ×6, `1px dashed rgb(223,223,221)` ×2 (state well), `1px solid rgb(17,17,17)` ×1 (primary) | `input h38 border rgb(223,223,221) r6px` ×2 | 34 ×2, 38 ×2 |
| Context | `1px solid rgb(223,223,221)` ×15 | `input h30 border rgb(223,223,221) r6px` ×5, `select h26 border rgb(223,223,221) r6px` ×4 | 26 ×5, 30 ×5, 18 ×4, 14 ×1, 33 ×1 |
| Roles | `1px solid rgb(223,223,221)` ×17 | `select h26 border rgb(223,223,221) r6px` ×6 | 26 ×7, 24 ×4, 33 ×4, 14 ×1, 18 ×1 |

What the token change did to the pixels (before → after, from the audit's measured baseline):

- **row rules** — Models/Routing/Activity rows: `rgb(240,240,240)` → **`rgb(234,234,234)`** (#F0F0F0 →
  #EAEAEA, F-34-01). Measured: Models 10 row rules at 234.
- **field borders** — Context/Roles select + number field: `rgb(234,234,234)` → **`rgb(223,223,221)`**
  (#EAEAEA → #DFDFDD, F-34-01). Engine inputs were already 223 and stay 223.
- **chip edges** — Overview chips: 223 (unchanged, `--stroke` → panel); Activity chips: 234 → 223.
- **quiet text** — eyebrow/footnote/dim: `rgb(180,180,180)` (eyebrow), `rgb(119,119,119)` (muted) →
  **`rgb(95,95,95)`** (#5F5F5F, F-34-02). Table meta was already 95 and stays 95.
- **type** — sentence `Geist 19px/24px ls -0.228px` unchanged; T6 table head `12px/16px` unchanged;
  D4 caps `9.5px/12px` unchanged; D3 caption `10.5px/14px`; chip md `13px/18px`; KPI/D1 ceiling
  value now 18px/22px (was 22/25 — F-34-14 fold).
- **radii** — chip 4px, input/select 6px, card 8px measured on the live elements.

Nothing else moved: bg/white, ink, danger, placeholder, disabled, surface, subtle, all six radii and
21 of the 26 type aliases are byte-identical, so an alias is transparent exactly where the board says
it is.

390 is identical at the token level (same table, same 1 recipes sheet), no horizontal overflow on
any of the seven tabs (`scrollWidth - clientWidth = 0`).

---

## 8 · Visual verification — captures from the running host

Fresh instance on **:52296**, headless Chrome **:9416**, CDP `Page.captureScreenshot`
(`captureBeyondViewport`, the host's inner scroll container temporarily unclipped, then restored;
document height recorded per capture). 14 full-page captures, saved under
`runs/34-ui-audit-kit/phases/P1/`:

| Page | 1440 | 390 |
|---|---|---|
| Overview | `overview-1440.png` 1440×912 | `overview-390.png` 390×937 |
| Models | `models-1440.png` 1440×968 | `models-390.png` 390×1252 |
| Routing | `routing-1440.png` 1440×1067 | `routing-390.png` 390×1688 |
| Activity | `activity-1440.png` 1440×912 | `activity-390.png` 390×1016 |
| Engine | `engine-1440.png` 1440×912 | `engine-390.png` 390×937 |
| Context | `context-1440.png` 1440×995 | `context-390.png` 390×1155 |
| Roles | `roles-1440.png` 1440×1116 | `roles-390.png` 390×1319 |

The Context/Roles pair was re-captured after the DevTools `ResetDraft` so the captures show the
served document (no "unsaved changes" state from the gate). The instance was killed afterwards:
ports 52296/9416 free, **0** processes left with the session data dir.

---

## 9 · Could not resolve / open items

1. **D3 caption tracking 0.01em has no Paper token.** Board §02 states D3 `10.5 / 14` with
   `0.01em` (node `1452-0` specimen, `1454-0` spec cell), but the Paper token list declares only
   five tracking tokens (none 0, snug -0.01, sentence -0.012, tight -0.02, caps 0.06) and the board
   footer counts 65 tokens / 5 tracking. To keep the approved **role table** exact I materialised the
   missing token as `--tracking-caption: 0.01em` — the value is the board's, not invented — so the
   canonical table is **68 = 65 + 2 elevation + 1 tracking** and the Paper census needs one
   correction (either the footer/run.json becomes 66, or D3's tracking becomes 0). **Decision
   needed from Owner; the test pins the current state and fails if either side drifts.**
2. **Context/Roles row rules are temporarily the field grey.** `SettingsPages.ts` ROWBAR
   (`borderTop: "1px solid var(--line)"`, 15 and 17 rules measured) now resolves through
   `--line` → `--color-line-field` = #DFDFDD, while the board's row role is
   `--color-line-rule` = #EAEAEA. This is the one site where one old token served two roles; the
   instructed alias mapping (`--line` → field) is correct for the nine field borders and wrong for
   this row bar. **P3 must re-point ROWBAR to `var(--color-line-rule)`** (or `var(--row-line)`)
   when the page CSS is unified. Measured evidence: Context/Roles rule histogram is 100% 223.
3. **Control heights exist but are not adopted yet.** `--container-control-sm/md/lg` (24/30/38) and
   `--container-row` (44) resolve in the live page, but no page consumes them in P1 (that is P2 kit
   adoption / P3 frame). Live controls are still 26/30/33/34/38 — the pre-P1 ladder F-34-18
   describes. The token layer is ready; the ladder is not gone until the controls are rebuilt.
4. **The token block is still injected per mount.** 1 head-tagged sheet + one page-inline copy per
   visited tab (measured 2…6). The recipes sheet is the only thing that is once-per-document in P1;
   F-34-10 remains a P5 item (and the recipes' idempotency is the pattern P5 will use).
5. **The `[aria-invalid="true"]` recipe is a global selector** (board §06). Today the host has
   **0** elements with `aria-invalid` (0 outside `[data-router-shell]`), so nothing leaks. If a
   host surface ever adds one, the rule must be scoped to the router in P3/P5.
6. **Hover/disabled are masked on real settings controls** by their inline `background`/`color`
   (inline styles beat the sheet). The rules are proven on a `[data-control]` probe element and the
   focus ring is proven on a real control; full adoption is P2/P3 (F-34-15 moves those pages onto
   classes).

---

## 10 · Evidence manifest

| Artifact | Path |
|---|---|
| this report | `runs/34-ui-audit-kit/phases/P1-tokens.md` |
| CDP measurements (14 page reads, alias tables, histograms) | `runs/34-ui-audit-kit/phases/P1/measure-1440-390.json` |
| capture index (dimensions per viewport) | `runs/34-ui-audit-kit/phases/P1/captures.json` |
| visual proof 1440/390, seven pages | `runs/34-ui-audit-kit/phases/P1/*.png` (14 files) |
| token table | `packages/ui/src/tokens.ts` |
| guards | `packages/ui/src/tokens.test.ts` (24 tests) · `scripts/bundle-literal.test.mjs` |
