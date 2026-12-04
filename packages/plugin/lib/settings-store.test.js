import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import {
  createSettingsStore,
  defaultSettings,
  defaultSettingsFor,
  l3EnabledFromMaxDepth,
  loadSettingsOr,
  loadSettingsWithSource,
  maxDepthFromL3Enabled,
  validateContext,
  validateDocument,
  validateRoles,
  windowTokensFromSnapshot
} from "./settings-store.js"

test("settings store: defaults match the approved pages", () => {
  const s = defaultSettings()
  assert.deepEqual([s.context.prune.trimAbove, s.context.prune.keepHead, s.context.prune.keepTail], [20000, 10000, 4000])
  assert.equal(s.context.toolSubset.tools.length, 11)
  assert.deepEqual([s.roles.l1.floorTps, s.roles.l2.floorTps, s.roles.l3.floorTps, s.roles.advisor.floorTps], [35, 45, 40, 30])
  assert.equal(s.roles.advisor.enabled, true)
  assert.equal(s.roles.advisor.parent, "l1")
  assert.equal(s.rev, 1)
})

test("settings store: L1, L2 and the Advisor are always on, so validation refuses turning them off", () => {
  const s = defaultSettings()
  s.roles.l1.enabled = false
  assert.deepEqual(validateRoles(s.roles), [{ field: "l1.enabled", message: "L1 and L2 are always on" }], "the message keeps naming the level roles")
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
// Run 25 wave 2 (R-25-03): the model window must reach the Settings pages, or
// the no-telemetry state is unconditional and the reserve cap can never fire.
// The served document carries windowTokens, read-only and host-derived.

test("settings store: the served document carries the model window, null when unknown", () => {
  const plain = createSettingsStore(defaultSettings())
  assert.equal(plain.get().windowTokens, null)
  const known = createSettingsStore(defaultSettings(), { windowTokens: 262144 })
  assert.equal(known.get().windowTokens, 262144)
  let live = 200000
  const liveStore = createSettingsStore(defaultSettings(), { windowTokens: () => live })
  assert.equal(liveStore.get().windowTokens, 200000)
  live = 1048576
  assert.equal(liveStore.get().windowTokens, 1048576)
  assert.equal(createSettingsStore(defaultSettings(), { windowTokens: "big" }).get().windowTokens, null)
  assert.equal(createSettingsStore(defaultSettings(), { windowTokens: -1 }).get().windowTokens, null)
})

test("settings store: a write returns the served document, window included", () => {
  const store = createSettingsStore(defaultSettings(), { windowTokens: 262144 })
  const doc = defaultSettings()
  doc.context.prune = { ...doc.context.prune, keepTail: 2000 }
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, true)
  assert.equal(result.settings.windowTokens, 262144)
  assert.equal(result.settings.context.prune.keepTail, 2000)
})

test("settings store: the reserve cap fires on a known window and is skipped on a null window", () => {
  const doc = defaultSettings()
  const context = { ...doc.context, lazySummary: { ...doc.context.lazySummary, reserve: 4096 } }
  const unknown = createSettingsStore(defaultSettings())
  assert.equal(unknown.write({ context, roles: doc.roles }, 1).ok, true, "no window, no cap to exceed")

  const known = createSettingsStore(defaultSettings(), { windowTokens: 8192 })
  const refused = known.write({ context, roles: doc.roles }, 1)
  assert.equal(refused.ok, false)
  assert.equal(refused.invalid, true)
  assert.equal(refused.field, "context.lazySummary.reserve")
  assert.equal(refused.message, "reserve exceeds a quarter of the window")

  const roomy = createSettingsStore(defaultSettings(), { windowTokens: 65536 })
  assert.equal(roomy.write({ context, roles: doc.roles }, 1).ok, true)
})

test("settings store: a stored window is read-only, so the loader returns it as null", () => {
  const stored = { ...defaultSettings(), windowTokens: 200000 }
  assert.equal(loadSettingsOr("/d.json", () => JSON.stringify(stored)).windowTokens, null)
  const without = defaultSettings()
  delete without.windowTokens
  assert.equal(loadSettingsOr("/d.json", () => JSON.stringify(without)).windowTokens, null)
  assert.equal(loadSettingsOr("/d.json", () => JSON.stringify(defaultSettings())).windowTokens, null)
})

test("settings store: windowTokens must be null or a positive whole number in a document", () => {
  const doc = defaultSettings()
  doc.windowTokens = "200000"
  assert.deepEqual(validateDocument(doc).map((issue) => issue.field), ["windowTokens"])
  const zero = defaultSettings()
  zero.windowTokens = 0
  assert.deepEqual(validateDocument(zero).map((issue) => issue.field), ["windowTokens"])
})

test("settings window: the largest resident context window is the reported window", () => {
  const snapshot = {
    models: [
      { id: "local-a", contextLength: 262144 },
      { id: "local-b", contextLength: 1048576 },
      { id: "local-c", contextLength: null }
    ]
  }
  assert.equal(windowTokensFromSnapshot(snapshot), 1048576)
  assert.equal(windowTokensFromSnapshot({ models: [{ id: "a", contextWindow: 131072 }] }), 131072)
  assert.equal(windowTokensFromSnapshot({ models: [] }), null)
  assert.equal(windowTokensFromSnapshot({}), null)
  assert.equal(windowTokensFromSnapshot(null), null)
  assert.equal(windowTokensFromSnapshot({ models: [{ id: "a" }, { id: "b", contextLength: "big" }] }), null)
  assert.equal(windowTokensFromSnapshot({ models: [{ id: "a", contextLength: 0 }, { id: "b", contextLength: -5 }] }), null)
})
// Run 25 wave 2 (BLK-2): the catalogue rule could never fire because no
// catalogue reached the validator. The served document carries the engine
// catalogue, null when it is unknown (the catalogue-stale state).

test("settings store: the served document carries the catalogue, null when unknown", () => {
  assert.equal(createSettingsStore(defaultSettings()).get().catalogue, null)
  const known = createSettingsStore(defaultSettings(), { catalogue: ["local-a", "local-b"] })
  assert.deepEqual(known.get().catalogue, ["local-a", "local-b"])
  const live = createSettingsStore(defaultSettings(), { catalogue: () => ["local-c"] })
  assert.deepEqual(live.get().catalogue, ["local-c"])
  assert.equal(createSettingsStore(defaultSettings(), { catalogue: [] }).get().catalogue, null)
  assert.equal(createSettingsStore(defaultSettings(), { catalogue: "nope" }).get().catalogue, null)
})

test("settings store: a model outside a known catalogue is refused", () => {
  const store = createSettingsStore(defaultSettings(), { catalogue: ["deepseek-flash", "flash-next", "deepseek-v4-pro"] })
  const doc = defaultSettings()
  doc.roles.l3.model = "ghost-model"
  const refused = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(refused.ok, false)
  assert.equal(refused.invalid, true)
  assert.equal(refused.field, "roles.l3.model")
  assert.equal(refused.message, "not in the catalogue")
  assert.equal(store.get().rev, 1)

  const known = defaultSettings()
  known.roles.l3.model = "deepseek-v4-pro"
  assert.equal(store.write({ context: known.context, roles: known.roles }, 1).ok, true)
})

test("settings store: a null catalogue skips membership, the catalogue-stale state", () => {
  const store = createSettingsStore(defaultSettings(), { catalogue: () => null })
  const doc = defaultSettings()
  doc.roles.l3.model = "ghost-model"
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, true)
  assert.equal(result.settings.roles.l3.model, "ghost-model")
})

test("settings loader: catalogue is host-derived, so a stored catalogue loads as null", () => {
  const stored = { ...defaultSettings(), catalogue: ["local-a"] }
  assert.equal(loadSettingsOr("/d.json", () => JSON.stringify(stored)).catalogue, null)
  const without = defaultSettings()
  delete without.catalogue
  assert.equal(loadSettingsOr("/d.json", () => JSON.stringify(without)).catalogue, null)
  assert.equal(loadSettingsOr("/d.json", () => JSON.stringify(defaultSettings())).catalogue, null)
})

test("settings store: catalogue must be null or a list of model ids in a document", () => {
  const doc = defaultSettings()
  doc.catalogue = ["local-a", 7]
  assert.deepEqual(validateDocument(doc).map((issue) => issue.field), ["catalogue.1"])
  const notList = defaultSettings()
  notList.catalogue = "local-a"
  assert.deepEqual(validateDocument(notList).map((issue) => issue.field), ["catalogue"])
})
// Run 25 profile-write plan, T5: "Saved" must not be a lie. The store commits
// only after the injected persist succeeds; a failure is a storage field error
// with the document unchanged.

test("settings store: a committed write hands the new document to persist", () => {
  const persisted = []
  const store = createSettingsStore(defaultSettings(), {
    persist: (document) => persisted.push(JSON.parse(JSON.stringify(document)))
  })
  const doc = defaultSettings()
  doc.context.prune.keepTail = 2000
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, true)
  assert.equal(persisted.length, 1)
  assert.equal(persisted[0].rev, 2)
  assert.equal(persisted[0].context.prune.keepTail, 2000)
  assert.deepEqual(Object.keys(persisted[0]).sort(), ["context", "rev", "roles"])
})

test("settings store: a failed persist keeps the document dirty and returns field storage", () => {
  let fail = true
  const store = createSettingsStore(defaultSettings(), {
    persist: () => {
      if (fail) throw new Error("ENOSPC: no space left on device")
    }
  })
  const doc = defaultSettings()
  doc.context.prune.keepTail = 2000
  const refused = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(refused.ok, false)
  assert.equal(refused.invalid, true)
  assert.equal(refused.storage, true)
  assert.equal(refused.field, "storage")
  assert.match(refused.message, /ENOSPC/)
  assert.equal(store.get().rev, 1, "a failed persist never commits")
  assert.equal(store.get().context.prune.keepTail, 4000)

  // The page can retry against the same rev once storage recovers.
  fail = false
  const retried = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(retried.ok, true)
  assert.equal(retried.settings.rev, 2)
})

test("settings store: a no-op write does not persist", () => {
  let calls = 0
  const store = createSettingsStore(defaultSettings(), {
    persist: () => {
      calls += 1
    }
  })
  assert.equal(store.write({}, 1).ok, true)
  assert.equal(calls, 0)
})

test("settings store: a role model outside the catalogue is refused at write time", () => {
  const store = createSettingsStore(defaultSettings(), {
    catalogue: ["deepseek-flash", "flash-next", "deepseek-v4-pro"]
  })
  const doc = defaultSettings()
  doc.roles.l2.model = "ghost-model"
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, false)
  assert.deepEqual([result.invalid, result.field, result.message], [true, "roles.l2.model", "not in the catalogue"])
})
// DEC-25-11: roles.l1.floorTps stays in the document (the Roles page renders the
// L1 floor read-only against the policy value), but routing never reads it.

test("settings store: roles.l1.floorTps stays in the document shape", () => {
  const doc = defaultSettings()
  assert.equal(doc.roles.l1.floorTps, 35)
  doc.roles.l1.floorTps = 90
  assert.deepEqual(validateDocument(doc), [], "the field is still a valid document field")
  const store = createSettingsStore(defaultSettings())
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, true)
  assert.equal(store.get().roles.l1.floorTps, 90, "the document keeps the value; routing ignores it")
})
// Run 25 verifier fix: a catalogue refusal must name the ACTUAL offending chain
// entry. The verifier saw it land on the read-only L1 model row while the bad
// id was the L1 fallback (flash-next).

test("settings store: the catalogue error names the offending fallback, not the primary", () => {
  const store = createSettingsStore(defaultSettings(), {
    catalogue: ["deepseek-flash", "deepseek-v4-pro"]
  })
  const doc = defaultSettings()
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, false)
  assert.equal(result.invalid, true)
  assert.equal(result.field, "roles.l1.fallbacks.1", "flash-next is the L1 fallback, not the L1 model")
  assert.equal(result.message, "not in the catalogue")
  assert.equal(store.get().rev, 1)
})

test("settings store: a bad model in the middle of a chain names its own index", () => {
  const store = createSettingsStore(defaultSettings(), {
    catalogue: ["deepseek-flash", "flash-next", "deepseek-v4-pro"]
  })
  const doc = defaultSettings()
  doc.roles.l2.fallbacks = ["deepseek-flash", "ghost-fallback"]
  const result = store.write({ context: doc.context, roles: doc.roles }, 1)
  assert.equal(result.ok, false)
  assert.equal(result.field, "roles.l2.fallbacks.1")
})
// Run 25 verifier root cause: the shipped defaults hard-coded flash-next, which
// a real host does not advertise, so the served default document was born
// unsaveable. A fresh store derives its role chain from the live catalogue.

test("settings defaults: the default chain derives from the live catalogue", () => {
  const catalogue = ["inkling-2-mini", "qwen-3", "deepseek-flash", "deepseek-v4-pro"]
  const derived = defaultSettingsFor(catalogue, {
    mainModel: "deepseek-flash",
    localIds: ["inkling-2-mini", "qwen-3"]
  })
  assert.equal(derived.roles.l1.model, "deepseek-flash", "the policy main model wins when it is in the catalogue")
  assert.deepEqual(derived.roles.l1.fallbacks, ["inkling-2-mini", "qwen-3"])
  assert.equal(derived.roles.l2.model, "inkling-2-mini", "a child runs the first local id")
  assert.deepEqual(derived.roles.l2.fallbacks, ["qwen-3"])
  assert.equal(derived.roles.l3.model, "inkling-2-mini")
  assert.deepEqual(derived.roles.l3.fallbacks, [])
  assert.equal(derived.roles.advisor.model, "deepseek-flash")
  assert.deepEqual(
    [derived.roles.l1.floorTps, derived.roles.l2.floorTps, derived.roles.l3.floorTps, derived.roles.advisor.floorTps],
    [35, 45, 40, 30],
    "the designed floors are kept"
  )
  assert.equal(derived.roles.advisor.enabled, true)
  assert.equal(derived.roles.advisor.parent, "l1")
  assert.deepEqual(derived.context, defaultSettings().context, "only the roles derive")
  const ids = [
    derived.roles.l1.model, ...derived.roles.l1.fallbacks,
    derived.roles.l2.model, ...derived.roles.l2.fallbacks,
    derived.roles.l3.model, ...derived.roles.l3.fallbacks,
    derived.roles.advisor.model
  ]
  for (const id of ids) assert.ok(catalogue.includes(id), id + " must be a member of the catalogue")
  assert.equal(new Set([derived.roles.l1.model, ...derived.roles.l1.fallbacks]).size, 3, "l1 chain stays unique")
  assert.equal(new Set([derived.roles.l2.model, ...derived.roles.l2.fallbacks]).size, 2, "l2 chain stays unique")
  assert.deepEqual(validateDocument(derived), [])
})

test("settings defaults: no main model and no local id fall back to the first catalogue id", () => {
  const catalogue = ["inkling-2-mini", "deepseek-flash", "deepseek-v4-pro"]
  const derived = defaultSettingsFor(catalogue)
  assert.equal(derived.roles.l1.model, "inkling-2-mini")
  assert.deepEqual(derived.roles.l1.fallbacks, ["deepseek-flash", "deepseek-v4-pro"])
  assert.equal(derived.roles.l2.model, "inkling-2-mini")
  assert.deepEqual(derived.roles.l2.fallbacks, ["deepseek-flash"])
  assert.equal(derived.roles.advisor.model, "inkling-2-mini")
})

test("settings defaults: a main model outside the catalogue falls back to the first id", () => {
  const derived = defaultSettingsFor(["engine-a", "engine-b"], { mainModel: "not-advertised" })
  assert.equal(derived.roles.l1.model, "engine-a")
})

test("settings defaults: no catalogue keeps the fixed defaults", () => {
  assert.deepEqual(defaultSettingsFor(null), defaultSettings())
  assert.deepEqual(defaultSettingsFor([]), defaultSettings())
  assert.deepEqual(defaultSettingsFor(undefined), defaultSettings())
})

test("settings loader: reports whether the bytes were a document or the fallback", () => {
  const stored = { ...defaultSettings(), rev: 3 }
  assert.equal(loadSettingsWithSource("/d.json", () => JSON.stringify(stored)).source, "file")
  assert.equal(loadSettingsWithSource("/d.json", () => "{").source, "default")
  assert.equal(loadSettingsOr("/d.json", () => JSON.stringify(stored)).rev, 3, "loadSettingsOr keeps its contract")
})

test("settings store: a fresh store adopts catalogue-derived defaults on first read", () => {
  let catalogueReady = false
  const derived = defaultSettingsFor(["engine-a", "engine-b", "deepseek-flash"], {})
  const store = createSettingsStore(defaultSettings(), {
    useDerivedDefaults: true,
    deriveDefaults: () => (catalogueReady ? derived : null)
  })
  assert.equal(store.get().roles.l2.model, "flash-next", "the fixed document is served while the catalogue is unknown")
  catalogueReady = true
  assert.equal(store.get().roles.l2.model, "engine-a", "the first read after the catalogue loads derives")
  assert.deepEqual(store.get().roles.l2.fallbacks, ["engine-b"])
  assert.equal(store.write({}, 1).ok, true, "the adopted document is valid and does not bump the rev")
  assert.equal(store.get().rev, 1)
})

test("settings store: a stored document is never replaced by derived defaults", () => {
  const store = createSettingsStore(defaultSettings(), {
    useDerivedDefaults: false,
    deriveDefaults: () => defaultSettingsFor(["engine-a"])
  })
  assert.equal(store.get().roles.l1.model, "deepseek-flash")
})

// Erik (2026-12-03) live bug: a document stored before the Advisor became
// always-on kept enabled:false, the page had no switch to fix it, and Save was
// blocked forever. The store repairs it on load, on read and on write.
test("settings store: an older document with the Advisor off is repaired, not refused", () => {
  const legacy = defaultSettings()
  legacy.roles.advisor = { ...legacy.roles.advisor, enabled: false }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-legacy-"))
  const file = path.join(dir, "settings-pages.json")
  fs.writeFileSync(file, JSON.stringify(legacy))
  const loaded = loadSettingsOr(file, (target) => fs.readFileSync(target, "utf8"))
  assert.equal(loaded.source, undefined, "loadSettingsOr returns the document")
  assert.equal(loaded.roles.advisor.enabled, true, "the Advisor loads on")
  assert.deepEqual(validateRoles(loaded.roles), [], "and the document validates, so the page can save")

  const store = createSettingsStore(legacy)
  assert.equal(store.get().roles.advisor.enabled, true, "a read never serves the off state")
  const saved = store.write({ roles: { ...store.get().roles, advisor: { ...store.get().roles.advisor, enabled: false } } }, store.get().rev)
  assert.equal(saved.ok, true, "a write is repaired instead of refused: " + JSON.stringify(saved))
  assert.equal(saved.settings.roles.advisor.enabled, true)
})

// --- Run 36 R-36-09: the Assistants switch and subagent.maxDepth are one setting ---

test("settings store: maxDepth is the source of truth for the Assistants switch", () => {
  assert.equal(l3EnabledFromMaxDepth(2), true)
  assert.equal(l3EnabledFromMaxDepth(3), true)
  assert.equal(l3EnabledFromMaxDepth(1), false)
  assert.equal(l3EnabledFromMaxDepth(0), false)
  assert.equal(maxDepthFromL3Enabled(true), 2)
  assert.equal(maxDepthFromL3Enabled(false), 1)
})

test("settings store: mirrorL3Enabled keeps the routing document in step without bumping rev", () => {
  const store = createSettingsStore(defaultSettings())
  const loaded = store.get()
  assert.equal(loaded.roles.l3.enabled, true)
  assert.equal(store.mirrorL3Enabled(false), true, "the first mirror is a change")
  const mirrored = store.get()
  assert.equal(mirrored.roles.l3.enabled, false, "routing reads the DSH value, not a stale document")
  assert.equal(mirrored.rev, loaded.rev, "a derived mirror is not a document edit")
  assert.equal(store.mirrorL3Enabled(false), false, "a repeated mirror is a no-op")
  assert.equal(store.get().context, loaded.context, "only the switch is touched")
})

