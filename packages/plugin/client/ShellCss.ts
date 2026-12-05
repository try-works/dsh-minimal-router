import { injectRouterSheet } from "../../ui/src/tokens.ts"

/**
 * Run 34 P5 (F-34-08, F-34-10, F-34-06/07): the shell's one stylesheet, in its
 * own module so it can be injected once per document and read by the hygiene
 * tests without pulling React into the test process.
 *
 * Canonical token names only: P5 retired the pre-P1 aliases (--bg, --ink,
 * --line, --type-*), so a reference to one is an undeclared token now.
 */
export const ShellCss = `
/* Run 34 P3 (F-34-21): the shell is the column that owns the fold. The page
   frame fills the remaining height, so no page subtracts the tab bar's height.
   The header's measured height is the --shell-header token (DEC-34-05: 59 at
   1440, 115 at 390); the page never reads it. */
/* The DSH shell's main column already carries its own chrome, so the plugin
   column fills the space it is given instead of asking for 100vh (which would
   overflow that column by the host header's height). */
[data-router-shell] { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; background: var(--color-bg); color: var(--color-ink); font-family: var(--font-prose); }
[data-router-shell] > ui-tabs,
[data-router-shell] > [data-router-content] { display: flex !important; flex-direction: column; flex: 1 1 auto; min-height: 0; }
/* The page column owns its scroll: a page taller than the fold scrolls here,
   inside the DSH shell's clipped center column, and the frame still ends on the
   fold when it is shorter (F-34-21). One rule for the content column: display,
   overflow and the 60vh floor live together (F-34-08). */
[data-router-shell] [data-router-content] { display: flex !important; flex-direction: column; flex: 1 1 auto; min-height: 60vh; overflow-y: auto; overflow-x: hidden; }
/* A mounted tab is a flex column too, so the page frame can fill it. These are
   NOT !important: a hidden tab keeps its inline display:none. */
[data-router-shell] [data-router-tab],
[data-router-shell] [data-router-tab] > div { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
/* ui-tabs-list is a vendor element: its part styles are inline, so the layout
   rule needs !important to win against them. */
/* P8 (ui-review §3/§15): the 1440 board puts the tab row on the frame's own
   edge (15V0-0 x=130, 15VR-0 x=130) with a 26px tab gap over the row-rule
   hairline. The frame is flush at the content column, so the tab row takes no
   second inset: it starts at the shell edge and the frame's own 32px padding is
   the page gutter. The tab box is the board's 28px (15V2-0) with the 13/16
   label (15V3-0/15V5-0), and its 2px underline sits on the list rule. */
/* Owner (2026-12-04): the tab row sat on the shell edge, so "Overview" touched the
   sidebar while the page card was centred. The row now takes the frame's own box -
   the same max width, the same gutter - so the first tab starts exactly where the
   card starts at every window width. */
[data-router-shell] .router-shell-tabbar, [data-router-shell] ui-tabs-list { display: flex !important; align-items: end !important; gap: 26px !important; min-height: var(--shell-header); width: 100%; max-width: var(--container-page); margin-inline: auto; padding: var(--spacing-6) var(--container-gutter) 0; box-sizing: border-box; border-bottom: 1px solid var(--color-line-rule); }
[data-router-shell] .router-shell-tab { display: inline-flex; align-items: center; height: 28px; box-sizing: border-box; font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-meta); font-weight: 400; color: var(--color-meta); background: transparent; border: 0; border-bottom: 2px solid transparent; padding: 0; cursor: pointer; white-space: nowrap; transition: color 120ms ease; }
[data-router-shell] .router-shell-tab:hover:not([data-active="true"]) { color: var(--color-ink); }
[data-router-shell] .router-shell-tab[data-active="true"] { color: var(--color-ink); font-weight: 500; border-bottom-color: var(--color-ink); }
[data-router-shell] .router-shell-status { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-family: var(--font-mono); font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-meta); padding-bottom: 12px; white-space: nowrap; }
[data-router-shell] .router-shell-status[data-health="degraded"] { color: var(--color-danger); }
/* P8: the status and the actions are one group. At 1440 the group sits on the
   tab line (15VG-0: status, Refresh, gear, 16px apart); below 760 it is its own
   44px row (16XM-0) via the display switch in the narrow block. */
[data-router-shell] .router-shell-meta { display: contents; }
[data-router-shell] .router-shell-actions { display: inline-flex; align-items: center; gap: var(--spacing-4); padding-bottom: 4px; margin-left: var(--spacing-4); }
/* P8 (ui-review §3): 15VK-0 Refresh is plain Inter 13/18 meta text, not a
   bordered control; 15VL-0/16XS-0 the gear is the 24px chip. */
[data-router-shell] .router-shell-action { display: inline-flex; align-items: center; box-sizing: border-box; font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-meta); background: transparent; border: 0; padding: 0; cursor: pointer; white-space: nowrap; transition: color 120ms ease, background 120ms ease; }
[data-router-shell] .router-shell-action:hover { color: var(--color-ink); }
/* One focus language for the whole page (Run 17, R-17-01). The shell controls
   had a ring, but every UI SDK part rendered inside the shell and every editor
   control either fell back to the browser/vendor ring or had none. One grouped
   rule covers them all so keyboard focus always looks identical. */
[data-router-shell] .router-shell-action:focus-visible,
[data-router-shell] .router-shell-tab:focus-visible,
[data-router-shell] .router-shell-settings-action:focus-visible,
[data-router-shell] ui-tabs-tab > button:focus-visible,
[data-router-shell] .router-chip:focus-visible,
[data-router-shell] .router-filter-chip:focus-visible,
[data-router-shell] .router-button:focus-visible,
[data-router-shell] .router-pager button:focus-visible,
[data-router-shell] .router-pager a:focus-visible,
[data-router-shell] .router-export:focus-visible,
[data-router-shell] .router-input:focus-visible,
[data-router-shell] .router-model-button:focus-visible,
[data-router-shell] .router-editor-popover button:focus-visible,
[data-router-shell] .router-editor-popover input[type="range"]:focus-visible {
  outline: 2px solid var(--color-ink);
  outline-offset: 2px;
}
[data-router-shell] .router-shell-gear { justify-content: center; width: 24px; height: 24px; flex-shrink: 0; padding: 0; border: 1px solid var(--color-line-field); border-radius: var(--radius-chip); font-size: var(--text-body); line-height: var(--leading-body); }
[data-router-shell] .router-shell-settings { position: absolute; right: 32px; top: var(--shell-header); z-index: 20; width: 300px; display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; background: var(--color-bg); border: 1px solid var(--color-line-panel); border-radius: var(--radius-popover); box-shadow: 0 18px 44px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06); }
[data-router-shell] .router-shell-settings-title { font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); font-weight: 500; color: var(--color-ink); }
[data-router-shell] .router-shell-settings-text { font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-body); }
[data-router-shell] .router-shell-settings-action { align-self: flex-start; font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-ink); background: var(--color-bg); border: 1px solid var(--color-line-panel); border-radius: var(--radius-input); padding: 4px 8px; cursor: pointer; transition: background 120ms ease; }
[data-router-shell] .router-shell-settings-action:hover { background: var(--color-subtle); }
[data-router-shell] .router-shell-dot { width: 5px; height: 5px; border-radius: var(--radius-round); background: var(--color-ink); }
/* The build-mismatch banner (R-30-02): one class, not an inline style string. */
[data-router-shell] .router-build-mismatch { display: flex; align-items: center; margin: 12px 32px; padding: 10px 14px; border: 1px solid var(--color-danger); border-radius: var(--radius-input); background: var(--color-subtle); color: var(--color-ink); font-family: var(--font-ui); font-size: var(--text-meta); line-height: var(--leading-meta); }
@media (max-width: 760px) {
  /* DEC-34-05 re-measured on the board's composition: 70px of tab rows (12 top
     padding + 28 + 2 gap + 28) + the 44px status row + the 1px rule = 115px. */
  [data-router-shell] { --shell-header: 115px; }
  /* P8 (ui-review blocker 2): Paper 16X6-0/16X7-0 — the tab rows pad 12 and
     wrap with a 2px gap, and 16X8-0/16X9-0 the tab box is 28px with 8px inline
     padding in a 12/16 label. */
  [data-router-shell] .router-shell-tabbar, [data-router-shell] ui-tabs-list { min-height: var(--shell-header); padding: var(--spacing-3) var(--spacing-3) 0 !important; gap: 2px !important; flex-wrap: wrap !important; }
  [data-router-shell] .router-shell-tab { height: 28px; font-size: var(--text-meta); line-height: var(--leading-meta); padding: 0 var(--spacing-2); margin-bottom: 0; }
  /* Paper 16XM-0: the status and the actions leave the tab line and take their
     own 44px row, right aligned, 12px apart. The -2px cancels the list's own
     row gap so the block stays the board's 70 + 44 + 1. */
  [data-router-shell] .router-shell-meta { display: flex; flex: 0 0 100%; align-items: center; justify-content: end; gap: var(--spacing-3); height: var(--container-row); box-sizing: border-box; margin-top: -2px; }
  [data-router-shell] .router-shell-status { margin-left: 0; padding-bottom: 0; }
  [data-router-shell] .router-shell-actions { padding-bottom: 0; margin-left: 0; gap: var(--spacing-3); }
  /* Paper 16XQ-0: Refresh is a 24px chip with 10px inline padding and the chip
     corner; the gear keeps the base 24x24 box (16XS-0). */
  [data-router-shell] .router-shell-action:not(.router-shell-gear) { height: var(--container-control-sm); padding-inline: 10px; border: 1px solid var(--color-line-field); border-radius: var(--radius-chip); }
  [data-router-shell] .router-shell-settings { right: 12px; top: var(--shell-header); width: calc(100vw - 24px); max-width: 300px; }
}
@media (prefers-reduced-motion: reduce) {
  [data-router-shell] .router-shell-action, [data-router-shell] .router-shell-tab, [data-router-shell] .router-shell-settings-action { transition: none; }
}
`

if (typeof document !== "undefined" && document.head !== null) {
  injectRouterSheet(document, "shell", ShellCss)
}
