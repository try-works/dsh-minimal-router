import assert from "node:assert/strict"
import { test } from "node:test"
import { createRouterRuntime, initialPolicy } from "./host.js"
import {
  createRouteApplication,
  createRouteMapper,
  createTelemetryCache,
  NO_AGENT_LIMITATION,
  PRE_STEP_DEFERRED_LIMITATION,
  TURN_START_LIMITATION
} from "./route-application.js"

const fixedNow = () => new Date("2026-11-27T09:00:00.000Z")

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

const remoteSnapshot = {
  ...snapshot,
  observedTps: 5,
  residentModels: [],
  preferredModel: null
}

const makeAgent = (initial = { provider: "deepseek-official", model: "deepseek-v4-pro" }, options = {}) => {
  const sessionId = options.sessionId ?? "session-1"
  const header = options.header ?? { origin: "subagent" }
  let current = { ...initial }
  const calls = []
  const agent = {
    id: sessionId,
    session: { id: sessionId, header },
    model: {
      current: () => ({ ...current }),
      select: (selection) => {
        if (options.throwOnSelect === true) throw new Error("provider unavailable")
        calls.push({ ...selection })
        current = { ...selection }
      }
    }
  }
  return { agent, calls, current: () => ({ ...current }) }
}

const MAIN_MODEL = { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }
const flashPolicy = () => ({ ...initialPolicy(), mainModel: MAIN_MODEL })

let rowSequence = 0
const makeApp = (options = {}) => {
  const runtime = options.runtime ?? createRouterRuntime(options.policy ?? flashPolicy())
  const reads = []
  const warnings = []
  const app = createRouteApplication({
    runtime,
    readPolicy: options.readPolicy ?? (() => runtime.get()),
    readTelemetry:
      options.readTelemetry ??
      (async () => {
        reads.push(1)
        return options.snapshot ?? snapshot
      }),
    fallbackPolicy: options.fallbackPolicy ?? flashPolicy(),
    mapper:
      options.mapper ??
      createRouteMapper({
        localProvider: options.localProvider ?? "omlx",
        ...options.localSelectionProvider === undefined ? {} : { localSelectionProvider: options.localSelectionProvider }
      }),
    resolveAgent: options.resolveAgent,
    now: options.now ?? fixedNow,
    newId: options.newId ?? (() => "row-" + ++rowSequence),
    logger: { warn: (message) => warnings.push(message) },
    isRouted: options.isRouted ?? (() => true),
    ...options.readRoles === undefined ? {} : { readRoles: options.readRoles },
    ...options.resolveRoleModel === undefined ? {} : { resolveRoleModel: options.resolveRoleModel }
  })
  const prime = options.prime === undefined ? options.snapshot ?? snapshot : options.prime
  if (prime !== null) app.primeTelemetry(prime)
  return { app, runtime, reads, warnings }
}

const turnStart = (turn = 1, sessionId = "session-1") => [
  { id: sessionId },
  { type: "turn/start", data: { turn } }
]

const preStepPayload = (agent, turn, step, modelSelection) => ({
  agent,
  messages: [],
  turn,
  step,
  signal: new AbortController().signal,
  modelSelection: modelSelection ?? agent.model.current()
})

const enter = { kind: "enter", messages: [] }
const nextEnter = async () => enter

test("route mapping: local uses configured provider, remote applies the policy provider/model", () => {
  const mapper = createRouteMapper({ localProvider: "omlx" })

  assert.deepEqual(mapper.map({ target: "local", model: "local-a" }), { provider: "omlx", model: "local-a" })
  assert.deepEqual(
    mapper.map({ target: "remote", provider: "deepseek-official", model: "deepseek-flash" }),
    { provider: "deepseek-official", model: "deepseek-flash" }
  )
  // A remote decision without an applicable reference maps to null (never a guess).
  assert.equal(mapper.map({ target: "remote", provider: null, model: null }), null)
})

test("route mapping: a remote decision ignores the session selection and applies the policy ref", () => {
  const localSelection = { provider: "mtplx-inkling", model: "mtplx-inkling-2-mini-optimized-quality" }
  const mapper = createRouteMapper({ localProvider: "omlx" })

  // Even with the session sitting on a local model, the policy provider/model wins.
  assert.deepEqual(
    mapper.map({ target: "remote", provider: "deepseek-official", model: "deepseek-flash" }, { currentSelection: localSelection }),
    { provider: "deepseek-official", model: "deepseek-flash" }
  )
})

test("route mapping: a flash policy never yields the session's other remote model", () => {
  const mapper = createRouteMapper({ localProvider: "omlx" })
  // The policy says flash; the session happens to be on another remote model. The policy wins.
  assert.deepEqual(
    mapper.map({ target: "remote", provider: "deepseek-official", model: "deepseek-flash" }, { currentSelection: { provider: "deepseek-official", model: "deepseek-v4-pro" } }),
    { provider: "deepseek-official", model: "deepseek-flash" }
  )
})

test("route application: a session with routing disabled is passed through", async () => {
  const { agent, calls } = makeAgent(
    { provider: "mtplx-inkling", model: "mtplx-inkling-2-mini-optimized-quality" },
    { sessionId: "main-local", header: {} }
  )
  const { app, runtime } = makeApp({ resolveAgent: () => agent, isRouted: () => false })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "main-local"))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  assert.deepEqual(calls, [], "routing off never selects")
  assert.equal(runtime.list().rows.length, 0)
})

test("route application: a remote decision records the policy's model, not the session's", async () => {
  // The session sits on v4-pro; the policy's main model is flash. The policy wins.
  const { agent } = makeAgent({ provider: "deepseek-official", model: "deepseek-v4-pro" })
  const { app, runtime } = makeApp({ snapshot: remoteSnapshot, resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.provider, "deepseek-official")
  assert.equal(row.selectedModel, "deepseek-flash")
})

test("route application: isRouted receives the agent so subagents can inherit the parent session", async () => {
  const { agent } = makeAgent(
    { provider: "deepseek-official", model: "deepseek-flash" },
    { sessionId: "child-1", header: { origin: "subagent", parentSession: "parent-1" } }
  )
  let seenAgent = null
  const { app } = makeApp({
    resolveAgent: () => agent,
    isRouted: (_sessionId, routedAgent) => {
      seenAgent = routedAgent
      return routedAgent?.session?.header?.parentSession === "parent-1"
    }
  })
  app.handleStatus({ agent, status: "running" })
  assert.equal(seenAgent, agent)
})

test("route application: default isRouted is false, so routing is off per session", async () => {
  const runtime = createRouterRuntime(initialPolicy())
  const { agent, calls } = makeAgent()
  const app = createRouteApplication({
    runtime,
    readTelemetry: async () => snapshot,
    resolveAgent: () => agent,
    now: fixedNow,
    newId: () => "row-default-off"
  })
  app.primeTelemetry(snapshot)

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  assert.deepEqual(calls, [], "routing is off until a session is enabled")
  assert.equal(runtime.list().rows.length, 0)
})

test("route application: agent/status selects local before turn/start and one row records applied", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  const pending = app.handleStatus({ agent, status: "running" })
  assert.equal(pending.applied, true)
  assert.equal(pending.appliedBy, "agent/status")
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])
  assert.deepEqual(agent.model.current(), { provider: "omlx", model: "local-a" })
  assert.equal(runtime.list().rows.length, 0)

  app.handleTurnStart(...turnStart(1))
  const later = app.pendingFor("session-1")
  assert.equal(later.turn, 1)
  assert.equal(later.requestId, "session-1:1")

  const localSelection = agent.model.current()
  assert.equal(await app.handlePreStep(preStepPayload(agent, 1, 1, localSelection), nextEnter), enter)
  assert.equal(await app.handlePreStep(preStepPayload(agent, 1, 2, localSelection), nextEnter), enter)

  const rows = runtime.list().rows
  assert.equal(rows.length, 1, "one decision row per turn")
  assert.deepEqual(
    {
      requestId: rows[0].requestId,
      turn: rows[0].turn,
      step: rows[0].step,
      decision: rows[0].decision,
      model: rows[0].model,
      selectedModel: rows[0].selectedModel,
      provider: rows[0].provider,
      gate: rows[0].gate,
      scope: rows[0].scope,
      applied: rows[0].applied,
      appliedBy: rows[0].appliedBy,
      surface: rows[0].surface,
      deferredTo: rows[0].deferredTo,
      limitation: rows[0].limitation
    },
    {
      requestId: "session-1:1",
      turn: 1,
      step: 1,
      decision: "local",
      model: "local-a",
      selectedModel: "local-a",
      provider: "omlx",
      gate: "floor",
      scope: "localAndRemote",
      applied: true,
      appliedBy: "agent/status",
      surface: "agent/status",
      deferredTo: undefined,
      limitation: undefined
    }
  )
})

test("route application: turn/start resolves ctx.agents.get(session.id)", () => {
  const { agent } = makeAgent()
  const resolved = []
  const { app } = makeApp({
    resolveAgent: (sessionId) => {
      resolved.push(sessionId)
      return agent
    }
  })

  app.handleTurnStart(...turnStart(1))
  assert.deepEqual(resolved, ["session-1"])
})

test("route application: turn/start resolves the agent, claimed selects before pre-step when status was missed", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  const pending = app.handleTurnStart(...turnStart(2))
  assert.equal(pending.turn, 2)
  assert.equal(pending.applied, false)
  assert.equal(pending.limitation, TURN_START_LIMITATION)
  assert.deepEqual(calls, [], "turn/start must not append a selection")

  const claimed = app.handleClaimed({ agent, turn: 2, message: { id: "m-1" } })
  assert.equal(claimed.applied, true)
  assert.equal(claimed.appliedBy, "agent/inbox/claimed")
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])

  await app.handlePreStep(preStepPayload(agent, 2, 1), nextEnter)
  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].applied, true)
  assert.equal(rows[0].appliedBy, "agent/inbox/claimed")
  assert.equal(rows[0].surface, "agent/inbox/claimed")
  assert.equal(rows[0].requestId, "session-1:2")
})

test("route application: an enabled session selects at pre-step when the agent was unresolved at turn/start", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => undefined })

  const pending = app.handleTurnStart(...turnStart(1))
  assert.notEqual(pending, null, "an enabled session routes before the agent resolves")
  assert.deepEqual(calls, [])

  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }], "selection is for the next step")

  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].applied, false)
  assert.equal(rows[0].deferredTo, "next-step")
  assert.equal(rows[0].appliedBy, "agent/pre-step")
  assert.equal(rows[0].limitation, PRE_STEP_DEFERRED_LIMITATION)
  assert.equal(rows[0].selectedModel, "local-a")
})


test("route application: main agents obey mainScope remoteOnly even when subagents may use local", async () => {
  const { agent, calls } = makeAgent(undefined, { sessionId: "main-1", header: {} })
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  assert.equal(app.pendingFor("main-1").decision.scope, "remoteOnly")

  app.handleTurnStart(...turnStart(1, "main-1"))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "scope")
  assert.equal(row.scope, "remoteOnly")
  assert.equal(row.applied, true)
})


test("route application: mainScope localAndRemote permits local main-agent steps (F1 both directions)", async () => {
  const { agent, calls } = makeAgent(undefined, { sessionId: "main-2", header: {} })
  const { app, runtime } = makeApp({
    resolveAgent: () => agent,
    policy: { ...flashPolicy(), mainScope: "localAndRemote" }
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])
  app.handleTurnStart(...turnStart(1, "main-2"))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "local")
  assert.equal(row.scope, "localAndRemote")
  assert.equal(row.applied, true)
})

test("route application: local decisions select the configured engine provider", async () => {
  const { agent, calls } = makeAgent({ provider: "omlx", model: "local-a" })
  const { app, runtime } = makeApp({
    resolveAgent: () => agent,
    localSelectionProvider: "engine"
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "engine", model: "local-a" }])
  app.handleTurnStart(...turnStart(1, "main-engine"))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "local")
  assert.equal(row.provider, "engine")
  assert.equal(row.model, "local-a")
})

test("route application: a remote decision applies the policy model and records it", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ snapshot: remoteSnapshot, resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "residency")
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.provider, "deepseek-official")
  assert.equal(row.selectedModel, "deepseek-flash")
  assert.equal(row.applied, true)
})


test("route application: after a local turn, remote applies the policy model (not the session's)", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)
  assert.deepEqual(agent.model.current(), { provider: "omlx", model: "local-a" })

  app.primeTelemetry(remoteSnapshot)
  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(2))
  await app.handlePreStep(preStepPayload(agent, 2, 1), nextEnter)

  assert.deepEqual(calls[1], { provider: "deepseek-official", model: "deepseek-flash" })
  const rows = runtime.list().rows
  assert.equal(rows.length, 2)
  assert.equal(rows[0].decision, "remote")
  assert.equal(rows[0].provider, "deepseek-official")
  assert.equal(rows[0].selectedModel, "deepseek-flash")
})

test("route application: a routed remote session applies the policy over its own selection", async () => {
  const { agent, calls } = makeAgent({ provider: "deepseek-official", model: "deepseek-v4-pro" })
  const { app, runtime } = makeApp({ snapshot: remoteSnapshot, resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.provider, "deepseek-official")
  assert.equal(row.selectedModel, "deepseek-flash")
})

test("route application: routing disabled preserves a concrete remote selection", async () => {
  const { agent, calls } = makeAgent({ provider: "deepseek-official", model: "deepseek-flash" })
  const { app, runtime } = makeApp({
    snapshot: remoteSnapshot,
    resolveAgent: () => agent,
    isRouted: () => false
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [], "routing off never selects")
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  assert.equal(runtime.list().rows.length, 0)
})

test("route application: no telemetry cache falls back remote and applies the policy model", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ prime: null, resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "fallback")
  assert.equal(row.applied, true)
  assert.match(row.reason, /telemetry unavailable/)
})


test("route application: cached telemetry failure falls back remote with the failure in the reason", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({
    prime: null,
    resolveAgent: () => agent,
    readTelemetry: async () => {
      const error = new Error("connection refused")
      error.kind = "network"
      throw error
    }
  })
  await app.refreshTelemetry()

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "fallback")
  assert.match(row.reason, /telemetry unavailable \(network: connection refused\)/)
  assert.equal(row.applied, true)
})

test("route application: remoteOnly scope reason wins over cached telemetry failure (F2)", async () => {
  const { agent, calls } = makeAgent(undefined, { header: {} })
  const { app, runtime } = makeApp({
    prime: null,
    resolveAgent: () => agent,
    policy: { ...flashPolicy(), mainScope: "remoteOnly" },
    readTelemetry: async () => {
      const error = new Error("connection refused")
      error.kind = "network"
      throw error
    }
  })
  await app.refreshTelemetry()

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "scope")
  assert.equal(row.scope, "remoteOnly")
  assert.match(row.reason, /remoteOnly scope only permits remote/)
})

test("route application: a throwing model.select is recorded as not applied, not faked", async () => {
  const { agent } = makeAgent(undefined, { throwOnSelect: true })
  const { app, runtime, warnings } = makeApp({ resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.applied, false)
  assert.equal(row.deferredTo, "next-step")
  assert.match(row.limitation, /agent\.model\.select failed: provider unavailable/)
  assert.equal(warnings.length, 0)
})

test("route application: a selection changed after application is not claimed as applied", async () => {
  const { agent } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(
    preStepPayload(agent, 1, 1, { provider: "deepseek-official", model: "deepseek-v4-pro" }),
    nextEnter
  )

  const row = runtime.list().rows[0]
  assert.equal(row.applied, false)
  assert.equal(row.deferredTo, "next-step")
  assert.match(row.limitation, /does not match the applied router selection/)
})

test("route application: two turns produce exactly two rows", async () => {
  const { agent } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  for (const turn of [1, 2]) {
    app.handleStatus({ agent, status: "running" })
    app.handleTurnStart(...turnStart(turn))
    await app.handlePreStep(preStepPayload(agent, turn, 1), nextEnter)
  }

  const rows = runtime.list().rows
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.map((row) => row.requestId), ["session-1:2", "session-1:1"])
})

test("route application: policy failure falls back to remote with an explicit reason and row", async () => {
  const { agent } = makeAgent({ provider: "omlx", model: "local-a" })
  const { app, runtime } = makeApp({
    resolveAgent: () => agent,
    readPolicy: () => {
      throw new Error("policy store offline")
    },
    fallbackPolicy: { ...flashPolicy(), mainModel: { provider: "deepseek-official", model: "remote-fallback", label: "Remote Fallback" }, rev: 7 }
  })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "fallback")
  assert.equal(row.model, "remote-fallback")
  assert.equal(row.policyRev, 7)
  assert.match(row.reason, /policy read failed \(policy store offline\)/)
  assert.equal(row.applied, true)
})

test("route application: refresh feeds the next synchronous decision", async () => {
  const { agent, calls } = makeAgent()
  const { app } = makeApp({ prime: null, resolveAgent: () => agent })
  assert.equal(app.cache.peek(), null)

  await app.refreshTelemetry()
  assert.equal(app.cache.peek()?.residentModels[0], "local-a")

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])
})

test("telemetry cache: snapshots expire after the age bound", () => {
  let current = 0
  const cache = createTelemetryCache({
    read: async () => snapshot,
    now: () => new Date(current),
    maxAgeMs: 100
  })
  cache.prime(snapshot, 0)
  assert.equal(cache.peek(), snapshot)
  current = 101
  assert.equal(cache.peek(), null)
})
// Run 25 profile-write plan, T1/T2: the role is derived from the session header
// and the floors are read live from the settings store, at every decision site.

const roleChain = (overrides = {}) => ({
  l1: { model: "deepseek-flash", fallbacks: [], enabled: true, floorTps: 35 },
  l2: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 45 },
  l3: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 40 },
  advisor: { model: "deepseek-v4-pro", fallbacks: [], enabled: false, floorTps: 30, parent: "l1" },
  ...overrides
})

const atDepth = (depth, sessionId) =>
  makeAgent(
    { provider: "deepseek-official", model: "deepseek-v4-pro" },
    { sessionId, header: { origin: "subagent", delegationDepth: depth } }
  )

const roleApp = (options = {}) =>
  makeApp({
    snapshot: remoteSnapshot,
    readRoles: () => roleChain(),
    ...options
  })

test("role application: a depth-1 child decides on L2, a depth-2 child on L3, depth 0 keeps the global floor", async () => {
  // observedTps 40: below the L2 floor 45 (remote), at the L3 floor 40 (local).
  const slow = { ...snapshot, observedTps: 40 }
  for (const [depth, role, floorTps, decision] of [
    [1, "l2", 45, "remote"],
    [2, "l3", 40, "local"]
  ]) {
    const child = atDepth(depth, "child-" + role)
    const { app, runtime } = roleApp({ snapshot: slow, resolveAgent: () => child.agent })
    app.handleStatus({ agent: child.agent, status: "running" })
    app.handleTurnStart(...turnStart(1, "child-" + role))
    await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)
    const row = runtime.list().rows[0]
    assert.equal(row.role, role, "depth " + depth + " decides as " + role)
    assert.equal(row.floorTps, floorTps)
    assert.equal(row.decision, decision)
  }

  const main = makeAgent({ provider: "deepseek-official", model: "deepseek-v4-pro" }, { sessionId: "main-role", header: {} })
  const { app, runtime } = roleApp({ snapshot: slow, resolveAgent: () => main.agent })
  app.handleStatus({ agent: main.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "main-role"))
  await app.handlePreStep(preStepPayload(main.agent, 1, 1), nextEnter)
  const row = runtime.list().rows[0]
  // DEC-25-11: depth 0 has no role floor; the policy floor 50 is the only writer,
  // so 40 tps is below it and the decision is remote.
  assert.equal(row.role, undefined)
  assert.equal(row.floorTps, 50)
  assert.equal(row.decision, "remote")
})

test("role application: depth 0 ignores roles.l1.floorTps, enabled or disabled", async () => {
  const slow = { ...snapshot, observedTps: 40 }
  for (const l1 of [
    { model: "deepseek-flash", fallbacks: [], enabled: true, floorTps: 10 },
    { model: "deepseek-flash", fallbacks: [], enabled: false, floorTps: 10 }
  ]) {
    const main = makeAgent(
      { provider: "deepseek-official", model: "deepseek-v4-pro" },
      { sessionId: "main-global-floor", header: {} }
    )
    const { app, runtime } = makeApp({
      snapshot: slow,
      readRoles: () => roleChain({ l1 }),
      resolveRoleModel: roleResolver(),
      resolveAgent: () => main.agent
    })
    app.handleStatus({ agent: main.agent, status: "running" })
    app.handleTurnStart(...turnStart(1, "main-global-floor"))
    await app.handlePreStep(preStepPayload(main.agent, 1, 1), nextEnter)
    const row = runtime.list().rows[0]
    assert.equal(row.floorTps, 50, "the global policy floor is the only writer")
    assert.equal(row.role, undefined)
    assert.equal(row.decision, "remote")
  }
})

test("role application: a missing or disabled role keeps the global floor", async () => {
  const child = atDepth(1, "child-no-chain")
  const { app, runtime } = makeApp({ snapshot: { ...snapshot, observedTps: 40 }, resolveAgent: () => child.agent })
  app.handleStatus({ agent: child.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "child-no-chain"))
  await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)
  const row = runtime.list().rows[0]
  assert.equal(row.role, "l2", "the role is still reported")
  assert.equal(row.floorTps, 50, "no roles chain keeps the global floor")
})

test("role application: the roles document is read live, so a later turn uses the new floor", async () => {
  let chain = roleChain()
  const child = atDepth(1, "child-live")
  const { app, runtime } = roleApp({
    snapshot: { ...snapshot, observedTps: 46 },
    resolveAgent: () => child.agent,
    readRoles: () => chain
  })
  app.handleStatus({ agent: child.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "child-live"))
  await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)
  const first = runtime.list().rows[0]
  assert.equal(first.floorTps, 45)
  assert.equal(first.decision, "local")

  // The user edits the Roles page between turns: L2 floor 49 now beats 46 tps.
  chain = roleChain({ l2: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 49 } })
  app.handleStatus({ agent: child.agent, status: "running" })
  app.handleTurnStart({ id: "child-live" }, { type: "turn/start", data: { turn: 2 } })
  await app.handlePreStep(preStepPayload(child.agent, 2, 1), nextEnter)

  const rows = runtime.list().rows
  const second = rows.find((row) => row.turn === 2)
  assert.ok(second, "a second turn row was written")
  assert.equal(second.floorTps, 49, "the second turn reads the edited roles document")
  assert.equal(second.decision, "remote")
})
// Run 25 profile-write plan, T3 (DEC-25-10): the Roles page's model and ordered
// fallbacks take effect for child agents through the router's own route
// application. Depth 0 keeps the policy mainModel path untouched.

const roleRoutes = {
  "flash-next": { target: "local", provider: "omlx", model: "flash-next" },
  "deepseek-flash": { target: "remote", provider: "deepseek-official", model: "deepseek-flash" }
}

const roleResolver = (seen = []) => (modelId) => {
  seen.push(modelId)
  return roleRoutes[modelId] ?? null
}

test("role model: a depth-1 child selects roles.l2.model", async () => {
  const child = atDepth(1, "child-model")
  const { app, runtime } = makeApp({
    snapshot,
    readRoles: () => roleChain({ l2: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 45 } }),
    resolveRoleModel: roleResolver(),
    resolveAgent: () => child.agent
  })
  app.handleStatus({ agent: child.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "child-model"))
  await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)

  assert.deepEqual(child.calls, [{ provider: "omlx", model: "flash-next" }], "selects the role model")
  const row = runtime.list().rows[0]
  assert.equal(row.role, "l2")
  assert.equal(row.model, "flash-next")
  assert.equal(row.selectedModel, "flash-next")
})

test("role model: a disabled L2 uses the global main model and the ledger records why", async () => {
  const child = atDepth(1, "child-off")
  const { app, runtime } = makeApp({
    snapshot: remoteSnapshot,
    readRoles: () => roleChain({ l2: { model: "flash-next", fallbacks: [], enabled: false, floorTps: 45 } }),
    resolveRoleModel: roleResolver(),
    resolveAgent: () => child.agent
  })
  app.handleStatus({ agent: child.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "child-off"))
  await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)

  assert.deepEqual(child.calls, [{ provider: "deepseek-official", model: "deepseek-flash" }], "uses the global main model")
  const row = runtime.list().rows[0]
  assert.equal(row.role, "l2")
  assert.equal(row.model, "deepseek-flash")
  assert.match(row.roleReason, /roles\.l2 is off/)
})

test("role model: fallbacks are tried in order when the primary is unavailable", async () => {
  const child = atDepth(1, "child-fallback")
  const seen = []
  const { app, runtime } = makeApp({
    snapshot,
    readRoles: () =>
      roleChain({ l2: { model: "ghost-primary", fallbacks: ["ghost-two", "flash-next"], enabled: true, floorTps: 45 } }),
    resolveRoleModel: roleResolver(seen),
    resolveAgent: () => child.agent
  })
  app.handleStatus({ agent: child.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "child-fallback"))
  await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)

  assert.deepEqual(seen, ["ghost-primary", "ghost-two", "flash-next"], "the chain is tried in order")
  assert.deepEqual(child.calls, [{ provider: "omlx", model: "flash-next" }])
  const row = runtime.list().rows[0]
  assert.equal(row.model, "flash-next")
  assert.match(row.roleReason, /roles\.l2 primary unavailable; using fallback flash-next/)
})

test("role model: depth 0 keeps the policy mainModel path untouched", async () => {
  const main = makeAgent(
    { provider: "deepseek-official", model: "deepseek-v4-pro" },
    { sessionId: "main-model", header: {} }
  )
  const { app, runtime } = makeApp({
    snapshot: remoteSnapshot,
    readRoles: () => roleChain({ l1: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 35 } }),
    resolveRoleModel: roleResolver(),
    resolveAgent: () => main.agent
  })
  app.handleStatus({ agent: main.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "main-model"))
  await app.handlePreStep(preStepPayload(main.agent, 1, 1), nextEnter)

  assert.deepEqual(main.calls, [{ provider: "deepseek-official", model: "deepseek-flash" }], "the policy main model wins")
  const row = runtime.list().rows[0]
  assert.equal(row.role, undefined, "depth 0 is not a role-governed route")
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.roleReason, undefined)
})
