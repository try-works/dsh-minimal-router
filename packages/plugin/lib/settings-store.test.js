import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import {
  createSettingsStore,
  defaultSettings,
  loadSettingsOr,
  validateContext,
  validateDocument,
  validateRoles
} from "./settings-store.js"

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

// Run 25 repair, defect 1 (review B3/B6): the store used to accept documents the
// typed schema refuses, so a stored document could be unloadable. One test per
// accepted-but-unloadable shape, written before the strict validator existed.

test("settings store: an unknown key in the patch is refused, not dropped", () => {
  const store = createSettingsStore(defaultSettings())
  const doc = defaultSettings()
  const result = store.write({ context: doc.context, roles: doc.roles, nope: true }, 1)
  assert.deepEqual(
    { ok: result.ok, invalid: result.invalid, field: result.field, message: result.message },
    { ok: false, invalid: true, field: "nope", message: "unknown field" }
  )
  assert.equal(store.get().rev, 1, "nothing was stored")
})

test("settings store: an unknown key inside a fragment is refused", () => {
  const doc = defaultSettings()
  doc.context.prune.extra = true
  doc.roles.l3.extra = 1
  assert.deepEqual(validateDocument(doc).map((issue) => issue.field), ["context.prune.extra", "roles.l3.extra"])
  const store = createSettingsStore(defaultSettings())
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, false)
  assert.equal(result.field, "context.prune.extra")
  assert.equal(store.get().context.prune.extra, undefined)
})

test("settings store: roles missing l2 or l3 are refused, not skipped", () => {
  const doc = defaultSettings()
  delete doc.roles.l2
  delete doc.roles.l3
  const store = createSettingsStore(defaultSettings())
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, false)
  assert.equal(result.invalid, true)
  assert.equal(result.field, "roles.l2")
  assert.equal(result.message, "role is required")
})

test("settings store: an advisor parent other than l1 is refused", () => {
  const doc = defaultSettings()
  doc.roles.advisor.parent = "l2"
  const store = createSettingsStore(defaultSettings())
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, false)
  assert.equal(result.field, "roles.advisor.parent")
  assert.equal(result.message, "advisor parent must be l1")
  assert.equal(store.get().roles.advisor.parent, "l1")
})

test("settings store: a fallback that is not a non-empty model id is refused", () => {
  const withNull = defaultSettings()
  withNull.roles.l1.fallbacks = ["deepseek-v4-pro", null]
  const store = createSettingsStore(defaultSettings())
  const nullResult = store.write({ context: withNull.context, roles: withNull.roles }, 1)
  assert.equal(nullResult.ok, false)
  assert.equal(nullResult.field, "roles.l1.fallbacks.1")
  assert.equal(nullResult.message, "must be a model id")
  assert.deepEqual(store.get().roles.l1.fallbacks, ["deepseek-v4-pro", "flash-next"])

  const withEmpty = defaultSettings()
  withEmpty.roles.l2.fallbacks = [""]
  const emptyResult = store.write({ context: withEmpty.context, roles: withEmpty.roles }, 1)
  assert.equal(emptyResult.field, "roles.l2.fallbacks.0")
})

test("settings store: a context without prune is refused, not a TypeError", () => {
  const doc = defaultSettings()
  delete doc.context.prune
  const store = createSettingsStore(defaultSettings())
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, false, "a context without prune is an invalid document")
  assert.equal(result.invalid, true)
  assert.equal(result.field, "context.prune")
  assert.equal(result.message, "must be an object")
  assert.equal(store.get().rev, 1)
})

test("settings store: every required field is type-checked and named", () => {
  const doc = defaultSettings()
  doc.context.prune.mode = "bogus"
  doc.context.prune.trimAbove = "20000"
  delete doc.context.lazySummary.perResult
  doc.roles.l2.floorTps = "45"
  delete doc.roles.advisor.enabled
  assert.deepEqual(validateDocument(doc).map((issue) => issue.field), [
    "context.prune.mode",
    "context.prune.trimAbove",
    "context.lazySummary.perResult",
    "roles.l2.floorTps",
    "roles.advisor.enabled"
  ])
})

test("settings store: a valid document has no issues", () => {
  assert.deepEqual(validateDocument(defaultSettings()), [])
})

// Run 25 repair, defect 3 (review B2): nothing loaded the persisted document at
// boot, so a restart lost it. The loader is pure enough to test with an injected
// readFile, and falls back to the defaults on absent, corrupt or invalid bytes.

test("settings loader: a present, valid file is the document", () => {
  const stored = { ...defaultSettings(), rev: 4 }
  const loaded = loadSettingsOr("/data/settings-pages.json", () => JSON.stringify(stored))
  assert.deepEqual(loaded, stored)
})

test("settings loader: a missing file falls back to the defaults", () => {
  const loaded = loadSettingsOr("/data/settings-pages.json", () => {
    throw new Error("ENOENT")
  })
  assert.deepEqual(loaded, defaultSettings())
})

test("settings loader: corrupt JSON falls back to the defaults", () => {
  assert.deepEqual(loadSettingsOr("/data/settings-pages.json", () => '{"context":'), defaultSettings())
  assert.deepEqual(loadSettingsOr("/data/settings-pages.json", () => "null"), defaultSettings())
})

test("settings loader: a stored document the schema refuses falls back to the defaults", () => {
  const stored = defaultSettings()
  stored.roles.advisor.parent = "l2"
  assert.deepEqual(loadSettingsOr("/data/settings-pages.json", () => JSON.stringify(stored)), defaultSettings())
})

test("settings loader: reads the real file when no reader is injected", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-load-"))
  const file = path.join(dir, "settings-pages.json")
  fs.writeFileSync(file, JSON.stringify({ ...defaultSettings(), rev: 7 }))
  assert.equal(loadSettingsOr(file).rev, 7)
  assert.deepEqual(loadSettingsOr(path.join(dir, "absent.json")), defaultSettings())
})
