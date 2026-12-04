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

test("host plugin: registers three tools and the six host hooks", () => {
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
  assert.ok(pruned.text.startsWith("x".repeat(10000)), "keeps the head")

  assert.equal(collected.length, 1, "writes exactly one audit row")
  const row = collected[0]
  assert.equal(row.tool, "read")
  assert.equal(row.sessionId, "session-child-1")
  assert.equal(row.subagent, true)
  assert.equal(row.mode, "headTail")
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

const { defaultSettings } = await import("./settings-store.js")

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
    tools: { register: (definition) => tools.push(definition) },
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
