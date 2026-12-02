import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Run 28 (T-033) design-token guards. These read the router sources as text
 * (like scripts/bundle-literal.test.mjs) so a raw hairline hex or raw radius
 * literal is a test failure, not a computed-style surprise. The six sources are
 * the strings emitted verbatim into <style> by the shell and pages: PageFrameCss
 * (PageFrame.ts), EvidenceContentCss (EvidencePages.ts), ScopeStyle + inline
 * chips/editor (Overview.ts), the settings-row styles (SettingsPages.ts), ShellCss
 * (RouterPage.ts) and the DSH Settings section (index.ts). tokens.ts is the
 * single definition site, read separately.
 */
const srcDir = dirname(fileURLToPath(import.meta.url))
const read = (rel: string): string => readFileSync(join(srcDir, rel), "utf8")

const tokensText = read("tokens.ts")
const SOURCES: Readonly<Record<string, string>> = {
  "PageFrame.ts": read("PageFrame.ts"),
  "EvidencePages.ts": read("EvidencePages.ts"),
  "Overview.ts": read("Overview.ts"),
  "SettingsPages.ts": read("SettingsPages.ts"),
  "RouterPage.ts": read("../../plugin/client/RouterPage.ts"),
  "index.ts": read("../../plugin/client/index.ts")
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

// R-25-06 (P1): tokens only, no literal colour. SettingsPages.ts is the first
// page shipped under this rule (spec boards 13/14); the five earlier sources are
// already token-clean, so one rule covers all six.
const RAW_HEX = /#[0-9A-Fa-f]{3,8}\b/g

test("no router source carries a raw hex colour", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    const hits = Array.from(text.matchAll(RAW_HEX), (m) => m[0])
    assert.deepEqual(hits, [], `${name} carries raw colour ${hits.join(", ")} — use a var(--token) from tokens.ts`)
  }
})

// Run 25: the two spec boards (12L3-0 / 12L4-0) name the row-error red #B4261A;
// tokens.ts carried the canonical-D2 #B42318. The token moved to the spec so the
// page and the contract cannot disagree. Pinned here so it cannot drift back.
test("tokens.ts carries the Run 25 row-error red", () => {
  assert.ok(tokensText.includes("--danger: #B4261A"), "tokens.ts must define --danger: #B4261A (spec boards 13/14)")
  assert.ok(!tokensText.includes("#B42318"), "tokens.ts must not keep the old #B42318")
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

test("every radius in the router sources resolves to a named --radius-* token", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const pattern of RAW_RADIUS) {
      assert.ok(!pattern.test(text), `${name} carries a raw radius matching ${pattern}`)
    }
  }
})

// R-28-02 (P2): the canonical radius roles are named in tokens.ts and wired.
// --radius-pill (999px, the switch track capsule) is a shape token like round,
// re-added in the repair pass because the Settings section genuinely needs it.
test("tokens.ts names the canonical radius roles", () => {
  const roles = {
    "--radius-chip": "4px",
    "--radius-input": "6px",
    "--radius-card": "8px",
    "--radius-popover": "10px",
    "--radius-modal": "12px",
    "--radius-round": "50%",
    "--radius-pill": "999px"
  }
  for (const [name, value] of Object.entries(roles)) {
    assert.ok(tokensText.includes(`${name}: ${value}`), `tokens.ts must name ${name}: ${value}`)
  }
  // The five roles the sources consume must be wired. --radius-modal is the
  // canonical frame/modal step (12px); no router surface renders a frame or
  // modal yet, so it is named but not reference-checked.
  for (const name of ["--radius-chip", "--radius-input", "--radius-card", "--radius-popover", "--radius-round", "--radius-pill"]) {
    assert.ok(sourceText.includes(`var(${name})`), `a CSS source must reference ${name}`)
  }
})

// F-28-03: the settings popover must expose a class attribute the shell selector
// can match. React renders className as a lowercase classname attribute on custom
// elements, so .router-shell-settings never matched and the panel computed 0px.
test("the settings popover exposes a class the shell radius selector matches", () => {
  const rp = SOURCES["RouterPage.ts"]
  assert.ok(rp.includes('class: "router-shell-settings"'), "ui-popover-content must use class=, not className=")
  assert.ok(
    /\.router-shell-settings\s*\{[^}]*border-radius:\s*var\(--radius-popover\)/.test(rp),
    ".router-shell-settings must resolve to --radius-popover (10px)"
  )
})

// R-28-01 (P3): the type scale. A CLOSED set (DEC-28-05): six canonical steps
// plus eight named dense-role exceptions — no ranges, no raw px.
const TYPE_SCALE_STEPS = [
  "--type-display-size",
  "--type-title-size",
  "--type-sentence-size",
  "--type-body-size",
  "--type-small-size",
  "--type-meta-size"
]
const TYPE_EXCEPTION_SIZES = [
  "--type-kpi-size",
  "--type-detail-size",
  "--type-table-name-size",
  "--type-caption-size",
  "--type-mono-meta-size",
  "--type-mono-sub-size",
  "--type-mono-fine-size",
  "--type-ceiling-size"
]
const TYPE_SIZES = [...TYPE_SCALE_STEPS, ...TYPE_EXCEPTION_SIZES]
const TYPE_LINES = TYPE_SIZES.map((name) => name.replace("-size", "-line"))

const RAW_FONT_SIZE = [
  /font-size:\s*\d+(\.\d+)?px/,
  /fontSize:\s*["']\d+(\.\d+)?px["']/,
  /font:\s*\d+(\.\d+)?px/
]
const RAW_LINE_HEIGHT = [
  /line-height:\s*\d+(\.\d+)?px/,
  /lineHeight:\s*["']\d+(\.\d+)?px["']/
]

const varRefs = (text: string, suffix: "-size" | "-line"): Set<string> => {
  const refs = new Set<string>()
  for (const m of text.matchAll(new RegExp(`var\\((--type-[a-z-]+-\\w+)\\)`, "g"))) {
    if (m[1].endsWith(suffix)) refs.add(m[1])
  }
  return refs
}

test("the router sources carry no raw font-size outside the named type scale", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const pattern of RAW_FONT_SIZE) {
      assert.ok(!pattern.test(text), `${name} carries a raw font-size matching ${pattern}`)
    }
  }
  // Closed set: every referenced --type-*-size token must be a named step.
  for (const text of Object.values(SOURCES)) {
    for (const ref of varRefs(text, "-size")) {
      assert.ok(TYPE_SIZES.includes(ref), `unknown size token ${ref}`)
    }
  }
})

test("the router sources carry no raw line-height outside the named type scale", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const pattern of RAW_LINE_HEIGHT) {
      assert.ok(!pattern.test(text), `${name} carries a raw line-height matching ${pattern}`)
    }
  }
  // Closed set: every referenced --type-*-line token must be a named step.
  for (const text of Object.values(SOURCES)) {
    for (const ref of varRefs(text, "-line")) {
      assert.ok(TYPE_LINES.includes(ref), `unknown line token ${ref}`)
    }
  }
})

test("tokens.ts names the six canonical type steps", () => {
  const steps = {
    "--type-display-size": "30px",
    "--type-title-size": "20px",
    "--type-sentence-size": "19px",
    "--type-body-size": "14px",
    "--type-small-size": "13px",
    "--type-meta-size": "12px"
  }
  for (const [name, value] of Object.entries(steps)) {
    assert.ok(tokensText.includes(`${name}: ${value}`), `tokens.ts must name ${name}: ${value}`)
  }
})
