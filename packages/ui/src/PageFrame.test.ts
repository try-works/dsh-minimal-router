import assert from "node:assert/strict"
import { test } from "node:test"
import { EvidenceContentCss } from "./EvidencePages.ts"
import { PageFrameCss } from "./PageFrame.ts"

/**
 * Run 34 P3 (F-34-09, F-34-20, F-34-21): the approved source is Paper p-1A-0
 * board 13RT-0 "S · Page skeleton — one frame for seven tabs". The frame owns
 * the gutter, the content width, the ONE inter-child gap and the ONE footer
 * slot; no page owns a frame, a gutter, a width, a block margin between units
 * or a viewport subtraction.
 *
 * Run 27 (R-27-02) kept the content CSS from re-introducing a frame; this file
 * now also pins the P3 contract the skeleton states (F-34-20, F-34-21).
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
  for (const literal of ["padding: var(--container-gutter)", "max-width: var(--container-page)"]) {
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

/* ── F-34-20 · one gap, declared once, on the frame ──────────────────────── */

test("the frame declares the one inter-child gap and collapses it at 760", () => {
  const collapsed = PageFrameCss.replace(/\s+/g, " ")
  assert.match(collapsed, /\.page-frame \{[^}]*gap: var\(--spacing-7\)/, "the frame's one gap is the 28px scale step")
  // P8 (ui-review blocker 1): the narrow rule needs the frame's own attribute to
  // outrank the panel recipe's edge, so the selector is .page-frame[data-page-frame].
  assert.match(collapsed, /@media \(max-width: 760px\)[\s\S]*\.page-frame(?:\[data-page-frame\])? \{[^}]*gap: var\(--spacing-5\)/, "the same gap is the 20px scale step below 760")
  // One gap per frame rule: a second gap in the same rule would be a second
  // contract, and the footer must not introduce a third block rhythm.
  const frameRule = /\.page-frame \{([^}]*)\}/.exec(collapsed)
  assert.ok(frameRule !== null, "the frame rule exists")
  assert.equal([...frameRule[1].matchAll(/gap:/g)].length, 1, "the frame declares exactly one inter-child gap")
  const footerRule = /\.page-frame-footer \{([^}]*)\}/.exec(collapsed)
  assert.ok(footerRule !== null, "the frame footer rule exists")
  assert.equal([...footerRule[1].matchAll(/gap:/g)].length, 0, "the footer adds no gap of its own; the action cluster carries it")
})

/* ── F-34-21 · the fold is the shell's flex column, not a subtraction ────── */

test("the frame carries no viewport subtraction and no hardcoded tab-bar height", () => {
  assert.ok(!/calc\(\s*100(vh|dvh)\s*-\s*\d+px\s*\)/.test(PageFrameCss), "the frame must not subtract a literal from the viewport")
  assert.ok(!/\b44px\b/.test(PageFrameCss), "the frame must not carry the retired 44px tab-bar height")
  const frame = /\.page-frame \{([^}]*)\}/.exec(PageFrameCss.replace(/\s+/g, " "))
  assert.ok(frame !== null, "the frame rule exists")
  // Owner, 2026-12-04: the card hugs its content. A growing frame paints the card
  // to the fold (or past it), which the boards never draw.
  assert.match(frame[0], /flex: 0 0 auto/, "the frame hugs its content instead of growing to the fold")
  assert.ok(!/flex: 1 0 auto/.test(frame[0]), "the frame must not grow into the shell's content column")
  assert.match(frame[0], /min-height: 0/, "the frame's min-height is 0 so the column owns the fold")
})

/* ── the footer slot ─────────────────────────────────────────────────────── */

test("the frame footer is one hairline and one action cluster, never a status bar", () => {
  const collapsed = PageFrameCss.replace(/\s+/g, " ")
  assert.match(collapsed, /\.page-frame-footer \{[^}]*border-top: 1px solid/, "the footer is one hairline")
  assert.match(collapsed, /\.page-frame-footer \{[^}]*margin-top: auto/, "the footer sits at the end of the frame")
  assert.match(collapsed, /\.page-frame-footer-actions \{[^}]*justify-content: end/, "the action cluster is right aligned")
  assert.match(collapsed, /\.page-frame-footer-actions \{[^}]*flex-wrap: wrap/, "the action cluster wraps at 390")
  assert.ok(!PageFrameCss.includes("page-frame-footer-text"), "no status text role survives in the footer")
})