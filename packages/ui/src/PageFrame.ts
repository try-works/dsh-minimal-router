import { Html } from "@effect/ui/html"
import { Schema } from "effect"
import { injectRouterSheet } from "./tokens.ts"

/**
 * Run 34 P3 (F-34-09, F-34-20, F-34-21): the one page skeleton every Router tab
 * mounts inside, as approved on Paper p-1A-0 board 13RT-0 "S · Page skeleton —
 * one frame for seven tabs".
 *
 * The frame is one definition of four contracts, so no page can hold a second:
 *  - the gutter and content width: 1180 centred, 32 at 1440 / 20 below 760;
 *  - the ONE inter-child gap: 28, 20 below 760 (F-34-20);
 *  - the fold: the frame fills the shell's content column with flex: 1 and
 *    min-height: 0, so no page subtracts the tab-bar height (F-34-21);
 *  - the footer slot: one hairline and one action cluster, never a status line
 *    (DEC-34-03). Context/Roles render Reset + Save here (F-34-09).
 *
 * The body slot is the page's content; the footer slot is placed only when the
 * page declares actions, so a read-only page ends with its content.
 *
 * Run 34 P5 (F-34-10): the frame's CSS is injected once per document at module
 * load (`injectRouterSheet`), not rendered as a `<style>` child on every mount.
 */
export const PageFrameCss = `
.page-frame {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-7);
  /* Owner (2026-12-04): the page card hugs its content - it must never stretch to
     the fold. flex-grow would fill the shell column and paint the card to the
     bottom of the window; the boards show a content-height card on the page
     ground. Keep flex-shrink 0 so a tall page scrolls its content, not squeezes.
     Old note: the frame fills the shell's content column (flex-grow) but never shrinks
     below its content (flex-shrink: 0): a page taller than the fold scrolls its
     column instead of painting past a clipped ancestor (F-34-21). */
  flex: 0 0 auto;
  min-height: 0;
  padding: var(--container-gutter);
  box-sizing: border-box;
  color: var(--color-ink);
  width: 100%;
  max-width: var(--container-page);
  margin: 0 auto;
  min-width: 0;
  font-family: var(--font-prose);
  overflow-wrap: anywhere;
}
/* The footer slot: one hairline, one action cluster, no status or hint line
   (13RT-0 §01 "footer slot"; DEC-34-03). */
.page-frame-footer {
  display: flex;
  flex-direction: column;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--color-line-rule);
}
.page-frame-footer-actions {
  display: flex;
  align-items: center;
  justify-content: end;
  flex-wrap: wrap;
  gap: 8px;
}
/* The split variant's two-pane body: the frame lays out the rail by grid
   (canonical 8/4 columns, gutter 24), never by a px basis (R-27-03). */
.page-body {
  display: grid;
  grid-template-columns: minmax(0, 8fr) minmax(0, 4fr);
  gap: 24px;
  min-height: 0;
  min-width: 0;
  align-items: start;
}
/* Run 27 declared the railless variant but never collapsed the grid, so every
   railless tab (Overview, Engine, and now Activity) still reserved an empty
   4/12 column - about a third of the page. That is why Activity's six-column
   table was squeezed inside the 8/12 column and its request text stacked one
   glyph per line. The variant now actually changes the layout. */
.page-frame[data-variant="railless"] .page-body {
  grid-template-columns: minmax(0, 1fr);
  /* P6 (D2 rebuild): a railless body can carry several units (Models:
     note banner, stats card, Catalogue, Selected model), so it stacks them with
     the frame's one gap. A single-child body (Activity) is unaffected. */
  gap: var(--spacing-7);
}
@media (max-width: 760px) {
  /* P8 (ui-review blocker 1): every 390 board is a flat, borderless page
     (16XY-0, 181R-0, 16HU-0, 16Z0-0, 17W9-0, 19C4-0, 19LC-0: white ground,
     padding 20, gap 20, no border, no radius), while the 1440 frame stays the
     panel card (15VR-0). The frame takes the panel recipe at 1440 and drops its
     edge below 760; this is the board's own card -> flat width decision, not a
     second panel surface. */
  .page-frame[data-page-frame] { padding: var(--container-gutter-sm); gap: var(--spacing-5); border: 0; border-radius: 0; }
  .page-body { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .page-frame[data-variant="railless"] .page-body { gap: var(--spacing-5); }
  .page-frame-footer-actions { justify-content: end; }
}
`

export const PageFrameVariantSchema = Schema.Literals(["railless", "split"])
export type PageFrameVariant = typeof PageFrameVariantSchema.Type

/**
 * The footer contract: "actions" places the footer slot (one hairline + one
 * action cluster). Omitted means the page has no footer, which is the design's
 * "0 page footers" for a read-only tab (13RT-0 footer).
 */
export const PageFrameFooterSchema = Schema.Literal("actions")
export type PageFrameFooter = typeof PageFrameFooterSchema.Type

/**
 * The frame every tab mounts inside. It renders the gutter, content width, the
 * single gap and the footer slot; its stylesheet is injected once per document
 * at module load, so six mounted tabs cannot inject six copies (F-34-10).
 */
export const PageFrame = Html.component({
  name: "PageFrame",
  props: Schema.Struct({
    variant: PageFrameVariantSchema,
    footer: Schema.optional(PageFrameFooterSchema)
  }),
  slots: ["content", "footer"],
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.section
      .class("page-frame router-panel")
      .attr("data-surface", "raised")
      .attr("data-page-frame", "")
      .attr("data-variant", h.props.variant)
      .children(
        h.slots.content,
        h.props.footer === "actions"
          ? h.div.class("page-frame-footer").attr("data-frame-footer", "").children(
              h.div.class("page-frame-footer-actions").children(h.slots.footer)
            )
          : null
      )
})

if (typeof document !== "undefined" && document.head !== null) {
  injectRouterSheet(document, "frame", PageFrameCss)
}
