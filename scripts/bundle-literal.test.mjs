import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// Run 27 (R-27-03): the rail is laid out by the frame grid, never by a px
// basis. The built client bundle must therefore carry none of the fixed
// rail/detail bases. We assert the bases (and the old flex bases), NOT the
// bare "760px" string, because the @media (max-width: 760px) breakpoint
// legitimately contains that substring.
const root = join(dirname(fileURLToPath(import.meta.url)), "..")

test("the built client bundle carries no fixed rail width", () => {
  const bundle = readFileSync(join(root, "packages/plugin/client/index.js"), "utf8")
  for (const literal of ["flex: 0 0 328px", "flex: 0 0 760px", "width: 328px", "width: 340px", "width: 264px"]) {
    assert.ok(!bundle.includes(literal), `bundle must not contain ${JSON.stringify(literal)}`)
  }
})

// Run 28 (R-28-01/02/03) + Run 34 P1: the bundle carries the canonical token
// table verbatim and none of the router's forbidden raw literals. The forbidden
// literals are router-specific (the deleted #E3E3E1 hairline, the blue-tinted
// #F0F0EE row line, the retired 12px modal radius and 30px display alias, the
// renamed radius tokens, the 5px chip and the font shorthand), so the vendor CSS
// bundled alongside cannot trip them.
test("the built client bundle carries token definitions and no forbidden router literal", () => {
  const bundle = readFileSync(join(root, "packages/plugin/client/index.js"), "utf8")
  for (const literal of [
    "--color-line-rule: #EAEAEA",
    "--color-line-panel: #DFDFDD",
    "--color-line-field: #DFDFDD",
    "--text-title: 20px",
    "--text-meta: 12px",
    "--container-control-sm: 24px",
    "--container-control-md: 30px",
    "--container-control-lg: 38px",
    "--container-row: 44px",
    "--radius-chip: 4px",
    "--radius-round: 50%",
    "--radius-pill: 999px",
    "--color-disabled: #D6D6D3",
    "--color-meta: #5F5F5F",
    "--tracking-caps: 0.06em",
    "[data-control]:focus-visible",
    // P5: every sheet is injected once per document through the one injector.
    "injectRouterSheet",
    'data-router-sheet'
  ]) {
    assert.ok(bundle.includes(literal), `bundle must carry token definition ${JSON.stringify(literal)}`)
  }
  for (const literal of [
    "#E3E3E1",
    "#F0F0EE",
    "var(--hairline)",
    "--hairline:",
    // P5 retired the pre-P1 aliases: not one may survive in the bundle.
    "--row-line:",
    "--muted-label:",
    "--type-meta-size:",
    "--control-md:",
    "data-router-recipes",
    "--radius-modal",
    "--type-display-size",
    "--radius-button:",
    "--radius-large:",
    "font:12px/18px",
    'borderRadius: "5px"',
    'borderRadius: "999px"'
  ]) {
    assert.ok(!bundle.includes(literal), `bundle must not contain the router's forbidden ${JSON.stringify(literal)}`)
  }
})

test("the built client bundle carries the stamped client build id equal to lib/build-id.js", () => {
  const artifact = join(root, "packages/plugin/lib/build-id.js")
  assert.ok(existsSync(artifact), "build-id.js must be committed before the bundle can be stamped")
  const committed = readFileSync(artifact, "utf8")
  const match = /export const buildId = "([0-9a-f]{64})"/.exec(committed)
  assert.ok(match, "build-id.js must export a 64-hex buildId")
  const bundle = readFileSync(join(root, "packages/plugin/client/index.js"), "utf8")
  assert.ok(bundle.includes(match[1]), "the bundle must carry the stamped client build id")
})
