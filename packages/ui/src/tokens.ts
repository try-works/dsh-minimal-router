/**
 * Router design tokens — Run 34 P1, canonical system v2.
 *
 * Approved source: Paper p-1A-0 "DSH router — design system v2", board 13RR-0
 * "T · Tokens" (T-039, approved 2026-12-03). P1 makes that board the single
 * `:root` and keeps every pre-P1 name the seven pages still consume as an alias
 * that resolves to a role, so no page changes in this phase.
 *
 * Rules this file keeps:
 *  - one declaration per role; pages reference var(--token), never a literal;
 *  - a type role is a triple: --text-{step} + --leading-{step} + a --tracking token;
 *  - the three hairlines are three roles (row rule, panel edge, field border);
 *  - aliases are grouped and each group names the phase that deletes it.
 *
 * Injected as one `<style>` per page/shell (RouterTokensCss) and one recipes
 * sheet per document (injectRouterRecipes → RouterRecipesCss, board §06).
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
  --container-measure: 720px;

  /* ── §04 radii — four corners + two shapes ──────────────────────────────── */
  --radius-chip: 4px;           /* chip, tag, badge */
  --radius-input: 6px;          /* input, select, number field */
  --radius-card: 8px;           /* the one panel: raised or inset */
  --radius-popover: 10px;       /* popover surface */
  --radius-pill: 999px;         /* switch track, on filter chip */
  --radius-round: 50%;          /* status dot, slider thumb */

  /* ── breakpoints ────────────────────────────────────────────────────────── */
  --breakpoint-sm: 760px;
  --breakpoint-md: 1100px;
  --breakpoint-lg: 1440px;

  /* ── legacy aliases — the pre-P1 names the pages still consume ───────────── */
  /* P3 removes — colour aliases (board §01) */
  --bg: var(--color-bg);
  --surface: var(--color-surface);
  --subtle: var(--color-subtle);
  --ink: var(--color-ink);
  --body: var(--color-body);
  --body-2: var(--color-body);
  --muted: var(--color-meta);
  --muted-label: var(--color-meta);
  --muted-label-2: var(--color-body);
  --meta: var(--color-meta);
  --dim: var(--color-meta);
  --placeholder: var(--color-placeholder);
  --disabled: var(--color-disabled);
  --danger: var(--color-danger);
  --stroke: var(--color-line-panel);
  --line: var(--color-line-field);
  --row-line: var(--color-line-rule);
  --text-eyebrow: var(--color-meta);
  --text-note: var(--color-meta);

  /* P5 removes — type aliases (board §02) */
  --type-title-size: var(--text-title);
  --type-title-line: var(--leading-title);
  --type-sentence-size: var(--text-sentence);
  --type-sentence-line: var(--leading-sentence);
  --type-body-size: var(--text-body);
  --type-body-line: var(--leading-body);
  --type-small-size: var(--text-label);
  --type-small-line: var(--leading-label);
  --type-meta-size: var(--text-meta);
  --type-meta-line: var(--leading-meta);
  --type-kpi-size: var(--text-kpi);
  --type-kpi-line: var(--leading-kpi);
  --type-detail-size: var(--text-detail);
  --type-detail-line: var(--leading-detail);
  --type-table-name-size: var(--text-label);
  --type-table-name-line: var(--leading-label);
  --type-caption-size: var(--text-caption);
  --type-caption-line: var(--leading-caption);
  --type-mono-meta-size: var(--text-caption);
  --type-mono-meta-line: var(--leading-caption);
  --type-mono-sub-size: var(--text-caps);
  --type-mono-sub-line: var(--leading-caps);
  --type-mono-fine-size: var(--text-caps);
  --type-mono-fine-line: var(--leading-caps);
  --type-ceiling-size: var(--text-kpi);
  --type-ceiling-line: var(--leading-kpi);

  /* P3 removes — control-height aliases (board §05) */
  --control-sm: var(--container-control-sm);
  --control-md: var(--container-control-md);
  --control-lg: var(--container-control-lg);
}`

/**
 * Board §06 — four interaction recipes, one selector each. Every page control
 * carries the `[data-control]` hook, so a control cannot be added without a
 * hover, a focus ring, a disabled state or an invalid state (F-34-06, F-34-07,
 * F-34-12). Error copy is one role on every surface: --text-label/--leading-label
 * in --color-danger.
 *
 * The sheet is injected once per document (never per mount) by
 * `injectRouterRecipes`, which both browser entries call at module load.
 */
export const RouterRecipesCss = `
[data-control]:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
[data-control]:hover:not([aria-disabled="true"]), .router-interactive:hover { background: var(--color-subtle); transition: background 120ms ease; }
[data-control][aria-disabled="true"] { color: var(--color-disabled); background: var(--color-surface); cursor: not-allowed; }
[aria-invalid="true"] { border-color: var(--color-danger); }
/* The kit Select draws a <button> trigger, which has no white UA ground: the
   board's closed ground and its hover are the control's own recipe. */
.router-select-trigger { background: var(--color-bg); }
/* The kit Slider keeps its range input visually hidden inside the drawn thumb
   (13RS-0), so the thumb carries the board's hover halo and focus ring. */
.router-slider-thumb:hover { box-shadow: 0 0 0 4px var(--color-subtle); }
.router-slider-thumb:has(input:focus-visible) { box-shadow: 0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-ink); }
.router-field-error { font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-danger); }
`

/**
 * Inject the interaction recipes exactly once per document. Idempotent by the
 * `data-router-recipes` marker, so every mount after the first is a no-op
 * (F-34-10: the token block and recipe sheet must not be re-injected per mount).
 */
export const injectRouterRecipes = (doc: Document): HTMLStyleElement | null => {
  if (doc.head === null) return null
  const existing = doc.head.querySelector("style[data-router-recipes]")
  if (existing !== null) return existing as HTMLStyleElement
  const style = doc.createElement("style")
  style.setAttribute("data-router-recipes", "")
  style.textContent = RouterRecipesCss
  doc.head.appendChild(style)
  return style
}