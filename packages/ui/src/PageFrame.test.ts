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
  // A breakpoint condition is not frame ownership: "@media (max-width: 1180px)"
  // is how content adapts to the frame, while a bare max-width would be content
  // claiming the page width (Run 32, DEC-32-06). Compare line by line so the
  // media-query line is exempt and every declaration line is still checked.
  const declarationLines = EvidenceContentCss.split("\n").filter((line) => !line.includes("@media"))
  for (const literal of FRAME_LAYOUT) {
    assert.ok(
      !declarationLines.some((line) => line.includes(literal)),
      `EvidenceContentCss must not define page gutter/width ${JSON.stringify(literal)}`
    )
  }
  for (const literal of NON_CANONICAL_SPLIT) {
    assert.ok(!EvidenceContentCss.includes(literal), `EvidenceContentCss must not hard-code the non-canonical split ${JSON.stringify(literal)}`)
  }
  // The frame is the only owner of the gutter and content width.
  for (const literal of ["padding: 32px", "max-width: 1180px"]) {
    assert.ok(PageFrameCss.includes(literal), `PageFrameCss must own ${JSON.stringify(literal)}`)
  }
})
test("the railless variant actually collapses the page body to one column", () => {
  // Run 32 (R-32-02): the variant was declared in Run 27 and never applied, so a
  // railless tab kept an empty 4/12 column. This guard makes that named.
  assert.ok(
    /\.page-frame\[data-variant="railless"\]\s+\.page-body\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/.test(
      PageFrameCss.replace(/\s+/g, " ")
    ),
    "PageFrameCss must collapse .page-body to one column for the railless variant"
  )
})

test("the frame CSS lays out the rail by grid with no hard-coded rail width", () => {
  // The split variant's frame owns the canonical 8/4 split (DEC-27-03): two
  // fractional tracks and no px rail/detail basis.
  assert.ok(
    /grid-template-columns:\s*minmax\(0,\s*8fr\)\s+minmax\(0,\s*4fr\)/.test(PageFrameCss),
    "PageFrameCss must own the 8/4 split grid"
  )
  assert.ok(!/flex:\s*0\s*0\s*\d+px/.test(PageFrameCss), "PageFrameCss must not carry a fixed px flex-basis")
  assert.ok(!/width:\s*(328|340|264)px/.test(PageFrameCss), "PageFrameCss must not carry a fixed px rail/detail width")
})
test("the frame footer wraps and shrinks at narrow widths", () => {
  // Engine@390 (F-V27-01): the two nowrap footer labels overflowed the frame
  // box (right label ended at x=409 vs a 390 frame). A Scene cannot measure
  // computed layout, so pin the narrow-width rule the fix relies on.
  assert.ok(/.page-frame-footer\s*\{[^}]*flex-wrap:\s*wrap/.test(PageFrameCss), "frame footer must wrap at narrow widths")
  assert.ok(/.page-frame-footer-text\s*\{[^}]*text-overflow:\s*ellipsis/.test(PageFrameCss), "frame footer text must ellipsize")
})


