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

test("route: a stale If-Match is a 409 that returns the current document", () => {
  const h = handlers()
  const doc = defaultSettings()
  const result = h.put({ context: doc.context, roles: doc.roles }, "7")
  assert.equal(result.status, 409)
  assert.equal(result.payload.rev, 1)
})

test("route: a missing If-Match is refused before any write", () => {
  const h = handlers()
  const result = h.put({ context: defaultSettings().context }, undefined)
  assert.equal(result.status, 400)
  assert.equal(result.payload.error.field, "if-match")
})

test("route: an invalid fragment is a 400 naming the field the page must mark", () => {
  const h = handlers()
  const doc = defaultSettings()
  doc.roles.l3.floorTps = 101
  const result = h.put({ roles: doc.roles }, "1")
  assert.equal(result.status, 400)
  assert.equal(result.payload.error.field, "roles.l3.floorTps")
})

test("route: a body that is not an object is refused", () => {
  const h = handlers()
  assert.equal(h.put("nope", "1").status, 400)
  assert.equal(h.put(null, "1").status, 400)
})
