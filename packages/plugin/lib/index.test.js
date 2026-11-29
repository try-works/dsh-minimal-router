import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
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

const makeAgent = () => {
  let current = { provider: "deepseek-official", model: "deepseek-v4-pro" }
  const calls = []
  return {
    id: "session-1",
    session: { id: "session-1", header: { origin: "subagent" } },
    model: {
      current: () => ({ ...current }),
      select: (selection) => {
        calls.push({ ...selection })
        current = { ...selection }
      }
    },
    calls
  }
}

const createContext = () => {
  const tools = []
  const hooks = []
  const warnings = []
  const agents = new Map()
  const effects = []
  const adapters = []
  const ctx = {
    tools: { register: (definition) => tools.push(definition) },
    agents: { get: (sessionId) => agents.get(sessionId) },
    on: (event, handler) => hooks.push({ event, handler }),
    effect: (callback, label) => effects.push({ callback, label }),
    logger: { warn: (message) => warnings.push(message) },
    llm: {
      registerAdapter: (providers, adapter) => adapters.push({ providers, adapter }),
      listProviders: async () => [],
      listModels: async () => []
    }
  }
  return { ctx, tools, hooks, warnings, agents, effects, adapters }
}

const applyPlugin = (ctx, options = {}) =>
  apply(ctx, {
    telemetry: async () => snapshot,
    telemetrySnapshot: snapshot,
    poll: false,
    now: () => new Date("2026-11-27T09:00:00.000Z"),
    dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "router-index-")),
    newId: () => "row-" + Math.random().toString(36).slice(2, 8),
    ...options
  })

test("host plugin: registers three tools and the five route-application hooks", () => {
  const { ctx, tools, hooks } = createContext()
  applyPlugin(ctx)

  assert.equal(name, "router")
  assert.deepEqual(inject, ["tools", "agents", "llm"])
  assert.deepEqual(
    tools.map((tool) => tool.name),
    ["router_policy", "router_ledger", "router_route"]
  )
  assert.deepEqual(
    hooks.map((hook) => hook.event),
    [
      "agent/status",
      "session/event",
      "session/disposed",
      "agent/inbox/claimed",
      "agent/pre-step"
    ]
  )
})


test("host plugin: localProvider config maps the local decision to that provider", () => {
  const { ctx, hooks, agents } = createContext()
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, { localProvider: "custom-local", routedSessions: ["session-1"] })

  hooks.find((hook) => hook.event === "agent/status").handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [{ provider: "custom-local", model: "local-a" }])
})

test("host plugin: a pinned DSH-owned local provider keeps local routing", async () => {
  const { ctx, hooks, agents } = createContext()
  ctx.llm.listProviders = async () => [{ id: "omlx", name: "oMLX" }]
  ctx.llm.listModels = async () => [{ id: "local-a", name: "local-a", provider: "omlx" }]
  ctx.llm.registerAdapter = () => {
    throw new Error("an adapter for provider already registered")
  }
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, { localProvider: "omlx", routedSessions: ["session-1"] })
  await new Promise((resolve) => setTimeout(resolve, 0))

  hooks.find((hook) => hook.event === "agent/status").handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [{ provider: "omlx", model: "local-a" }])
})

test("host plugin: an absent local provider falls back instead of selecting", async () => {
  const { ctx, hooks, agents } = createContext()
  ctx.llm.listProviders = async () => []
  ctx.llm.listModels = async () => {
    throw new Error("unknown provider")
  }
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, { localProvider: "ghost", routedSessions: ["session-1"] })
  await new Promise((resolve) => setTimeout(resolve, 0))

  hooks.find((hook) => hook.event === "agent/status").handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [])
})

test("host plugin: registers the engine provider adapter", () => {
  const { ctx, adapters } = createContext()
  applyPlugin(ctx, {})

  assert.equal(adapters.length, 1)
  assert.deepEqual(adapters[0].providers, ["engine", "omlx"])
  const adapter = adapters[0].adapter
  assert.deepEqual(adapter.providerInfo("engine"), { id: "engine", name: "Engine" })
  assert.equal(typeof adapter.listModels, "function")
  assert.equal(typeof adapter.resolveModel, "function")
  assert.equal(typeof adapter.prepareCall, "function")
  assert.equal(typeof adapter.imageRequestPricing, "function")
  assert.equal(typeof adapter.imageRequestTarget, "function")
})

test("host plugin: status selects before turn/start and pre-step writes one applied row", async () => {
  const { ctx, tools, hooks, agents } = createContext()
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, { routedSessions: ["session-1"] })

  const status = hooks.find((hook) => hook.event === "agent/status")
  const sessionEvent = hooks.find((hook) => hook.event === "session/event")
  const preStep = hooks.find((hook) => hook.event === "agent/pre-step")

  status.handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [{ provider: "engine", model: "local-a" }], "agent/status selects before turn/start")

  sessionEvent.handler(
    { id: "session-1" },
    { type: "turn/start", data: { turn: 1 } }
  )
  assert.equal(agent.calls.length, 1, "turn/start does not append reentrantly")

  const nextDecision = { kind: "enter", messages: [] }
  const returned = await preStep.handler(
    {
      agent,
      messages: [],
      turn: 1,
      step: 1,
      signal: new AbortController().signal,
      modelSelection: agent.model.current()
    },
    async () => nextDecision
  )
  assert.equal(returned, nextDecision)

  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.equal(listed.rows.length, 1)
  assert.equal(listed.rows[0].requestId, "session-1:1")
  assert.equal(listed.rows[0].decision, "local")
  assert.equal(listed.rows[0].model, "local-a")
  assert.equal(listed.rows[0].selectedModel, "local-a")
  assert.equal(listed.rows[0].provider, "engine")
  assert.equal(listed.rows[0].applied, true)
  assert.equal(listed.rows[0].appliedBy, "agent/status")
  assert.equal(listed.rows[0].surface, "agent/status")
})

test("host plugin: router_route returns the decision and row for the calling agent", async () => {
  const { ctx, tools } = createContext()
  applyPlugin(ctx)

  const route = tools.find((tool) => tool.name === "router_route")
  const result = await route.execute(
    { turn: 2, step: 3, contextTokens: 900 },
    {
      agent: makeAgent(),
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
  assert.equal(result.row.applied, false)
  assert.match(result.row.limitation, /router_route reports the decision/)
})

test("host plugin: stale config model identity is ignored with one warning", () => {
  const { ctx, warnings } = createContext()
  applyPlugin(ctx, {
    remoteProvider: "deepseek-official",
    remoteModel: "deepseek-v4-pro",
    remoteModels: [{ provider: "deepseek-official", model: "deepseek-v4-pro", role: "main" }],
    remoteReasoningEffort: "high"
  })
  const stale = warnings.filter((w) => /policy owns the main model/.test(w))
  assert.equal(stale.length, 1)
})

test("host plugin: config.policy.mainModel is dropped, not seeded", async () => {
  const { ctx, tools, warnings } = createContext()
  applyPlugin(ctx, { policy: { mainModel: { provider: "deepseek-official", model: "deepseek-v4-pro", label: "v4" } } })
  const policyTool = tools.find((tool) => tool.name === "router_policy")
  const body = await policyTool.execute({ action: "get" })
  assert.equal(body.policy.mainModel, null)
  const stale = warnings.filter((w) => /policy owns the main model/.test(w))
  assert.equal(stale.length, 1)
})

