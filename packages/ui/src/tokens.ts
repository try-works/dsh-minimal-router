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
  --danger: #B42318;
  --muted-label: #555555;
  --muted-label-2: #666666;
  --meta: #5F5F5F;
  --placeholder: #AAAAAA;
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
  --font-prose: Geist, Inter, system-ui, sans-serif;
  --font-ui: Inter, system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, monospace;
}`
