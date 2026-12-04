import assert from "node:assert/strict"
import { test } from "node:test"
import {
  ContextSettingsSchema,
  ContextDefaults,
  DEFAULT_TOOLS,
  defaultContextSettings,
  normaliseContext,
  validateContext,
  type ContextSettings
} from "./context-settings.ts"

const settings = (patch: Partial<ContextSettings> = {}): ContextSettings =>
  ({
    toolSubset: { enabled: true, tools: [...DEFAULT_TOOLS] },
    prune: {
      enabled: true,
      mode: "reference",
      trigger: "auto",
      trimAbove: 20000,
      keepHead: 10000,
      keepTail: 4000,
      spill: true
    },
    lazySummary: { enabled: true, model: "agent", reserve: 4096, perResult: 1, identifiers: "index" },
    ...patch
  }) as ContextSettings

test("context: defaults match the approved page (20000 / 10000 / 4000, 9 tools)", () => {
  assert.deepEqual(ContextDefaults, { trimAbove: 20000, keepHead: 10000, keepTail: 4000 })
  assert.equal(DEFAULT_TOOLS.length, 9)
  assert.deepEqual(normaliseContext(settings()), settings())
})

test("context: the default tool subset is the nine core DSH tools", () => {
  assert.deepEqual(DEFAULT_TOOLS, [
    "read",
    "write",
    "edit",
    "bash",
    "grep",
    "glob",
    "todo_write",
    "working_directory",
    "subagent"
  ])
  assert.equal(DEFAULT_TOOLS.length, 9)
  const retired = ["code_run", "list_tools", "run_code"]
  // skill and ask_user_question are reached via run_code, not named in the subset.
  const excluded = [...retired, "skill", "ask_user_question"]
  for (const name of excluded) {
    assert.equal((DEFAULT_TOOLS as ReadonlyArray<string>).includes(name), false, name + " is not in the default subset")
  }
  const defaults = JSON.stringify(defaultContextSettings)
  for (const name of excluded) {
    assert.equal(defaults.includes(name), false, "the default document must not carry " + name)
  }
})

test("context: head + tail may not exceed trim above", () => {
  assert.deepEqual(validateContext(settings()), [])
  const over = settings({ prune: { ...settings().prune, keepHead: 15000, keepTail: 9000 } })
  assert.deepEqual(validateContext(over), [
    { field: "prune.keepTail", message: "head + tail exceed trim above" }
  ])
  const exact = settings({ prune: { ...settings().prune, keepHead: 16000, keepTail: 4000 } })
  assert.deepEqual(validateContext(exact), [])
})

test("context: the tool subset needs at least one tool", () => {
  const empty = settings({ toolSubset: { enabled: true, tools: [] } })
  assert.deepEqual(validateContext(empty), [{ field: "toolSubset.tools", message: "choose at least one tool" }])
  const off = settings({ toolSubset: { enabled: false, tools: [] } })
  assert.deepEqual(validateContext(off), [])
})

test("context: reserve caps at a quarter of the model window", () => {
  const atCap = settings({ lazySummary: { ...settings().lazySummary, reserve: 8000 } })
  assert.deepEqual(validateContext(atCap, 32000), [])
  const overCap = settings({ lazySummary: { ...settings().lazySummary, reserve: 8192 } })
  assert.deepEqual(validateContext(overCap, 32000), [
    { field: "lazySummary.reserve", message: "reserve exceeds a quarter of the window" }
  ])
})

test("context: at least one summary per turn, and mode off forces trigger off", () => {
  const zero = settings({ lazySummary: { ...settings().lazySummary, perResult: 0 } })
  assert.deepEqual(validateContext(zero), [{ field: "lazySummary.perResult", message: "at least one per turn" }])
  const off = settings({ prune: { ...settings().prune, mode: "off", trigger: "always" } })
  assert.equal(normaliseContext(off).prune.trigger, "off")
})

test("context: the schema rejects an unknown prune mode", () => {
  assert.throws(() =>
    ContextSettingsSchema.make(settings({ prune: { ...settings().prune, mode: "nonsense" as never } }))
  )
})
