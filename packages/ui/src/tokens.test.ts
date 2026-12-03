import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Run 34 (T-039) P1 design-token guards.
 *
 * The approved source of truth is the Paper design-system board
 * p-1A-0 / 13RR-0 "T · Tokens" (Run 34, approved 2026-12-03). P1 makes that
 * table the canonical `:root` in tokens.ts and keeps every pre-P1 name the
 * seven pages consume as an alias that resolves to a role, so no page changes
 * in this phase (the aliases are removed in P3/P5, each group naming its phase).
 *
 * These guards read the router sources as text (like scripts/bundle-literal.test.mjs)
 * so a raw hairline hex, a raw radius or an undeclared var() is a test failure,
 * not a computed-style surprise.
 */
const srcDir = dirname(fileURLToPath(import.meta.url))
const read = (rel: string): string => readFileSync(join(srcDir, rel), "utf8")

const tokensText = read("tokens.ts")
const SOURCES: Readonly<Record<string, string>> = {
  "PageFrame.ts": read("PageFrame.ts"),
  "StateComponent.ts": read("StateComponent.ts"),
  "EvidencePages.ts": read("EvidencePages.ts"),
  "Overview.ts": read("Overview.ts"),
  "SettingsPages.ts": read("SettingsPages.ts"),
  "RouterPage.ts": read("../../plugin/client/RouterPage.ts"),
  "index.ts": read("../../plugin/client/index.ts")
}
const sourceText = Object.values(SOURCES).join("\n")

/* ── the approved table, transcribed from board 13RR-0 ───────────────────── */

// §01 colour roles — 12, one value each.
const COLOUR_ROLES: Readonly<Record<string, string>> = {
  "--color-bg": "#FFFFFF",
  "--color-surface": "#FAFAF9",
  "--color-subtle": "#F2F2F0",
  "--color-ink": "#111111",
  "--color-body": "#333333",
  "--color-meta": "#5F5F5F",
  "--color-placeholder": "#AAAAAA",
  "--color-disabled": "#D6D6D3",
  "--color-danger": "#B4261A",
  "--color-line-rule": "#EAEAEA",
  "--color-line-panel": "#DFDFDD",
  "--color-line-field": "#DFDFDD"
}

// §01 the three hairlines are three roles even where two share a value.
const HAIRLINES: Readonly<Record<string, string>> = {
  "--color-line-rule": "#EAEAEA",
  "--color-line-panel": "#DFDFDD",
  "--color-line-field": "#DFDFDD"
}

// §02 six canonical steps + four dense exceptions, each a size/line/tracking triple.
type Step = { readonly size: string; readonly line: string; readonly tracking: string }
const TYPE_STEPS: Readonly<Record<string, Step>> = {
  display: { size: "30px", line: "34px", tracking: "-0.02em" },
  title: { size: "20px", line: "24px", tracking: "-0.01em" },
  sentence: { size: "19px", line: "24px", tracking: "-0.012em" },
  body: { size: "14px", line: "20px", tracking: "0em" },
  label: { size: "13px", line: "18px", tracking: "0em" },
  meta: { size: "12px", line: "16px", tracking: "0em" },
  kpi: { size: "18px", line: "22px", tracking: "-0.01em" },
  detail: { size: "17px", line: "22px", tracking: "-0.01em" },
  caption: { size: "10.5px", line: "14px", tracking: "0.01em" },
  caps: { size: "9.5px", line: "12px", tracking: "0.06em" }
}

// §02 the tracking names: five on the board + caption (see the census test).
const TRACKING: Readonly<Record<string, string>> = {
  "--tracking-none": "0em",
  "--tracking-snug": "-0.01em",
  "--tracking-sentence": "-0.012em",
  "--tracking-tight": "-0.02em",
  "--tracking-caption": "0.01em",
  "--tracking-caps": "0.06em"
}

// §03 a 4px base, eight steps.
const SPACING: Readonly<Record<string, string>> = {
  "--spacing-1": "4px",
  "--spacing-2": "8px",
  "--spacing-3": "12px",
  "--spacing-4": "16px",
  "--spacing-5": "20px",
  "--spacing-6": "24px",
  "--spacing-7": "28px",
  "--spacing-8": "32px"
}

// §04 four corner radii + two shape tokens.
const RADII: Readonly<Record<string, string>> = {
  "--radius-chip": "4px",
  "--radius-input": "6px",
  "--radius-card": "8px",
  "--radius-popover": "10px",
  "--radius-pill": "999px",
  "--radius-round": "50%"
}

// §05 three control heights + one row height.
// (Run 34 P3 adds the shell header's measured height below, with ELEVATION.)
const CONTROL_HEIGHTS: Readonly<Record<string, string>> = {
  "--container-control-sm": "24px",
  "--container-control-md": "30px",
  "--container-control-lg": "38px",
  "--container-row": "44px"
}

// §03/§05 page geometry.
const CONTAINERS: Readonly<Record<string, string>> = {
  "--container-page": "1180px",
  "--container-gutter": "32px",
  "--container-gutter-sm": "20px",
  "--container-measure": "720px"
}
const BREAKPOINTS: Readonly<Record<string, string>> = {
  "--breakpoint-sm": "760px",
  "--breakpoint-md": "1100px",
  "--breakpoint-lg": "1440px"
}

// §04 elevation has no Paper token namespace: declared once as CSS variables.
const ELEVATION: Readonly<Record<string, string>> = {
  "--elevation-flat": "none",
  "--elevation-popover": "0 8px 24px rgba(17,17,17,.10)"
}

const FONTS: Readonly<Record<string, string>> = {
  "--font-prose": '"Geist", "Inter", system-ui, sans-serif',
  "--font-ui": '"Inter", system-ui, sans-serif',
  "--font-mono": '"Geist Mono", ui-monospace, monospace'
}

// Run 34 P3: the shell header's measured height (DEC-34-05) is an
// implementation token, like the elevation pair — the Paper token table has no
// shell geometry namespace, and no page reads it (the shell column owns the fold).
const SHELL: Readonly<Record<string, string>> = {
  "--shell-header": "59px"
}

const CANONICAL: Readonly<Record<string, string>> = {
  ...COLOUR_ROLES,
  ...FONTS,
  ...Object.fromEntries(Object.entries(TYPE_STEPS).map(([step, spec]) => ["--text-" + step, spec.size])),
  ...Object.fromEntries(Object.entries(TYPE_STEPS).map(([step, spec]) => ["--leading-" + step, spec.line])),
  ...TRACKING,
  ...SPACING,
  ...CONTAINERS,
  ...CONTROL_HEIGHTS,
  ...RADII,
  ...BREAKPOINTS,
  ...ELEVATION,
  ...SHELL
}

// The pre-P1 names the pages consume, each resolving to the role it becomes.
// P3 = page CSS unification (colour, control heights); P5 = CSS hygiene (type).
const ALIASES: Readonly<Record<string, string>> = {
  "--bg": "--color-bg",
  "--surface": "--color-surface",
  "--subtle": "--color-subtle",
  "--ink": "--color-ink",
  "--body": "--color-body",
  "--body-2": "--color-body",
  "--muted": "--color-meta",
  "--muted-label": "--color-meta",
  "--muted-label-2": "--color-body",
  "--meta": "--color-meta",
  "--dim": "--color-meta",
  "--placeholder": "--color-placeholder",
  "--disabled": "--color-disabled",
  "--danger": "--color-danger",
  "--stroke": "--color-line-panel",
  "--line": "--color-line-field",
  "--row-line": "--color-line-rule",
  "--text-eyebrow": "--color-meta",
  "--text-note": "--color-meta",
  "--type-title-size": "--text-title",
  "--type-title-line": "--leading-title",
  "--type-sentence-size": "--text-sentence",
  "--type-sentence-line": "--leading-sentence",
  "--type-body-size": "--text-body",
  "--type-body-line": "--leading-body",
  "--type-small-size": "--text-label",
  "--type-small-line": "--leading-label",
  "--type-meta-size": "--text-meta",
  "--type-meta-line": "--leading-meta",
  "--type-kpi-size": "--text-kpi",
  "--type-kpi-line": "--leading-kpi",
  "--type-detail-size": "--text-detail",
  "--type-detail-line": "--leading-detail",
  "--type-table-name-size": "--text-label",
  "--type-table-name-line": "--leading-label",
  "--type-caption-size": "--text-caption",
  "--type-caption-line": "--leading-caption",
  "--type-mono-meta-size": "--text-caption",
  "--type-mono-meta-line": "--leading-caption",
  "--type-mono-sub-size": "--text-caps",
  "--type-mono-sub-line": "--leading-caps",
  "--type-mono-fine-size": "--text-caps",
  "--type-mono-fine-line": "--leading-caps",
  "--type-ceiling-size": "--text-kpi",
  "--type-ceiling-line": "--leading-kpi",
  "--control-sm": "--container-control-sm",
  "--control-md": "--container-control-md",
  "--control-lg": "--container-control-lg"
}

const ALIAS_GROUPS = {
  colour: "/* P3 removes — colour aliases (board §01) */",
  type: "/* P5 removes — type aliases (board §02) */",
  control: "/* P3 removes — control-height aliases (board §05) */"
} as const

const COLOUR_ALIASES = Object.keys(ALIASES).filter((name) => !name.startsWith("--type-") && !name.startsWith("--control-"))
const TYPE_ALIASES = Object.keys(ALIASES).filter((name) => name.startsWith("--type-"))
const CONTROL_ALIASES = Object.keys(ALIASES).filter((name) => name.startsWith("--control-"))

/** The declarations between RouterTokensCss and RouterRecipesCss, one per line. */
const declarations = (): Map<string, string> => {
  const start = tokensText.indexOf("export const RouterTokensCss")
  assert.ok(start >= 0, "tokens.ts must export RouterTokensCss")
  const end = tokensText.indexOf("export const RouterRecipesCss")
  const block = end > start ? tokensText.slice(start, end) : tokensText.slice(start)
  const map = new Map<string, string>()
  for (const match of block.matchAll(/^\s*(--[a-z0-9-]+):\s*([^;]+);/gm)) {
    assert.ok(!map.has(match[1]), "token " + match[1] + " is declared twice")
    map.set(match[1], match[2].trim())
  }
  return map
}
const TOKENS = declarations()

test("P1 · tokens.ts exports the canonical block and the recipes sheet, in that order", () => {
  const start = tokensText.indexOf("export const RouterTokensCss")
  const end = tokensText.indexOf("export const RouterRecipesCss")
  assert.ok(start >= 0, "tokens.ts must export RouterTokensCss")
  assert.ok(end > start, "tokens.ts must export RouterRecipesCss after RouterTokensCss (F-34-10: one sheet per document)")
})

/* ── §01 colour ──────────────────────────────────────────────────────────── */

// R-34-04 (P1): one value per colour role, the table from board §01.
test("P1 · colour roles are the twelve approved roles with their single value", () => {
  for (const [name, value] of Object.entries(COLOUR_ROLES)) {
    assert.equal(TOKENS.get(name), value, "tokens.ts must declare " + name + ": " + value)
  }
  const colourTokens = [...TOKENS.keys()].filter((name) => name.startsWith("--color-"))
  assert.deepEqual(colourTokens.sort(), Object.keys(COLOUR_ROLES).sort(), "the colour role set is closed at twelve")
})

// F-34-01 (P1): the three hairline roles are three tokens, and each pre-P1
// name resolves to the role the board assigns it.
test("P1 · the three hairlines are three roles wired through the legacy names", () => {
  for (const [name, value] of Object.entries(HAIRLINES)) {
    assert.equal(TOKENS.get(name), value, "tokens.ts must declare " + name + ": " + value)
  }
  assert.notEqual(TOKENS.get("--color-line-rule"), TOKENS.get("--color-line-field"), "the row rule and the field edge are different roles")
  assert.equal(TOKENS.get("--row-line"), "var(--color-line-rule)", "--row-line must resolve to the row/table rule role")
  assert.equal(TOKENS.get("--stroke"), "var(--color-line-panel)", "--stroke must resolve to the panel/chip edge role")
  assert.equal(TOKENS.get("--line"), "var(--color-line-field)", "--line must resolve to the field border role")
  // The pre-P1 names are still what the six sources use, so no page changed.
  assert.ok(sourceText.includes("var(--row-line)"), "pages must keep consuming var(--row-line) in P1")
  assert.ok(sourceText.includes("var(--stroke)"), "pages must keep consuming var(--stroke) in P1")
  assert.ok(sourceText.includes("var(--line)"), "pages must keep consuming var(--line) in P1")
})

// R-28-03 (P1), carried forward: no near-duplicate hairline grey exists.
test("one hairline value per role; no near-duplicate grey", () => {
  assert.ok(!tokensText.includes("--hairline:"), "tokens.ts must not declare --hairline")
  assert.ok(!tokensText.includes("#E3E3E1"), "tokens.ts must not carry #E3E3E1")
  assert.ok(!tokensText.includes("#F0F0EE"), "tokens.ts must not carry the blue-tinted #F0F0EE")
  assert.ok(!tokensText.includes("#F0F0F0"), "tokens.ts must not carry the retired row-line grey #F0F0F0")
  for (const [name, text] of Object.entries(SOURCES)) {
    assert.ok(!text.includes("var(--hairline)"), name + " must not reference the deleted var(--hairline)")
    assert.ok(!text.includes("#E3E3E1"), name + " must not carry #E3E3E1")
    assert.ok(!text.includes("#F0F0EE"), name + " must not carry #F0F0EE")
    assert.ok(!text.includes("#F0F0F0"), name + " must not carry the retired #F0F0F0 hairline")
  }
})

// Run 25: the two spec boards (12L3-0 / 12L4-0) name the row-error red #B4261A.
test("tokens.ts carries the Run 25 row-error red", () => {
  assert.equal(TOKENS.get("--color-danger"), "#B4261A", "the danger role keeps the Run 25 red")
  assert.equal(TOKENS.get("--danger"), "var(--color-danger)", "--danger must resolve to the danger role")
  assert.ok(!tokensText.includes("#B42318"), "tokens.ts must not keep the old #B42318")
})

// R-28-03 (P1): the disabled dashed chip uses canonical #D6D6D3, not --stroke.
test("the disabled chip uses --disabled #D6D6D3", () => {
  assert.equal(TOKENS.get("--color-disabled"), "#D6D6D3")
  assert.ok(
    SOURCES["EvidencePages.ts"].includes('const DISABLED = "var(--disabled)"'),
    "EvidencePages.ts DISABLED must point at var(--disabled), not var(--stroke)"
  )
})

// R-25-06 (P1): tokens only, no literal colour in any page source.
const RAW_HEX = /#[0-9A-Fa-f]{3,8}\b/g

test("no router source carries a raw hex colour", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    const hits = Array.from(text.matchAll(RAW_HEX), (match) => match[0])
    assert.deepEqual(hits, [], name + " carries raw colour " + hits.join(", ") + " — use a var(--token) from tokens.ts")
  }
})

/* ── §02 type ────────────────────────────────────────────────────────────── */

// F-34-02 / F-34-05 / F-34-14 (P1): every type role is a size/line/tracking
// triple, and the ten steps are a closed set.
test("P1 · the type table pins size, line and tracking for six canonical and four dense steps", () => {
  for (const [step, spec] of Object.entries(TYPE_STEPS)) {
    assert.equal(TOKENS.get("--text-" + step), spec.size, step + " size")
    assert.equal(TOKENS.get("--leading-" + step), spec.line, step + " line")
    const trackingRefs = Object.entries(TRACKING).filter(([, value]) => value === spec.tracking).map(([name]) => name)
    assert.equal(trackingRefs.length, 1, spec.tracking + " must be declared by exactly one tracking token")
  }
  const isStep = (prefix: string) => (name: string): boolean =>
    name.startsWith(prefix) && TYPE_STEPS[name.slice(prefix.length)] !== undefined
  const sizeTokens = [...TOKENS.keys()].filter(isStep("--text-"))
  assert.deepEqual(sizeTokens.sort(), Object.keys(TYPE_STEPS).map((step) => "--text-" + step).sort(), "the type size set is closed at ten")
  const lineTokens = [...TOKENS.keys()].filter(isStep("--leading-"))
  assert.deepEqual(lineTokens.sort(), Object.keys(TYPE_STEPS).map((step) => "--leading-" + step).sort(), "the line set is closed at ten")
  assert.deepEqual([...TOKENS.keys()].filter((name) => name.startsWith("--tracking-")).sort(), Object.keys(TRACKING).sort(), "the tracking set is closed")
})

// R-28-01 (P3), carried forward: no raw font-size/line-height outside the scale.
const typeRefs = (text: string): Set<string> => {
  const refs = new Set<string>()
  for (const match of text.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
    const name = match[1]
    const step = name.startsWith("--text-") ? name.slice("--text-".length) : name.startsWith("--leading-") ? name.slice("--leading-".length) : null
    if (name.startsWith("--type-") || (step !== null && TYPE_STEPS[step] !== undefined)) refs.add(name)
  }
  return refs
}
const TYPE_SIZE_TOKENS = new Set([
  ...Object.keys(TYPE_STEPS).map((step) => "--text-" + step),
  ...Object.keys(ALIASES).filter((name) => name.startsWith("--type-") && name.endsWith("-size"))
])
const TYPE_LINE_TOKENS = new Set([
  ...Object.keys(TYPE_STEPS).map((step) => "--leading-" + step),
  ...Object.keys(ALIASES).filter((name) => name.startsWith("--type-") && name.endsWith("-line"))
])

const RAW_FONT_SIZE = [
  /font-size:\s*\d+(\.\d+)?px/,
  /fontSize:\s*["']\d+(\.\d+)?px["']/,
  /font:\s*\d+(\.\d+)?px/
]
const RAW_LINE_HEIGHT = [
  /line-height:\s*\d+(\.\d+)?px/,
  /lineHeight:\s*["']\d+(\.\d+)?px["']/
]

test("the router sources carry no raw font-size outside the named type scale", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const pattern of RAW_FONT_SIZE) {
      assert.ok(!pattern.test(text), name + " carries a raw font-size matching " + pattern)
    }
    for (const ref of typeRefs(text)) {
      assert.ok(TYPE_SIZE_TOKENS.has(ref) || TYPE_LINE_TOKENS.has(ref), name + " references unknown type token " + ref)
    }
  }
})

test("the router sources carry no raw line-height outside the named type scale", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const pattern of RAW_LINE_HEIGHT) {
      assert.ok(!pattern.test(text), name + " carries a raw line-height matching " + pattern)
    }
  }
})

test("tokens.ts names the six canonical type steps", () => {
  const steps: Readonly<Record<string, readonly [string, string]>> = {
    "--text-display": ["30px", "34px"],
    "--text-title": ["20px", "24px"],
    "--text-sentence": ["19px", "24px"],
    "--text-body": ["14px", "20px"],
    "--text-label": ["13px", "18px"],
    "--text-meta": ["12px", "16px"]
  }
  for (const [name, pair] of Object.entries(steps)) {
    assert.equal(TOKENS.get(name), pair[0], "tokens.ts must name " + name + ": " + pair[0])
    assert.equal(TOKENS.get(name.replace("--text-", "--leading-")), pair[1], "tokens.ts must name the matching line")
  }
})

/* ── §03 spacing · §04 radii · §05 controls · geometry ───────────────────── */

// F-34-05 (P1): spacing comes from the scale, never a one-off margin.
test("P1 · the spacing scale is the eight approved steps and nothing else", () => {
  for (const [name, value] of Object.entries(SPACING)) {
    assert.equal(TOKENS.get(name), value, "tokens.ts must declare " + name + ": " + value)
  }
  assert.deepEqual([...TOKENS.keys()].filter((name) => name.startsWith("--spacing-")).sort(), Object.keys(SPACING).sort(), "the spacing set is closed at eight")
})

// R-28-02 (P2), carried forward + F-34-14: six radius roles, no modal step.
test("tokens.ts names the canonical radius roles and retires the modal step", () => {
  for (const [name, value] of Object.entries(RADII)) {
    assert.equal(TOKENS.get(name), value, "tokens.ts must name " + name + ": " + value)
  }
  assert.deepEqual([...TOKENS.keys()].filter((name) => name.startsWith("--radius-")).sort(), Object.keys(RADII).sort(), "the radius set is closed at six")
  assert.ok(!tokensText.includes("--radius-modal"), "--radius-modal is retired (F-34-14): nothing renders a 12px frame")
  for (const name of ["--radius-chip", "--radius-input", "--radius-card", "--radius-popover", "--radius-round", "--radius-pill"]) {
    assert.ok(sourceText.includes("var(" + name + ")"), "a CSS source must reference " + name)
  }
})

// R-28-02 (P2): every raw radius in the sources resolves to a named token.
const RAW_RADIUS = [
  /border-radius:\s*\d+(\.\d+)?px/,
  /borderRadius:\s*["']\d+(\.\d+)?px["']/,
  /border-radius:\s*50%/,
  /borderRadius:\s*["']50%["']/
]

test("every radius in the router sources resolves to a named --radius-* token", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const pattern of RAW_RADIUS) {
      assert.ok(!pattern.test(text), name + " carries a raw radius matching " + pattern)
    }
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

// F-34-18 (P1): one named control-height scale, plus the row height.
test("P1 · control heights are sm 24 / md 30 / lg 38 with a 44px row", () => {
  for (const [name, value] of Object.entries(CONTROL_HEIGHTS)) {
    assert.equal(TOKENS.get(name), value, "tokens.ts must declare " + name + ": " + value)
  }
  assert.equal(TOKENS.get("--control-sm"), "var(--container-control-sm)")
  assert.equal(TOKENS.get("--control-md"), "var(--container-control-md)")
  assert.equal(TOKENS.get("--control-lg"), "var(--container-control-lg)")
})

test("P1 · the page geometry is the measured container and breakpoint set", () => {
  for (const [name, value] of Object.entries({ ...CONTAINERS, ...BREAKPOINTS })) {
    assert.equal(TOKENS.get(name), value, "tokens.ts must declare " + name + ": " + value)
  }
})

test("P1 · elevation is one flat rule and one float, declared as CSS variables", () => {
  for (const [name, value] of Object.entries(ELEVATION)) {
    assert.equal(TOKENS.get(name), value, "tokens.ts must declare " + name + ": " + value)
  }
})

/* ── the table itself: aliases, census, dead references ──────────────────── */

// P1: every pre-P1 name is an alias to a canonical role, in a group that names
// the phase that removes it, so no page changed and nothing regressed.
test("P1 · every legacy alias resolves to a canonical role and names its removal phase", () => {
  for (const header of Object.values(ALIAS_GROUPS)) {
    assert.ok(tokensText.includes(header), "tokens.ts must carry the alias group header: " + header)
  }
  assert.ok(tokensText.indexOf("legacy aliases") > tokensText.indexOf("--breakpoint-lg"), "aliases come after the canonical table")
  const groupAt = (alias: string): number => {
    if (alias.startsWith("--type-")) return tokensText.indexOf(ALIAS_GROUPS.type)
    if (alias.startsWith("--control-")) return tokensText.indexOf(ALIAS_GROUPS.control)
    return tokensText.indexOf(ALIAS_GROUPS.colour)
  }
  for (const [alias, target] of Object.entries(ALIASES)) {
    assert.equal(TOKENS.get(alias), "var(" + target + ")", alias + " must resolve to var(" + target + ")")
    assert.ok(CANONICAL[target] !== undefined, alias + " must resolve to a canonical role, not " + target)
    assert.ok(tokensText.indexOf(alias + ": var(" + target + ")") > groupAt(alias), alias + " must sit after its phase header")
  }
  assert.equal(COLOUR_ALIASES.length, 19, "nineteen colour aliases")
  assert.equal(TYPE_ALIASES.length, 26, "thirteen type size + thirteen line aliases")
  assert.equal(CONTROL_ALIASES.length, 3, "three control-height aliases")
})

// R-34-04 (P1): the declared table is exactly the approved table. The board's
// 65 Paper tokens + the two elevation variables it names + one tracking token
// for D3 (the board's §02 table states 0.01em, which the Paper token list does
// not declare — see the P1 report, "could not resolve").
test("P1 · the declared table is exactly the approved table (69 canonical declarations)", () => {
  const declaredCanonical = [...TOKENS.keys()].filter((name) => ALIASES[name] === undefined)
  assert.deepEqual(declaredCanonical.sort(), Object.keys(CANONICAL).sort(), "no canonical token is missing and none is extra")
  assert.equal(Object.keys(CANONICAL).length, 69, "65 Paper tokens + 2 elevation variables + 1 caption tracking token + 1 measured shell header (DEC-34-05)")
  const paperTokens = Object.keys(CANONICAL).filter((name) => !name.startsWith("--elevation-") && name !== "--tracking-caption" && name !== "--shell-header")
  assert.equal(paperTokens.length, 65, "the board declares 65 Paper tokens")
  const counts = {
    colour: paperTokens.filter((name) => name.startsWith("--color-")).length,
    font: paperTokens.filter((name) => name.startsWith("--font-")).length,
    size: paperTokens.filter((name) => name.startsWith("--text-")).length,
    line: paperTokens.filter((name) => name.startsWith("--leading-")).length,
    tracking: paperTokens.filter((name) => name.startsWith("--tracking-")).length,
    spacing: paperTokens.filter((name) => name.startsWith("--spacing-")).length,
    container: paperTokens.filter((name) => name.startsWith("--container-")).length,
    radius: paperTokens.filter((name) => name.startsWith("--radius-")).length,
    breakpoint: paperTokens.filter((name) => name.startsWith("--breakpoint-")).length
  }
  assert.deepEqual(counts, { colour: 12, font: 3, size: 10, line: 10, tracking: 5, spacing: 8, container: 8, radius: 6, breakpoint: 3 })
  assert.equal(TOKENS.size, Object.keys(CANONICAL).length + Object.keys(ALIASES).length, "the block declares the canonical table plus the aliases and nothing else")
})

// P1 refactor guard: no source may reference a token the table no longer declares.
test("P1 · no router source references an undeclared token", () => {
  for (const [name, text] of Object.entries(SOURCES)) {
    for (const match of text.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
      assert.ok(TOKENS.has(match[1]), name + " references undeclared " + match[1])
    }
  }
})

// P1: the tokens nothing consumes yet are exactly the primitives P2/P3 adopt.
test("P1 · declared-but-unconsumed tokens are only the P1 primitives", () => {
  const unconsumed = [...TOKENS.keys()].filter((name) => !sourceText.includes("var(" + name + ")"))
  const allowedPrefixes = [
    "--color-",
    "--text-",
    "--leading-",
    "--tracking-",
    "--spacing-",
    "--container-",
    "--breakpoint-",
    "--elevation-",
    "--control-"
  ]
  const unexpected = unconsumed.filter((name) => !allowedPrefixes.some((prefix) => name.startsWith(prefix)))
  assert.deepEqual(unexpected, [], "only the P1 role families are declared ahead of their first consumer")
  // P1 shipped the six radii and three font families as the only consumed
  // canonical roles and left the rest to P2/P3/P5. P2 adopts the control roles
  // on the pages, so the census is now a floor: every P1 consumer stays.
  const consumedCanonical = Object.keys(CANONICAL).filter((name) => sourceText.includes("var(" + name + ")"))
  for (const name of [...Object.keys(RADII), ...Object.keys(FONTS)]) {
    assert.ok(consumedCanonical.includes(name), name + " keeps its P1 consumer")
  }
})

/* ── §06 the injected recipes ────────────────────────────────────────────── */

// F-34-06 / F-34-07 / F-34-12 (P1): four recipes, one selector each, all
// token-bound, in one sheet injected once per document (not per mount).
test("P1 · the recipes sheet declares focus, hover, disabled and invalid from tokens", async () => {
  const mod = (await import("./tokens.ts")) as unknown as { RouterRecipesCss?: string }
  assert.equal(typeof mod.RouterRecipesCss, "string", "tokens.ts must export RouterRecipesCss")
  const css = mod.RouterRecipesCss ?? ""
  for (const rule of [
    "[data-control]:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }",
    "[data-control]:hover:not([aria-disabled=\"true\"])",
    ".router-interactive:hover {",
    "background: var(--color-subtle);",
    "transition: background 120ms ease;",
    "[data-control][aria-disabled=\"true\"] { color: var(--color-disabled); background: var(--color-surface); cursor: not-allowed; }",
    "[aria-invalid=\"true\"] { border-color: var(--color-danger); }",
    "font-size: var(--text-label);",
    "line-height: var(--leading-label);",
    "color: var(--color-danger);"
  ]) {
    assert.ok(css.includes(rule), "the recipes sheet must carry: " + rule)
  }
  const hex = Array.from(css.matchAll(RAW_HEX), (match) => match[0])
  assert.deepEqual(hex, [], "the recipes sheet carries no raw colour")
  assert.ok(!/font-size:\s*\d/.test(css), "the recipes sheet carries no raw font-size")
  assert.ok(!/line-height:\s*\d/.test(css), "the recipes sheet carries no raw line-height")
})

test("P1 · the recipes sheet is injected once per document", async () => {
  const mod = (await import("./tokens.ts")) as unknown as { injectRouterRecipes?: (doc: Document) => unknown }
  assert.equal(typeof mod.injectRouterRecipes, "function", "tokens.ts must export injectRouterRecipes(doc)")
  type FakeStyle = { attrs: Record<string, string>; textContent: string }
  const injected: FakeStyle[] = []
  const makeNode = (tag: string): FakeStyle & { tagName: string; setAttribute: (name: string, value: string) => void } => {
    const node = {
      tagName: tag.toUpperCase(),
      attrs: {} as Record<string, string>,
      textContent: "",
      setAttribute: (name: string, value: string) => {
        node.attrs[name] = value
      }
    }
    return node
  }
  const head = {
    querySelector: (selector: string) => (selector === "style[data-router-recipes]" ? injected[0] ?? null : null),
    appendChild: (node: FakeStyle) => {
      injected.push(node)
    }
  }
  const doc = {
    head,
    querySelector: (selector: string) => head.querySelector(selector),
    createElement: (tag: string) => makeNode(tag)
  } as unknown as Document
  mod.injectRouterRecipes?.(doc)
  mod.injectRouterRecipes?.(doc)
  assert.equal(injected.length, 1, "a second mount must not inject a second recipes sheet")
  assert.equal(injected[0].attrs["data-router-recipes"], "")
  assert.ok(injected[0].textContent.includes("[data-control]:focus-visible"))
  // The two module entries that own the document head call it once, at module load.
  assert.ok(SOURCES["index.ts"].includes("injectRouterRecipes(document)"), "the DSH client entry injects the recipes once")
  assert.ok(SOURCES["RouterPage.ts"].includes("injectRouterRecipes(document)"), "the Router shell/page module injects the recipes once")
  assert.ok(!SOURCES["PageFrame.ts"].includes("injectRouterRecipes"), "the frame must not inject the recipes per mount")
})