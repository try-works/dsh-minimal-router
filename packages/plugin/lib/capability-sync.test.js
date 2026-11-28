import assert from "node:assert/strict"
import { test } from "node:test"
import { capabilitySyncDecision, residentSignature } from "./capability-sync.js"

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
