import assert from "node:assert/strict"
import { test } from "node:test"
import { engineKindOf, selectEngineSource } from "./select.js"

test("select: the connection kind picks exactly one source", () => {
  const mlx = selectEngineSource({ kind: "mlx-serve", endpoint: "http://127.0.0.1:8080" })
  assert.equal(mlx.kind, "mlx-serve")
  assert.equal(mlx.source?.kind, "mlx-serve")
  assert.equal(mlx.error, null)

  const omlx = selectEngineSource({ kind: "omlx", endpoint: "http://127.0.0.1:11238" }, { omlxSource: { kind: "omlx", label: "oMLX" } })
  assert.equal(omlx.kind, "omlx")
  assert.equal(omlx.source?.kind, "omlx")
  // R-39-05: without a test double the selector builds the real oMLX source.
  const built = selectEngineSource({ kind: "omlx", endpoint: "http://127.0.0.1:11238" })
  assert.equal(built.source?.kind, "omlx")
  assert.equal(built.error, null, "oMLX is a first-class source, not a missing wiring")
})

test("select: no second engine is ever mounted", () => {
  const mlx = selectEngineSource({ kind: "mlx-serve", endpoint: "http://127.0.0.1:8080" }, { omlxSource: { kind: "omlx" } })
  assert.equal(mlx.source?.kind, "mlx-serve", "the inactive oMLX source is not returned")
})

test("select: an unknown kind is an error, not a fallback", () => {
  const unknown = selectEngineSource({ kind: "ollama" })
  assert.equal(unknown.source, null)
  assert.match(unknown.error ?? "", /unknown engine kind/u)
  assert.equal(selectEngineSource({}).source, null)
  assert.equal(selectEngineSource({ kind: "mlx_serve" }).kind, "mlx-serve", "the alias is accepted")
  assert.equal(engineKindOf({ kind: "MLX-SERVE" }), "mlx-serve", "kind matching is case-insensitive")
})
