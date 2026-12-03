import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import { RouterRecipesCss } from "./tokens.ts"
import { RouterState, RouterStateCss } from "./StateComponent.ts"

/**
 * Run 34 P4 (F-34-12, F-34-13). The approved grammar is Paper p-1A-0 board
 * 13RU-0 "St · States": one state component, three tones, two densities, and
 * one error-copy role (T5 13/18 in --color-danger). These guards read the
 * sources so a page cannot quietly grow a fourth grammar or a second error
 * type role.
 */
const srcDir = dirname(fileURLToPath(import.meta.url))
const read = (rel: string): string => readFileSync(join(srcDir, rel), "utf8")
const collapse = (css: string): string => css.replace(/\s+/g, " ")

test("F-34-13 · one state component: three tones, two densities, T2 title, T5 message, 8px skeleton", () => {
  const css = collapse(RouterStateCss)
  assert.match(css, /\.router-state \{/, "the state component has one root rule")
  assert.match(css, /\[data-tone="progress"\] \.router-state-dot \{[^}]*background: var\(--color-ink\)/, "progress is the ink marker")
  assert.match(css, /\[data-tone="danger"\] \.router-state-dot \{[^}]*background: var\(--color-danger\)/, "danger is the danger marker")
  assert.match(css, /\[data-tone="neutral"\]/, "neutral is the default marker")
  assert.match(css, /\[data-density="page"\] \{[^}]*padding-block: 56px/, "page density pads 56")
  assert.match(css, /\[data-density="inline"\] \{[^}]*padding-block: 16px/, "inline density pads 16")
  assert.match(css, /\.router-state-title \{[^}]*font-size: var\(--text-title\)[^}]*line-height: var\(--leading-title\)/, "title is T2 20/24")
  assert.match(css, /\.router-state-message, \.router-state-note \{[^}]*font-size: var\(--text-label\)[^}]*line-height: var\(--leading-label\)[^}]*color: var\(--color-meta\)/, "message is T5 13/18 meta")
  assert.match(css, /\.router-state-code \{[^}]*font-family: var\(--font-mono\)/, "the optional code line is mono")
  for (const width of ["100", "72", "44"]) {
    assert.match(css, new RegExp('\\.router-state-skeleton-line\\[data-width="' + width + '"\\]'), "skeleton width " + width)
  }
  assert.match(css, /\.router-state-skeleton-line \{[^}]*height: 8px/, "skeleton lines are 8px")
  assert.match(css, /\.router-state-actions \{[^}]*gap: 8px/, "actions use the Toolbar gap 8")
  assert.match(css, /\.router-state-actions \.router-button \{[^}]*height: var\(--container-control-md\)/, "actions use the md control height")
})

test("F-34-13 · no page declares a state style of its own", () => {
  const grammar = [
    ".router-empty",
    ".router-state-title",
    ".router-state-message",
    ".router-state-actions",
    ".router-state-box",
    ".router-state-label",
    ".router-state-reload",
    ".router-state-field",
    ".router-skeleton"
  ]
  for (const file of ["EvidencePages.ts", "Overview.ts", "SettingsPages.ts", "PageFrame.ts", "../../plugin/client/RouterPage.ts"]) {
    const text = read(file)
    for (const selector of grammar) {
      assert.ok(!text.includes(selector), file + " must not define the retired state selector " + selector)
    }
    assert.ok(!/\.router-state \{/.test(text), file + " must not define .router-state; StateComponent.ts is the only owner")
  }
  // The one state module is the only place the grammar lives.
  const stateModule = read("StateComponent.ts")
  assert.ok(stateModule.includes(".router-state {"), "StateComponent.ts owns the state root")
  assert.ok(stateModule.includes(".router-state-skeleton-line"), "StateComponent.ts owns the skeleton")
})

test("F-34-12 · error copy is one token set on every surface", () => {
  const css = collapse(RouterRecipesCss)
  const rules = [...css.matchAll(/\.router-field-error \{([^}]*)\}/g)]
  assert.equal(rules.length, 1, "exactly one error role declaration")
  const rule = rules[0]?.[1] ?? ""
  assert.match(rule, /font-family: var\(--font-ui\)/, "error copy is Inter")
  assert.match(rule, /font-size: var\(--text-label\)/, "error copy is T5 size")
  assert.match(rule, /line-height: var\(--leading-label\)/, "error copy is T5 line")
  assert.match(rule, /color: var\(--color-danger\)/, "error copy is the danger colour")
  // The pages use the role; neither declares a type role of its own.
  const overview = read("Overview.ts")
  const settings = read("SettingsPages.ts")
  assert.ok(!overview.includes("router-save-error"), "Overview carries no second error role")
  assert.ok(!settings.includes("router-settings-alert"), "the settings page carries no second error role")
  assert.ok(overview.includes('class("router-field-error")'), "Overview renders the one error role")
  assert.ok(settings.includes('class("router-field-error")'), "Settings renders the one error role")
  // No page writes its own error font size / line / colour outside the role.
  for (const [file, text] of [["Overview.ts", overview], ["SettingsPages.ts", settings]] as const) {
    assert.ok(!/font-size:\s*var\(--text-meta\)[^;]*;[^}]*color: var\(--color-danger\)/s.test(text), file + " must not pair a second size with danger")
  }
})

test("F-34-13 · no font-weight 600 survives in packages/ui/src", () => {
  const files = readdirSync(srcDir).filter((name) => name.endsWith(".ts"))
  for (const file of files) {
    const text = readFileSync(join(srcDir, file), "utf8")
    assert.ok(!/font-weight:\s*600/.test(text), file + " must not carry the retired weight 600")
    assert.ok(!/fontWeight:\s*["']?600["']?/.test(text), file + " must not carry the retired inline weight 600")
  }
})

test("story: the state component is stateless and takes no messages", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(RouterState, {
      tone: "progress",
      density: "page",
      title: "Loading ledger",
      loading: true
    })
    assert.deepEqual(s.model, {})
  })))
})
