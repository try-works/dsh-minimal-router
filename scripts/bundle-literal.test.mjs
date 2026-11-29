import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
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
