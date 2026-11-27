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

let rowSequence = 0
const makeApp = (options = {}) => {
  const runtime = options.runtime ?? createRouterRuntime(options.policy ?? initialPolicy())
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
    fallbackPolicy: options.fallbackPolicy ?? initialPolicy(),
    mapper:
      options.mapper ??
      createRouteMapper({
        localProvider: options.localProvider ?? "omlx",
        ...options.localSelectionProvider === undefined ? {} : { localSelectionProvider: options.localSelectionProvider },
        remoteProvider: options.remoteProvider ?? "deepseek-official",
        remoteModel: options.remoteModel ?? "deepseek-v4-pro"
      }),
    resolveAgent: options.resolveAgent,
    now: options.now ?? fixedNow,
    newId: options.newId ?? (() => "row-" + ++rowSequence),
    logger: { warn: (message) => warnings.push(message) },
    isRouted: options.isRouted ?? (() => true)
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

test("route mapping: local uses configured provider, remote uses baseline or fixed config", () => {
  const baseline = { provider: "deepseek-official", model: "deepseek-v4-pro" }
  const mapper = createRouteMapper({ localProvider: "omlx" })

  assert.deepEqual(
    mapper.map({ target: "local", model: "local-a" }, { currentSelection: baseline, remoteSelection: baseline }),
    { provider: "omlx", model: "local-a" }
  )
  assert.deepEqual(
    mapper.map({ target: "remote", model: "DeepSeek 4.1 Flash" }, { currentSelection: baseline, remoteSelection: baseline }),
    baseline
  )

  const fixed = createRouteMapper({
    localProvider: "omlx",
    remoteProvider: "remote-provider",
    remoteModel: "remote-model"
  })
  assert.deepEqual(
    fixed.map({ target: "remote", model: "DeepSeek 4.1 Flash" }, { remoteSelection: baseline }),
    { provider: "remote-provider", model: "remote-model" }
  )
})

test("route mapping: a non-omlx local provider is never treated as the remote route", () => {
  const baseline = { provider: "deepseek-official", model: "deepseek-v4-pro" }
  const localSelection = { provider: "mtplx-inkling", model: "mtplx-inkling-2-mini-optimized-quality" }
  const mapper = createRouteMapper({ localProvider: "omlx" })

  // With a remote baseline available, a remote decision resolves to it, never
  // to the local provider the session is currently on.
  assert.deepEqual(
    mapper.map({ target: "remote", model: "DeepSeek 4.1 Flash" }, { currentSelection: localSelection, remoteSelection: baseline }),
    baseline
  )

  // Without a remote baseline, the local provider is not returned as a remote route.
  assert.equal(
    mapper.map({ target: "remote", model: "DeepSeek 4.1 Flash" }, { currentSelection: localSelection, remoteSelection: null }),
    null
  )
})

test("route mapping: a session's own remote selection is preserved over the configured remote pin", () => {
  const mapper = createRouteMapper({
    localProvider: "omlx",
    remoteProvider: "deepseek-official",
    remoteModel: "deepseek-v4-pro"
  })
  const flash = { provider: "deepseek-official", model: "deepseek-flash" }
  assert.deepEqual(
    mapper.map({ target: "remote", model: "deepseek-v4-pro" }, { currentSelection: flash }),
    flash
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

test("route application: a remote decision records the session's own model, not the policy default", async () => {
  const { agent } = makeAgent({ provider: "deepseek-official", model: "deepseek-flash" })
  const { app, runtime } = makeApp({ snapshot: remoteSnapshot, resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.provider, "deepseek-official")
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
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-v4-pro" }])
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
    policy: { ...initialPolicy(), mainScope: "localAndRemote" }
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

test("route application: remote decision selects the agent baseline and records the selected model", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ snapshot: remoteSnapshot, resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-v4-pro" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "residency")
  assert.equal(row.model, "deepseek-v4-pro")
  assert.equal(row.provider, "deepseek-official")
  assert.equal(row.selectedModel, "deepseek-v4-pro")
  assert.equal(row.applied, true)
})


test("route application: after a local turn, remote uses the captured baseline (not the local selection)", async () => {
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

  assert.deepEqual(calls[1], { provider: "deepseek-official", model: "deepseek-v4-pro" })
  const rows = runtime.list().rows
  assert.equal(rows.length, 2)
  assert.equal(rows[0].decision, "remote")
  assert.equal(rows[0].provider, "deepseek-official")
  assert.equal(rows[0].selectedModel, "deepseek-v4-pro")
})

test("route application: a routed remote session preserves its own selection over the configured pin", async () => {
  const { agent, calls } = makeAgent({ provider: "deepseek-official", model: "deepseek-flash" })
  const { app, runtime } = makeApp({
    snapshot: remoteSnapshot,
    resolveAgent: () => agent,
    remoteProvider: "remote-provider",
    remoteModel: "remote-model"
  })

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
    remoteProvider: "deepseek-official",
    remoteModel: "deepseek-v4-pro",
    isRouted: () => false
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [], "routing off never selects")
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  assert.equal(runtime.list().rows.length, 0)
})

test("route application: no telemetry cache falls back remote and still applies the baseline", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ prime: null, resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-v4-pro" }])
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
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-v4-pro" }])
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
    policy: { ...initialPolicy(), mainScope: "remoteOnly" },
    readTelemetry: async () => {
      const error = new Error("connection refused")
      error.kind = "network"
      throw error
    }
  })
  await app.refreshTelemetry()

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-v4-pro" }])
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
    fallbackPolicy: { ...initialPolicy(), mainModel: "Remote Fallback", rev: 7 }
  })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "fallback")
  assert.equal(row.model, "Remote Fallback")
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
