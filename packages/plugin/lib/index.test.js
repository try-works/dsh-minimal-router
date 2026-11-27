import assert from "node:assert/strict"
import { test } from "node:test"
import { apply, inject, name } from "./index.js"

const snapshot = {
  fetchedAt: "2026-11-27T09:00:00.000Z",
  source: "http://127.0.0.1:8000",
  observedTps: 64.5,
  observedTpsSource: "live",
  headroomRatio: 0.6,
  pressureLevel: "ok",
  residentModels: ["local-a"],
  preferredModel: "local-a",
  stats: {
    avgGenerationTps: 42.5,
    avgPrefillTps: 120.5,
    totalRequests: 10,
    totalCachedTokens: 200,
    cacheEfficiency: 20,
    uptimeSeconds: 3600
  },
  activity: { activeRequests: 1, waitingRequests: 0, memoryUsedBytes: 40, memoryMaxBytes: 100 },
  device: { chipName: "Apple M3 Ultra", memoryGb: 512, gpuCores: 80 }
}

const createContext = () => {
  const tools = []
  const hooks = []
  const warnings = []
  const ctx = {
    tools: { register: (definition) => tools.push(definition) },
    on: (event, handler) => hooks.push({ event, handler }),
    logger: { warn: (message) => warnings.push(message) }
  }
  return { ctx, tools, hooks, warnings }
}

test("host plugin: registers three tools and one pre-step hook", () => {
  const { ctx, tools, hooks } = createContext()
  apply(ctx, { telemetry: async () => snapshot })

  assert.equal(name, "router")
  assert.deepEqual(inject, ["tools"])
  assert.deepEqual(
    tools.map((tool) => tool.name),
    ["router_policy", "router_ledger", "router_route"]
  )
  assert.deepEqual(hooks.map((hook) => hook.event), ["agent/pre-step"])
})

test("host plugin: pre-step hook writes one decision row and keeps the decision", async () => {
  const { ctx, tools, hooks } = createContext()
  apply(ctx, {
    telemetry: async () => snapshot,
    now: () => new Date("2026-11-27T09:00:00.000Z"),
    newId: () => "row-1"
  })

  const nextDecision = { kind: "enter", messages: [] }
  const returned = await hooks[0].handler(
    {
      agent: { id: "agent-1", session: { id: "session-1" } },
      messages: [],
      turn: 1,
      step: 1,
      signal: new AbortController().signal,
      modelSelection: { provider: "deepseek-official", model: "deepseek-flash" }
    },
    async () => nextDecision
  )

  assert.equal(returned, nextDecision)
  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.equal(listed.rows.length, 1)
  assert.equal(listed.rows[0].requestId, "session-1:1:1")
  assert.equal(listed.rows[0].decision, "local")
  assert.equal(listed.rows[0].model, "local-a")
  assert.equal(listed.rows[0].gate, "floor")
  assert.equal(listed.rows[0].policyRev, 1)
  assert.equal(listed.rows[0].surface, "pre-step")
  assert.equal(listed.rows[0].applied, false)
})

test("host plugin: router_route returns the decision and row for the calling agent", async () => {
  const { ctx, tools } = createContext()
  apply(ctx, {
    telemetry: async () => snapshot,
    now: () => new Date("2026-11-27T09:00:00.000Z"),
    newId: () => "row-tool"
  })

  const route = tools.find((tool) => tool.name === "router_route")
  const result = await route.execute(
    { turn: 2, step: 3, contextTokens: 900 },
    {
      agent: { id: "agent-1", session: { id: "session-1" } },
      callId: "call-1",
      signal: new AbortController().signal
    }
  )

  assert.equal(result.ok, true)
  assert.equal(result.tool, "router_route")
  assert.equal(result.decision.target, "local")
  assert.equal(result.row.requestId, "tool:call-1")
  assert.equal(result.row.turn, 2)
  assert.equal(result.row.step, 3)
  assert.equal(result.row.contextTokens, 900)
  assert.equal(result.row.surface, "router_route")
  assert.match(result.row.limitation, /router_route reports the decision/)
})
