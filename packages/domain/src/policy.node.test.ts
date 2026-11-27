import assert from "node:assert/strict"
import { test } from "node:test"
import { fixturePolicy, project, sentence } from "./policy.ts"

test("projects five statements from the fixture", () => {
  assert.equal(
    sentence(fixturePolicy),
    "Subagents can use local and remote models. Main agents can use remote models only. The minimum local speed is 50 tps before falling back to remote. Main model is DeepSeek 4.1 Flash. An advisory agent is available running on GPT 6.1 Sol."
  )
  assert.equal(new Set(project(fixturePolicy).map((fragment) => fragment.statement)).size, 5)
})

test("only the requested chip is editable", () => {
  const chips = project(fixturePolicy, { editableKeys: ["subagentScope"] }).filter(
    (fragment) => fragment.kind === "chip"
  )
  assert.deepEqual(
    chips.filter((fragment) => fragment.editable).map((fragment) => fragment.key),
    ["subagentScope"]
  )
})

test("advisory statement is omitted without an advisory model", () => {
  const policy = { ...fixturePolicy, advisoryModel: null }
  assert.equal(sentence(policy).includes("advisory"), false)
  assert.equal(new Set(project(policy).map((fragment) => fragment.statement)).size, 4)
})
