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

// Run 35: the real DSH tool names the test tool view advertises (the same set
// the page now offers), so the subset/effective paths resolve against real ids.
const REAL_TOOL_NAMES = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "skill", "ask_user_question"
]

const makeAgent = () => {
  let current = { provider: "deepseek-official", model: "deepseek-v4-pro" }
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

test("host plugin: registers three tools and the seven host hooks", () => {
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

  const live = await until(() => measured, (value) => value.length > 0)
  assert.deepEqual(live[0], ["local-a", 64.5], "real traffic refreshes the sample store")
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

// Slice B: the saved tool subset is a SUBTRACTIVE mask over the page vocabulary.
//
// DEC-35-07: with P = the 11 page ids (DEFAULT_TOOLS, the ids the Context tab can
// show) and S the saved selection, the child's allow set is
//
//   allow = inheritedGlobals.filter((t) => !(P.has(t) && !S.has(t)))
//
// so only PAGE tools the user deselected are removed from a child. Every tool the
// page never lists (all mcp_* servers including Paper, the devtools MCP, the
// agent-team tools) is never touched, and a selection that deselects nothing makes
// no restrict() call at all. enabled:false makes no call and says nothing.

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

// Every tool a child must still see whenever its selection keeps it.
const PROTECTED_TOOLS = [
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

test("DEC-35-07: deselecting 'bash' removes bash and keeps skill, ask_user_question, MCP and team tools", async () => {
  const { ctx, hooks, warnings } = createContext()
  const selection = DEFAULT_TOOLS.filter((name) => name !== "bash")
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: selection }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })

  assert.equal(calls.length, 1, "one restriction per created subagent")
  assert.deepEqual(
    calls[0],
    { allow: MODERN_CHILD_TOOLS.filter((name) => name !== "bash") },
    "the inherited globals minus the one deselected page tool"
  )
  assert.equal(visible.has("bash"), false, "the deselected page tool is gone")
  for (const name of PROTECTED_TOOLS) assert.ok(visible.has(name), name + " survives the mask")
  assert.equal(subsetWarnings(warnings).length, 0, "nothing was ignored, so nothing is warned about")
})

test("DEC-35-07: a selection that lists all 11 page tools removes nothing", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "deselecting nothing must not make a mask")
  assert.deepEqual([...visible], MODERN_CHILD_TOOLS, "every inherited tool is still visible")
  assert.equal(subsetWarnings(warnings).length, 0)
})

test("DEC-35-07: ids outside the page vocabulary are ignored with one warning and remove nothing", async () => {
  const { ctx, hooks, warnings } = createContext()
  // No boot tool view means no migration, so the saved list reaches the spawn path.
  ctx.tools.view = () => null
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["code_run", "list_tools"] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "they cannot select anything, so nothing is removed")
  assert.deepEqual([...visible], MODERN_CHILD_TOOLS)
  const ignored = warnings.filter((warning) => /code_run/.test(warning))
  assert.equal(ignored.length, 1, "exactly one warning names the ignored ids")
  assert.match(ignored[0], /list_tools/)

  // The same ids inside an otherwise complete selection remove nothing extra.
  const complete = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS, "code_run", "list_tools"] }
  })
  const second = createContext()
  second.ctx.tools.view = () => null
  applyPlugin(second.ctx, { dataDir: documentDir(complete) })
  const child = maskedChild()
  await childHook(second.hooks).handler({ agent: child.agent, source: "create" })
  assert.equal(child.calls.length, 0, "the ignored ids select nothing, so the full selection still masks nothing")
  assert.deepEqual([...child.visible], MODERN_CHILD_TOOLS)
  assert.equal(second.warnings.filter((warning) => /code_run/.test(warning)).length, 1)
})

test("DEC-35-09: a subset that predates the page vocabulary is widened to every page tool on boot", async () => {
  // Erik's real file: the nine page ids that existed when it was authored plus the
  // retired code_run/list_tools. Dropping the retired ids alone would read 'absent'
  // as 'deselected' and silently remove skill and ask_user_question - ids he never
  // saw. DEC-35-09 widens the migrated selection to every page tool instead, so the
  // selection masks nothing and the child keeps every inherited global.
  const { ctx, hooks, warnings } = createContext()
  const pageIds = DEFAULT_TOOLS.filter((name) => name !== "skill" && name !== "ask_user_question")
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...pageIds, "code_run", "list_tools"] }
  })
  const dataDir = documentDir(stored)
  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1, "one warning names the retired ids and the widening")
  assert.match(migrationWarnings[0], /code_run/)
  assert.match(migrationWarnings[0], /list_tools/)
  assert.match(migrationWarnings[0], /widen/, "the warning says the selection was widened")
  assert.match(migrationWarnings[0], /every page tool/, "and what it was widened to")
  assert.match(migrationWarnings[0], /predate/, "and why: the saved list predates the current page tools")
  assert.doesNotMatch(migrationWarnings[0], /OFF/)

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.deepEqual(
    onDisk.context.toolSubset,
    { enabled: true, tools: [...DEFAULT_TOOLS] },
    "every page tool is selected, still enabled"
  )
  assert.equal(onDisk.rev, stored.rev, "the migration keeps the rev")
  assert.deepEqual(onDisk.context.prune, stored.context.prune, "the rest of the document survives")
  assert.deepEqual(onDisk.roles, stored.roles)

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "the selection selects every page tool, so no mask is applied")
  assert.deepEqual([...visible], MODERN_CHILD_TOOLS, "a child keeps every inherited global, skill and ask_user_question included")
})

test("DEC-35-09: a valid nine-id subset with no retired ids is NOT widened", async () => {
  // A valid list is a real deselection: it must migrate exactly as today, with no
  // widening, no warning, no rewrite, and the same mask at spawn.
  const { ctx, hooks, warnings } = createContext()
  const pageIds = DEFAULT_TOOLS.filter((name) => name !== "skill" && name !== "ask_user_question")
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...pageIds] }
  })
  const dataDir = documentDir(stored)
  const file = path.join(dataDir, "settings-pages.json")
  const before = fs.readFileSync(file, "utf8")
  applyPlugin(ctx, { dataDir })

  assert.equal(warnings.filter((warning) => /unknown tool id/.test(warning)).length, 0, "nothing retired, so nothing is migrated")
  assert.equal(fs.readFileSync(file, "utf8"), before, "a valid document is not rewritten")

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "a real deselection is still enforced")
  assert.deepEqual(
    calls[0],
    { allow: MODERN_CHILD_TOOLS.filter((name) => name !== "skill" && name !== "ask_user_question") },
    "only the two page tools the user left out are removed"
  )
  assert.equal(visible.has("skill"), false, "a page tool the user really deselected is removed")
  assert.equal(visible.has("ask_user_question"), false)
})

test("DEC-35-10: a hand-edited read+bash subset with a ghost id keeps its narrowing", async () => {
  // recheck residual 1: [read, bash, ghost_id] used to be widened to all 11 page
  // tools because ghost_id was unknown to the boot view, losing the deliberate
  // read+bash selection. DEC-35-10: ghost_id is not a RETIRED PAGE TOOL, so it is
  // dropped, the list is NOT widened, and the kept narrowing is enforced.
  const { ctx, hooks, warnings } = createContext()
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "bash", "ghost_id"] }
  })
  const dataDir = documentDir(stored)
  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1, "one warning names the dropped id")
  assert.match(migrationWarnings[0], /ghost_id/, "the dropped id is named")
  assert.doesNotMatch(migrationWarnings[0], /widen/, "a non-retired unknown id is not called a predating list")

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
  const deselectedPageTools = DEFAULT_TOOLS.filter((name) => name !== "read" && name !== "bash")
  assert.deepEqual(
    calls[0],
    { allow: MODERN_CHILD_TOOLS.filter((name) => !deselectedPageTools.includes(name)) },
    "the allow set drops only the page tools the kept selection does not name"
  )
  assert.equal(visible.has("edit"), false, "a page tool the kept selection leaves out is masked")
  assert.equal(visible.has("skill"), false, "skill is not in the kept read+bash selection")
  assert.equal(visible.has("ask_user_question"), false, "ask_user_question is not in the kept read+bash selection")
  const neverPageTools = PROTECTED_TOOLS.filter((name) => name !== "skill" && name !== "ask_user_question")
  for (const name of ["read", "bash", ...neverPageTools]) assert.ok(visible.has(name), name + " survives the mask")
})

test("DEC-35-10: a retired-id subset still widens to all 11 page tools and applies no mask", async () => {
  // The DEC-35-09 case is unchanged: code_run/list_tools prove the list predates
  // the vocabulary, so every page tool is selected and a child loses nothing.
  // The document is a temp copy; Erik's real settings file is never named.
  const { ctx, hooks, warnings } = createContext()
  const pageIds = DEFAULT_TOOLS.filter((name) => name !== "skill" && name !== "ask_user_question")
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...pageIds, "code_run", "list_tools"] }
  })
  const dataDir = documentDir(stored)
  applyPlugin(ctx, { dataDir })

  const migrationWarnings = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migrationWarnings.length, 1, "one warning names the retired ids and the widening")
  assert.match(migrationWarnings[0], /code_run/)
  assert.match(migrationWarnings[0], /list_tools/)
  assert.match(migrationWarnings[0], /widen/, "the retired ids still widen the kept selection")

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.deepEqual(
    onDisk.context.toolSubset,
    { enabled: true, tools: [...DEFAULT_TOOLS] },
    "all 11 page tools are selected, in the page's own order"
  )
  assert.equal(onDisk.rev, stored.rev, "the migration keeps the rev")

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "selecting every page tool applies no mask")
  assert.deepEqual([...visible], MODERN_CHILD_TOOLS, "a child keeps every inherited global")
})

test("DEC-35-10: a clean nine-id saved list boots untouched", async () => {
  const { ctx, warnings } = createContext()
  const nine = DEFAULT_TOOLS.filter((name) => name !== "skill" && name !== "ask_user_question")
  const stored = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: [...nine] }
  })
  const dataDir = documentDir(stored)
  const file = path.join(dataDir, "settings-pages.json")
  const before = fs.readFileSync(file, "utf8")
  applyPlugin(ctx, { dataDir })

  assert.equal(warnings.filter((warning) => /unknown tool id/.test(warning)).length, 0, "a clean list is not migrated")
  assert.equal(fs.readFileSync(file, "utf8"), before, "a clean list is not rewritten")
  const onDisk = JSON.parse(fs.readFileSync(file, "utf8"))
  assert.deepEqual(onDisk.context.toolSubset.tools, nine, "the nine-id list is untouched")
})

test("DEC-35-07: enabled:false makes no restrict call at all", async () => {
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

test("DEC-35-07: the shipped default subset on a fresh dataDir does not strip MCP or team tools", async () => {
  const { ctx, hooks, warnings } = createContext()
  const fresh = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-fresh-subset-"))
  applyPlugin(ctx, { dataDir: fresh })
  assert.equal(fs.existsSync(path.join(fresh, "settings-pages.json")), false, "the default is not persisted")

  const { agent, visible, calls } = maskedChild()
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "the default selects every page tool, so it removes nothing")
  for (const name of PROTECTED_TOOLS) assert.ok(visible.has(name), name + " is kept by the shipped default")
  assert.equal(subsetWarnings(warnings).length, 0)
})

test("host plugin: the subset removes only the inherited page tools it deselects", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "bash"] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, calls } = maskedChild(["read", "bash", "edit"])
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 1, "one restriction per created subagent")
  assert.deepEqual(calls[0], { allow: ["read", "bash"] }, "edit is the deselected page tool this child inherits")
  assert.equal(warnings.filter((warning) => /unknown tool id/.test(warning)).length, 0, "a valid subset is not migrated")
})

test("host plugin: a selected page tool the child does not inherit is not removed and needs no warning", async () => {
  const { ctx, hooks, warnings } = createContext()
  const document = contextDocument((context) => {
    context.toolSubset = { enabled: true, tools: ["read", "skill"] }
  })
  applyPlugin(ctx, { dataDir: documentDir(document) })

  const { agent, calls } = maskedChild(["read"])
  await childHook(hooks).handler({ agent, source: "create" })
  assert.equal(calls.length, 0, "skill is selected and read is selected: nothing this child has is deselected")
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
      limitation: "inherited global tools only; scoped tools stay visible; run_code cannot be named",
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

test("host plugin: migration does not retire a page-known id when the boot tool view is still loading", async () => {
  const { ctx, warnings } = createContext()
  // A plugin that registers a tool after the router would look absent at boot;
  // the page's own known ids must not be treated as retired because of load order.
  ctx.tools.view = () => ({ restrictableNames: new Set(["read"]) })
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-r35-migrate-partial-"))
  const stored = defaultSettings()
  stored.context.toolSubset = { enabled: true, tools: ["read", "skill", "code_run", "list_tools"] }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))

  applyPlugin(ctx, { dataDir })

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.equal(onDisk.context.toolSubset.enabled, true, "the switch stays on")
  assert.deepEqual(
    [...onDisk.context.toolSubset.tools].sort(),
    [...DEFAULT_TOOLS].sort(),
    "only the ids that name no DSH tool are dropped; the page-known ones are kept and the predating list is widened"
  )
  const migration = warnings.filter((warning) => /unknown tool id/.test(warning))
  assert.equal(migration.length, 1)
  assert.match(migration[0], /code_run/)
  assert.match(migration[0], /list_tools/)
  assert.match(migration[0], /widen/, "the warning names the widening too")
  assert.doesNotMatch(migration[0], /"skill"/, "a page-known DSH tool is not called retired")
  assert.doesNotMatch(migration[0], /"read"/, "a live id is not called retired")
})

test("host plugin: load widens a subset with retired ids to every page tool, rev-safe", async () => {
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
  assert.match(migrationWarnings[0], /widen/, "the predating list is widened, not narrowed")
  assert.doesNotMatch(migrationWarnings[0], /OFF/, "the subset is restored, not switched off")

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.equal(onDisk.context.toolSubset.enabled, true, "still enabled")
  assert.deepEqual(
    [...onDisk.context.toolSubset.tools].sort(),
    [...DEFAULT_TOOLS].sort(),
    "the kept ids are unioned with every page tool"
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


