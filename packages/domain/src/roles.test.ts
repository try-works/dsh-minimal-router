import assert from "node:assert/strict"
import { test } from "node:test"
import {
  alwaysOn,
  defaultRoleChain,
  hasSwitch,
  validateRoles,
  RoleChainSchema,
  type RoleChain
} from "./roles.ts"

const chain = (patch: Partial<RoleChain> = {}): RoleChain => ({ ...defaultRoleChain, ...patch } as RoleChain)

test("roles: defaults match the approved page (35 / 45 / 40 / 30 tps)", () => {
  assert.deepEqual(
    [defaultRoleChain.l1.floorTps, defaultRoleChain.l2.floorTps, defaultRoleChain.l3.floorTps, defaultRoleChain.advisor.floorTps],
    [35, 45, 40, 30]
  )
  assert.deepEqual(RoleChainSchema.make(defaultRoleChain), defaultRoleChain)
})

test("roles: DEC-37-05 the Advisor defaults to no cap (null) while the levels default to 131k", () => {
  assert.equal(defaultRoleChain.l1.contextWindow, 131000)
  assert.equal(defaultRoleChain.l2.contextWindow, 131000)
  assert.equal(defaultRoleChain.l3.contextWindow, 131000)
  assert.equal(defaultRoleChain.advisor.contextWindow, null)
  assert.deepEqual(RoleChainSchema.make(defaultRoleChain), defaultRoleChain)
})

test("roles: L1, L2 and the Advisor are always on and carry no switch; only L3 does", () => {
  assert.equal(alwaysOn("l1"), true)
  assert.equal(alwaysOn("l2"), true)
  assert.equal(alwaysOn("advisor"), true)
  assert.equal(hasSwitch("l3"), true)
  assert.equal(hasSwitch("advisor"), false)
  assert.equal(hasSwitch("l1"), false)
  assert.equal(defaultRoleChain.l3.enabled, true)
  assert.equal(defaultRoleChain.advisor.enabled, true)
})

test("roles: the Advisor has no level index and answers to the Controller", () => {
  assert.equal(defaultRoleChain.advisor.parent, "l1")
  assert.equal("level" in defaultRoleChain.advisor, false)
})

test("roles: a model may not repeat inside one chain", () => {
  assert.deepEqual(validateRoles(chain()), [])
  const dup = chain({ l1: { ...defaultRoleChain.l1, fallbacks: ["deepseek-v4-pro", "deepseek-v4-pro"] } })
  assert.deepEqual(validateRoles(dup), [
    { field: "l1.fallbacks.1", message: "already in this chain" }
  ])
  const primary = chain({ l1: { ...defaultRoleChain.l1, fallbacks: [defaultRoleChain.l1.model] } })
  assert.deepEqual(validateRoles(primary), [
    { field: "l1.fallbacks.0", message: "already in this chain" }
  ])
})

test("roles: the floor is a whole number from 0 to 100", () => {
  const high = chain({ l2: { ...defaultRoleChain.l2, floorTps: 101 } })
  assert.deepEqual(validateRoles(high), [{ field: "l2.floorTps", message: "floor must be 0-100 tps" }])
  const fractional = chain({ l3: { ...defaultRoleChain.l3, floorTps: 40.5 } })
  assert.deepEqual(validateRoles(fractional), [{ field: "l3.floorTps", message: "floor must be 0-100 tps" }])
})

test("roles: L1 and L2 cannot be turned off", () => {
  const off = chain({ l1: { ...defaultRoleChain.l1, enabled: false } })
  assert.deepEqual(validateRoles(off), [{ field: "l1.enabled", message: "L1 and L2 are always on" }])
})

test("roles: an assigned model must exist in the catalogue when the host knows it", () => {
  const catalogue = ["deepseek-flash", "deepseek-v4-pro", "flash-next"]
  assert.deepEqual(validateRoles(chain(), catalogue), [])
  const missing = chain({ l3: { ...defaultRoleChain.l3, model: "retired-model" } })
  assert.deepEqual(validateRoles(missing, catalogue), [
    { field: "l3.model", message: "not in the catalogue" }
  ])
  // A bad fallback names its own index, not the primary row (the page marks the
  // field it is given; a primary-only path pointed at a read-only row).
  const badFallback = chain({ l1: { ...defaultRoleChain.l1, fallbacks: ["deepseek-v4-pro", "retired-model"] } })
  assert.deepEqual(validateRoles(badFallback, catalogue), [
    { field: "l1.fallbacks.1", message: "not in the catalogue" }
  ])
})
