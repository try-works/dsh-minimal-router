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
const sourceText = Object.values(SOURCES).join("\n")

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

// R-28-02 (P2): every raw radius in the four sources resolves to a named token.
const RAW_RADIUS = [
  /border-radius:\s*\d+(\.\d+)?px/,
  /borderRadius:\s*["']\d+(\.\d+)?px["']/,
  /border-radius:\s*50%/,
  /borderRadius:\s*["']50%["']/
]

test("every radius in the four CSS sources resolves to a named --radius-* token", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const pattern of RAW_RADIUS) {
      assert.ok(!pattern.test(text), `${name} carries a raw radius matching ${pattern}`)
    }
  }
})

// R-28-02 (P2): the six canonical radius roles are named in tokens.ts and wired.
test("tokens.ts names the six canonical radius roles", () => {
  const roles = {
    "--radius-chip": "4px",
    "--radius-input": "6px",
    "--radius-card": "8px",
    "--radius-popover": "10px",
    "--radius-modal": "12px",
    "--radius-round": "50%"
  }
  for (const [name, value] of Object.entries(roles)) {
    assert.ok(tokensText.includes(`${name}: ${value}`), `tokens.ts must name ${name}: ${value}`)
  }
  // The five roles the sources consume must be wired. --radius-modal is the
  // canonical frame/modal step (12px); no router surface renders a frame or
  // modal yet, so it is named but not reference-checked.
  for (const name of ["--radius-chip", "--radius-input", "--radius-card", "--radius-popover", "--radius-round"]) {
    assert.ok(sourceText.includes(`var(${name})`), `a CSS source must reference ${name}`)
  }
})
