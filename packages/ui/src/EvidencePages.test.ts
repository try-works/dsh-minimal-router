import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import {
  ActivityPage,
  ActivityPageMessage,
  EnginePage,
  EnginePageMessage,
  EngineSave,
  serializeKey,
  EvidenceNotice,
  EvidenceStatus,
  ModelsPage,
  ModelsPageMessage,
  RoutingPage,
  activityCsv,
  activityKpis,
  bandRates,
  filterActivityRows,
  modelCatalog
} from "./EvidencePages.ts"
import {
  fixtureActivityPayload,
  fixtureEmptyModelsPayload,
  fixtureEnginePayload,
  fixtureModelsPayload,
  fixtureRoutingPayload
} from "./evidence.fixtures.ts"

const filters = { window: "24h" as const, decision: "all" as const, gate: null }

test("activity csv exports exactly the filtered rows and a header", () => {
  const rows = fixtureActivityPayload().evidence.ledger.rows
  const lines = activityCsv(rows).split("\n")
  assert.equal(lines.length, rows.length + 1)
  assert.equal(
    lines[0],
    "at,requestId,decision,gate,model,provider,selectedModel,contextTokens,latencyMs,applied,reason"
  )
})

test("story: models starts on the selected model and picks a catalog row", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(ModelsPage, { payload: fixtureModelsPayload() })
    assert.equal(s.model.selected, "Llama 3.3 70B")
    s.send(ModelsPageMessage.PickedModelRow({ id: "Qwen3.6 Plus" }))
    assert.equal(s.model.selected, "Qwen3.6 Plus")
  })))
})

test("models catalog: local residents plus the policy remote main and advisory models", () => {
  const catalog = modelCatalog(fixtureModelsPayload())
  assert.deepEqual(
    catalog.map((row) => [row.id, row.state, row.role, row.local]),
    [
      ["Llama 3.3 70B", "loaded", "default · subagent", true],
      ["Qwen3.6 Plus", "resident", "subagent", true],
      ["Qwen3.7 Max", "pinned", "subagent · pinned", true],
      ["deepseek-v4-pro", "remote", "main · remote", false],
      ["deepseek-flash", "remote", "advisory · remote", false]
    ]
  )
  assert.deepEqual(
    catalog.filter((row) => row.local).map((row) => [row.id, row.tps, row.context, row.memory]),
    [
      ["Llama 3.3 70B", "54", "262k", "38.6 GB"],
      ["Qwen3.6 Plus", "48", "131k", "22.4 GB"],
      ["Qwen3.7 Max", "41", "131k", "31 GB"]
    ]
  )
})

test("models catalog: remote policy rows render when telemetry is empty", () => {
  assert.deepEqual(
    modelCatalog(fixtureEmptyModelsPayload()).map((row) => [row.id, row.state, row.role, row.local]),
    [["deepseek-v4-pro", "remote", "main · remote", false]]
  )
})

test("story: routing is a single read-only page and the model stays empty", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(RoutingPage, { payload: fixtureRoutingPayload() })
    assert.deepEqual(s.model, {})
  })))
})

test("routing bands: context bands count admitted decisions from the ledger", () => {
  const rows = fixtureRoutingPayload().evidence.ledger.rows
  assert.deepEqual(bandRates(rows), [
    { id: "0-8k", label: "0-8k", admitted: 4, total: 5 },
    { id: "8-32k", label: "8-32k", admitted: 0, total: 0 },
    { id: "32k+", label: "32k+", admitted: 0, total: 0 }
  ])
})

test("story: activity filters, pages and selects a row", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(ActivityPage, { payload: fixtureActivityPayload() })
    assert.equal(s.model.window, "24h")
    assert.equal(s.model.decision, "all")
    assert.equal(s.model.gate, null)
    s.send(ActivityPageMessage.PickedActivityDecision({ decision: "remote" }))
    assert.equal(s.model.decision, "remote")
    s.send(ActivityPageMessage.PickedActivityGate({ gate: "scope" }))
    assert.equal(s.model.gate, "scope")
    s.send(ActivityPageMessage.RequestedActivityPage({ page: 2 }))
    assert.equal(s.model.page, 2)
    s.send(ActivityPageMessage.PickedActivityRow({ id: "4f85:30" }))
    assert.equal(s.model.selectedId, "4f85:30")
    s.send(ActivityPageMessage.PickedActivityWindow({ window: "all" }))
    assert.equal(s.model.window, "all")
    assert.equal(s.model.page, 1)
  })))
})

test("activity filters: decision and gate narrow the ledger rows", () => {
  const rows = fixtureActivityPayload().evidence.ledger.rows
  assert.equal(filterActivityRows(rows, filters, "2026-11-27T14:32:05.000Z").length, 5)
  assert.deepEqual(
    filterActivityRows(rows, { ...filters, decision: "remote" }, "2026-11-27T14:32:05.000Z").map((row) => row.id),
    ["4f88:c1", "4f88:9a"]
  )
  assert.deepEqual(
    filterActivityRows(rows, { ...filters, gate: "floor" }, "2026-11-27T14:32:05.000Z").map((row) => row.id),
    ["4f89:07", "4f87:5e"]
  )
  assert.deepEqual(
    filterActivityRows(rows, { ...filters, window: "all", gate: "headroom" }, "2026-11-27T14:32:05.000Z").map((row) => row.id),
    ["4f88:9a", "4f85:30"]
  )
})

test("activity kpis: counts, context tokens and median decision latency", () => {
  assert.deepEqual(activityKpis(fixtureActivityPayload().evidence.ledger.rows), {
    total: 5,
    local: 3,
    remote: 2,
    applied: 4,
    contextTokens: 6000,
    medianDecisionMs: 1200
  })
  assert.deepEqual(activityKpis([]), {
    total: 0,
    local: 0,
    remote: 0,
    applied: 0,
    contextTokens: 0,
    medianDecisionMs: 0
  })
})



test("story: the shared status and notice shells render every state", async () => {
  for (const state of ["loading", "empty", "error"] as const) {
    await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const s = yield* Story.make(EvidenceStatus, { tab: "activity", state, message: "" })
      assert.deepEqual(s.model, {})
    })))
  }
  for (const state of ["stale", "offline", "partial"] as const) {
    await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const s = yield* Story.make(EvidenceNotice, { state, title: "Title", message: "Message" })
      assert.deepEqual(s.model, {})
    })))
  }
})
test("models catalog surfaces engine modalities and context window", () => {
  const payload = structuredClone(fixtureModelsPayload()) as any
  payload.view.residents[0].inputModalities = ["text", "image"]
  payload.view.residents[0].contextWindow = 1048576
  const row = modelCatalog(payload).find((entry) => entry.id === payload.view.residents[0].id)!
  assert.equal(row.modalities, "text + image")
  assert.equal(row.contextWindow, 1048576)
})
test("story: engine save success clears pending and the error", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(EnginePage, { payload: fixtureEnginePayload() })
    s.send(EnginePageMessage.UpdatedKey({ key: "sk-new" }))
    s.send(EnginePageMessage.RequestedSave())
    assert.equal(s.model.pending, true)
    s.resolve(EngineSave, EnginePageMessage.SaveSucceeded({ saved: true }))
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, null)
  })))
})

test("story: engine save failure shows the server message", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(EnginePage, { payload: fixtureEnginePayload() })
    s.send(EnginePageMessage.RequestedSave())
    s.resolve(EngineSave, EnginePageMessage.SaveFailed({ message: "invalid endpoint" }))
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, "invalid endpoint")
  })))
})

test("story: keyDraft is redacted in the model", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(EnginePage, { payload: fixtureEnginePayload() })
    s.send(EnginePageMessage.UpdatedKey({ key: "sk-secret-123" }))
    assert.equal(serializeKey(s.model.keyDraft), "sk-secret-123")
    assert.equal(String(s.model.keyDraft), "<redacted>")
  })))
})
