import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Run 28 (T-033) design-token guards. These read the four CSS sources as text
 * (like scripts/bundle-literal.test.mjs) so a raw hairline hex or raw radius
 * literal is a test failure, not a computed-style surprise. The four sources are
 * the strings emitted verbatim into <style> by the shell and pages: PageFrameCss
 * (PageFrame.ts), EvidenceContentCss (EvidencePages.ts), ScopeStyle + inline
 * chips/editor (Overview.ts) and ShellCss (RouterPage.ts). tokens.ts is the
 * single definition site, so it is read separately.
 */
const srcDir = dirname(fileURLToPath(import.meta.url))
const read = (rel: string): string => readFileSync(join(srcDir, rel), "utf8")

const tokensText = read("tokens.ts")
const SOURCES: Readonly<Record<string, string>> = {
  "PageFrame.ts": read("PageFrame.ts"),
  "EvidencePages.ts": read("EvidencePages.ts"),
  "Overview.ts": read("Overview.ts"),
  "RouterPage.ts": read("../../plugin/client/RouterPage.ts")
}

// R-28-03 (P1): one hairline value per role, no near-duplicate grey.
test("one hairline value per role; no near-duplicate grey", () => {
  assert.ok(!tokensText.includes("--hairline:"), "tokens.ts must not declare --hairline")
  assert.ok(!tokensText.includes("#E3E3E1"), "tokens.ts must not carry #E3E3E1")
  assert.ok(!tokensText.includes("#F0F0EE"), "tokens.ts must not carry the blue-tinted #F0F0EE")
  assert.ok(tokensText.includes("--row-line: #F0F0F0"), "tokens.ts must define --row-line: #F0F0F0")
  assert.ok(tokensText.includes("--disabled: #D6D6D3"), "tokens.ts must define --disabled: #D6D6D3")
  for (const [name, text] of Object.entries(SOURCES)) {
    assert.ok(!text.includes("var(--hairline)"), `${name} must not reference the deleted var(--hairline)`)
    assert.ok(!text.includes("#E3E3E1"), `${name} must not carry #E3E3E1`)
    assert.ok(!text.includes("#F0F0EE"), `${name} must not carry #F0F0EE`)
  }
})

// R-28-03 (P1): the disabled dashed chip uses canonical #D6D6D3, not --stroke.
test("the disabled chip uses --disabled #D6D6D3", () => {
  assert.ok(
    SOURCES["EvidencePages.ts"].includes('const DISABLED = "var(--disabled)"'),
    "EvidencePages.ts DISABLED must point at var(--disabled), not var(--stroke)"
  )
})
