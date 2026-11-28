import assert from "node:assert/strict"
import { test } from "node:test"
import { capabilitySyncDecision, createCapabilitySync, residentSignature } from "./capability-sync.js"

test("capability sync: resident signature is order-insensitive", () => {
  assert.equal(residentSignature({ residentModels: ["b", "a"] }), "a|b")
  assert.equal(residentSignature(null), null)
  assert.equal(residentSignature({}), null)
})

test("capability sync: only a changed non-null signature triggers refresh", () => {
  assert.deepEqual(capabilitySyncDecision(null, { residentModels: ["a"] }), { changed: false, signature: "a" })
  assert.deepEqual(capabilitySyncDecision("a", { residentModels: ["a"] }), { changed: false, signature: "a" })
  assert.deepEqual(capabilitySyncDecision("a", { residentModels: ["a", "b"] }), { changed: true, signature: "a|b" })
  assert.deepEqual(capabilitySyncDecision("a", { residentModels: ["b", "a"] }), { changed: true, signature: "a|b" })
  assert.deepEqual(capabilitySyncDecision("a", null), { changed: false, signature: "a" })
})
test("capability sync wiring invalidates and refreshes only when the set changes", () => {
  let snapshot = { residentModels: ["a"] }
  let invalidated = 0
  let refreshed = 0
  const sync = createCapabilitySync({
    snapshotOf: () => snapshot,
    invalidate: () => {
      invalidated += 1
    },
    refresh: () => {
      refreshed += 1
    }
  })
  sync()
  assert.equal(invalidated, 0)
  snapshot = { residentModels: ["a"] }
  sync()
  assert.equal(invalidated, 0)
  snapshot = { residentModels: ["a", "b"] }
  sync()
  assert.equal(invalidated, 1)
  assert.equal(refreshed, 1)
  sync()
  assert.equal(invalidated, 1)
  snapshot = null
  sync()
  assert.equal(invalidated, 1)
})
