/**
 * Router design tokens (p-4-0 canonical + Run 11 supporting grays).
 *
 * One declaration per role, injected once per page/shell. Every other style
 * file references var(--token) instead of a literal so the light theme stays
 * the only source of truth and a dark theme can be added without component edits.
 */
export const RouterTokensCss = `:root {
  --bg: #FFFFFF;
  --surface: #FAFAF9;
  --line: #EAEAEA;
  --ink: #111111;
  --muted: #777777;
  --danger: #B4261A;
  --muted-label: #555555;
  --muted-label-2: #666666;
  --meta: #5F5F5F;
  --placeholder: #AAAAAA;
  /* Run 25 settings-row greys (spec boards 13/14): eyebrow and note are two steps. */
  --text-eyebrow: #B4B4B4;
  --text-note: #A3A3A3;
  --stroke: #DFDFDD;
  --disabled: #D6D6D3;
  --row-line: #F0F0F0;
  --subtle: #F2F2F0;
  --dim: #767676;
  --body: #333333;
  --body-2: #444444;
  --radius-chip: 4px;
  --radius-input: 6px;
  --radius-card: 8px;
  --radius-popover: 10px;
  --radius-modal: 12px;
  --radius-round: 50%;
  --radius-pill: 999px;   /* switch track / capsule (shape, not a step) */
  /* Type scale (p-4-0 D2 canonical): six steps, size + line. */
  --type-display-size: 30px;   /* page title — architecture boards only */
  --type-display-line: 34px;
  --type-title-size: 20px;     /* section heading (Geist 500) */
  --type-title-line: 24px;
  --type-sentence-size: 19px;  /* Router Overview sentence (Geist, -0.012em) */
  --type-sentence-line: 24px;
  --type-body-size: 14px;      /* prose / non-sentence (Inter) */
  --type-body-line: 20px;
  --type-small-size: 13px;     /* descriptions (Inter) */
  --type-small-line: 18px;
  --type-meta-size: 12px;      /* data · table meta (Geist Mono) */
  --type-meta-line: 16px;
  /* Dense-role exceptions (DEC-28-01/05/06): a CLOSED set, one token per role. */
  --type-kpi-size: 18px;        /* KPI value (Geist tabular) */
  --type-kpi-line: 22px;
  --type-detail-size: 17px;     /* detail / record title (Inter 500) */
  --type-detail-line: 22px;
  --type-table-name-size: 12.5px; /* table name / request title (Inter 500) */
  --type-table-name-line: 16px;
  --type-caption-size: 10.5px;  /* KPI caption · chip text · table cell */
  --type-caption-line: 14px;
  --type-mono-meta-size: 10px;  /* footer / meta line · mono labels · status */
  --type-mono-meta-line: 13px;
  --type-mono-sub-size: 9.5px;  /* table sub/meta · badges · activity cells */
  --type-mono-sub-line: 12px;
  --type-mono-fine-size: 9px;   /* deepest mono: chevron · index · note · record head */
  --type-mono-fine-line: 12px;
  --type-ceiling-size: 22px;    /* ceiling value (Geist) */
  --type-ceiling-line: 25px;
  --font-prose: Geist, Inter, system-ui, sans-serif;
  --font-ui: Inter, system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, monospace;
}`
