import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"
import { Window } from "happy-dom"

/**
 * Run 34 P5 (F-34-04, F-34-06, F-34-07, F-34-08, F-34-10, F-34-15).
 *
 * The hygiene rules this file pins:
 *  - every stylesheet is injected ONCE per document, from exactly one site,
 *    and no page renders its own <style> element (F-34-10);
 *  - every class that can take a pointer or the keyboard carries a hover and a
 *    :focus-visible recipe (F-34-06, F-34-07);
 *  - no stylesheet declares the same selector or the same at-rule block twice
 *    (F-34-08);
 *  - letter-spacing is declared per role in em (a token), so a child never
 *    inherits another step's tracking (F-34-04);
 *  - the pages are class-driven: inline styles survive only for genuinely
 *    per-instance geometry or a computed value (F-34-15);
 *  - one base class has exactly one owner sheet, so two pages cannot give the
 *    same class two recipes (F-34-15).
 *
 * The window is installed BEFORE the page modules are imported, so their
 * module-load injection runs against this document — the same thing a browser
 * entry does once, and the reason no page needs a <style> in its view.
 */
const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})
const doc = win.document as unknown as Document

const tokens = await import("./tokens.ts")
const frame = await import("./PageFrame.ts")
const evidence = await import("./EvidencePages.ts")
const overview = await import("./Overview.ts")
const settings = await import("./SettingsPages.ts")
const state = await import("./StateComponent.ts")
const shell = await import("../../plugin/client/ShellCss.ts").catch(() => null)

const srcDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(srcDir, "..", "..", "..")
const read = (rel: string): string => readFileSync(join(repoRoot, rel), "utf8")

type Sheet = { readonly key: string; readonly css: string; readonly constant: string; readonly source: string }

const SHEETS: ReadonlyArray<Sheet> = [
  { key: "tokens", css: tokens.RouterTokensCss, constant: "RouterTokensCss", source: "packages/ui/src/tokens.ts" },
  { key: "recipes", css: tokens.RouterRecipesCss, constant: "RouterRecipesCss", source: "packages/ui/src/tokens.ts" },
  { key: "frame", css: frame.PageFrameCss, constant: "PageFrameCss", source: "packages/ui/src/PageFrame.ts" },
  { key: "evidence", css: evidence.EvidenceContentCss, constant: "EvidenceContentCss", source: "packages/ui/src/EvidencePages.ts" },
  { key: "overview", css: overview.OverviewCss, constant: "OverviewCss", source: "packages/ui/src/Overview.ts" },
  { key: "settings", css: (settings as unknown as { SettingsCss?: string }).SettingsCss ?? "", constant: "SettingsCss", source: "packages/ui/src/SettingsPages.ts" },
  { key: "state", css: state.RouterStateCss, constant: "RouterStateCss", source: "packages/ui/src/StateComponent.ts" },
  { key: "shell", css: shell === null ? "" : (shell as unknown as { ShellCss?: string }).ShellCss ?? "", constant: "ShellCss", source: "packages/plugin/client/ShellCss.ts" }
]

const sheetOf = (key: string): Sheet => {
  const found = SHEETS.find((entry) => entry.key === key)
  assert.ok(found !== undefined, "the " + key + " sheet is registered")
  assert.equal(typeof found.css, "string", "the " + key + " sheet exports its CSS")
  assert.ok(found.css.length > 0, "the " + key + " sheet is not empty")
  return found as Sheet
}

/* ── a small CSS reader: rules with their at-rule context and body ────────── */

type Rule = { readonly head: string; readonly body: string; readonly at: ReadonlyArray<string> }

const parseCss = (css: string): { rules: Rule[]; atBlocks: string[] } => {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "")
  const rules: Rule[] = []
  const atBlocks: string[] = []
  let i = 0
  const walk = (at: ReadonlyArray<string>): void => {
    let buf = ""
    while (i < clean.length) {
      const ch = clean[i]
      if (ch === "}") {
        i++
        return
      }
      if (ch === "{") {
        const head = buf.trim()
        buf = ""
        i++
        if (head.startsWith("@")) {
          atBlocks.push(head)
          walk([...at, head])
          continue
        }
        const start = i
        let depth = 0
        while (i < clean.length) {
          if (clean[i] === "{") depth++
          else if (clean[i] === "}") {
            if (depth === 0) break
            depth--
          }
          i++
        }
        rules.push({ head, body: clean.slice(start, i), at: [...at] })
        i++
        continue
      }
      buf += ch
      i++
    }
  }
  walk([])
  return { rules, atBlocks }
}

const allRules = (): ReadonlyArray<Rule> => SHEETS.flatMap((sheet) => parseCss(sheet.css).rules)
const collapse = (css: string): string => css.replace(/\s+/g, " ").trim()
const ruleBody = (css: string, selector: string): string => {
  const collapsed = collapse(css)
  const match = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{([^}]*)\\}").exec(collapsed)
  assert.ok(match !== null, "a rule for " + selector + " exists")
  return match[1] ?? ""
}
const classSelectors = (head: string): string[] => {
  const out: string[] = []
  let depth = 0
  let buf = ""
  for (const ch of head) {
    if (ch === "(") depth++
    else if (ch === ")") depth--
    if (ch === "," && depth === 0) {
      out.push(buf.trim())
      buf = ""
      continue
    }
    buf += ch
  }
  if (buf.trim() !== "") out.push(buf.trim())
  return out
}
const mentionsClass = (selector: string, cls: string): boolean =>
  new RegExp("\\." + cls + "(?![\\w-])").test(selector)

/* ── F-34-10: one stylesheet per document, from one site, no <style> views ── */

test("F-34-10 · every stylesheet is one marked <style> per document, injected idempotently", async () => {
  const inject = (tokens as unknown as { injectRouterSheet?: (doc: Document, key: string, css: string) => unknown }).injectRouterSheet
  assert.equal(typeof inject, "function", "tokens.ts must export injectRouterSheet(doc, key, css)")
  // Every page module injects its own sheet at module load; the recipes sheet is
  // the one the browser entries inject (so it lands after the page sheets and a
  // hover rule wins on equal specificity). Replay that entry call here.
  const recipes = (tokens as unknown as { injectRouterRecipes?: (doc: Document) => unknown }).injectRouterRecipes
  assert.equal(typeof recipes, "function", "tokens.ts must export injectRouterRecipes(doc)")
  ;(recipes as (d: Document) => unknown)(doc)
  for (const sheet of SHEETS) {
    sheetOf(sheet.key)
    const selector = 'style[data-router-sheet="' + sheet.key + '"]'
    assert.equal(doc.querySelectorAll(selector).length, 1, sheet.key + ": exactly one style tag after every module load")
    assert.equal(String(doc.querySelector(selector)?.textContent ?? ""), sheet.css, sheet.key + ": the tag carries its own sheet")
    // A second mount of the page is a no-op, not a second copy.
    ;(inject as (d: Document, k: string, c: string) => unknown)(doc, sheet.key, sheet.css)
    ;(inject as (d: Document, k: string, c: string) => unknown)(doc, sheet.key, sheet.css)
    assert.equal(doc.querySelectorAll(selector).length, 1, sheet.key + ": re-injection must not add a copy")
  }
  const marked = doc.querySelectorAll("style[data-router-sheet]").length
  const every = doc.querySelectorAll("style").length
  assert.equal(marked, SHEETS.length, "one marked style tag per sheet")
  assert.equal(every, SHEETS.length, "no unmarked style tag is injected")
})

test("F-34-10 · every sheet has exactly one injection site and no page renders a <style> element", () => {
  const sources = [...new Set([...SHEETS.map((entry) => entry.source), "packages/plugin/client/RouterPage.ts", "packages/plugin/client/index.ts"])]
  for (const sheet of SHEETS) {
    // The recipes sheet has its own named entry (injectRouterRecipes), which
    // delegates to the one injector; every other sheet names itself.
    const call = sheet.key === "recipes"
      ? "injectRouterRecipes(document)"
      : 'injectRouterSheet(document, "' + sheet.key + '", ' + sheet.constant + ")"
    const total = sources.reduce((sum, source) => sum + (read(source).split(call).length - 1), 0)
    assert.equal(total, 1, sheet.key + ": exactly one module injects it (found " + total + " sites for " + call + ")")
  }
  for (const file of [
    "packages/ui/src/PageFrame.ts",
    "packages/ui/src/EvidencePages.ts",
    "packages/ui/src/Overview.ts",
    "packages/ui/src/SettingsPages.ts",
    "packages/ui/src/StateComponent.ts"
  ]) {
    assert.ok(!read(file).includes('h.el("style")'), file + " must not render a <style> element per mount")
  }
  for (const file of ["packages/plugin/client/RouterPage.ts", "packages/plugin/client/index.ts"]) {
    assert.ok(!read(file).includes('h("style"'), file + " must not render a <style> element per render")
  }
})

/* ── F-34-06 / F-34-07: one hover and one focus-visible per interactive class ── */

const INTERACTIVE = [
  "router-chip",
  "router-filter-chip",
  "router-button",
  "router-model-button",
  "router-pager-button",
  "router-export",
  "router-input",
  "router-select-item",
  "router-interactive",
  "router-conflict-action",
  "router-footer-button",
  "router-select-trigger",
  "router-settings-action",
  "router-subset-button",
  "router-switch",
  "router-slider-thumb",
  "router-shell-tab",
  "router-shell-action",
  "router-shell-settings-action"
] as const

test("F-34-06/07 · every interactive class carries a hover and a focus-visible recipe", () => {
  const recipes = parseCss(tokens.RouterRecipesCss).rules
  const shellRules = SHEETS.find((entry) => entry.key === "shell")
  const rules = [...recipes, ...parseCss(shellRules?.css ?? "").rules]
  const missing: string[] = []
  for (const cls of INTERACTIVE) {
    const hover = rules.some((rule) => classSelectors(rule.head).some((sel) => mentionsClass(sel, cls) && sel.includes(":hover")))
    const focus = rules.some((rule) => classSelectors(rule.head).some((sel) => mentionsClass(sel, cls) && sel.includes(":focus-visible")))
    if (!hover) missing.push(cls + ":hover")
    if (!focus) missing.push(cls + ":focus-visible")
  }
  assert.deepEqual(missing, [], "every interactive class needs both recipes: " + missing.join(", "))
})

test("F-34-06/07 · the hover recipe never overrides a pressed, checked, current or active control", () => {
  const css = collapse(tokens.RouterRecipesCss)
  const hover = /:where\(\[data-control\]\):hover([^{]*) \{/.exec(css)
  assert.ok(hover !== null, "the [data-control] hover recipe exists")
  for (const state of ['[aria-pressed="true"]', '[aria-checked="true"]', '[aria-current="page"]', '[data-current="true"]']) {
    assert.ok(String(hover[1]).includes(":not(" + state + ")"), "the hover recipe excludes " + state)
  }
})

/* ── F-34-08: no duplicated rule block inside one stylesheet ──────────────── */

test("F-34-08 · no stylesheet declares the same selector or the same at-rule block twice", () => {
  for (const sheet of SHEETS) {
    sheetOf(sheet.key)
    const { rules, atBlocks } = parseCss(sheet.css)
    const seen = new Map<string, number>()
    for (const rule of rules) {
      for (const selector of classSelectors(rule.head)) {
        const id = rule.at.join(" | ") + " >> " + selector
        seen.set(id, (seen.get(id) ?? 0) + 1)
      }
    }
    const duplicated = [...seen.entries()].filter(([, count]) => count > 1).map(([id]) => id)
    assert.deepEqual(duplicated, [], sheet.key + " declares a selector twice: " + duplicated.join(", "))
    const blockCounts = new Map<string, number>()
    for (const block of atBlocks) blockCounts.set(block, (blockCounts.get(block) ?? 0) + 1)
    const duplicatedBlocks = [...blockCounts.entries()].filter(([, count]) => count > 1).map(([block]) => block)
    assert.deepEqual(duplicatedBlocks, [], sheet.key + " declares an at-rule block twice: " + duplicatedBlocks.join(", "))
  }
})

/* ── F-34-04: tracking per role, never inherited ─────────────────────────── */

test("F-34-04 · letter-spacing is one token per role and never a literal", () => {
  for (const sheet of SHEETS) {
    const literals = [...sheet.css.matchAll(/letter-spacing:\s*([^;]+);/g)]
      .map((match) => match[1].trim())
      .filter((value) => !/^var\(--tracking-[a-z]+\)$/.test(value))
    assert.deepEqual(literals, [], sheet.key + " declares a literal letter-spacing: " + literals.join(", "))
  }
})

test("F-34-04 · the sentence contains its own tracking: a child that changes step declares its own", () => {
  const css = collapse(overview.OverviewCss)
  assert.match(css, /\.router-statement \{[^}]*letter-spacing: var\(--tracking-sentence\)/, "the statement owns the sentence tracking")
  assert.ok(!/\.router-sentence-text \{[^}]*font-size:/.test(css), "the sentence text keeps the sentence step")
  // Every role in the sentence subtree that changes the type step declares its
  // own tracking (F-34-04: the sentence's -0.228px must not leak into a 12/13px
  // child).
  for (const cls of ["router-sentence-value", "router-chip", "router-select-item"]) {
    const body = ruleBody(overview.OverviewCss, "." + cls)
    assert.match(body, /font-size:\s*var\(--text-/, "." + cls + " renders at its own step")
    assert.match(body, /letter-spacing:\s*var\(--tracking-none\)/, "." + cls + " must not inherit the sentence tracking")
  }
  // The kit renders the popup inside the sentence's DOM, so it declares one too;
  // the settings page's kit popup is held to the same rule.
  for (const cls of ["router-select-popup"]) {
    assert.match(ruleBody(overview.OverviewCss, "." + cls), /letter-spacing:\s*var\(--tracking-none\)/, "." + cls + " declares its own tracking")
  }
  const settingsCss = collapse((settings as unknown as { SettingsCss?: string }).SettingsCss ?? "")
  for (const cls of ["router-settings-popup", "router-settings-option"]) {
    const rule = new RegExp("\\." + cls + " \\{([^}]*)\\}").exec(settingsCss)
    assert.ok(rule !== null, "the settings sheet declares ." + cls)
    assert.match(rule[1] ?? "", /letter-spacing:\s*var\(--tracking-none\)/, "." + cls + " declares its own tracking")
  }
})

/* ── F-34-15: class-driven pages, per-instance inline only ──────────────── */

const inlineStyleKeys = (text: string): string[] => {
  const keys: string[] = []
  let from = 0
  for (;;) {
    const at = text.indexOf(".style(", from)
    if (at < 0) break
    from = at + 1
    let i = at + ".style(".length
    if (text[i] !== "{") {
      keys.push("<non-literal>")
      continue
    }
    let depth = 0
    const start = i
    for (; i < text.length; i++) {
      if (text[i] === "{") depth++
      else if (text[i] === "}") {
        depth--
        if (depth === 0) {
          i++
          break
        }
      }
    }
    const body = text.slice(start + 1, i - 1)
    let local = 0
    for (let j = 0; j < body.length; j++) {
      if (body[j] === "{") local++
      else if (body[j] === "}") local--
      else if (local === 0 && body[j] === "." && body[j + 1] === "." && body[j + 2] === ".") keys.push("<spread>")
      else if (local === 0) {
        const match = /^([A-Za-z][A-Za-z0-9]*)\s*:/.exec(body.slice(j))
        if (match !== null && (j === 0 || /[\s,{]/.test(body[j - 1]))) {
          keys.push(match[1])
          j += match[0].length - 1
        }
      }
    }
  }
  // F-34-15 repair (P6): an inline style can also ride a raw attr("style", …),
  // which hides it from the .style( scan. Count those too — one pseudo-key per
  // occurrence, so an attr-styled element can never slip past the allow-list.
  for (const match of text.matchAll(/\.attr\(\s*["']style["']/g)) keys.push("<attr-style>")
  return keys
}

test("F-34-15 · the seven pages are class-driven; inline styles are only per-instance geometry", () => {
  const allowance: Readonly<Record<string, ReadonlyArray<string>>> = {
    "packages/ui/src/PageFrame.ts": [],
    "packages/ui/src/StateComponent.ts": [],
    "packages/ui/src/EvidencePages.ts": [],
    "packages/ui/src/Overview.ts": ["background", "left"],
    "packages/ui/src/SettingsPages.ts": []
  }
  for (const [file, expected] of Object.entries(allowance)) {
    const keys = inlineStyleKeys(read(file)).sort()
    assert.deepEqual(keys, [...expected].sort(), file + " carries inline styles other than per-instance geometry")
  }
})

test("F-34-15 · one base class has exactly one owner sheet", () => {
  const owners = new Map<string, Set<string>>()
  for (const sheet of SHEETS) {
    for (const rule of parseCss(sheet.css).rules) {
      const match = /^\.(router-[a-z0-9-]+)$/.exec(rule.head.trim())
      if (match === null) continue
      const set = owners.get(match[1]) ?? new Set<string>()
      set.add(sheet.key)
      owners.set(match[1], set)
    }
  }
  const shared = [...owners.entries()].filter(([, set]) => set.size > 1).map(([cls, set]) => cls + " <- " + [...set].join(", "))
  assert.deepEqual(shared, [], "a base class is owned by one sheet only: " + shared.join(" | "))
})

/* ── P6 repair: F-34-19 one panel surface ─────────────────────────────────── */

const PANEL_CLASSES = ["router-detail", "router-record", "router-card", "router-notice", "router-settings-panel", "page-frame"]

test("F-34-19 · one panel recipe, exactly two variants, owned by the recipes sheet", () => {
  const panel = parseCss(sheetOf("recipes").css).rules.filter((rule) => rule.head.trim().startsWith(".router-panel"))
  assert.deepEqual(
    panel.map((rule) => rule.head.trim()),
    [".router-panel", ".router-panel[data-surface=\"raised\"]", ".router-panel[data-surface=\"flush\"]"],
    "the recipes sheet declares the panel base and exactly the raised and flush variants"
  )
  const base = panel[0]!
  const raised = panel[1]!
  const flush = panel[2]!
  assert.match(base.body, /border:\s*1px solid var\(--color-line-panel\)/, "the panel hairline is the panel-line role")
  assert.match(base.body, /border-radius:\s*var\(--radius-card\)/, "the panel corner is the one card radius")
  assert.match(raised.body, /background:\s*var\(--color-bg\)/, "raised sits on the page ground")
  assert.match(flush.body, /background:\s*var\(--color-surface\)/, "flush sits on the inset ground")
})

test("F-34-19 · no page sheet paints a competing panel surface", () => {
  for (const sheet of SHEETS) {
    if (sheet.key === "recipes") continue
    for (const rule of parseCss(sheet.css).rules) {
      const head = rule.head.trim()
      const isPanel = PANEL_CLASSES.some((cls) => new RegExp("\\" + cls + "(?![a-z0-9-])").test(head))
      if (!isPanel) continue
      // P8 (ui-review blocker 1): the approved boards switch the page frame from
      // the raised 1440 card (15VR-0) to a flat, borderless page below 760
      // (16XY-0, 181R-0, 16HU-0, 16Z0-0, 17W9-0, 19C4-0, 19LC-0). That one width
      // decision is the frame's, and it is the only panel edge a page sheet may
      // state; every other panel still takes the recipe.
      if (head.includes("page-frame") && rule.at.some((at) => at.includes("max-width: 760px"))) continue
      for (const prop of ["background", "border", "border-radius"]) {
        assert.ok(
          !new RegExp("(^|[;\\s])" + prop + "\\s*:").test(rule.body),
          sheet.key + " paints " + prop + " on " + head + " instead of taking the panel recipe"
        )
      }
    }
  }
})

test("F-34-19 · every panel view carries .router-panel with a surface variant", () => {
  const sites: ReadonlyArray<readonly [string, string, number]> = [
    ["packages/ui/src/EvidencePages.ts", "router-detail router-panel", 1],
    ["packages/ui/src/EvidencePages.ts", "router-record router-panel", 1],
    ["packages/ui/src/EvidencePages.ts", "router-card router-panel", 9],
    ["packages/ui/src/EvidencePages.ts", "router-notice router-panel", 2],
    ["packages/ui/src/SettingsPages.ts", "router-settings-panel router-panel", 1],
    ["packages/ui/src/PageFrame.ts", "page-frame router-panel", 1]
  ]
  for (const [file, classes, count] of sites) {
    const base = classes.split(" ")[0]!
    const withSurface = new RegExp('class\\("' + classes + '"\\)(?:\\s*\\.attr\\("[^"]*"(?:, "[^"]*")?\\))*\\s*\\.attr\\("data-surface", "(?:raised|flush)"\\)', "g")
    const found = [...read(file).matchAll(withSurface)].length
    assert.equal(found, count, file + " must render ." + base + " " + count + " time(s), each chained with data-surface")
  }
})

/* ── P6 repair: F-34-01 hairline roles ────────────────────────────────────── */

test("F-34-01 · row rules and the frame footer are the rule role; fields are the field role", () => {
  assert.match(
    sheetOf("settings").css,
    /\.router-settings-panel > \* \+ \* \{[^}]*border-top: 1px solid var\(--color-line-rule\)/,
    "the settings internal row rule takes the row-rule token"
  )
  assert.match(
    sheetOf("frame").css,
    /\.page-frame-footer \{[^}]*border-top: 1px solid var\(--color-line-rule\)/,
    "the frame footer hairline takes the row-rule token"
  )
  assert.match(
    sheetOf("evidence").css,
    /\.router-input \{[^}]*border: 1px solid var\(--color-line-field\)/,
    "the Engine input border takes the field-role token"
  )
})

/* ── P6 repair: F-34-17 kit adoption, dead imports, dead selector ─────────── */

test("F-34-17 · the pages build with the kit parts the board approves", () => {
  const ev = read("packages/ui/src/EvidencePages.ts")
  const st = read("packages/ui/src/SettingsPages.ts")
  const ov = read("packages/ui/src/Overview.ts")
  assert.match(ev, /import \{[^}]*\bButton\b[^}]*\bMeter\b[^}]*\bProgress\b[^}]*\} from "@effect\/ui-kit"/, "EvidencePages builds with kit Button, Meter and Progress")
  assert.match(st, /import \{[^}]*\bButton\b[^}]*\bCheckbox\b[^}]*\} from "@effect\/ui-kit"/, "SettingsPages builds with kit Button and Checkbox")
  assert.match(ov, /import \{[^}]*\bButton\b[^}]*\} from "@effect\/ui-kit"/, "Overview builds with kit Button")
  assert.match(ov, /import \{[^}]*\bSeparator\b[^}]*\} from "@effect\/ui-kit"/, "Overview builds with kit Separator")
  assert.ok(!ev.includes('h.el("progress"') && !ev.includes('h.el("meter"'), "no hand-built progress or meter elements remain")
  assert.ok(!st.includes('\"type\", \"checkbox\"'), "the subset checklist is the kit Checkbox, not a raw input")
})

test("F-34-17 repair · no dead SDK import and no dead shell selector", () => {
  const shellCss = sheetOf("shell").css
  assert.ok(shellCss.length > 0, "the shell sheet is loaded for this guard")
  assert.ok(!shellCss.includes("ui-select-trigger"), "the removed ui-select-trigger element has no focus selector")
  const index = read("packages/plugin/client/index.ts")
  const page = read("packages/plugin/client/RouterPage.ts")
  const tags = new Set<string>()
  for (const match of index.matchAll(/@ui-sdk\/web\/([a-z][a-z-]+)/g)) tags.add("ui-" + match[1]!)
  assert.ok(tags.size >= 2, "the shell imports its SDK elements")
  for (const tag of tags) {
    assert.ok(page.includes('\"' + tag + '\"') || index.includes('\"' + tag + '\"'), tag + " is imported but rendered nowhere")
  }
})
