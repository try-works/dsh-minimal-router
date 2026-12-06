import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { apply, inject, name } from "./index.js"
import { SPEED_SAMPLE_TTL_MS } from "./telemetry.js"
import { selectEngineSource } from "./engines/select.js"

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

// Run 35: the real DSH global tool names the test boot view advertises as
// restrictable - the 9 core page tools plus skill/ask_user_question, which are
// real DSH tools the page no longer offers by default. The subset/effective
// paths resolve against these ids.
const REAL_TOOL_NAMES = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "skill", "ask_user_question"
]

// DEC-36-24: a new session starts on the router default (roles.l1.model), so the
// default mock agent carries no native-picker override for the local catalogue.
const makeAgent = () => {
  let current = { provider: "omlx", model: "local-a" }
  const calls = []
  return {
    id: "session-1",
    session: { id: "session-1", header: { origin: "subagent", delegationDepth: 0 } },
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
    tools: {
      register: (definition) => tools.push(definition),
      view: () => ({ restrictableNames: new Set(REAL_TOOL_NAMES) })
    },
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

test("host plugin: registers four tools and the seven host hooks", () => {
  const { ctx, tools, hooks } = createContext()
  applyPlugin(ctx)

  assert.equal(name, "router")
  assert.deepEqual(inject, ["tools", "agents", "llm"])
  assert.deepEqual(
    tools.map((tool) => tool.name),
    ["router_policy", "router_ledger", "router_route", "list_tools"]
  )
  assert.deepEqual(
    hooks.map((hook) => hook.event),
    [
      "agent/status",
      // F-37-06: a second agent/status listener re-attempts the child preset once
      // the session header carries delegationDepth.
      "agent/status",
      "session/event",
      "session/disposed",
      "agent/inbox/claimed",
      "agent/pre-step",
      "agent/created",
      "tools/post-execute"
    ]
  )
})


const engineFetch = (models) => async (url) => {
  const target = String(url)
  if (target.includes("/admin/api/models")) {
    return {
      ok: true,
      json: async () => ({ models: models.map((model) => ({ id: model.id, model_context_len: model.contextWindow ?? 262144 })) })
    }
  }
  return {
    ok: true,
    json: async () => ({ data: models.map((model) => ({ id: model.id, name: model.id, model_type: "text", max_model_len: model.contextWindow ?? 262144 })) })
  }
}

// Run 36: a local route now comes from the role chain, so the catalogue and the
// derived default Roles document must be known before a decision chooses one.
const catalogueContext = (ids = ["local-a"]) => {
  const built = createContext()
  built.ctx.llm.listProviders = async () => [{ id: "engine", name: "Engine" }]
  built.ctx.llm.listModels = async () => ids.map((id) => ({ id, name: id }))
  return built
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 60))
// The policy main model is the L1 chain's first candidate (DEC-36-14); the
// settings document's l1 row writes it through the policy tool.
const seedMainModel = async (tools, model = "local-a") => {
  const policyTool = tools.find((tool) => tool.name === "router_policy")
  const written = await policyTool.execute({
    action: "write",
    expectedRev: 1,
    patch: { mainModel: { provider: "engine", model, label: model } }
  })
  assert.equal(written.ok, true)
}

test("host plugin: localProvider config maps the local decision to that provider", async () => {
  const { ctx, hooks, agents, tools } = catalogueContext(["local-a"])
  ctx.llm.listProviders = async () => [{ id: "custom-local", name: "custom-local" }]
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, {
    localProvider: "custom-local",
    routedSessions: ["session-1"],
    fetchImpl: engineFetch([{ id: "local-a" }])
  })
  await settle()
  await seedMainModel(tools)

  hooks.find((hook) => hook.event === "agent/status").handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [{ provider: "custom-local", model: "local-a" }])
})

test("host plugin: a pinned DSH-owned local provider keeps local routing", async () => {
  const { ctx, hooks, agents, tools } = catalogueContext(["local-a"])
  ctx.llm.listProviders = async () => [{ id: "omlx", name: "oMLX" }]
  ctx.llm.registerAdapter = () => {
    throw new Error("an adapter for provider already registered")
  }
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, {
    localProvider: "omlx",
    routedSessions: ["session-1"],
    fetchImpl: engineFetch([{ id: "local-a" }])
  })
  await settle()
  await seedMainModel(tools)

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
  applyPlugin(ctx, { localProvider: "ghost", routedSessions: ["session-1"], fetchImpl: engineFetch([]) })
  await settle()

  hooks.find((hook) => hook.event === "agent/status").handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [])
})

test("host plugin: registers the engine provider adapter", () => {
  const { ctx, adapters } = createContext()
  applyPlugin(ctx, {})

  assert.equal(adapters.length, 1)
  // DEC-37-11: the role-scoped routes ride the same adapter, so a role window can
  // be served per provider route.
  assert.deepEqual(adapters[0].providers, ["engine", "omlx", "engine-l1", "engine-l2", "engine-l3", "engine-advisor"])
  const adapter = adapters[0].adapter
  assert.deepEqual(adapter.providerInfo("engine"), { id: "engine", name: "Engine" })
  assert.equal(typeof adapter.listModels, "function")
  assert.equal(typeof adapter.resolveModel, "function")
  assert.equal(typeof adapter.prepareCall, "function")
  assert.equal(typeof adapter.imageRequestPricing, "function")
  assert.equal(typeof adapter.imageRequestTarget, "function")
})

test("host plugin: status selects before turn/start and pre-step writes one applied row", async () => {
  const { ctx, tools, hooks, agents } = catalogueContext(["local-a"])
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, { routedSessions: ["session-1"], fetchImpl: engineFetch([{ id: "local-a" }]) })
  await settle()
  await seedMainModel(tools)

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
  // Run 37 (F-37-04, proven limitation): DSH records the contextWindow only from
  // the LLM adapter's model metadata, and no plugin surface can cap it below the
  // model's window - so the pre-step handler passes the decision through
  // unchanged and injects no contextWindow (capped or null-cap alike).
  assert.equal(returned.kind, "enter")
  assert.equal(returned.context, undefined, "no contextWindow is injected (F-37-04)")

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
  const { ctx, tools } = catalogueContext(["local-a"])
  applyPlugin(ctx, { fetchImpl: engineFetch([{ id: "local-a" }]) })
  await settle()
  await seedMainModel(tools)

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

// Run 36 F-36-V1 (DEC-36-12): the registered tool is a surface like any other,
// so the ledger row and the decision both carry the caller's depth role.
test("host plugin: router_route records the caller's depth role, never a silent l1", async () => {
  const { ctx, tools } = catalogueContext(["local-a"])
  applyPlugin(ctx, { fetchImpl: engineFetch([{ id: "local-a" }]) })
  await settle()
  await seedMainModel(tools)

  const route = tools.find((tool) => tool.name === "router_route")
  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const agentAt = (header) => {
    const agent = makeAgent()
    return { ...agent, session: { id: agent.id, header: { origin: "subagent", ...header } } }
  }

  const depth2 = await route.execute({ requestId: "depth-2" }, { agent: agentAt({ delegationDepth: 2 }), callId: "call-d2" })
  assert.equal(depth2.ok, true)
  assert.equal(depth2.decision.role, "l3", "a depth-2 agent is l3 on the decision")
  assert.equal(depth2.row.role, "l3", "a depth-2 agent is l3 on the written row")

  const noDepth = await route.execute({ requestId: "no-depth" }, { agent: agentAt({}), callId: "call-nd" })
  assert.equal(noDepth.ok, true)
  assert.equal(noDepth.decision.role, "unknown", "a missing depth is unknown on the decision")
  assert.equal(noDepth.row.role, "unknown", "a missing depth is unknown on the written row")

  const listed = await ledger.execute({ action: "list" })
  const byRequest = Object.fromEntries(listed.rows.map((row) => [row.requestId, row]))
  assert.equal(byRequest["depth-2"].role, "l3", "the recorded ledger row carries l3")
  assert.equal(byRequest["no-depth"].role, "unknown")
})

// F-36-11: routing inheritance is transitive - a depth-2 assistant inherits from
// its depth-1 worker, which itself only inherited (no direct session entry), and
// still produces a routed row carrying role l3.
test("host plugin: a depth-2 session inherits routing transitively and records l3", async () => {
  const { ctx, hooks, agents, tools } = catalogueContext(["local-a"])
  const top = makeAgent()
  agents.set("session-top", top)
  applyPlugin(ctx, { routedSessions: ["session-top"], fetchImpl: engineFetch([{ id: "local-a" }]) })
  await settle()
  await seedMainModel(tools)

  const worker = makeAgent()
  worker.id = "session-worker"
  worker.session = { id: "session-worker", header: { origin: "subagent", delegationDepth: 1, parentSession: "session-top" } }
  agents.set("session-worker", worker)

  const assistant = makeAgent()
  assistant.id = "session-assistant"
  assistant.session = { id: "session-assistant", header: { origin: "subagent", delegationDepth: 2, parentSession: "session-worker" } }
  agents.set("session-assistant", assistant)

  const status = hooks.find((hook) => hook.event === "agent/status")
  const sessionEvent = hooks.find((hook) => hook.event === "session/event")
  const preStep = hooks.find((hook) => hook.event === "agent/pre-step")

  // The row is persisted on turn/start; agent/status only selects. Drive the
  // full sequence for each depth so both produce a row.
  for (const agent of [worker, assistant]) {
    status.handler({ agent, status: "running" })
    sessionEvent.handler({ id: agent.id }, { type: "turn/start", data: { turn: 1 } })
    await preStep.handler(
      { agent, messages: [], turn: 1, step: 1, signal: new AbortController().signal, modelSelection: agent.model.current() },
      async () => ({ kind: "enter", messages: [] })
    )
  }

  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  const roles = listed.rows.map((row) => row.role)
  assert.ok(roles.includes("l2"), "the depth-1 worker routes as l2")
  assert.ok(roles.includes("l3"), "the depth-2 assistant routes as l3 through inherited routing")
})

// F-36-10: the routing row records the context size DSH last reported, instead
// of a hardcoded 0.
test("host plugin: a routing row records the last reported context input tokens", async () => {
  const { ctx, hooks, agents, tools } = catalogueContext(["local-a"])
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, { routedSessions: ["session-1"], fetchImpl: engineFetch([{ id: "local-a" }]) })
  await settle()
  await seedMainModel(tools)

  const sessionEvent = hooks.find((hook) => hook.event === "session/event")
  // A prior step finished and DSH reported its input tokens.
  sessionEvent.handler({ id: "session-1" }, { type: "assistant/message", usage: { inputTokens: 12345, outputTokens: 67 } })

  const status = hooks.find((hook) => hook.event === "agent/status")
  const preStep = hooks.find((hook) => hook.event === "agent/pre-step")
  status.handler({ agent, status: "running" })
  sessionEvent.handler({ id: "session-1" }, { type: "turn/start", data: { turn: 1 } })
  await preStep.handler(
    { agent, messages: [], turn: 1, step: 1, signal: new AbortController().signal, modelSelection: agent.model.current() },
    async () => ({ kind: "enter", messages: [] })
  )

  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.equal(listed.rows[0].contextTokens, 12345, "the row records the last reported context input tokens")
})

// R-37-02: list_tools returns the full inventory (names only, no schemas) so a
// restricted child can still discover every tool the host knows.
test("host plugin: list_tools returns the full tool inventory", async () => {
  const { ctx, tools } = catalogueContext(["local-a"])
  applyPlugin(ctx)
  await settle()

  const list = tools.find((tool) => tool.name === "list_tools")
  const result = await list.execute({})
  assert.equal(result.ok, true)
  assert.deepEqual(result.tools, [...REAL_TOOL_NAMES].sort(), "list_tools returns the full known inventory")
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

// Run 35: this test used to seed config.prune.mode="headTail" and expect the
// boot-built pruner to obey it. The saved Context document is now the runtime
// truth, so a fresh profile runs its default document (reference/auto) and the
// config mode is only the fallback. The hook plumbing is the same; the mode the
// row records is the effective one.
test("host plugin: tools/post-execute prunes a subagent result and writes an audit row", async () => {
  const { ctx, hooks } = createContext()
  const collected = []
  applyPlugin(ctx, {
    prune: { mode: "headTail" },
    toolResultsWriter: (row) => collected.push(row)
  })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  assert.ok(hook, "registers the tools/post-execute hook")

  const exec = {
    name: "read",
    callId: "call-1",
    agent: { session: { id: "session-child-1", header: { origin: "subagent" } } }
  }
  const result = { content: [{ type: "text", text: "x".repeat(30000) }] }
  const decision = await hook.handler(exec, result, async () => ({ kind: "accept" }))

  assert.equal(decision.kind, "accept")
  const pruned = decision.content.find((block) => block.type === "text")
  assert.ok(pruned, "returns a text block")
  assert.ok(pruned.text.length < 30000, "shrinks the text")
  assert.match(pruned.text, /\[tool result pruned: reference\]/, "the default document's reference mode wins")

  assert.equal(collected.length, 1, "writes exactly one audit row")
  const row = collected[0]
  assert.equal(row.tool, "read")
  assert.equal(row.sessionId, "session-child-1")
  assert.equal(row.subagent, true)
  assert.equal(row.mode, "reference", "records the effective mode, not config headTail/off")
  assert.equal(row.effectiveMode, "reference")
  assert.ok(row.charsAfter < row.charsBefore)
})

test("host plugin: tools/post-execute leaves a main-session result untouched", async () => {
  const { ctx, hooks } = createContext()
  const collected = []
  applyPlugin(ctx, {
    prune: { mode: "headTail" },
    toolResultsWriter: (row) => collected.push(row)
  })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const exec = {
    name: "read",
    callId: "call-2",
    agent: { session: { id: "session-main-1", header: {} } }
  }
  const original = [{ type: "text", text: "y".repeat(30000) }]
  const decision = await hook.handler(exec, { content: original }, async () => ({ kind: "accept" }))

  assert.equal(decision.kind, "accept")
  assert.equal(decision.content, undefined, "does not replace the content")
  assert.equal(collected.length, 1, "still records an audit row")
  assert.equal(collected[0].mode, "skipped")
})

// --- Run 36 host wiring: model-only policy, legacy rows, maxDepth mirror, probe ---

const { defaultSettings, DEFAULT_TOOLS } = await import("./settings-store.js")

const engineSnapshot = {
  ...snapshot,
  preferredModel: "local-a",
  residentModels: ["local-a", "local-b"]
}

const bootHost = (dataDir, options = {}) => {
  const hooks = []
  const routes = []
  const warnings = []
  const tools = []
  const webCtx = {
    effect: (callback) => {
      try {
        callback()
      } catch {}
    },
    webServer: { register: (route) => routes.push(route) },
    get: () => undefined
  }
  const ctx = {
    tools: {
      register: (definition) => tools.push(definition),
      view: () => ({ restrictableNames: new Set(options.knownTools ?? REAL_TOOL_NAMES) })
    },
    agents: { get: () => undefined },
    on: (event, handler) => hooks.push({ event, handler }),
    effect: (callback) => {
      try {
        callback()
      } catch {}
    },
    logger: { warn: (message) => warnings.push(message) },
    llm: {
      registerAdapter: () => {},
      listProviders: async () => [],
      listModels: async () => [],
      ...(options.llm ?? {})
    },
    ...(options.settingsService === undefined ? {} : { settings: options.settingsService }),
    inject: (_names, callback) => callback(webCtx)
  }
  apply(ctx, {
    telemetry: async () => engineSnapshot,
    telemetrySnapshot: engineSnapshot,
    poll: false,
    now: () => new Date("2026-11-27T09:00:00.000Z"),
    dataDir,
    newId: () => "row-" + Math.random().toString(36).slice(2, 8),
    ...options
  })
  return { hooks, routes, warnings, tools }
}

const invokeRoute = async (route, request = {}) => {
  const req = {
    method: request.method ?? "GET",
    url: route.path,
    headers: request.headers ?? {},
    ...(request.body !== undefined ? { body: request.body } : {})
  }
  let status = 0
  let payload
  const res = {
    writeHead: (code) => {
      status = code
    },
    end: (text) => {
      try {
        payload = text === undefined ? undefined : JSON.parse(text)
      } catch {
        payload = text
      }
    }
  }
  await route.handler(req, res)
  return { status, payload }
}

const until = async (read, predicate, timeoutMs = 3000) => {
  const started = Date.now()
  let value = await read()
  while (!predicate(value) && Date.now() - started < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 10))
    value = await read()
  }
  return value
}

const fakeDepthService = (depth, options = {}) => {
  const updates = []
  return {
    updates,
    describe: async () => {
      if (options.fail === true) throw new Error("settings offline")
      return [{ ns: "subagent", revision: 1, value: { maxDepth: depth() } }]
    },
    update: async (ns, patch, revision) => {
      updates.push({ ns, patch: { ...patch }, revision })
    }
  }
}

test("host plugin: config.policy scope keys are dropped with one warning", async () => {
  const { ctx, tools, warnings } = createContext()
  applyPlugin(ctx, { policy: { subagentScope: "localOnly", mainScope: "remoteOnly", floorTps: 12 } })
  const policyTool = tools.find((tool) => tool.name === "router_policy")
  const body = await policyTool.execute({ action: "get" })
  assert.equal("subagentScope" in body.policy, false, "a stale scope seed never reaches the policy")
  assert.equal("mainScope" in body.policy, false)
  assert.equal(body.policy.floorTps, 12)
  const scopeWarnings = warnings.filter((warning) => /policy\.(subagentScope|mainScope)/.test(warning))
  assert.equal(scopeWarnings.length, 1, "the dropped scope keys are named once")
  assert.match(scopeWarnings[0], /model-only/)
})

test("host plugin: a legacy gate:'scope' row loads and dropped rows are logged, not silent", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-ledger-"))
  fs.mkdirSync(path.join(dataDir, "ledger"), { recursive: true })
  const legacy = {
    id: "legacy-scope",
    requestId: "req-legacy",
    omlxRequestId: null,
    agentId: null,
    decision: "local",
    model: "local-a",
    reason: "old scope decision",
    contextTokens: 10,
    floorTps: 50,
    latencyMs: 5,
    at: "2026-11-27T08:59:00.000Z",
    gate: "scope"
  }
  const dropped = {
    ...legacy,
    id: "dropped-gate",
    requestId: "req-dropped",
    gate: "speed"
  }
  fs.writeFileSync(path.join(dataDir, "ledger", "ledger.jsonl"), JSON.stringify(legacy) + "\n" + JSON.stringify(dropped) + "\n")

  const { ctx, tools, warnings } = createContext()
  applyPlugin(ctx, { dataDir })
  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.deepEqual(listed.rows.map((row) => row.id), ["legacy-scope"], "the legacy row survives the enum change")
  assert.equal(listed.rows[0].gate, "scope")
  const logged = warnings.filter((warning) => /dropped ledger row/.test(warning))
  assert.equal(logged.length, 1, "a dropped row is logged exactly once")
  assert.match(logged[0], /dropped-gate/)
  assert.match(logged[0], /gate/)
})

// Run 36 F-36-V5: a duplicate ledger id is the one remaining silent drop. It is
// now logged by id like every other rejected row.
test("host plugin: a duplicate ledger id is logged with its id, not dropped silently", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-duplicate-"))
  fs.mkdirSync(path.join(dataDir, "ledger"), { recursive: true })
  const row = {
    id: "duplicate-id",
    requestId: "req-duplicate",
    omlxRequestId: null,
    agentId: null,
    decision: "local",
    model: "local-a",
    reason: "same id twice",
    contextTokens: 10,
    floorTps: 50,
    latencyMs: 5,
    at: "2026-11-27T08:59:00.000Z",
    gate: "floor"
  }
  fs.writeFileSync(
    path.join(dataDir, "ledger", "ledger.jsonl"),
    JSON.stringify(row) + "\n" + JSON.stringify({ ...row, requestId: "req-duplicate-2" }) + "\n"
  )

  const { ctx, tools, warnings } = createContext()
  applyPlugin(ctx, { dataDir })
  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.deepEqual(listed.rows.map((entry) => entry.id), ["duplicate-id"], "a duplicate id is loaded once")
  const logged = warnings.filter((warning) => /duplicate-id/.test(warning))
  assert.equal(logged.length, 1, "the duplicate is logged once")
  assert.match(logged[0], /dropped ledger row/)
  assert.match(logged[0], /duplicate/i)
})

test("host plugin: roles.l3.enabled mirrors subagent.maxDepth on read, including an external change", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-depth-"))
  const stored = defaultSettings()
  stored.roles.l3.enabled = true
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))
  let depth = 1
  const settingsService = fakeDepthService(() => depth)
  const booted = bootHost(dataDir, { settingsService })
  const pages = booted.routes.find((route) => route.path === "/api/router/settings/pages")
  const overview = booted.routes.find((route) => route.path === "/api/router/overview")

  const read = await invokeRoute(pages)
  assert.equal(read.status, 200)
  assert.equal(read.payload.roles.l3.enabled, false, "maxDepth 1 means the Assistants switch reads disabled")

  const viaOverview = await invokeRoute(overview)
  assert.equal(viaOverview.payload.settings.roles.l3.enabled, false, "routing reads the same mirror")

  depth = 2
  const reread = await invokeRoute(pages)
  assert.equal(reread.payload.roles.l3.enabled, true, "an external maxDepth change shows on the next load")
})

test("host plugin: a save that changes the Assistants switch writes maxDepth", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-depth-save-"))
  let depth = 1
  const settingsService = fakeDepthService(() => depth)
  const booted = bootHost(dataDir, { settingsService })
  const pages = booted.routes.find((route) => route.path === "/api/router/settings/pages")
  const loaded = await invokeRoute(pages)
  assert.equal(loaded.payload.roles.l3.enabled, false)

  const next = JSON.parse(JSON.stringify(loaded.payload))
  next.roles.l3.enabled = true
  const saved = await invokeRoute(pages, {
    method: "PUT",
    headers: { "if-match": String(loaded.payload.rev) },
    body: { expectedRev: loaded.payload.rev, context: next.context, roles: next.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.issue, undefined)
  assert.equal(settingsService.updates.length, 1)
  assert.equal(settingsService.updates[0].ns, "subagent")
  assert.equal(settingsService.updates[0].patch.maxDepth, 2, "enabled writes maxDepth 2")
})

test("host plugin: the speed prober sweeps the local catalogue and records live traffic", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-probe-"))
  const sweeps = []
  const measured = []
  const prober = {
    sweeps,
    measured,
    samples: { measured: (id, tps) => measured.push([id, tps]) },
    sampleFor: () => null,
    sweep: async (ids) => {
      sweeps.push([...ids])
      return { probed: [...ids], skipped: [], results: [] }
    },
    reprobeBelowFloor: async () => ({ probed: [], skipped: [], results: [] })
  }
  bootHost(dataDir, {
    speedProber: prober,
    fetchImpl: engineFetch([
      { id: "local-a", contextWindow: 262144 },
      { id: "local-b", contextWindow: 262144 }
    ]),
    llm: {
      listProviders: async () => [{ id: "deepseek-official", name: "DeepSeek" }],
      listModels: async (provider) =>
        provider === "deepseek-official"
          ? [{ id: "deepseek-v4-pro", name: "DeepSeek V4 Pro" }]
          : [{ id: "local-a", name: "local-a" }, { id: "local-b", name: "local-b" }]
    }
  })
  const swept = await until(() => sweeps, (value) => value.length > 0)
  assert.deepEqual(swept[0], ["local-a", "local-b"], "the boot sweep covers the local engine catalogue only")
  assert.equal(swept[0].includes("deepseek-v4-pro"), false, "a remote model is never probed")

  // DEC-37-10: the boot snapshot's 64.5 is the engine's lifetime average, so it is
  // NOT seeded as a measurement; only a real per-request observation or a probe may
  // enter the store. The sweep still covers the local catalogue above.
  assert.deepEqual(measured, [], "the engine lifetime average is never seeded as a measurement")
})

// F-37-02 follow-up: when both catalogue sources are empty (the DSH model list
// and the engine adapter both have no local ids), the sweep falls back to the
// telemetry snapshot's resident models so a resident model is still probed.
test("host plugin: localCatalogueIds falls back to the telemetry snapshot residents when the catalogues are empty", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-fallback-"))
  const sweeps = []
  const prober = {
    sweeps,
    samples: { measured: () => {} },
    sampleFor: () => null,
    sweep: async (ids) => {
      sweeps.push([...ids])
      return { probed: [...ids], skipped: [], results: [] }
    },
    reprobeBelowFloor: async () => ({ probed: [], skipped: [], results: [] })
  }
  const fallbackSnapshot = { ...engineSnapshot, preferredModel: "resident-only", residentModels: ["resident-only"] }
  bootHost(dataDir, {
    speedProber: prober,
    fetchImpl: engineFetch([]),
    telemetry: async () => fallbackSnapshot,
    telemetrySnapshot: fallbackSnapshot,
    llm: { listProviders: async () => [{ id: "engine", name: "Engine" }], listModels: async () => [] }
  })
  const swept = await until(() => sweeps, (value) => value.length > 0)
  assert.deepEqual(swept[0], ["resident-only"], "the empty catalogues fall back to the snapshot's residents")
})

test("host plugin: a boot sweep probes a resident known only from the telemetry snapshot", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-bootprobe-"))
  const probed = []
  const prober = {
    samples: { measured: () => {} },
    sampleFor: () => null,
    sweep: async (ids) => {
      probed.push(...ids)
      return { probed: [...ids], skipped: [], results: [] }
    },
    reprobeBelowFloor: async () => ({ probed: [], skipped: [], results: [] })
  }
  const fallbackSnapshot = { ...engineSnapshot, preferredModel: "resident-only", residentModels: ["resident-only"] }
  bootHost(dataDir, {
    speedProber: prober,
    fetchImpl: engineFetch([]),
    telemetry: async () => fallbackSnapshot,
    telemetrySnapshot: fallbackSnapshot,
    llm: { listProviders: async () => [{ id: "engine", name: "Engine" }], listModels: async () => [] }
  })
  await until(() => probed, (value) => value.length > 0)
  assert.deepEqual(probed, ["resident-only"], "the boot sweep probes the snapshot-only resident")
})

// DEC-37-07: the periodic timer refreshes aged samples (staleMs = half the TTL)
// alongside the ten-minute below-floor re-probe, so a probe sample is renewed
// before it can expire and let the engine's lagging average fill the slot.
test("host plugin: the periodic timer calls both reprobeBelowFloor and refreshAged", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-refresh-"))
  const belowFloor = []
  const aged = []
  const prober = {
    samples: { measured: () => {} },
    sampleFor: () => null,
    sweep: async () => ({ probed: [], skipped: [], results: [] }),
    reprobeBelowFloor: async (ids) => {
      belowFloor.push([...ids])
      return { probed: [], skipped: [], results: [] }
    },
    refreshAged: async (ids, staleMs) => {
      aged.push([[...ids], staleMs])
      return { probed: [], skipped: [], results: [] }
    }
  }
  bootHost(dataDir, {
    speedProber: prober,
    reprobeIntervalMs: 20,
    fetchImpl: engineFetch([
      { id: "local-a", contextWindow: 262144 },
      { id: "local-b", contextWindow: 262144 }
    ]),
    llm: {
      listProviders: async () => [{ id: "deepseek-official", name: "DeepSeek" }],
      listModels: async (provider) =>
        provider === "deepseek-official"
          ? [{ id: "deepseek-v4-pro", name: "DeepSeek V4 Pro" }]
          : [{ id: "local-a", name: "local-a" }, { id: "local-b", name: "local-b" }]
    }
  })
  await until(() => belowFloor, (value) => value.length > 0)
  await until(() => aged, (value) => value.length > 0)
  assert.deepEqual(belowFloor[0], ["local-a", "local-b"], "the timer re-probes below-floor models")
  assert.deepEqual(aged[0][0], ["local-a", "local-b"], "the timer refreshes aged models")
  // DEC-37-09: the sweep re-probes anything older than one probe interval (2 min),
  // capped by half the TTL, so the floor gate always compares against a fresh
  // probe reading rather than the engine's outdated average.
  assert.equal(aged[0][1], Math.min(SPEED_SAMPLE_TTL_MS / 2, 2 * 60 * 1000), "refresh uses the probe interval as its staleness")
})


// DEC-37-10 (Owner): oMLX's observedTps is a lifetime aggregate (722,359 tokens /
// 63,347 s = 18.2 tps) and must never be recorded as a measurement.
test("host plugin: the engine's lifetime average is never recorded as a measured sample", async () => {
  const recorded = []
  const prober = {
    samples: { measured: (model, tps) => recorded.push({ model, tps }) },
    sampleFor: () => null,
    sweep: async () => ({ probed: [], skipped: [], results: [] })
  }
  const aggregate = { ...snapshot, observedTps: 18.2, observedTpsSource: "measured", preferredModel: "local-a" }
  const { ctx, tools, agents } = catalogueContext(["local-a"])
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, {
    routedSessions: ["session-1"],
    telemetry: async () => aggregate,
    telemetrySnapshot: aggregate,
    speedProber: prober,
    fetchImpl: engineFetch([{ id: "local-a" }])
  })
  await settle()
  await seedMainModel(tools)
  const routeTool = tools.find((tool) => tool.name === "router_route")
  await routeTool.execute({ requestId: "no-average-feed" })
  assert.deepEqual(recorded, [], "the aggregate 18.2 is not a measurement")
})

// DEC-37-09 (Owner): the probe reading replaces the engine's observed speed in the
// snapshot, so the gate and every reader decide on the current probe measurement
// rather than oMLX's lagging average.
test("host plugin: a fresh probe reading replaces the engine's outdated observed speed", async () => {
  const outdated = { ...snapshot, observedTps: 13.9, observedTpsSource: "measured", preferredModel: "local-a" }
  const prober = {
    samples: { measured: () => {} },
    sampleFor: (id) => (id === "local-a" ? { tps: 172, source: "probe", at: new Date("2026-11-27T09:00:00.000Z") } : null),
    sweep: async () => ({ probed: [], skipped: [], results: [] })
  }
  const { ctx, tools, agents } = catalogueContext(["local-a"])
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, {
    routedSessions: ["session-1"],
    telemetry: async () => outdated,
    telemetrySnapshot: outdated,
    speedProber: prober,
    fetchImpl: engineFetch([{ id: "local-a" }])
  })
  await settle()
  await seedMainModel(tools)
  const routeTool = tools.find((tool) => tool.name === "router_route")
  const decision = await routeTool.execute({ requestId: "probe-override" })
  assert.equal(decision.decision.target, "local", "the probe reading clears the floor")
  assert.match(decision.decision.reason, /172/, "the reason quotes the probe speed, not 13.9")
})
// DEC-37-12: a contended first reading after boot must self-correct quickly.
test("host plugin: a below-floor first reading is re-probed shortly after the boot sweep", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-index-correction-"))
  const belowFloor = []
  const prober = {
    samples: { measured: () => {} },
    sampleFor: () => null,
    sweep: async () => ({ probed: [], skipped: [], results: [] }),
    reprobeBelowFloor: async (ids) => {
      belowFloor.push([...ids])
      return { probed: [], skipped: [], results: [] }
    },
    refreshAged: async () => ({ probed: [], skipped: [], results: [] })
  }
  bootHost(dataDir, {
    speedProber: prober,
    speedCorrectionMs: 10,
    reprobeIntervalMs: 600_000,
    fetchImpl: engineFetch([{ id: "local-a", contextWindow: 262144 }]),
    llm: {
      listProviders: async () => [{ id: "deepseek-official", name: "DeepSeek" }],
      listModels: async (provider) =>
        provider === "deepseek-official"
          ? [{ id: "deepseek-v4-pro", name: "DeepSeek V4 Pro" }]
          : [{ id: "local-a", name: "local-a" }]
    }
  })
  const corrected = await until(() => belowFloor, (value) => value.length > 0)
  assert.deepEqual(corrected[0], ["local-a"], "the contended model is re-probed immediately, not in two minutes")
})
// F-37-06 (live): agent/created fires before the child's session header carries
// delegationDepth, so the depth-1 worker stayed on 'ptc'. The preset must be
// re-attempted from agent/status, where the depth is readable.
test("host plugin: the child preset is applied from agent/status when the depth is known", async () => {
  const { ctx, hooks } = createContext()
  const selected = []
  ctx.get = (name) => (name === "agentPresets"
    ? {
        resolve: async () => ({ id: "lean-worker" }),
        select: async (agent, preset) => {
          selected.push({ depth: agent.session.header.delegationDepth, preset })
        }
      }
    : undefined)
  applyPlugin(ctx)

  const created = hooks.find((hook) => hook.event === "agent/created")
  const statuses = hooks.filter((hook) => hook.event === "agent/status")
  assert.equal(statuses.length, 2, "the router listens on agent/status twice")

  // created: the header has no depth yet, so nothing is selected
  const agent = { id: "child-1", session: { id: "child-1", header: { origin: "subagent" } }, model: { current: () => null, select: () => {} } }
  created.handler({ agent })
  await settle()
  assert.deepEqual(selected, [], "no depth at creation: no preset guessed")

  // status: the depth is populated, so the worker gets its preset
  agent.session.header.delegationDepth = 1
  statuses[1].handler({ agent, status: "running" })
  await settle()
  assert.deepEqual(selected, [{ depth: 1, preset: "lean-worker" }], "the depth-1 worker gets lean-worker")

  // and it is not applied twice
  statuses[1].handler({ agent, status: "running" })
  await settle()
  assert.equal(selected.length, 1, "selected once per agent")
})

// R-36-10 (DEC-36-19): the engine's scheduler setting is the concurrency
// ceiling. A running local session fills the only slot, so the next decision
// falls back instead of adding a second session to the local engine.
test("host plugin: the engine's concurrency ceiling turns a second local session into a fallback", async () => {
  const ceilingSnapshot = { ...snapshot, engineMax: 1 }
  const { ctx, hooks, agents, tools } = catalogueContext(["local-a"])
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, {
    routedSessions: ["session-1"],
    telemetry: async () => ceilingSnapshot,
    telemetrySnapshot: ceilingSnapshot,
    fetchImpl: engineFetch([{ id: "local-a" }])
  })
  await settle()
  await seedMainModel(tools)

  const routeTool = tools.find((tool) => tool.name === "router_route")
  const before = await routeTool.execute({ requestId: "load-before" })
  assert.equal(before.decision.target, "local", "an idle pool still serves locally")

  hooks.find((hook) => hook.event === "agent/status").handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [{ provider: "engine", model: "local-a" }])
  hooks.find((hook) => hook.event === "session/event").handler(
    { id: "session-1" },
    { type: "turn/start", data: { turn: 1 } }
  )

  const atCeiling = await routeTool.execute({ requestId: "load-at-ceiling" })
  assert.equal(atCeiling.decision.target, "remote", "never queue, never pre-empt: fall back")
  assert.match(atCeiling.decision.reason, /local pool at ceiling \(1 of 1 sessions\)/)
  assert.equal(atCeiling.row.poolTps, 64.5, "the row preserves the pool throughput")
  assert.equal(atCeiling.row.activeLocalSessions, 1, "the row preserves the active session count")
})

// --- Run 35 S3: the saved Context document wires the runtime -----------------

const contextDocument = (mutate) => {
  const document = defaultSettings()
  mutate(document.context)
  return document
}

const documentDir = (document) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-"))
  fs.writeFileSync(path.join(dir, "settings-pages.json"), JSON.stringify(document))
  return dir
}

const childExec = (overrides = {}) => ({
  name: "read",
  callId: "call-r35",
  agent: { session: { id: "session-child-1", header: { origin: "subagent" } }, ...overrides }
})

const bigResult = (text = "x".repeat(30000)) => ({ content: [{ type: "text", text }] })

const acceptingNext = async () => ({ kind: "accept" })

// Slice A: the pruner reads the saved document, not the bundled config.

test("host plugin: the saved Context document drives prune enabled/mode/trigger over config.prune", async () => {
  const { ctx, hooks } = createContext()
  const collected = []
  const document = contextDocument((context) => {
    context.prune = { ...context.prune, enabled: true, mode: "reference", trigger: "auto" }
  })
  applyPlugin(ctx, {
    dataDir: documentDir(document),
    prune: { enabled: false, mode: "off", trigger: "off" },
    toolResultsWriter: (row) => collected.push(row)
  })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  assert.ok(hook, "registers the tools/post-execute hook")
  const decision = await hook.handler(childExec(), bigResult(), acceptingNext)

  assert.equal(decision.kind, "accept")
  const text = decision.content?.find((block) => block.type === "text")?.text ?? ""
  assert.match(text, /\[tool result pruned: reference\]/, "the document's mode replaced the body with the pointer")
  assert.equal(collected.length, 1, "writes exactly one audit row")
  assert.equal(collected[0].mode, "reference", "the audit row records the effective mode, not config's off")
  assert.equal(collected[0].effectiveMode, "reference")
})

test("host plugin: a saved prune.enabled=false makes the hook a no-op with no audit row", async () => {
  const { ctx, hooks } = createContext()
  const collected = []
  const document = contextDocument((context) => {
    context.prune = { ...context.prune, enabled: false, mode: "reference", trigger: "auto" }
  })
  applyPlugin(ctx, {
    dataDir: documentDir(document),
    prune: { mode: "headTail" },
    toolResultsWriter: (row) => collected.push(row)
  })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const original = bigResult()
  const decision = await hook.handler(childExec(), original, acceptingNext)
  assert.equal(decision.kind, "accept")
  assert.equal(decision.content, undefined, "the body is untouched")
  assert.equal(collected.length, 0, "the switch really stops the pruner: no audit row")
})

test("host plugin: a saved mode off never prunes", async () => {
  const { ctx, hooks } = createContext()
  const collected = []
  const document = contextDocument((context) => {
    context.prune = { ...context.prune, enabled: true, mode: "off", trigger: "off" }
  })
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const decision = await hook.handler(childExec(), bigResult(), acceptingNext)
  assert.equal(decision.content, undefined)
  assert.equal(collected.length, 0)
})

test("host plugin: a saved summary mode without the inline summariser warns once and disables pruning", async () => {
  const { ctx, hooks, warnings } = createContext()
  const collected = []
  const document = contextDocument((context) => {
    context.prune = { ...context.prune, enabled: true, mode: "summary", trigger: "auto", trimAbove: 100, keepHead: 20, keepTail: 10 }
    context.lazySummary = { ...context.lazySummary, enabled: false }
  })
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const first = await hook.handler(childExec(), bigResult("z".repeat(400)), acceptingNext)
  const second = await hook.handler(childExec({ session: { id: "session-child-2", header: { origin: "subagent" } } }), bigResult("z".repeat(400)), acceptingNext)

  assert.equal(first.content, undefined)
  assert.equal(second.content, undefined)
  assert.equal(collected.length, 0, "an unsupported mode disables pruning: no rows")
  const pruneWarnings = warnings.filter((warning) => /prune mode "summary"/.test(warning))
  assert.equal(pruneWarnings.length, 1, "exactly one visible warning, not one per result")
})

test("host plugin: a saved trigger always prunes a result below the size threshold", async () => {
  const { ctx, hooks } = createContext()
  const collected = []
  const document = contextDocument((context) => {
    context.prune = { ...context.prune, enabled: true, mode: "reference", trigger: "always" }
  })
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const decision = await hook.handler(childExec(), bigResult("z".repeat(4000)), acceptingNext)
  assert.ok(decision.content, "always ignores the per-result size gate")
  assert.equal(collected.length, 1)
  assert.equal(collected[0].mode, "reference")
  assert.ok(collected[0].charsAfter < collected[0].charsBefore, "the replacement is a real reduction")
  assert.equal(collected[0].kind, undefined, "a real reduction is not flagged as kept")
})

test("host plugin: a replacement larger than the body is kept and recorded, never grown", async () => {
  // Verifier finding E: trigger "always" hands a 10-character result to
  // reference mode, whose pointer is ~330 characters, so the "pruned" payload
  // grew. A replacement must never be larger than the body it replaces: keep the
  // original and record why.
  const { ctx, hooks } = createContext()
  const collected = []
  const document = contextDocument((context) => {
    context.prune = { ...context.prune, enabled: true, mode: "reference", trigger: "always" }
  })
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const decision = await hook.handler(childExec(), bigResult("0123456789"), acceptingNext)
  assert.equal(decision.content, undefined, "a 10-character body is not replaced by a longer pointer")
  assert.equal(collected.length, 1)
  assert.equal(collected[0].mode, "reference", "the row still records the attempted mode")
  assert.equal(collected[0].charsBefore, 10)
  assert.equal(collected[0].charsAfter, 10, "the row reports what the model actually saw")
  assert.equal(collected[0].kind, "kept-smaller", "the row records why nothing was replaced")
  assert.ok(collected[0].attemptedCharsAfter > collected[0].charsBefore, "and how large the pointer would have been")
})

test("host plugin: a summary larger than the body is kept, not grown", async () => {
  const { ctx, hooks } = createContext()
  installSummaryLlm(ctx, [{ type: "text-delta", text: "y".repeat(400) }])
  const collected = []
  const document = summaryDocument({ reserve: 1 }, { trigger: "always" })
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const exec = childExec()
  exec.agent.model = { current: () => ({ provider: "deepseek-official", model: "child-9" }) }
  const body = "ID-1234 " + "x".repeat(30)
  const decision = await hook.handler(exec, bigResult(body), acceptingNext)
  assert.equal(decision.content, undefined, "a longer summary never replaces a shorter body")
  assert.equal(collected.length, 1)
  assert.equal(collected[0].mode, "summarise")
  assert.equal(collected[0].kind, "kept-smaller")
  assert.equal(collected[0].charsAfter, Array.from(body).length)
  assert.equal(collected[0].summarised, true, "the attempt and its route are still recorded")
})

// Slice B: the saved tool subset is an ALLOWLIST over the page vocabulary.
//
// DEC-35-11: with P = the 9 core ids (DEFAULT_TOOLS) and S the saved selection,
// the child's allow set is
//
//   allow = [ t in S | P.has(t) && inherited.has(t) ]
//
// so a child gets exactly the selected core tools it inherits. Every other
// inherited tool (skill, ask_user_question, all mcp_* servers, the agent-team
// tools) is masked and reached through run_code. enabled:false makes no call.

const MODERN_CHILD_TOOLS = [
  ...REAL_TOOL_NAMES,
  "mcp__paper__get_basic_info",
  "mcp__paper__create_artboard",
  "mcp__paper__write_html",
  "mcp__effect-ui-devtools__list_sessions",
  "mcp__effect-ui-devtools__get_state",
  "team_task_create",
  "team_task_update",
  "team_task_list",
  "agent_teams"
]

// Every inherited tool outside the 9 core: masked by the allowlist, reached
// through run_code rather than handed out as a named tool.
const NON_CORE_TOOLS = [
  "skill",
  "ask_user_question",
  "mcp__paper__get_basic_info",
  "mcp__paper__create_artboard",
  "mcp__paper__write_html",
  "mcp__effect-ui-devtools__list_sessions",
  "mcp__effect-ui-devtools__get_state",
  "team_task_create",
  "team_task_update",
  "team_task_list",
  "agent_teams"
]

// A real child's scoped tools: a view over its inherited globals and a restrict()
// that really masks what it is handed, so a test proves visibility, not just calls.
const maskedChild = (knownNames = MODERN_CHILD_TOOLS, options = {}) => {
  const visible = new Set(knownNames)
  const calls = []
  const agent = {
    session: { id: "session-child-mcp", header: { origin: "subagent" } },
    ctx: {
      tools: {
        view: () => ({ restrictableNames: new Set(knownNames) }),
        restrict: (filter) => {
          calls.push(filter)
          if (options.fail === true) throw new Error("scope exploded")
          for (const name of [...visible]) if (!filter.allow.includes(name)) visible.delete(name)
        }
      }
    }
  }
  return { agent, visible, calls }
}

const childHook = (hooks) => hooks.find((h) => h.event === "agent/created")

const subsetWarnings = (warnings) => warnings.filter((warning) => /tool subset/.test(warning))

test("DEC-35-11: deselecting 'bash' masks bash and every non-core tool", async () => {
  const { ctx, hooks, warnings } = createContext()
  const selection = DEFAULT_TOOLS.filter((name) => name !== "bash")
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: selection }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })

  assert.equal(calls.length, 1, "one restriction per created subagent")
  assert.deepEqual(calls[0], { allow: selection }, "the allow set is exactly the selected core tools")
  assert.equal(visible.has("bash"), false, "the deselected core tool is masked")
  for (const name of NON_CORE_TOOLS) assert.equal(visible.has(name), false, name + " is masked, reached via run_code")
  assert.equal(subsetWarnings(warnings).length, 0, "nothing was ignored, so nothing is warned about")
})

test("DEC-35-11: the default 9-core selection restricts a child to the 9 core tools", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "an allowlist is always applied")
  assert.deepEqual(calls[0], { allow: [...DEFAULT_TOOLS] }, "the allow set is exactly the 9 core tools")
  assert.deepEqual([...visible], [...DEFAULT_TOOLS], "only the 9 core tools are visible")
  assert.equal(subsetWarnings(warnings).length, 0)
})

test("DEC-35-11: ids outside the page vocabulary are ignored with one warning and select nothing", async () => {
  const { ctx, hooks, warnings } = createContext()
  // No boot tool view means no migration, so the saved list reaches the spawn path.
  ctx.tools.view = () => null
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["code_run", "list_tools"] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "they cannot select anything, so nothing is allowed")
  assert.deepEqual([...visible], MODERN_CHILD_TOOLS)
  const ignored = warnings.filter((warning) => /code_run/.test(warning))
  assert.equal(ignored.length, 1, "exactly one warning names the ignored ids")
  assert.match(ignored[0], /list_tools/)

  // The same ids inside an otherwise complete selection select nothing extra.
  const complete = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS, "code_run", "list_tools"] }
  })
  const second = createContext()
  second.ctx.tools.view = () => null
  applyPlugin(second.ctx, { dataDir: documentDir(complete) })
  const child = maskedChild()
  await childHook(second.hooks).handler({ agent: child.agent, source: "create" })
  assert.equal(child.calls.length, 1, "the ignored ids select nothing, so the core selection still applies")
  assert.deepEqual(child.calls[0], { allow: [...DEFAULT_TOOLS] })
  assert.equal(second.warnings.filter((warning) => /code_run/.test(warning)).length, 1)
})

test("DEC-35-11: Owner's rev-15 file migrates to the 9 core and a child gets only those", async () => {
  const { ctx, hooks, warnings } = createContext()
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS, "code_run", "list_tools"] }
  })
  const dataDir = documentDir(stored)
  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1, "one warning names the dropped ids")
  assert.match(migrationWarnings[0], /code_run/)
  assert.match(migrationWarnings[0], /list_tools/)
  assert.doesNotMatch(migrationWarnings[0], /widen/, "migration never widens")
  assert.doesNotMatch(migrationWarnings[0], /OFF/)

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.deepEqual(
    onDisk.context.toolSubset,
    { enabled: true, tools: [...DEFAULT_TOOLS] },
    "exactly the 9 core tools; skill and ask_user_question are never added"
  )
  assert.equal(onDisk.rev, stored.rev, "the migration keeps the rev")
  assert.deepEqual(onDisk.context.prune, stored.context.prune, "the rest of the document survives")
  assert.deepEqual(onDisk.roles, stored.roles)

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "the migrated 9-core selection is enforced")
  assert.deepEqual(calls[0], { allow: [...DEFAULT_TOOLS] })
  assert.deepEqual([...visible], [...DEFAULT_TOOLS], "a child gets only the 9 core tools")
})

test("DEC-35-11: a valid 9-core subset with no unknown ids is NOT migrated", async () => {
  const { ctx, hooks, warnings } = createContext()
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS] }
  })
  const dataDir = documentDir(stored)
  const file = path.join(dataDir, "settings-pages.json")
  const before = fs.readFileSync(file, "utf8")
  applyPlugin(ctx, { dataDir })

  assert.equal(warnings.filter((warning) => /unknown tool id/.test(warning)).length, 0, "nothing unknown, so nothing is migrated")
  assert.equal(fs.readFileSync(file, "utf8"), before, "a valid document is not rewritten")

  const { agent, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "the full selection is still enforced")
  assert.deepEqual(calls[0], { allow: [...DEFAULT_TOOLS] })
})

test("DEC-35-11: a hand-edited read+bash subset with a ghost id keeps its narrowing", async () => {
  // [read, bash, ghost_id]: ghost_id names no DSH tool, so it is dropped; the
  // read+bash narrowing is kept exactly (never widened to the 9 core).
  const { ctx, hooks, warnings } = createContext()
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "bash", "ghost_id"] }
  })
  const dataDir = documentDir(stored)
  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1, "one warning names the dropped id")
  assert.match(migrationWarnings[0], /ghost_id/, "the dropped id is named")
  assert.doesNotMatch(migrationWarnings[0], /widen/, "a non-DSH unknown id is not called a predating list")

  const file = path.join(dataDir, "settings-pages.json")
  const onDisk = JSON.parse(fs.readFileSync(file, "utf8"))
  assert.deepEqual(
    onDisk.context.toolSubset,
    { enabled: true, tools: ["read", "bash"] },
    "only the ghost id is dropped; the read+bash narrowing is kept exactly"
  )
  assert.equal(onDisk.rev, stored.rev, "the migration keeps the rev")
  assert.deepEqual(onDisk.context.prune, stored.context.prune, "the rest of the document survives")

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "the kept narrowing is enforced with exactly one mask")
  assert.deepEqual(calls[0], { allow: ["read", "bash"] }, "the allow set is exactly the kept selection")
  for (const name of ["read", "bash"]) assert.ok(visible.has(name), name + " survives")
  for (const name of ["edit", ...NON_CORE_TOOLS]) assert.equal(visible.has(name), false, name + " is masked")
})

test("DEC-35-11: retired ids are dropped without widening and the kept core is enforced", async () => {
  const { ctx, hooks, warnings } = createContext()
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "write", "edit", "code_run", "list_tools"] }
  })
  const dataDir = documentDir(stored)
  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1, "one warning names the dropped ids")
  assert.match(migrationWarnings[0], /code_run/)
  assert.match(migrationWarnings[0], /list_tools/)
  assert.doesNotMatch(migrationWarnings[0], /widen/, "retired ids never widen")

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.deepEqual(
    onDisk.context.toolSubset,
    { enabled: true, tools: ["read", "write", "edit"] },
    "only the retired ids are dropped; the kept core is not widened"
  )
  assert.equal(onDisk.rev, stored.rev, "the migration keeps the rev")

  const { agent, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "the kept core is enforced")
  assert.deepEqual(calls[0], { allow: ["read", "write", "edit"] })
})

test("DEC-35-11: a clean 9-core saved list boots untouched", async () => {
  const { ctx, warnings } = createContext()
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS] }
  })
  const dataDir = documentDir(stored)
  const file = path.join(dataDir, "settings-pages.json")
  const before = fs.readFileSync(file, "utf8")
  applyPlugin(ctx, { dataDir })

  assert.equal(warnings.filter((warning) => /unknown tool id/.test(warning)).length, 0, "a clean list is not migrated")
  assert.equal(fs.readFileSync(file, "utf8"), before, "a clean list is not rewritten")
  const onDisk = JSON.parse(fs.readFileSync(file, "utf8"))
  assert.deepEqual(onDisk.context.toolSubset.tools, [...DEFAULT_TOOLS], "the 9-core list is untouched")
})

test("DEC-35-11: enabled:false makes no restrict call at all", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: false, tools: [...DEFAULT_TOOLS] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "the switch is off, so the host makes no call")
  assert.deepEqual([...visible], MODERN_CHILD_TOOLS)
  assert.equal(subsetWarnings(warnings).length, 0, "and it says nothing")
})

test("DEC-35-11: the shipped default on a fresh dataDir restricts a child to the 9 core tools", async () => {
  const { ctx, hooks, warnings } = createContext()
  const fresh = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-fresh-subset-"))
  applyPlugin(ctx, { dataDir: fresh })
  assert.equal(fs.existsSync(path.join(fresh, "settings-pages.json")), false, "the default is not persisted")

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "the default 9-core subset is always applied")
  assert.deepEqual(calls[0], { allow: [...DEFAULT_TOOLS] })
  for (const name of DEFAULT_TOOLS) assert.ok(visible.has(name), name + " is kept by the shipped default")
  for (const name of NON_CORE_TOOLS) assert.equal(visible.has(name), false, name + " is masked by the shipped default")
  assert.equal(subsetWarnings(warnings).length, 0)
})

test("host plugin: the subset allows exactly the selected core tools the child inherits", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "bash"] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, calls } = maskedChild(["read", "bash", "edit"])
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "one restriction per created subagent")
  assert.deepEqual(calls[0], { allow: ["read", "bash"] }, "edit is the deselected core tool this child inherits")
  assert.equal(warnings.filter((warning) => /unknown tool id/.test(warning)).length, 0, "a valid subset is not migrated")
})

// R-37-02 live-spawn gap: list_tools is registered on the host but the 9-core
// allow list masked it, so a restricted child could not discover anything. It must
// stay callable whenever the host knows it.
test("host plugin: a restricted child keeps list_tools callable for discovery", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "bash"] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild(["read", "bash", "list_tools"])
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "one restriction per created subagent")
  assert.deepEqual(calls[0], { allow: ["read", "bash", "list_tools"] }, "list_tools is kept for discovery even though it is not a core tool")
  assert.equal(visible.has("list_tools"), true, "the child can still call list_tools")
  assert.equal(subsetWarnings(warnings).length, 0)
})

test("host plugin: a selected core tool the child does not inherit drops out of the allow set", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "bash"] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, calls } = maskedChild(["read"])
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "read is selected and inherited, so the subset still applies")
  assert.deepEqual(calls[0], { allow: ["read"] }, "bash is not inherited, so it drops out")
  assert.equal(subsetWarnings(warnings).length, 0)
})

test("host plugin: a main agent is never restricted and a restrict failure never rejects creation", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    // Deselecting "bash" removes it from a child that inherits it, so restrict()
    // really runs and its failure path is exercised.
    context.toolSubset = { enabled: true, tools: DEFAULT_TOOLS.filter((name) => name !== "bash") }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })
  const hook = childHook(hooks)

  const main = {
    session: { id: "session-main-1", header: {} },
    ctx: { tools: { view: () => ({ restrictableNames: new Set(["read", "bash"]) }), restrict: () => { throw new Error("scope exploded") } } }
  }
  await hook.handler({ agent: main, source: "create" })

  const { agent: failing } = maskedChild(["read", "bash"], { fail: true })
  const outcome = await hook.handler({ agent: failing, source: "create" })
  assert.equal(outcome, undefined, "the serial agent/created listener must not reject")
  assert.ok(warnings.some((warning) => /scope exploded/.test(warning)), "the failure is visible")
})

// --- Run 37 F-37-03: the child's lean preset is SELECTED at spawn, not just
// displayed. The registry service (dsh-agent-preset-registry) is optional, so
// the router reads it through ctx.get("agentPresets") and guards when absent.

const presetChild = (delegationDepth, sessionId = "session-child-preset") => ({
  session: { id: sessionId, header: { origin: "subagent", delegationDepth } },
  ctx: { tools: { view: () => ({ restrictableNames: new Set(["read", "bash"]) }), restrict: () => {} } }
})

const registryCtx = (presets) => ({ get: (name) => (name === "agentPresets" ? presets : undefined) })

const presetRegistry = (overrides = {}) => {
  const calls = { select: [], list: 0, resolve: [] }
  const presets = {
    list: async () => {
      calls.list += 1
      return [{ id: "lean-worker" }, { id: "lean-assistant" }, { id: "ptc" }, ...overrides.extra ?? []]
    },
    resolve: async (id) => {
      calls.resolve.push(id)
      return { id }
    },
    select: async (agent, agentPreset) => {
      calls.select.push({ agentId: agent.session.id, agentPreset })
      return agentPreset
    },
    ...overrides.presets
  }
  return { presets, calls }
}

test("host plugin: a depth-1 child selects the lean-worker preset", async () => {
  const { ctx, hooks } = createContext()
  const registry = presetRegistry()
  ctx.get = registryCtx(registry.presets).get
  applyPlugin(ctx)

  const child = presetChild(1)
  await childHook(hooks).handler({ agent: child, source: "create" })
  assert.deepEqual(registry.calls.select, [{ agentId: "session-child-preset", agentPreset: "lean-worker" }], "the depth-1 child selects lean-worker")
})

test("host plugin: a depth-2 child selects the lean-assistant preset", async () => {
  const { ctx, hooks } = createContext()
  const registry = presetRegistry()
  ctx.get = registryCtx(registry.presets).get
  applyPlugin(ctx)

  const child = presetChild(2, "session-child-assistant")
  await childHook(hooks).handler({ agent: child, source: "create" })
  assert.deepEqual(registry.calls.select, [{ agentId: "session-child-assistant", agentPreset: "lean-assistant" }], "the depth-2 child selects lean-assistant")
})

test("host plugin: a deeper child selects the lean-assistant preset", async () => {
  const { ctx, hooks } = createContext()
  const registry = presetRegistry()
  ctx.get = registryCtx(registry.presets).get
  applyPlugin(ctx)

  const child = presetChild(3, "session-child-deep")
  await childHook(hooks).handler({ agent: child, source: "create" })
  assert.deepEqual(registry.calls.select, [{ agentId: "session-child-deep", agentPreset: "lean-assistant" }], "a deeper child stays on lean-assistant")
})

test("host plugin: a child whose role preset is unknown is not selected", async () => {
  const { ctx, hooks, warnings } = createContext()
  const registry = presetRegistry({ extra: [{ id: "custom-only" }] })
  // The registry knows nothing about the lean presets: resolve rejects.
  registry.presets.resolve = async (id) => { throw new Error("Unknown agent preset: " + id) }
  ctx.get = registryCtx(registry.presets).get
  applyPlugin(ctx)

  const child = presetChild(1)
  const outcome = await childHook(hooks).handler({ agent: child, source: "create" })
  assert.equal(outcome, undefined, "creation still completes")
  assert.deepEqual(registry.calls.select, [], "an unknown preset id is never selected")
  assert.ok(warnings.some((warning) => /lean-worker/.test(warning)), "the missing preset is warned about once")
})

test("host plugin: a throwing preset registry never rejects creation", async () => {
  const { ctx, hooks, warnings } = createContext()
  const registry = presetRegistry()
  registry.presets.select = async () => { throw new Error("registry exploded") }
  ctx.get = registryCtx(registry.presets).get
  applyPlugin(ctx)

  const child = presetChild(1)
  const outcome = await childHook(hooks).handler({ agent: child, source: "create" })
  assert.equal(outcome, undefined, "the serial agent/created listener must not reject")
  assert.ok(warnings.some((warning) => /registry exploded/.test(warning)), "the failure is visible")
})

test("host plugin: a depth-0 child (advisor) keeps its preset and is never lean-selected", async () => {
  const { ctx, hooks } = createContext()
  const registry = presetRegistry()
  ctx.get = registryCtx(registry.presets).get
  applyPlugin(ctx)

  const child = presetChild(0, "session-child-advisor")
  await childHook(hooks).handler({ agent: child, source: "create" })
  assert.deepEqual(registry.calls.select, [], "the advisor/none depth is left alone")
})

test("host plugin: a main session agent is never preset-selected", async () => {
  const { ctx, hooks } = createContext()
  const registry = presetRegistry()
  ctx.get = registryCtx(registry.presets).get
  applyPlugin(ctx)

  const main = { session: { id: "session-main-preset", header: { origin: "main" } }, ctx: { tools: { view: () => ({ restrictableNames: new Set(["read"]) }), restrict: () => {} } } }
  await childHook(hooks).handler({ agent: main, source: "create" })
  assert.deepEqual(registry.calls.select, [], "only subagent children are preset-selected")
})

test("host plugin: a host without the agentPresets service is left alone", async () => {
  const { ctx, hooks } = createContext()
  const registry = presetRegistry()
  applyPlugin(ctx)

  const child = presetChild(1)
  const outcome = await childHook(hooks).handler({ agent: child, source: "create" })
  assert.equal(outcome, undefined, "creation still completes")
  assert.deepEqual(registry.calls.select, [], "no registry means no selection")
  assert.ok(!ctx.get, "the test host genuinely has no agentPresets service")
})

// Slice C: the lazy-summary block drives the summariser.

const summaryDocument = (block, prune = {}) =>
  contextDocument((context) => {
    context.prune = { ...context.prune, enabled: true, mode: "summary", trigger: "auto", trimAbove: 100, keepHead: 20, keepTail: 10, ...prune }
    context.lazySummary = { ...context.lazySummary, enabled: true, model: "agent", reserve: 4, perResult: 1, identifiers: "index", ...block }
  })

const installSummaryLlm = (ctx, chunks = [{ type: "text-delta", text: "CONDENSED" }]) => {
  const calls = []
  ctx.llm.stream = (request) => {
    calls.push(request)
    return (async function* () {
      for (const chunk of chunks) yield chunk
    })()
  }
  return calls
}

test("host plugin: the lazy-summary block summarises a pruned result and records the model", async () => {
  const { ctx, hooks } = createContext()
  const calls = installSummaryLlm(ctx)
  const collected = []
  const document = summaryDocument({})
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const exec = childExec()
  exec.agent.model = { current: () => ({ provider: "deepseek-official", model: "child-9" }) }
  const decision = await hook.handler(exec, bigResult("ID-1234 " + "x".repeat(200)), acceptingNext)

  const text = decision.content?.find((block) => block.type === "text")?.text ?? ""
  assert.match(text, /CONDENSED/)
  assert.match(text, /Identifiers preserved: ID-1234/, "identifiers=index keeps the deterministic index")
  assert.equal(calls.length, 1)
  assert.deepEqual({ provider: calls[0].provider, model: calls[0].model }, { provider: "deepseek-official", model: "child-9" }, "model=agent uses the child's own model")
  assert.equal(calls[0].maxTokens, 4, "reserve bounds the summary budget")
  assert.equal(collected.length, 1)
  assert.equal(collected[0].mode, "summarise")
  assert.equal(collected[0].effectiveMode, "summarise")
  assert.equal(collected[0].summarised, true, "the audit row says it summarised")
  assert.deepEqual(collected[0].summariser, { provider: "deepseek-official", model: "child-9" })
})

test("host plugin: identifiers=drop omits the deterministic identifier index", async () => {
  const { ctx, hooks } = createContext()
  installSummaryLlm(ctx)
  const collected = []
  const document = summaryDocument({ identifiers: "drop" })
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const exec = childExec()
  exec.agent.model = { current: () => ({ provider: "deepseek-official", model: "child-9" }) }
  const decision = await hook.handler(exec, bigResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  const text = decision.content?.find((block) => block.type === "text")?.text ?? ""
  assert.equal(text, "CONDENSED")
  assert.equal(collected[0].mode, "summarise")
})

test("host plugin: a summariser failure never blocks the tool result", async () => {
  const { ctx, hooks } = createContext()
  ctx.llm.stream = async function* () {
    throw new Error("model unreachable")
  }
  const collected = []
  const document = summaryDocument({})
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: (row) => collected.push(row) })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const exec = childExec()
  exec.agent.model = { current: () => ({ provider: "deepseek-official", model: "child-9" }) }
  const decision = await hook.handler(exec, bigResult("x".repeat(400)), acceptingNext)

  assert.equal(decision.kind, "accept")
  assert.equal(decision.content, undefined, "the original body is kept when the summary fails")
  assert.equal(collected.length, 1)
  assert.equal(collected[0].mode, "summarise-unavailable")
  assert.equal(typeof collected[0].summarySkipped, "string", "the row records why it did not summarise")
})

test("host plugin: a reference-mode save never calls the summariser even when the block is on", async () => {
  const { ctx, hooks } = createContext()
  const calls = installSummaryLlm(ctx)
  const document = summaryDocument({}, { mode: "reference" })
  applyPlugin(ctx, { dataDir: documentDir(document), toolResultsWriter: () => {} })

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const exec = childExec()
  exec.agent.model = { current: () => ({ provider: "deepseek-official", model: "child-9" }) }
  await hook.handler(exec, bigResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  assert.equal(calls.length, 0, "the block is opt-in per result through the summary mode")
})

// --- Run 35 R-35-04: the served effective block + stored tool-id migration ---

const settingsRoute = (routes) => routes.find((route) => route.path === "/api/router/settings/pages")

test("host plugin: the served settings payload carries the effective runtime block", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-effective-"))
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(defaultSettings()))
  const { routes } = bootHost(dataDir, {
    llm: { stream: async function* () { yield { type: "text-delta", text: "condensed" } } }
  })
  const route = settingsRoute(routes)
  assert.ok(route, "registers the settings pages route")
  const { status, payload } = await invokeRoute(route)
  assert.equal(status, 200)
  assert.deepEqual(payload.effective, {
    prune: { enabled: true, mode: "reference", trigger: "auto", reason: "" },
    subset: {
      supported: true,
      limitation: "the child's context gets only the 9 core tools",
      applied: true
    },
    summary: { supported: true, model: "agent" }
  })
})

test("host plugin: the effective block follows a save and reports what is off", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-effective-save-"))
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(defaultSettings()))
  const { routes } = bootHost(dataDir, {
    llm: { stream: async function* () { yield { type: "text-delta", text: "condensed" } } }
  })
  const route = settingsRoute(routes)
  const loaded = await invokeRoute(route)
  const next = defaultSettings()
  next.context.prune = { ...next.context.prune, enabled: false }
  const saved = await invokeRoute(route, {
    method: "PUT",
    headers: { "if-match": String(loaded.payload.rev) },
    body: { expectedRev: loaded.payload.rev, context: next.context, roles: next.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.effective.prune.enabled, false)
  assert.equal(saved.payload.effective.prune.reason, "the switch is off")
  assert.equal(saved.payload.effective.summary.supported, true)
  const reloaded = await invokeRoute(route)
  assert.deepEqual(reloaded.payload.effective, saved.payload.effective, "the read and the save agree")
})

test("host plugin: an unsupported summary mode is reported off with its reason in the effective block", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-effective-summary-"))
  const document = defaultSettings()
  document.context.prune = { ...document.context.prune, mode: "summary" }
  document.context.lazySummary = { ...document.context.lazySummary, enabled: false }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(document))
  const { routes } = bootHost(dataDir)
  const { payload } = await invokeRoute(settingsRoute(routes))
  assert.equal(payload.effective.prune.enabled, false)
  assert.equal(payload.effective.prune.mode, "off")
  assert.match(payload.effective.prune.reason, /summary needs the inline summariser/)
  assert.equal(payload.effective.subset.supported, true)
  assert.equal(payload.effective.summary.supported, false)
})

test("host plugin: migration keeps a page-known core id even when the boot view is still loading", async () => {
  const { ctx, warnings } = createContext()
  // A plugin that registers a tool after the router would look absent at boot;
  // the page's own known core ids must not be treated as retired because of load
  // order.
  ctx.tools.view = () => ({ restrictableNames: new Set(["read"]) })
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-migrate-partial-"))
  const stored = defaultSettings()
  stored.context.toolSubset = { enabled: true, tools: ["read", "bash", "code_run", "list_tools"] }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))

  applyPlugin(ctx, { dataDir })

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.equal(onDisk.context.toolSubset.enabled, true, "the switch stays on")
  assert.deepEqual(
    [...onDisk.context.toolSubset.tools].sort(),
    ["read", "bash"].sort(),
    "only the ids that name no DSH tool are dropped; a page-known core id is kept"
  )
  const migration = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migration.length, 1)
  assert.match(migration[0], /code_run/)
  assert.match(migration[0], /list_tools/)
  assert.doesNotMatch(migration[0], /widen/, "migration never widens")
  assert.doesNotMatch(migration[0], /"bash"/, "a page-known core id is not called retired")
  assert.doesNotMatch(migration[0], /"read"/, "a live id is not called retired")
})

test("host plugin: load drops retired ids and keeps the core selection, rev-safe", async () => {
  const { ctx, warnings } = createContext()
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-migrate-"))
  const stored = defaultSettings()
  stored.context.toolSubset = { enabled: true, tools: ["read", "bash", "code_run", "list_tools"] }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))

  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1, "exactly one warning naming the retired ids")
  assert.match(migrationWarnings[0], /code_run/)
  assert.match(migrationWarnings[0], /list_tools/)
  assert.doesNotMatch(migrationWarnings[0], /widen/, "migration never widens")
  assert.doesNotMatch(migrationWarnings[0], /OFF/, "the subset is restored, not switched off")

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.equal(onDisk.context.toolSubset.enabled, true, "still enabled")
  assert.deepEqual(
    [...onDisk.context.toolSubset.tools].sort(),
    ["read", "bash"].sort(),
    "only the retired ids are dropped; the core selection is kept exactly"
  )
  assert.equal(onDisk.rev, stored.rev, "the migration keeps the rev")
  assert.deepEqual(onDisk.context.prune, stored.context.prune, "the rest of the document survives")
  assert.deepEqual(onDisk.roles, stored.roles)
})

test("host plugin: a subset with nothing selectable left is switched off at boot and names the ids", async () => {
  const { ctx, warnings } = createContext()
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-migrate-empty-"))
  const stored = defaultSettings()
  stored.context.toolSubset = { enabled: true, tools: ["code_run", "list_tools"] }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))

  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1)
  assert.match(migrationWarnings[0], /code_run/)
  assert.match(migrationWarnings[0], /list_tools/)
  assert.match(migrationWarnings[0], /OFF/, "an enabled list with nothing in it cannot stay on")
  assert.match(migrationWarnings[0], /Context tab/, "and where to re-choose it")

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.deepEqual(onDisk.context.toolSubset, { enabled: false, tools: [] })
  assert.equal(onDisk.rev, stored.rev)
})

test("host plugin: an already-valid saved subset boots without a migration warning or a write", async () => {
  const { ctx, warnings } = createContext()
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-migrate-clean-"))
  const stored = defaultSettings()
  stored.context.toolSubset = { enabled: true, tools: ["read", "skill"] }
  const file = path.join(dataDir, "settings-pages.json")
  fs.writeFileSync(file, JSON.stringify(stored))
  const before = fs.readFileSync(file, "utf8")

  applyPlugin(ctx, { dataDir })

  assert.equal(warnings.filter((warning) => /unknown tool id/.test(warning)).length, 0, "a valid list is not migrated")
  assert.equal(fs.readFileSync(file, "utf8"), before, "a clean document is not rewritten")
})

test("host plugin: an unknown saved prune mode keeps the document, warns once and does not prune", async () => {
  // Verifier finding A (1c/1d): the loader refused the file and served defaults
  // (rev 1, reference/auto), so a typo in one field silently replaced the whole
  // document and pruned behind the user's back. The document is kept, pruning is
  // off with reason "unknown mode <x>", and one warning names it.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-unknown-mode-"))
  const stored = defaultSettings()
  stored.rev = 6
  stored.context.prune = { ...stored.context.prune, mode: "bogus-mode" }
  stored.context.toolSubset = { enabled: true, tools: ["read"] }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))
  const collected = []
  const { hooks, routes, warnings } = bootHost(dataDir, { toolResultsWriter: (row) => collected.push(row) })

  const modeWarnings = warnings.filter((warning) => /unknown prune mode/.test(warning))
  assert.equal(modeWarnings.length, 1, "exactly one warning at boot")
  assert.match(modeWarnings[0], /bogus-mode/)
  assert.match(modeWarnings[0], /OFF/)

  const { status, payload } = await invokeRoute(settingsRoute(routes))
  assert.equal(status, 200)
  assert.equal(payload.rev, 6, "the document is kept, not replaced by the defaults")
  assert.equal(payload.context.prune.mode, "bogus-mode", "the typo is served, never silently repaired")
  assert.deepEqual(payload.context.toolSubset, { enabled: true, tools: ["read"] }, "the rest of the document survives")
  assert.equal(payload.effective.prune.enabled, false)
  assert.equal(payload.effective.prune.reason, "unknown mode bogus-mode")

  const hook = hooks.find((h) => h.event === "tools/post-execute")
  const first = await hook.handler(childExec(), bigResult(), acceptingNext)
  const second = await hook.handler(childExec(), bigResult(), acceptingNext)
  assert.equal(first.content, undefined, "a disabled pruner leaves the body alone")
  assert.equal(second.content, undefined)
  assert.equal(collected.length, 0, "no audit row: the pruner never ran")
  assert.equal(warnings.filter((warning) => /unknown prune mode/.test(warning)).length, 1, "the warning is not repeated per result")
})



// --- DEC-36-24: the native picker is a session-local L1 override; new sessions start on the default ---

test("host plugin: the native picker is a session-local L1 override and never mutates the router default", async () => {
  const { ctx, tools, hooks, agents } = catalogueContext(["local-a", "local-b"])
  const agent = makeAgent()
  agent.model.select({ provider: "engine", model: "local-b" })
  agent.calls.length = 0
  agents.set("session-1", agent)
  applyPlugin(ctx, { routedSessions: ["session-1"], fetchImpl: engineFetch([{ id: "local-a" }, { id: "local-b" }]) })
  await settle()
  await seedMainModel(tools, "local-a")

  const status = hooks.find((hook) => hook.event === "agent/status")
  const sessionEvent = hooks.find((hook) => hook.event === "session/event")
  const preStep = hooks.find((hook) => hook.event === "agent/pre-step")

  status.handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [{ provider: "engine", model: "local-b" }], "the picked model leads L1")

  sessionEvent.handler({ id: "session-1" }, { type: "turn/start", data: { turn: 1 } })
  await preStep.handler(
    { agent, messages: [], turn: 1, step: 1, signal: new AbortController().signal, modelSelection: agent.model.current() },
    async () => ({ kind: "enter", messages: [] })
  )

  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.equal(listed.rows[0].decision, "local")
  assert.equal(listed.rows[0].model, "local-b", "the picked model routes this session")
})

test("host plugin: a new session on the default has no override and routes the router default", async () => {
  const { ctx, tools, hooks, agents } = catalogueContext(["local-a"])
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, { routedSessions: ["session-1"], fetchImpl: engineFetch([{ id: "local-a" }]) })
  await settle()
  await seedMainModel(tools, "local-a")

  const status = hooks.find((hook) => hook.event === "agent/status")
  status.handler({ agent, status: "running" })
  assert.deepEqual(agent.calls, [{ provider: "engine", model: "local-a" }], "a new session starts on the default")
})

// --- Run 37 (F-37-12): the engine's per-request observation joins the ledger row ---

const sseChatResponse = (events) => {
  const encoded = events.map((event) => new TextEncoder().encode("data: " + JSON.stringify(event) + "\n\n"))
  let index = 0
  return {
    ok: true,
    status: 200,
    body: {
      getReader: () => ({
        read: async () => (index >= encoded.length ? { done: true, value: undefined } : { done: false, value: encoded[index++] })
      })
    }
  }
}

const chatFetch = (chatEventsByCall) => {
  let chatCalls = 0
  return async (url) => {
    const target = String(url)
    if (target.endsWith("/chat/completions")) {
      const events = chatEventsByCall[Math.min(chatCalls, chatEventsByCall.length - 1)]
      chatCalls += 1
      return sseChatResponse(events)
    }
    if (target.includes("/admin/api/models")) {
      return { ok: true, json: async () => ({ models: [{ id: "local-a", model_context_length: 262144 }] }) }
    }
    return { ok: true, json: async () => ({ data: [{ id: "local-a", name: "local-a", model_type: "llm", max_model_len: 262144 }] }) }
  }
}

const drainEngineCall = async (adapter, model) => {
  const call = adapter.prepareCall("engine", model)
  for await (const _chunk of call.stream({ messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }], signal: undefined })) void _chunk
}

test("host plugin: the session's ledger row gains omlxRequestId and contextTokens after the request completes", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-obs-join-"))
  const { ctx, tools, hooks, agents, adapters } = catalogueContext(["local-a"])
  const agent = makeAgent()
  agents.set("session-1", agent)
  applyPlugin(ctx, {
    dataDir,
    routedSessions: ["session-1"],
    fetchImpl: chatFetch([[
      { id: "chatcmpl-b0df6131", model: "local-a", choices: [{ index: 0, delta: { role: "assistant", content: "hi" } }] },
      {
        choices: [{ index: 0, delta: { content: "!", finish_reason: "stop" } }],
        usage: { prompt_tokens: 321, completion_tokens: 12, total_tokens: 333, time_to_first_token: 0.18, prompt_eval_duration: 0.52, generation_duration: 0.34 }
      }
    ]])
  })
  await settle()
  await seedMainModel(tools)

  const status = hooks.find((hook) => hook.event === "agent/status")
  const sessionEvent = hooks.find((hook) => hook.event === "session/event")
  const preStep = hooks.find((hook) => hook.event === "agent/pre-step")
  status.handler({ agent, status: "running" })
  sessionEvent.handler({ id: "session-1" }, { type: "turn/start", data: { turn: 1 } })
  await preStep.handler(
    { agent, messages: [], turn: 1, step: 1, signal: new AbortController().signal, modelSelection: agent.model.current() },
    async () => ({ kind: "enter", messages: [] })
  )

  // The engine completes the request; the adapter's onRequestObserved joins it.
  await drainEngineCall(adapters[0].adapter, "local-a")

  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.equal(listed.rows.length, 1)
  assert.equal(listed.rows[0].requestId, "session-1:1")
  assert.equal(listed.rows[0].omlxRequestId, "chatcmpl-b0df6131", "the engine id becomes the oMLX join")
  assert.equal(listed.rows[0].contextTokens, 321, "prompt tokens become the prefill/context figure")

  const observations = fs.readFileSync(path.join(dataDir, "request-observations.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line))
  assert.equal(observations.length, 1)
  assert.equal(observations[0].correlation, "key")
  assert.equal(observations[0].requestId, "session-1:1")
  assert.equal(observations[0].engineRequestId, "chatcmpl-b0df6131")
  assert.equal(observations[0].promptTokens, 321)
})

test("host plugin: two concurrent sessions never cross-attribute an observation", async () => {
  const { ctx, tools, hooks, agents, adapters } = catalogueContext(["local-a"])
  const agent1 = makeAgent()
  const agent2 = makeAgent()
  agent2.id = "session-2"
  agent2.session = { id: "session-2", header: { origin: "subagent", delegationDepth: 0 } }
  agents.set("session-1", agent1)
  agents.set("session-2", agent2)
  applyPlugin(ctx, {
    routedSessions: ["session-1", "session-2"],
    fetchImpl: chatFetch([
      [
        { id: "chatcmpl-1111", model: "local-a", choices: [{ index: 0, delta: { role: "assistant", content: "a" } }] },
        { choices: [{ index: 0, delta: { content: "A", finish_reason: "stop" } }], usage: { prompt_tokens: 111, completion_tokens: 1 } }
      ],
      [
        { id: "chatcmpl-2222", model: "local-a", choices: [{ index: 0, delta: { role: "assistant", content: "b" } }] },
        { choices: [{ index: 0, delta: { content: "B", finish_reason: "stop" } }], usage: { prompt_tokens: 222, completion_tokens: 2 } }
      ]
    ])
  })
  await settle()
  await seedMainModel(tools)

  const status = hooks.find((hook) => hook.event === "agent/status")
  const sessionEvent = hooks.find((hook) => hook.event === "session/event")
  const preStep = hooks.find((hook) => hook.event === "agent/pre-step")
  const enter = async () => ({ kind: "enter", messages: [] })

  status.handler({ agent: agent1, status: "running" })
  status.handler({ agent: agent2, status: "running" })
  sessionEvent.handler({ id: "session-1" }, { type: "turn/start", data: { turn: 1 } })
  sessionEvent.handler({ id: "session-2" }, { type: "turn/start", data: { turn: 1 } })
  await preStep.handler(
    { agent: agent1, messages: [], turn: 1, step: 1, signal: new AbortController().signal, modelSelection: agent1.model.current() },
    enter
  )
  await preStep.handler(
    { agent: agent2, messages: [], turn: 1, step: 1, signal: new AbortController().signal, modelSelection: agent2.model.current() },
    enter
  )

  // Both keys are set before either observation arrives; drain session-1 first.
  await drainEngineCall(adapters[0].adapter, "local-a")
  await drainEngineCall(adapters[0].adapter, "local-a")

  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  const bySession = Object.fromEntries(listed.rows.map((row) => [row.agentId, row]))
  assert.equal(bySession["session-1"].omlxRequestId, "chatcmpl-1111", "session-1 keeps its own engine id")
  assert.equal(bySession["session-1"].contextTokens, 111)
  assert.equal(bySession["session-2"].omlxRequestId, "chatcmpl-2222", "session-2 keeps its own engine id")
  assert.equal(bySession["session-2"].contextTokens, 222)
})

test("host plugin: an uncorrelated observation leaves the joined fields null, never guessed", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-obs-none-"))
  const { ctx, tools, adapters } = catalogueContext(["local-a"])
  applyPlugin(ctx, {
    dataDir,
    fetchImpl: chatFetch([[
      { id: "chatcmpl-orphan", model: "ghost-model", choices: [{ index: 0, delta: { role: "assistant", content: "x" } }] },
      { choices: [{ index: 0, delta: { content: "y", finish_reason: "stop" } }], usage: { prompt_tokens: 999, completion_tokens: 2 } }
    ]])
  })
  await settle()
  await seedMainModel(tools)

  // A row exists (written through the tool, no claimed/pre-step key), but the
  // observation is for a model the row and key set do not name.
  const route = tools.find((tool) => tool.name === "router_route")
  await route.execute({ turn: 2, step: 1, contextTokens: 0 }, { agent: makeAgent(), callId: "call-orphan", signal: new AbortController().signal })

  await drainEngineCall(adapters[0].adapter, "ghost-model")

  const ledger = tools.find((tool) => tool.name === "router_ledger")
  const listed = await ledger.execute({ action: "list" })
  assert.equal(listed.rows.length, 1, "the observation invented no second row")
  assert.equal(listed.rows[0].omlxRequestId, null, "an unattributable id is left null")
  assert.equal(listed.rows[0].contextTokens, 0, "an unattributable context is left uncaptured")

  const observations = fs.readFileSync(path.join(dataDir, "request-observations.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line))
  assert.equal(observations.length, 1)
  assert.equal(observations[0].correlation, "none")
  assert.equal(observations[0].rowId, null)
})

// Run 39 (DEC-39-02): an mlx-serve connection selects the mlx-serve source, whose
// label is what the host publishes as the engine fact - never "oMLX".
test("host plugin: the active source labels the engine (mlx-serve, not oMLX)", () => {
  const selected = selectEngineSource({ kind: "mlx-serve", endpoint: "http://127.0.0.1:8080" })
  assert.equal(selected.kind, "mlx-serve")
  assert.equal(selected.source.label, "mlx-serve")
  const omlx = selectEngineSource({ kind: "omlx", endpoint: "http://127.0.0.1:11238" })
  assert.equal(omlx.source.label, "oMLX")
})

// F-37-52 (Owner, 2026-12-06): live sessions reverted to hashed ids because the title
// was only read from record.header.title. The resolver now walks every known shape.
test("F-37-52 · the session title is read from every record shape before the id tail", () => {
  const source = fs.readFileSync(new URL("./index.js", import.meta.url), "utf8")
  const start = source.indexOf("const titleFromSessionRecord = ")
  assert.ok(start > 0, "the resolver exists")
  const body = source.slice(start, source.indexOf("const recentSessionRouting", start))
  for (const field of ["header.title", "header.name", "header.summary", "record?.title", "record?.name"]) {
    assert.ok(body.includes(field), "the resolver reads " + field)
  }
  assert.ok(body.indexOf("return null") > 0, "a missing title is null, never an empty string")
  // and the caller must prefer the resolver over the old single-field read
  const caller = source.slice(source.indexOf("const recentSessionRouting = "))
  assert.match(caller, /titleFromSessionRecord\(record\) \?\? titleOfSession\(headerId\)/u,
    "the caller falls back to the id tail only after every title source")
})
