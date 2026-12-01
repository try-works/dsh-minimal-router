import assert from "node:assert/strict"
import { test } from "node:test"
import { createSettingsStore, defaultSettings, validateContext, validateRoles } from "./settings-store.js"

test("settings store: defaults match the approved pages", () => {
  const s = defaultSettings()
  assert.deepEqual([s.context.prune.trimAbove, s.context.prune.keepHead, s.context.prune.keepTail], [20000, 10000, 4000])
  assert.equal(s.context.toolSubset.tools.length, 11)
  assert.deepEqual([s.roles.l1.floorTps, s.roles.l2.floorTps, s.roles.l3.floorTps, s.roles.advisor.floorTps], [35, 45, 40, 30])
  assert.equal(s.roles.advisor.enabled, false)
  assert.equal(s.roles.advisor.parent, "l1")
  assert.equal(s.rev, 1)
})

test("settings store: L1 and L2 are always on, so validation refuses turning them off", () => {
  const s = defaultSettings()
  s.roles.l1.enabled = false
  assert.deepEqual(validateRoles(s.roles), [{ field: "l1.enabled", message: "L1 and L2 are always on" }])
})

test("settings store: validation names the field for the page", () => {
  const s = defaultSettings()
  s.context.prune.keepHead = 15000
  s.context.prune.keepTail = 9000
  assert.deepEqual(validateContext(s.context), [{ field: "prune.keepTail", message: "head + tail exceed trim above" }])
  const dup = defaultSettings()
  dup.roles.l2.fallbacks = [dup.roles.l2.model]
  assert.deepEqual(validateRoles(dup.roles), [{ field: "l2.fallbacks.0", message: "already in this chain" }])
})

test("settings store: a write with the right rev applies and bumps it", () => {
  const store = createSettingsStore(defaultSettings())
  const next = { ...defaultSettings(), context: { ...defaultSettings().context, prune: { ...defaultSettings().context.prune, keepTail: 2000 } } }
  const result = store.write({ context: next.context, roles: next.roles }, 1)
  assert.equal(result.ok, true)
  assert.equal(result.settings.rev, 2)
  assert.equal(store.get().context.prune.keepTail, 2000)
})

test("settings store: a stale rev is a conflict carrying the current document", () => {
  const store = createSettingsStore(defaultSettings())
  const result = store.write({ context: defaultSettings().context, roles: defaultSettings().roles }, 9)
  assert.equal(result.ok, false)
  assert.equal(result.conflict, true)
  assert.equal(result.current.rev, 1)
})

test("settings store: invalid fragments are refused with the prefixed field", () => {
  const store = createSettingsStore(defaultSettings())
  const bad = defaultSettings()
  bad.roles.l3.floorTps = 101
  const result = store.write({ context: bad.context, roles: bad.roles }, 1)
  assert.equal(result.ok, false)
  assert.equal(result.invalid, true)
  assert.equal(result.field, "roles.l3.floorTps")
})

test("settings store: writing the same document does not bump the rev", () => {
  const store = createSettingsStore(defaultSettings())
  const result = store.write({}, 1)
  assert.equal(result.ok, true)
  assert.equal(result.settings.rev, 1)
})
