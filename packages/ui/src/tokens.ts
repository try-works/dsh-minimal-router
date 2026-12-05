/**
 * Router design tokens — Run 34 P1, canonical system v2; P5 retired the aliases.
 *
 * Approved source: Paper p-1A-0 "DSH router — design system v2", board 13RR-0
 * "T · Tokens" (T-039, approved 2026-12-03). P1 made that board the single
 * `:root`. P5 deleted every pre-P1 name the pages used to consume as an alias,
 * so this file now declares the canonical roles and nothing else: a reference to
 * a retired name is an undeclared token, and the P1 guard fails on it.
 *
 * Rules this file keeps:
 *  - one declaration per role; pages reference var(--token), never a literal;
 *  - a type role is a triple: --text-{step} + --leading-{step} + a --tracking token;
 *  - the three hairlines are three roles (row rule, panel edge, field border);
 *  - one sheet, one injection per document (injectRouterSheet, F-34-10).
 *
 * Injected as one marked `<style data-router-sheet="tokens">` per document at
 * module load; the recipes sheet is `injectRouterRecipes` (board §06).
 */

export const RouterTokensCss = `:root {
  /* ── §01 colour roles — 12 roles, one value each ────────────────────────── */
  --color-bg: #FFFFFF;          /* page ground, card ground */
  --color-surface: #FAFAF9;     /* inset panel, table head, state well */
  --color-subtle: #F2F2F0;      /* hover fill, tag fill, disabled fill */
  --color-ink: #111111;         /* titles, values, focus ring, primary fill */
  --color-body: #333333;        /* labels, control text, prose */
  --color-meta: #5F5F5F;        /* micro-labels, table meta, footer, copy */
  --color-placeholder: #AAAAAA; /* unset value inside a control */
  --color-disabled: #D6D6D3;    /* disabled label and icon */
  --color-danger: #B4261A;      /* error text, invalid border, destructive */
  /* Three hairline roles, not three greys (F-34-01). Panel and field share a
     value today so a field edge can be strengthened without moving a panel. */
  --color-line-rule: #EAEAEA;   /* row divider, table rule, header rule */
  --color-line-panel: #DFDFDD;  /* card, notice, chip edge */
  --color-line-field: #DFDFDD;  /* input, select, button border */

  /* ── §04 depth — one flat default, one float; CSS-only (no Paper token) ─── */
  --elevation-flat: none;
  --elevation-popover: 0 8px 24px rgba(17,17,17,.10);

  /* ── §02 type families — titles/sentence Geist, labels Inter, data Mono ─── */
  --font-prose: "Geist", "Inter", system-ui, sans-serif;
  --font-ui: "Inter", system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, monospace;

  /* ── §02 canonical steps — T1 display … T6 meta ─────────────────────────── */
  --text-display: 30px;         /* T1 — page title (the tab names the page) */
  --leading-display: 34px;
  --text-title: 20px;           /* T2 — section, state and decision title */
  --leading-title: 24px;
  --text-sentence: 19px;        /* T3 — the Overview sentence, this role only */
  --leading-sentence: 24px;
  --text-body: 14px;            /* T4 — prose, descriptions, empty copy */
  --leading-body: 20px;
  --text-label: 13px;           /* T5 — form labels, row names, error text */
  --leading-label: 18px;
  --text-meta: 12px;            /* T6 — data cells, table meta, mono labels */
  --leading-meta: 16px;

  /* ── §02 closed dense exceptions — D1 kpi … D4 micro-label ─────────────── */
  --text-kpi: 18px;             /* D1 — KPI value, concurrency ceiling */
  --leading-kpi: 22px;
  --text-detail: 17px;          /* D2 — record title, detail panel heading */
  --leading-detail: 22px;
  --text-caption: 10.5px;       /* D3 — KPI caption, chip sm, table sub-cell */
  --leading-caption: 14px;
  --text-caps: 9.5px;           /* D4 — record head, table heads, caps labels */
  --leading-caps: 12px;

  /* ── §02 tracking — declared per role in em, never inherited ────────────── */
  --tracking-none: 0em;         /* T4, T5, T6 */
  --tracking-snug: -0.01em;     /* T2, D1, D2 */
  --tracking-sentence: -0.012em; /* T3 only */
  --tracking-tight: -0.02em;    /* T1 */
  --tracking-caption: 0.01em;   /* D3 — board §02 states it; see the P1 report */
  --tracking-caps: 0.06em;      /* D4 */

  /* ── §03 spacing — a 4px base, eight steps ──────────────────────────────── */
  --spacing-1: 4px;             /* icon gap */
  --spacing-2: 8px;             /* chip gap */
  --spacing-3: 12px;            /* field pad */
  --spacing-4: 16px;            /* panel pad */
  --spacing-5: 20px;            /* gutter @390 */
  --spacing-6: 24px;            /* section gap */
  --spacing-7: 28px;            /* frame gap */
  --spacing-8: 32px;            /* gutter @1440 */

  /* ── §05 control heights and row height ─────────────────────────────────── */
  --container-control-sm: 24px; /* chips, pager, icon buttons, sentence chips */
  --container-control-md: 30px; /* buttons, select, number field, input */
  --container-control-lg: 38px; /* Engine endpoint/key, page primary */
  --container-row: 44px;        /* table row and form row */

  /* ── page geometry (measured, already holds) ────────────────────────────── */
  /* The shell header's measured height (DEC-34-05: 24 top pad + the 28px tab
     row + hairline at 1440; the wrapped bar plus the status row at 390). It is
     the SHELL's value: no page reads or subtracts it, because the shell's flex
     column owns the fold (F-34-21). ShellCss overrides it to 115px below 760. */
  --shell-header: 59px;
  --container-page: 1180px;
  --container-gutter: 32px;
  --container-gutter-sm: 20px;
  /* F-34-14 repair (P6): --container-measure (720px) is deleted — no source
     declares or needs a 720px measure. --breakpoint-sm/-md/-lg are deleted for
     the same reason: a CSS @media condition cannot read a var(), and no JS
     matchMedia consumes them, so the tokens could have no consumer. Every
     media budget is pinned by name in tokens.test.ts instead. */

  /* ── §04 radii — four corners + two shapes ──────────────────────────────── */
  --radius-chip: 4px;           /* chip, tag, badge */
  --radius-input: 6px;          /* input, select, number field */
  --radius-card: 8px;           /* the one panel: raised or inset */
  --radius-popover: 10px;       /* popover surface */
  --radius-pill: 999px;         /* switch track, on filter chip */
  --radius-round: 50%;          /* status dot, slider thumb */
}`

/**
 * Board §06 — the interaction vocabulary, one recipe per interaction and one
 * class list per recipe. Every page control carries either the `[data-control]`
 * hook or one of the classes below, so a control cannot be added without a
 * hover, a focus ring, a disabled state or an invalid state (F-34-06, F-34-07,
 * F-34-12). Error copy is one role on every surface: --text-label/--leading-label
 * in --color-danger.
 *
 * The hover fill yields to a state fill by construction: the `:where()` wrapper
 * contributes no specificity, so a pressed chip, a checked switch, a current
 * segment or a primary button keeps its own ground, and the states that carry
 * the attribute guards below cannot be overridden by the pointer.
 *
 * The sheet is injected once per document (never per mount) by
 * `injectRouterRecipes`, which both browser entries call at module load.
 */
export const RouterRecipesCss = `
/* Owner review (2026-12-05): a data page reads calmer when its numbers hold
   their columns and its text is antialiased. Tabular figures wherever a value
   updates, smoothing on the page roots, and one rule for the quiet empty line.
   [class~="router-panel-value"] is the panel value written without the panel
   prefix, so the panel recipe below stays the only .router-panel selector. */
.router-overview, .page-body, .router-rail, .router-split { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
.router-kpi-value, .router-kpi-sub, .router-meter-value, .router-meter-status, .router-meter-tick, .router-recent-time, .router-recent-meta, .router-session-meta, .router-session-state, .router-ceiling-value, .router-ceiling-unit, .router-card-meta, [class~="router-panel-value"] { font-variant-numeric: tabular-nums; }
.router-empty-line { padding: 6px 0; font-family: var(--font-ui); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); text-wrap: pretty; }
[data-control]:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
:where([data-control]):hover:where(:not([aria-disabled="true"]):not(:disabled):not([aria-pressed="true"]):not([aria-checked="true"]):not([aria-current="page"]):not([data-current="true"])) { background: var(--color-subtle); color: var(--color-ink); transition: background 120ms ease; }
.router-interactive:hover { background: var(--color-subtle); transition: background 120ms ease; }
[data-control][aria-disabled="true"] { color: var(--color-disabled); background: var(--color-surface); cursor: not-allowed; }
[aria-invalid="true"] { border-color: var(--color-danger); }
/* The kit Slider keeps its range input visually hidden inside the drawn thumb
   (13RS-0), so the thumb carries the board's hover halo and focus ring. */
.router-slider-thumb:hover { box-shadow: 0 0 0 4px var(--color-subtle); }
.router-slider-thumb:has(input:focus-visible) { box-shadow: 0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-ink); }
.router-field-error { font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-danger); }
/* One error role, three placements: the class stays exactly router-field-error
   and the layout rides a data attribute, so a test/DevTools probe can still
   match the role by class (F-34-12). */
.router-field-error[data-error-layout="page"] { margin: 0 0 10px; }
.router-field-error[data-error-layout="alert"] { padding-block: 4px 0; }
.router-field-error[data-error-layout="row"] { padding-bottom: 6px; }
/* F-34-19 (P6): the ONE panel surface. Before this rule the pages carried four
   competing surface grammars (detail/record were flat surface wells, card a
   raised white panel, notice a chip-cornered box) plus the settings panel's
   own copy. Every panel now takes .router-panel with data-surface:
   raised — a panel lifted off the page ground (cards, settings blocks);
   flush  — a panel set into the page ground (detail, record, notice).
   Both are the board's one panel: a 1px --color-line-panel hairline and the
   --radius-card corner; only the ground differs (DEC: "the one panel: raised
   or inset", tokens §04). Pages keep only padding and layout in their class. */
.router-panel { box-sizing: border-box; border: 1px solid var(--color-line-panel); border-radius: var(--radius-card); }
.router-panel[data-surface="raised"] { background: var(--color-bg); }
.router-panel[data-surface="flush"] { background: var(--color-surface); }
/* The interactive class list: every class that can take a pointer or the
   keyboard, so the two recipes cannot miss one (F-34-06/07). */
:where(.router-chip, .router-filter-chip, .router-button, .router-model-button, .router-pager-button, .router-export, .router-input, .router-select-item, .router-conflict-action, .router-footer-button, .router-select-trigger, .router-settings-action, .router-subset-button, .router-switch):hover:where(:not([aria-disabled="true"]):not(:disabled):not([aria-pressed="true"]):not([aria-checked="true"]):not([aria-current="page"]):not([data-current="true"])) { background: var(--color-subtle); color: var(--color-ink); }
:where(.router-chip, .router-filter-chip, .router-button, .router-model-button, .router-pager-button, .router-segment-button, .router-export, .router-input, .router-select-item, .router-interactive, .router-conflict-action, .router-footer-button, .router-select-trigger, .router-settings-action, .router-subset-button, .router-switch):focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
`

/**
 * The one per-document stylesheet injector (F-34-10). Every sheet in the UI is
 * injected exactly once, into `document.head`, marked by
 * `data-router-sheet="<key>"`; a second call for the same key returns the
 * existing element and changes nothing. That is why no page renders a `<style>`
 * element per mount and why all seven mounted tabs cannot multiply the CSS.
 */
export const injectRouterSheet = (doc: Document, key: string, css: string): HTMLStyleElement | null => {
  if (doc.head === null) return null
  const existing = doc.head.querySelector('style[data-router-sheet="' + key + '"]')
  if (existing !== null) return existing as HTMLStyleElement
  const style = doc.createElement("style")
  style.setAttribute("data-router-sheet", key)
  style.textContent = css
  doc.head.appendChild(style)
  return style
}

/** The interaction recipes, exactly once per document (F-34-06/07/12). */
export const injectRouterRecipes = (doc: Document): HTMLStyleElement | null =>
  injectRouterSheet(doc, "recipes", RouterRecipesCss)

// The token block is injected by the module that owns it, at module load, so it
// exists once per document regardless of how many tabs mount (F-34-10).
if (typeof document !== "undefined" && document.head !== null) {
  injectRouterSheet(document, "tokens", RouterTokensCss)
}
