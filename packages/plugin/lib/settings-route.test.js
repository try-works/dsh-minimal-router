import assert from "node:assert/strict"
import { test } from "node:test"
import { createSettingsStore, defaultSettings } from "./settings-store.js"
import { createSettingsHandlers } from "./settings-route.js"

const handlers = () => createSettingsHandlers(createSettingsStore(defaultSettings()))

test("route: GET returns the document with its rev", () => {
  const h = handlers()
  const result = h.get()
  assert.equal(result.status, 200)
  assert.equal(result.payload.rev, 1)
  assert.equal(result.payload.context.prune.trimAbove, 20000)
  assert.equal(result.payload.roles.advisor.parent, "l1")
})

test("route: PUT with the matching If-Match applies and bumps the rev", () => {
  const h = handlers()
  const doc = defaultSettings()
  doc.context.prune.keepTail = 2000
  const result = h.put({ context: doc.context, roles: doc.roles }, "1")
  assert.equal(result.status, 200)
  assert.equal(result.payload.rev, 2)
  assert.equal(result.payload.context.prune.keepTail, 2000)
})

// Run 25 repair, defect 2 (review B4): the 409 payload must be the documented
// { ok:false, conflict:true, current, error:{field,message} } shape, because the
// page reads parsed.current and parsed.error.field. Asserting the payload keys
// exactly is what catches a re-shape under us.
test("route: a stale If-Match is a 409 with the current document under current and error.field rev", () => {
  const h = handlers()
  const doc = defaultSettings()
  const result = h.put({ context: doc.context, roles: doc.roles }, "7")
  assert.equal(result.status, 409)
  assert.deepEqual(result.payload, {
    ok: false,
    conflict: true,
    current: { context: doc.context, roles: doc.roles, rev: 1 },
    error: { field: "rev", message: "settings changed elsewhere" }
  })
  assert.equal(result.payload.current.rev, 1)
  assert.equal(result.payload.error.field, "rev")
  assert.equal(result.payload.rev, undefined, "the document is not the top level of the 409")
})

test("route: a missing If-Match is refused before any write", () => {
  const h = handlers()
  const result = h.put({ context: defaultSettings().context }, undefined)
  assert.equal(result.status, 400)
  assert.deepEqual(result.payload, { ok: false, error: { field: "if-match", message: "If-Match must carry the rev the page loaded" } })
})

test("route: an invalid fragment is a 400 naming the field the page must mark", () => {
  const h = handlers()
  const doc = defaultSettings()
  doc.roles.l3.floorTps = 101
  const result = h.put({ roles: doc.roles }, "1")
  assert.equal(result.status, 400)
  assert.deepEqual(result.payload, { ok: false, error: { field: "roles.l3.floorTps", message: "floor must be 0-100 tps" } })
})

test("route: a body that is not an object is refused", () => {
  const h = handlers()
  assert.deepEqual(h.put("nope", "1").payload, { ok: false, error: { field: "body", message: "body must be an object" } })
  assert.equal(h.put("nope", "1").status, 400)
  assert.equal(h.put(null, "1").status, 400)
})

test("route: the page body (expectedRev duplicate plus the two fragments) is accepted", () => {
  const h = handlers()
  const doc = defaultSettings()
  doc.context.prune.keepTail = 2500
  const result = h.put({ expectedRev: 1, context: doc.context, roles: doc.roles }, "1")
  assert.equal(result.status, 200)
  assert.equal(result.payload.rev, 2)
})

test("route: an unknown body key is refused instead of silently dropped", () => {
  const h = handlers()
  const doc = defaultSettings()
  const result = h.put({ context: doc.context, roles: doc.roles, nope: true }, "1")
  assert.equal(result.status, 400)
  assert.deepEqual(result.payload, { ok: false, error: { field: "nope", message: "unknown field" } })
})

test("route: a fragment the schema refuses is a 400, never an uncaught throw", () => {
  const h = handlers()
  const doc = defaultSettings()
  const withoutPrune = { toolSubset: doc.context.toolSubset, lazySummary: doc.context.lazySummary }
  const result = h.put({ context: withoutPrune, roles: doc.roles }, "1")
  assert.equal(result.status, 400)
  assert.deepEqual(result.payload, { ok: false, error: { field: "context.prune", message: "must be an object" } })
})
