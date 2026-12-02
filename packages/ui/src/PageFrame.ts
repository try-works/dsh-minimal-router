import { Html } from "@effect/ui/html"
import { Schema } from "effect"
import { RouterTokensCss } from "./tokens.ts"

/**
 * Run 27 (R-27-01): the one page skeleton every Router tab mounts inside.
 *
 * The frame owns the gutter, the content width (max-width), the min-height and
 * the footer (DEC-27-01). Every tab exports only its content; the frame is what
 * makes seven tabs read as one page. The rail is an optional variant (DEC-27-02)
 * whose grid is carried by R-27-03, so this phase only declares the variant and
 * leaves the rail markup to each tab's existing content CSS.
 */
export const PageFrameCss = `
.page-frame {
  display: flex;
  flex-direction: column;
  gap: 28px;
  padding: 32px;
  box-sizing: border-box;
  background: var(--bg);
  color: var(--ink);
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  min-width: 0;
  min-height: calc(100vh - 44px);
  font-family: var(--font-prose);
  overflow-wrap: anywhere;
}
.page-frame-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: auto;
  padding: 10px 0 28px;
  border-top: 1px solid var(--line);
}
.page-frame-footer-text {
  font-family: var(--font-mono);
  font-size: var(--type-mono-meta-size); line-height: var(--type-mono-meta-line);
  color: var(--dim);
  white-space: nowrap;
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
  gap: 0;
}
@media (max-width: 760px) {
  .page-frame { padding: 20px; gap: 20px; }
  .page-body { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .page-frame-footer { flex-wrap: wrap; }
  .page-frame-footer-text { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
}
`

export const PageFrameVariantSchema = Schema.Literals(["railless", "split"])
export type PageFrameVariant = typeof PageFrameVariantSchema.Type

export const PageFrameFooterSchema = Schema.Struct({
  left: Schema.String,
  right: Schema.String
})
export type PageFrameFooter = typeof PageFrameFooterSchema.Type

/**
 * The frame every tab mounts inside. It renders the gutter, content width and
 * footer once, injects the tokens + frame CSS once per page render, and leaves
 * the rail grid to R-27-03 (the `variant` is plumbed now as `data-variant`).
 */
export const PageFrame = Html.component({
  name: "PageFrame",
  props: Schema.Struct({
    variant: PageFrameVariantSchema,
    footer: PageFrameFooterSchema
  }),
  slots: ["content"],
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.section
      .class("page-frame")
      .attr("data-page-frame", "")
      .attr("data-variant", h.props.variant)
      .children(
        h.el("style").children(RouterTokensCss + "\n" + PageFrameCss),
        h.slots.content,
        h.div.class("page-frame-footer").children(
          h.span.class("page-frame-footer-text").children(h.props.footer.left),
          h.span.class("page-frame-footer-text").children(h.props.footer.right)
        )
      )
})
