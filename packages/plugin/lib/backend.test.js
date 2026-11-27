import assert from "node:assert/strict"
import { test } from "node:test"
import { createLocalBackend } from "./backend.js"

test("backend: omlx adapter exposes kind and read", () => {
  const backend = createLocalBackend({ baseUrl: "http://127.0.0.1:8000" })
  assert.equal(backend.kind, "omlx")
  assert.equal(typeof backend.read, "function")
})

test("backend: unsupported backend kind is rejected", () => {
  assert.throws(() => createLocalBackend({ kind: "mtplx" }), /unsupported local backend/)
})
