import assert from "node:assert/strict"
import { test } from "node:test"
import { EvidenceContentCss } from "./EvidencePages.ts"
import { PageFrameCss } from "./PageFrame.ts"

/**
 * Run 27 (R-27-02): the frame owns the gutter, the content width and the
 * footer (R-27-01 moved those into PageFrameCss). The content CSS that remains
 * here must not re-introduce a page frame, a page gutter, a page width, or the
 * non-canonical fixed two-pane split the R7f block carried (flex: 0 0 760px for
 * the main/table, flex: 0 0 328px for the rail/detail/panel). The canonical rail
 * widths (Models detail 264, Routing rail 340) stay content-level until R-27-03
 * turns the rail into a grid track.
 */
// \b after the class name keeps these from matching longer names such as
// .router-pager, while still matching .page-frame-footer.
const FRAME_MARKERS = [/\.page-frame\b/, /\.router-page\b/, /\.page-frame-footer\b/, /\.router-footer\b/]
const FRAME_LAYOUT = ["max-width: 1180px", "margin: 0 auto", "min-height: calc(100vh"]
const NON_CANONICAL_SPLIT = ["flex: 0 0 760px", "flex: 0 0 328px"]

test("content CSS defines no page frame, gutter, width or rail layout", () => {
  for (const marker of FRAME_MARKERS) {
    assert.ok(!marker.test(EvidenceContentCss), `EvidenceContentCss must not define the frame selector ${marker}`)
  }
  for (const literal of FRAME_LAYOUT) {
    assert.ok(!EvidenceContentCss.includes(literal), `EvidenceContentCss must not define page gutter/width ${JSON.stringify(literal)}`)
  }
  for (const literal of NON_CANONICAL_SPLIT) {
    assert.ok(!EvidenceContentCss.includes(literal), `EvidenceContentCss must not hard-code the non-canonical split ${JSON.stringify(literal)}`)
  }
  // The frame is the only owner of the gutter and content width.
  for (const literal of ["padding: 32px", "max-width: 1180px"]) {
    assert.ok(PageFrameCss.includes(literal), `PageFrameCss must own ${JSON.stringify(literal)}`)
  }
})
