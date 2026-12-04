import assert from "node:assert/strict"
import { test } from "node:test"
import { Schema } from "effect"
import { defaultRoleChain } from "./roles.ts"
import {
  fixturePolicy,
  PolicySchema,
  project,
  sentence,
  validFloor,
  type Fragment
} from "./policy.ts"

const ENGINE = "oMLX"
type Chip = Extract<Fragment, { kind: "chip" }>
const chips = (fragments: ReadonlyArray<Fragment>): ReadonlyArray<Chip> =>
  fragments.filter((fragment): fragment is Chip => fragment.kind === "chip")

test("sentence names Controller, Workers, Assistants, Advisor and the engine, never a scope", () => {
  const text = sentence(fixturePolicy, defaultRoleChain, { engine: ENGINE })
  assert.equal(
    text,
    "Controller agent runs on DeepSeek 4.1 Flash. Workers use the flash-next model. Assistants are enabled and use flash-next. An advisory agent is available running on GPT 6.1 Sol. Local models run on oMLX."
  )
  assert.equal(/local and remote|remote models only|local models only|subagentScope|mainScope/.test(text), false)
  const statements = project(fixturePolicy, defaultRoleChain, { engine: ENGINE }).map(
    (fragment) => fragment.statement
  )
  assert.deepEqual([...new Set(statements)].sort(), [1, 2, 3, 4, 5])
})

test("the sentence makes a model of every role and an engine line, and no scope chip", () => {
  const keys = chips(project(fixturePolicy, defaultRoleChain)).map((fragment) => fragment.key)
  assert.deepEqual(keys, [
    "mainModel",
    "roles.l2.model",
    "roles.l3.enabled",
    "roles.l3.model",
    "advisoryModel"
  ])
  assert.equal(keys.some((key) => key.toLowerCase().includes("scope")), false)
})

test("only the requested chip is editable", () => {
  const fragments = project(fixturePolicy, defaultRoleChain, {
    editableKeys: ["roles.l3.enabled"]
  })
  assert.deepEqual(
    chips(fragments)
      .filter((fragment) => fragment.editable)
      .map((fragment) => fragment.key),
    ["roles.l3.enabled"]
  )
})

test("assistants render disabled and the engine line is omitted without engine evidence", () => {
  const roles = { ...defaultRoleChain, l3: { ...defaultRoleChain.l3, enabled: false } }
  const text = sentence(fixturePolicy, roles)
  assert.match(text, /Assistants are disabled and use flash-next\./)
  assert.equal(text.includes("Local models run on"), false)
  assert.equal(new Set(project(fixturePolicy, roles).map((fragment) => fragment.statement)).size, 4)
})

test("the policy document carries no scope fields; a legacy document loses them on load", () => {
  assert.deepEqual(Object.keys(fixturePolicy).sort(), [
    "advisoryModel",
    "floorTps",
    "mainModel",
    "rev"
  ])
  const decoded = Schema.decodeUnknownSync(PolicySchema)({
    subagentScope: "localOnly",
    mainScope: "remoteOnly",
    ...fixturePolicy
  })
  assert.equal("subagentScope" in decoded, false)
  assert.equal("mainScope" in decoded, false)
  assert.deepEqual(decoded, fixturePolicy)
})

test("validFloor is exported with the same boundaries as the aggregate", () => {
  assert.equal(validFloor(0), true)
  assert.equal(validFloor(100), true)
  assert.equal(validFloor(50), true)
  assert.equal(validFloor(-1), false)
  assert.equal(validFloor(101), false)
  assert.equal(validFloor(50.5), false)
  assert.equal(validFloor(NaN), false)
})
