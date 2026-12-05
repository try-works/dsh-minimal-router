import assert from "node:assert/strict"
import { test } from "node:test"
import { createRouterRuntime } from "./host.js"
import {
  createRouteApplication,
  createRouteMapper,
  createTelemetryCache,
  NO_AGENT_LIMITATION,
  PRE_STEP_LIMITATION,
  TURN_START_LIMITATION
} from "./route-application.js"

// Run 36 (DEC-36-03/14/15, R-36-02/06/08): route-application applies the
// decision decide() returned and records notAppliedReason when the host cannot
// apply it. It never chooses a model and there is no deferred state.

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

const LOCAL_MAIN = { provider: "omlx", model: "local-a", label: "Local A" }
const REMOTE_MAIN = { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }

const localPolicy = () => ({ floorTps: 50, mainModel: LOCAL_MAIN, advisoryModel: "GPT 6.1 Sol", rev: 1 })
const remotePolicy = () => ({ floorTps: 50, mainModel: REMOTE_MAIN, advisoryModel: "GPT 6.1 Sol", rev: 1 })

// DEC-37-05: levels default to a 131k context window; the Advisor defaults to
// null (no cap).
const roleChain = (overrides = {}) => ({
  l1: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 35, contextWindow: 131000 },
  l2: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 45, contextWindow: 131000 },
  l3: { model: "deepseek-flash", fallbacks: [], enabled: true, floorTps: 40, contextWindow: 131000 },
  advisor: { model: "deepseek-v4-pro", fallbacks: [], enabled: true, floorTps: 30, contextWindow: null, parent: "l1" },
  ...overrides
})

const roleRoutes = {
  "local-a": { target: "local", provider: "omlx", model: "local-a", label: "Local A" },
  "local-b": { target: "local", provider: "omlx", model: "local-b", label: "Local B" },
  "flash-next": { target: "local", provider: "omlx", model: "flash-next", label: "Flash Next" },
  "deepseek-flash": { target: "remote", provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" },
  "deepseek-v4-pro": { target: "remote", provider: "deepseek-official", model: "deepseek-v4-pro", label: "DeepSeek V4 Pro" }
}

const resolveModel = (id) => roleRoutes[id] ?? null

// DEC-36-24: a new session starts on the router default (roles.l1.model =
  // "local-a"), so the default mock agent carries no native-picker override.
  const makeAgent = (initial = { provider: "omlx", model: "local-a" }, options = {}) => {
  const sessionId = options.sessionId ?? "session-1"
  const header = options.header ?? { origin: "subagent", delegationDepth: 0 }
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
  if (options.selectUnavailable === true) delete agent.model
  return { agent, calls, current: () => ({ ...current }) }
}

let rowSequence = 0
const makeApp = (options = {}) => {
  const runtime = options.runtime ?? createRouterRuntime(options.policy ?? localPolicy())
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
    fallbackPolicy: options.fallbackPolicy ?? localPolicy(),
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
    readRoles: options.readRoles ?? (() => roleChain()),
    resolveRoleModel: options.resolveRoleModel ?? resolveModel,
    speedFor: options.speedFor,
    readLoad: options.readLoad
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
  assert.equal(mapper.map({ target: "remote", provider: null, model: null }), null)
})

test("route mapping: a remote decision ignores the session selection and applies the decision ref", () => {
  const localSelection = { provider: "mtplx-inkling", model: "mtplx-inkling-2-mini-optimized-quality" }
  const mapper = createRouteMapper({ localProvider: "omlx" })

  assert.deepEqual(
    mapper.map({ target: "remote", provider: "deepseek-official", model: "deepseek-flash" }, { currentSelection: localSelection }),
    { provider: "deepseek-official", model: "deepseek-flash" }
  )
})

test("route mapping: the decision's model wins over the session's other remote model", () => {
  const mapper = createRouteMapper({ localProvider: "omlx" })
  assert.deepEqual(
    mapper.map({ target: "remote", provider: "deepseek-official", model: "deepseek-flash" }, { currentSelection: { provider: "deepseek-official", model: "deepseek-v4-pro" } }),
    { provider: "deepseek-official", model: "deepseek-flash" }
  )
})

test("route application: a session with routing disabled is passed through", async () => {
  const { agent, calls } = makeAgent(
    { provider: "mtplx-inkling", model: "mtplx-inkling-2-mini-optimized-quality" },
    { sessionId: "main-local", header: { delegationDepth: 0 } }
  )
  const { app, runtime } = makeApp({ resolveAgent: () => agent, isRouted: () => false })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "main-local"))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  assert.deepEqual(calls, [], "routing off never selects")
  assert.equal(runtime.list().rows.length, 0)
})

test("route application: agent/status selects the policy model and one applied row records the decision", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  const pending = app.handleStatus({ agent, status: "running" })
  assert.equal(pending.applied, true)
  assert.equal(pending.appliedBy, "agent/status")
  assert.equal(pending.notAppliedReason, null)
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])

  app.handleTurnStart(...turnStart(1))
  const later = app.pendingFor("session-1")
  assert.equal(later.turn, 1)
  assert.equal(later.requestId, "session-1:1")

  const localSelection = agent.model.current()
  // Run 37 (F-37-04, proven limitation): DSH records the request contextWindow
  // only from the LLM adapter's model metadata (preparedCall.context, via
  // llm.prepareCall), and no plugin surface can cap it below the model's window.
  // The pre-step handler therefore passes the decision through UNCHANGED: a
  // capped role (L1 = 131k) and a null-cap role (the Advisor) both inject
  // nothing, and the recorded window stays the model's.
  const s1 = await app.handlePreStep(preStepPayload(agent, 1, 1, localSelection), nextEnter)
  assert.equal(s1.kind, "enter")
  assert.equal(s1.context, undefined, "a capped role window is not injected (F-37-04)")
  const s2 = await app.handlePreStep(preStepPayload(agent, 1, 2, localSelection), nextEnter)
  assert.equal(s2.kind, "enter")
  assert.equal(s2.context, undefined, "the step decision passes through unchanged")

  // DEC-37-05: a null or absent role window (the Advisor's "no cap") also
  // injects nothing - same passthrough, no cap semantics preserved.
  const uncappedAgent = makeAgent()
  const uncapped = makeApp({
    resolveAgent: () => uncappedAgent.agent,
    readRoles: () => roleChain({ l1: { model: "local-a", fallbacks: [], enabled: true, floorTps: 35, contextWindow: null } })
  })
  uncapped.app.handleStatus({ agent: uncappedAgent.agent, status: "running" })
  uncapped.app.handleTurnStart(...turnStart(1))
  const s3 = await uncapped.app.handlePreStep(preStepPayload(uncappedAgent.agent, 1, 1), nextEnter)
  assert.equal(s3.kind, "enter")
  assert.equal(s3.context, undefined, "a null role window injects no contextWindow")

  const rows = runtime.list().rows
  assert.equal(rows.length, 1, "one decision row per turn")
  const row = rows[0]
  assert.deepEqual(
    {
      requestId: row.requestId,
      turn: row.turn,
      step: row.step,
      decision: row.decision,
      model: row.model,
      selectedModel: row.selectedModel,
      provider: row.provider,
      gate: row.gate,
      role: row.role,
      applied: row.applied,
      appliedBy: row.appliedBy,
      surface: row.surface,
      notAppliedReason: row.notAppliedReason,
      limitation: row.limitation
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
      role: "l1",
      applied: true,
      appliedBy: "agent/status",
      surface: "agent/status",
      notAppliedReason: undefined,
      limitation: undefined
    }
  )
  assert.equal(row.scope, undefined, "no scope on the row")
  assert.equal(row.deferredTo, undefined, "no deferred state on the row")
  assert.doesNotMatch(JSON.stringify(row), /deferred/i)
})

test("route application: a remote roles.l1.model is the decision even when local telemetry is healthy", async () => {
  // DEC-36-24: the router default is roles.l1.model, not policy.mainModel. A
  // remote default routes remote even when a local candidate is resident and
  // healthy; the agent starts on the default, so there is no native-picker
  // override.
  const { agent, calls } = makeAgent({ provider: "deepseek-official", model: "deepseek-flash" })
  const { app, runtime } = makeApp({
    policy: remotePolicy(),
    readRoles: () => roleChain({ l1: { model: "deepseek-flash", fallbacks: ["deepseek-v4-pro"], enabled: true, floorTps: 35 } }),
    resolveAgent: () => agent
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "fallback")
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.provider, "deepseek-official")
  assert.equal(row.applied, true)
})

test("route application: L2 below-floor local falls back to the role's remote fallback", async () => {
  const child = makeAgent(undefined, { sessionId: "child-l2", header: { origin: "subagent", delegationDepth: 1 } })
  const { app, runtime } = makeApp({ snapshot: { ...snapshot, observedTps: 40 }, resolveAgent: () => child.agent })

  app.handleStatus({ agent: child.agent, status: "running" })
  assert.deepEqual(child.calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1, "child-l2"))
  await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.role, "l2")
  assert.equal(row.floorTps, 45, "the L2 floor governs the decision")
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "floor")
  assert.equal(row.model, "deepseek-flash")
  assert.match(row.reason, /40\.0 tps/)
  assert.match(row.reason, /45\.0 tps/)
  assert.deepEqual(row.skips.map((skip) => skip.model), ["local-a"])
  assert.match(row.skips[0].reason, /below floor/)
  assert.deepEqual(Object.keys(row.skips[0]).sort(), ["model", "reason"], "the domain LedgerSkipSchema shape")
})

test("route application: a depth-1 child selects roles.l2.model even when only another local model is resident", async () => {
  // The host shape: the engine catalogue knows flash-next, telemetry reports
  // local-a resident. Residency is a pool-level gate, so the role's configured
  // primary (flash-next) serves; the chain must not silently fall through.
  const child = makeAgent(undefined, { sessionId: "child-l2-model", header: { origin: "subagent", delegationDepth: 1 } })
  const { app, runtime } = makeApp({
    snapshot: { ...snapshot, observedTps: 64.5, residentModels: ["local-a"] },
    resolveAgent: () => child.agent,
    readRoles: () => roleChain({ l2: { model: "flash-next", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 45 } })
  })

  app.handleStatus({ agent: child.agent, status: "running" })
  assert.deepEqual(child.calls, [{ provider: "omlx", model: "flash-next" }], "roles.l2.model wins for the child")
  app.handleTurnStart(...turnStart(1, "child-l2-model"))
  await app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.deepEqual([row.role, row.model, row.gate, row.decision], ["l2", "flash-next", "floor", "local"])
  assert.match(row.reason, /meets floor/)
})

test("route application: a fresh probe sample below the floor skips local and records source probe", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({
    resolveAgent: () => agent,
    speedFor: () => ({ modelId: "local-a", tps: 12, source: "probe", at: "2026-11-27T08:59:00.000Z", ageMs: 60_000, expired: false })
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "floor")
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.observedTps, 12)
  assert.equal(row.tpsSource, "probe")
  assert.match(row.reason, /12\.0 tps/)
  assert.deepEqual(row.skips.map((skip) => skip.model), ["local-a"])
})

test("route application: a fresh probe sample above the floor serves locally with source probe", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({
    resolveAgent: () => agent,
    snapshot: { ...snapshot, observedTps: 40 },
    speedFor: () => ({ modelId: "local-a", tps: 61, source: "probe", at: "2026-11-27T08:59:00.000Z", ageMs: 60_000, expired: false })
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.deepEqual([row.decision, row.model, row.observedTps, row.tpsSource], ["local", "local-a", 61, "probe"])
  assert.match(row.reason, /61\.0 tps/)
})

test("route application: with no speed sample the floor falls back to telemetry and its source", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({
    resolveAgent: () => agent,
    speedFor: () => null
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.deepEqual([row.decision, row.observedTps, row.tpsSource], ["local", 64.5, "measured"])
})

test("route application: L3 routes with the L3 chain only when enabled", async () => {
  const child = makeAgent(undefined, { sessionId: "child-l3", header: { origin: "subagent", delegationDepth: 2 } })
  const enabled = makeApp({ snapshot: { ...snapshot, observedTps: 60 }, resolveAgent: () => child.agent })
  enabled.app.handleStatus({ agent: child.agent, status: "running" })
  enabled.app.handleTurnStart(...turnStart(1, "child-l3"))
  await enabled.app.handlePreStep(preStepPayload(child.agent, 1, 1), nextEnter)
  const row = enabled.runtime.list().rows[0]
  assert.deepEqual([row.role, row.floorTps, row.model], ["l3", 40, "deepseek-flash"])

  const offChild = makeAgent(undefined, { sessionId: "child-l3-off", header: { origin: "subagent", delegationDepth: 2 } })
  const disabled = makeApp({
    snapshot: { ...snapshot, observedTps: 60 },
    resolveAgent: () => offChild.agent,
    readRoles: () => roleChain({ l3: { model: "deepseek-flash", fallbacks: [], enabled: false, floorTps: 40 } })
  })
  disabled.app.handleStatus({ agent: offChild.agent, status: "running" })
  disabled.app.handleTurnStart(...turnStart(1, "child-l3-off"))
  await disabled.app.handlePreStep(preStepPayload(offChild.agent, 1, 1), nextEnter)
  const offRow = disabled.runtime.list().rows[0]
  assert.equal(offRow.role, "l3")
  assert.equal(offRow.model, "local-a", "a disabled L3 uses the policy default")
  assert.match(offRow.reason, /roles\.l3 is off/)
})

test("route application: an unknown depth records role unknown and the policy default", async () => {
  const rows = []
  const runtime = {
    get: () => localPolicy(),
    record: (row) => {
      rows.push(row)
      return { row }
    }
  }
  const made = makeAgent(undefined, { sessionId: "unknown-role", header: { origin: "subagent" } })
  const { app } = makeApp({ runtime, resolveAgent: () => made.agent })

  const pending = app.handleStatus({ agent: made.agent, status: "running" })
  assert.equal(pending.decision.role, "unknown", "a missing depth is recorded as unknown")
  assert.equal(pending.decision.model, "local-a", "unknown routes by the policy default")
  assert.match(pending.decision.reason, /router default/)

  app.handleTurnStart(...turnStart(1, "unknown-role"))
  await app.handlePreStep(preStepPayload(made.agent, 1, 1), nextEnter)

  assert.equal(rows.length, 1)
  assert.equal(rows[0].role, "unknown")
  assert.equal(rows[0].model, "local-a")
  assert.equal(rows[0].decision, "local")
})

test("route application: turn/start cannot apply and claimed selects before pre-step without a deferred state", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  const pending = app.handleTurnStart(...turnStart(2))
  assert.equal(pending.turn, 2)
  assert.equal(pending.applied, false)
  assert.equal(pending.limitation, TURN_START_LIMITATION)
  assert.doesNotMatch(pending.limitation, /deferred/i)
  assert.equal(pending.deferredTo, undefined)
  assert.deepEqual(calls, [], "turn/start must not append a selection")

  const claimed = app.handleClaimed({ agent, turn: 2, message: { id: "m-1" } })
  assert.equal(claimed.applied, true)
  assert.equal(claimed.appliedBy, "agent/inbox/claimed")
  assert.equal(claimed.notAppliedReason, null)
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])

  await app.handlePreStep(preStepPayload(agent, 2, 1), nextEnter)
  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].applied, true)
  assert.equal(rows[0].appliedBy, "agent/inbox/claimed")
  assert.equal(rows[0].surface, "agent/inbox/claimed")
  assert.equal(rows[0].requestId, "session-1:2")
  assert.equal(rows[0].notAppliedReason, undefined)
})

test("route application: a missing agent records agent not ready, then the step is fixed at pre-step", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => undefined })

  const pending = app.handleTurnStart(...turnStart(1))
  assert.notEqual(pending, null, "an enabled session routes before the agent resolves")
  assert.equal(pending.notAppliedReason, "agent not ready")
  assert.equal(pending.limitation, NO_AGENT_LIMITATION)
  assert.deepEqual(calls, [])

  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }], "selection is for the next step")

  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].applied, false)
  assert.equal(rows[0].notAppliedReason, "step fixed")
  assert.equal(rows[0].appliedBy, "agent/pre-step")
  assert.equal(rows[0].limitation, PRE_STEP_LIMITATION)
  assert.equal(rows[0].selectedModel, "local-a")
})

test("route application: a throwing model.select is recorded as model.select threw, decision intact", async () => {
  const { agent } = makeAgent(undefined, { throwOnSelect: true })
  const { app, runtime, warnings } = makeApp({ resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.applied, false)
  assert.equal(row.notAppliedReason, "model.select threw")
  assert.equal(row.decision, "local", "the decision is never replaced by an application failure")
  assert.equal(row.model, "local-a")
  assert.match(row.limitation, /agent\.model\.select failed: provider unavailable/)
  assert.equal(warnings.length, 0)
})

test("route application: an unavailable model.select is recorded as model.select unavailable", async () => {
  const { agent } = makeAgent(undefined, { selectUnavailable: true })
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1, { provider: "omlx", model: "local-a" }), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.applied, false)
  assert.equal(row.notAppliedReason, "model.select unavailable")
  assert.equal(row.decision, "local")
})

test("route application: a step whose fixed selection differs is recorded as step fixed", async () => {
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
  assert.equal(row.notAppliedReason, "step fixed")
  assert.match(row.limitation, /does not match the applied router selection/)
})

test("route application: cached telemetry failure walks the chain and keeps the failure in the reason", async () => {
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
  assert.equal(row.model, "deepseek-flash")
  assert.match(row.reason, /telemetry unavailable \(network: connection refused\)/)
  assert.equal(row.applied, true)
})

test("route application: policy failure falls back to the fallback policy's remote model", async () => {
  const { agent } = makeAgent({ provider: "omlx", model: "local-a" })
  const { app, runtime } = makeApp({
    resolveAgent: () => agent,
    readPolicy: () => {
      throw new Error("policy store offline")
    },
    fallbackPolicy: { ...localPolicy(), mainModel: { provider: "deepseek-official", model: "remote-fallback", label: "Remote Fallback" }, rev: 7 }
  })

  app.handleStatus({ agent, status: "running" })
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "fallback")
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.policyRev, 7)
  assert.match(row.reason, /policy read failed \(policy store offline\)/)
  assert.equal(row.applied, true)
})

test("route application: an exhausted chain is recorded as no applicable model, never a deferral", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({
    snapshot: remoteSnapshot,
    resolveAgent: () => agent,
    readRoles: () => roleChain({ l1: { model: "local-a", fallbacks: [], enabled: true, floorTps: 35 } })
  })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [], "no usable model means no selection")
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.gate, "fallback")
  assert.match(row.reason, /no usable model/)
  assert.equal(row.applied, false)
  assert.equal(row.notAppliedReason, "no applicable model")
  assert.deepEqual(row.skips.map((skip) => skip.model), ["local-a"])
  assert.match(row.skips[0].reason, /no local model is resident/)
  assert.doesNotMatch(JSON.stringify(row), /deferred/i)
})

test("route application: the roles document is read live, so a later turn uses the new floor", async () => {
  let chain = roleChain()
  const child = makeAgent(undefined, { sessionId: "child-live", header: { origin: "subagent", delegationDepth: 1 } })
  const { app, runtime } = makeApp({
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

  chain = roleChain({ l2: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 49 } })
  app.handleStatus({ agent: child.agent, status: "running" })
  app.handleTurnStart({ id: "child-live" }, { type: "turn/start", data: { turn: 2 } })
  await app.handlePreStep(preStepPayload(child.agent, 2, 1), nextEnter)

  const second = runtime.list().rows.find((row) => row.turn === 2)
  assert.ok(second, "a second turn row was written")
  assert.equal(second.floorTps, 49, "the second turn reads the edited roles document")
  assert.equal(second.decision, "remote")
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
  assert.doesNotMatch(JSON.stringify(rows), /deferred/i)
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

// ---------------------------------------------------------------------------
// R-36-10 (DEC-36-19): the host supplies activeLocalSessions from the DSH turn
// lifecycle. session/event turn/start counts a routed session whose decision is
// local; turn/end releases it; session/disposed is the safety net when the end
// event is missed. The decision then applies the ceiling and pool contention.
// ---------------------------------------------------------------------------

test("route application: turn/start counts an active local session and turn/end releases it", () => {
  const { agent } = makeAgent({}, { sessionId: "s1" })
  const { app } = makeApp({ resolveAgent: () => agent })
  assert.equal(app.activeLocalSessions(), 0)

  app.handleTurnStart(...turnStart(1, "s1"))
  assert.equal(app.activeLocalSessions(), 1, "a routed local turn is one active local session")

  app.handleTurnStart({ id: "s1" }, { type: "turn/end", data: { turn: 1 } })
  assert.equal(app.activeLocalSessions(), 0, "turn/end releases the slot")
})

test("route application: a missed turn/end leaves the session counted until it is disposed", () => {
  const { agent } = makeAgent({}, { sessionId: "s1" })
  const { app } = makeApp({ resolveAgent: () => agent })
  app.handleTurnStart(...turnStart(1, "s1"))
  assert.equal(app.activeLocalSessions(), 1)

  // The turn/end event never arrives; the counter over-counts, which is the
  // safe direction: the pool looks fuller, so the next step falls back.
  assert.equal(app.activeLocalSessions(), 1)
  app.handleSessionDisposed({ id: "s1" })
  assert.equal(app.activeLocalSessions(), 0, "session/disposed releases a leaked slot")
})

test("route application: a session at the ceiling falls back instead of joining the local pool", () => {
  const first = makeAgent({}, { sessionId: "s1" })
  const second = makeAgent({}, { sessionId: "s2" })
  const agents = new Map([["s1", first.agent], ["s2", second.agent]])
  const { app } = makeApp({
    resolveAgent: (sessionId) => agents.get(sessionId),
    readLoad: () => ({ concurrencyCeiling: 1, poolTps: 40 })
  })

  app.handleStatus({ agent: first.agent, status: "running" })
  app.handleTurnStart(...turnStart(1, "s1"))
  assert.equal(app.activeLocalSessions(), 1)
  assert.deepEqual(first.current(), { provider: "omlx", model: "local-a" }, "the running session is never pre-empted")

  const pending = app.handleStatus({ agent: second.agent, status: "running" })
  assert.equal(pending.decision.target, "remote")
  assert.equal(pending.decision.model, "deepseek-flash")
  assert.equal(pending.decision.gate, "headroom")
  assert.match(pending.decision.reason, /local pool at ceiling \(1 of 1 sessions\)/)
  assert.deepEqual(second.calls, [{ provider: "deepseek-official", model: "deepseek-flash" }])

  app.handleTurnStart({ id: "s1" }, { type: "turn/end", data: { turn: 1 } })
  const third = makeAgent({}, { sessionId: "s3" })
  agents.set("s3", third.agent)
  const served = app.handleStatus({ agent: third.agent, status: "running" })
  assert.equal(served.decision.target, "local", "a released slot serves the next session locally")
  assert.deepEqual(third.calls, [{ provider: "omlx", model: "local-a" }])
})

// --- DEC-36-24: the native picker is a session-local L1 override; new sessions start on the default ---

test("route application: the native picker is a session-local L1 override that never mutates the default", async () => {
  const { agent, calls } = makeAgent({ provider: "deepseek-official", model: "deepseek-v4-pro" })
  const chain = roleChain()
  const { app, runtime } = makeApp({ resolveAgent: () => agent, readRoles: () => chain })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "deepseek-official", model: "deepseek-v4-pro" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "remote")
  assert.equal(row.model, "deepseek-v4-pro", "the picked model leads L1")
  assert.equal(chain.l1.model, "local-a", "roles.l1.model is unchanged")
})

test("route application: a new session on the default routes the default with no override", async () => {
  const { agent, calls } = makeAgent()
  const { app, runtime } = makeApp({ resolveAgent: () => agent })

  app.handleStatus({ agent, status: "running" })
  assert.deepEqual(calls, [{ provider: "omlx", model: "local-a" }])
  app.handleTurnStart(...turnStart(1))
  await app.handlePreStep(preStepPayload(agent, 1, 1), nextEnter)

  const row = runtime.list().rows[0]
  assert.equal(row.decision, "local")
  assert.equal(row.model, "local-a")
})
