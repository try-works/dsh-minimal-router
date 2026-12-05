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

// Run 39 (advisor Q5.4): an mlx-serve connection must never touch the oMLX admin
// API - the engine has none, and a stray /admin call is how "one engine at a time"
// would silently become two.
test("backend: an mlx-serve backend reads only mlx-serve endpoints, never /admin", async () => {
  const urls = []
  const backend = createLocalBackend({
    kind: "mlx-serve",
    baseUrl: "http://127.0.0.1:8080",
    fetchImpl: async (url) => {
      urls.push(String(url))
      const path = String(url).replace("http://127.0.0.1:8080", "")
      const body =
        path === "/v1/models" ? { data: [{ id: "models/qwen.gguf", architecture: {} }] }
          : path === "/props" ? { total_slots: 1, model_alias: "models/qwen.gguf", default_generation_settings: { n_ctx: 32768 } }
            : path === "/slots" ? [{ id: 0, n_ctx: 32768, is_processing: true }]
              : null
      return { ok: path !== "/metrics.json", status: path === "/metrics.json" ? 501 : 200, json: async () => body }
    }
  })
  assert.equal(backend.kind, "mlx-serve")
  assert.equal(typeof backend.read, "function", "read is a function, not a promise (r39-wire integration bug)")
  const snapshot = await backend.read({})
  assert.ok(urls.length > 0, "the reader performed reads")
  assert.equal(urls.some((url) => url.includes("/admin")), false, "no oMLX admin call on an mlx-serve backend")
  assert.equal(snapshot.engineMax, 1, "the ceiling comes from total_slots")
  assert.equal(snapshot.headroomRatio, null, "no memory view means unknown, never a number")
  assert.equal(snapshot.pressureLevel, null)
  assert.equal(snapshot.activity.waitingRequests, null, "no queue view means null, never zero")
})
