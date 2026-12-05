// DSH route application for the dsh-local-router host.
//
// DSH source evidence (0.2.2-rc.5):
//   dsh-agent-loop/src/agent.ts:235-256  wakeDriver emits agent/status before kick
//   dsh-agent-loop/src/agent.ts:333-353  append turn/start, then preStep
//   dsh-agent-loop/src/agent.ts:289-295  claim, then read modelSelection
//   dsh-agent-loop/src/inbox.ts:103-111  agent/inbox/claimed before selection
//   dsh-session/src/index.ts:404-420     session/event observers are observe-only
//   dsh-session/src/index.ts:952-963     append reentrancy throws
//
// The verified DSH 0.2.2-rc.5 ordering is:
//
//   agent/status("running")
//     -> session/event("turn/start")       [append is still publishing]
//     -> agent/inbox/claimed               [before preStep reads modelSelection]
//     -> AgentModel.current()              [selection fixed here]
//     -> agent/pre-step                    [too late to select this step]
//
// session/event observers are synchronous observe-only and run while the
// session append is publishing; appending model/selection from there throws
// "session append cannot reenter while another append is being published".
// agent/pre-step reads modelSelection before dispatching. The working
// pre-selection surfaces are therefore agent/status (turn-level, before
// turn/start) and agent/inbox/claimed (step-level, immediately before
// modelSelection is read). session/event turn/start resolves and persists the
// turn decision; pre-step records it.
//
// Run 36 (DEC-36-03/15): route-application NEVER chooses a model. decide()
// returns the whole decision (model, target, gate, skips, reason); this module
// maps it to a DSH ModelSelection and applies it. When the host cannot apply
// the selection the decision is kept intact and notAppliedReason records why:
// agent not ready, model.select unavailable, model.select threw, step fixed.

import {
  buildDecisionRow,
  decide,
  isPolicy,
  isTelemetry,
  recordDecision,
  roleOf
} from "./routing.js"

export const TURN_START_LIMITATION =
  "turn/start cannot append a model selection: the session append is still publishing; selection is applied from agent/inbox/claimed immediately before pre-step reads modelSelection"

export const NO_AGENT_LIMITATION =
  "agent not ready: ctx.agents.get(session.id) returned undefined"

export const NO_ROUTE_LIMITATION =
  "no applicable provider/model selection is available for this decision"

export const SELECT_UNAVAILABLE_LIMITATION =
  "model.select is unavailable on this agent"

export const PRE_STEP_LIMITATION =
  "step fixed: agent/pre-step runs after the step's model selection is fixed; model.select applies to the next step"

// The short, stable reasons a decision was not applied. These are integration
// facts, never a routing outcome: the decision keeps its model and gate.
export const NOT_APPLIED_REASONS = {
  agentNotReady: "agent not ready",
  selectUnavailable: "model.select unavailable",
  selectThrew: "model.select threw",
  stepFixed: "step fixed",
  noRoute: "no applicable model"
}

const DEFAULT_FALLBACK_POLICY = {
  floorTps: 50,
  mainModel: null,
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}

const errorMessage = (error) =>
  error instanceof Error ? error.message : error === undefined || error === null ? "unknown error" : String(error)

const sessionIdOfAgent = (agent) => {
  const id = agent?.id ?? agent?.session?.id ?? agent?.session?.header?.id
  return typeof id === "string" ? id : null
}

const sessionIdOfSession = (session) => (typeof session?.id === "string" ? session.id : null)

// F-36-10: context size. DSH reports input tokens on each assistant/message;
// there is no synchronous per-session token field a plugin can read, so we keep
// the latest per session and write it onto the NEXT routing row.
const lastContextTokens = new Map()

// Applied means provider/model reached the step; reasoning effort may be
// adapter-defaulted and is not part of the routed route identity.
const sameSelection = (left, right) =>
  left !== null &&
  right !== null &&
  left.provider === right.provider &&
  left.model === right.model

/** Bounded, non-throwing telemetry cache for synchronous pre-turn selection. */
export const createTelemetryCache = (options = {}) => {
  const read = options.read
  const now = options.now ?? (() => new Date())
  const maxAgeMs = typeof options.maxAgeMs === "number" ? options.maxAgeMs : 10_000
  let snapshot = null
  let readAt = 0
  let error = null
  let inflight = null

  const refresh = () => {
    if (inflight !== null) return inflight
    inflight = (async () => {
      try {
        const next = await read()
        snapshot = next ?? null
        readAt = now().getTime()
        error = null
        return snapshot
      } catch (cause) {
        // A failed refresh invalidates the snapshot: the chain is walked with no
        // local evidence instead of stale speed/headroom evidence.
        snapshot = null
        readAt = 0
        error = cause
        return null
      } finally {
        inflight = null
      }
    })()
    return inflight
  }

  const peek = () => {
    if (snapshot === null) return null
    if (now().getTime() - readAt > maxAgeMs) return null
    return snapshot
  }

  return {
    refresh,
    peek,
    snapshot: () => snapshot,
    readAt: () => readAt,
    error: () => error,
    prime: (value, at = now().getTime()) => {
      snapshot = value ?? null
      readAt = at
      error = null
    }
  }
}

/** Local providers registered in the host profile. A selection on any of
 * these is a local route and must never be treated as the agent's remote route. */
export const DEFAULT_LOCAL_PROVIDERS = ["omlx", "mtplx", "mtplx-inkling", "lamq"]

/** Map a decision to a DSH ModelSelection (provider/model/reasoningEffort). */
export const createRouteMapper = (options = {}) => {
  const localProvider = options.localProvider ?? "omlx"
  // The provider route a local decision actually selects. It may differ from the
  // telemetry provider: the engine adapter owns the transport.
  const localSelectionProvider = options.localSelectionProvider ?? localProvider
  const localProviders = new Set(
    [
      ...(Array.isArray(options.localProviders) ? options.localProviders : DEFAULT_LOCAL_PROVIDERS),
      localProvider,
      localSelectionProvider
    ].filter((provider) => typeof provider === "string" && provider.length > 0)
  )
  const isLocalProvider = (provider) => localProviders.has(provider)

  const map = (decision) => {
    if (decision.target === "local") {
      // Without a mounted local transport the selection would leave a pending
      // model switch; fall back instead of applying an unroutable local model.
      if (typeof options.localAvailable === "function" && options.localAvailable() === false) return null
      if (typeof localSelectionProvider !== "string" || localSelectionProvider.length === 0) return null
      if (typeof decision.model !== "string" || decision.model.length === 0) return null
      // DEC-37-11: a role with a finite context window is served through its own
      // provider route, whose adapter resolveModel() carries that window - so the
      // child's recorded window and compaction budget are the role's, at spawn.
      const roleProvider =
        typeof options.roleProviderFor === "function" && typeof decision.role === "string"
          ? options.roleProviderFor(decision.role)
          : null
      return {
        provider: typeof roleProvider === "string" && roleProvider.length > 0 ? roleProvider : localSelectionProvider,
        model: decision.model
      }
    }
    // A remote decision applies exactly the model's provider/model, carried on
    // the decision by decide(). There is no config pin, session preserve, or
    // remote baseline: the decision is the single source of truth.
    if (
      typeof decision.provider === "string" && decision.provider.length > 0 &&
      typeof decision.model === "string" && decision.model.length > 0
    ) {
      return { provider: decision.provider, model: decision.model }
    }
    return null
  }

  return { localProvider, isLocalProvider, map }
}

/**
 * Apply router decisions to DSH agents using only existing DSH APIs.
 * The pre-step handler records one row per decision (one per turn) and is the
 * last surface that can apply the decision before the step's model is fixed.
 */
export const createRouteApplication = (options = {}) => {
  const runtime = options.runtime
  if (runtime === undefined || typeof runtime.record !== "function") {
    throw new TypeError("createRouteApplication needs a ledger runtime")
  }
  const readPolicy = options.readPolicy ?? (() => runtime.get())
  const readTelemetry = options.readTelemetry
  const fallbackPolicy = isPolicy(options.fallbackPolicy)
    ? options.fallbackPolicy
    : DEFAULT_FALLBACK_POLICY
  const now = options.now ?? (() => new Date())
  const newId = options.newId ?? (() => `route-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)
  const logger = options.logger
  const resolveAgent = options.resolveAgent
  const mapper = options.mapper ?? createRouteMapper(options)
  // Per-session opt-in: routing only applies to sessions the user explicitly
  // enabled. The host passes isRouted(sessionId) in; it defaults to false.
  const isRouted = options.isRouted ?? (() => false)
  // Run 25 (DEC-25-10): the Roles document is read live, never snapshotted at
  // boot; resolveRoleModel maps a bare role model id to a real route (null when
  // the model is unavailable). decide() walks the chain; this module only
  // supplies it.
  const readRoles = typeof options.readRoles === "function" ? options.readRoles : () => undefined
  const resolveRoleModel = typeof options.resolveRoleModel === "function" ? options.resolveRoleModel : () => null
  // R-36-07: the floor gate's per-model speed source (the probe store). Read
  // synchronously at decision time; no probe runs inside a request path.
  const speedFor = typeof options.speedFor === "function" ? options.speedFor : undefined
  // R-36-10 (DEC-36-19): the host's load facts. The ceiling and pool throughput
  // come from the engine snapshot; activeLocalSessions is counted from the DSH
  // turn lifecycle below unless the caller already supplies it.
  const readLoad = typeof options.readLoad === "function" ? options.readLoad : undefined
  const cache =
    options.cache ??
    createTelemetryCache({
      read: readTelemetry,
      now,
      maxAgeMs: options.cacheMaxAgeMs
    })

  const states = new Map()
  const stateFor = (sessionId) => {
    let state = states.get(sessionId)
    if (state === undefined) {
      state = { sessionId, pending: null, lastTurn: null }
      states.set(sessionId, state)
    }
    return state
  }

  // R-36-10 (DEC-36-19): active local sessions, the input the headroom ceiling
  // and the pool-contended floor need. A routed session counts while its turn is
  // open and its decision target is local. session/event turn/start increments,
  // turn/end decrements, and session/disposed releases a leaked slot. A missed
  // turn/end therefore over-counts - the safe direction: the pool looks full, so
  // new steps fall back instead of overloading it - until the session is
  // disposed or the host restarts.
  const activeLocalSessionIds = new Set()
  const noteLocalActivity = (sessionId, decision) => {
    if (decision !== null && decision !== undefined && decision.target === "local") {
      activeLocalSessionIds.add(sessionId)
    } else {
      activeLocalSessionIds.delete(sessionId)
    }
  }
  const loadFactsNow = () => {
    let supplied = null
    if (readLoad !== undefined) {
      try {
        const value = readLoad()
        if (value !== null && typeof value === "object" && !Array.isArray(value)) supplied = value
      } catch {
        supplied = null
      }
    }
    const load = supplied ?? {}
    const suppliedActive = typeof load.activeLocalSessions === "number" && Number.isFinite(load.activeLocalSessions)
    return { ...load, activeLocalSessions: suppliedActive ? load.activeLocalSessions : activeLocalSessionIds.size }
  }

  const chainForDecision = () => {
    try {
      return readRoles()
    } catch {
      return undefined
    }
  }

  // DEC-36-24 (STEP 3): the DSH native picker is the session's current model.
  // It is a session-local override for L1 only: read live at decision time, never
  // stored back into roles.l1.model.
  const sessionMainModelOf = (agent) => {
    try {
      const current = typeof agent?.model?.current === "function" ? agent.model.current() : null
      const model = current !== null && typeof current === "object" && !Array.isArray(current) ? current.model : null
      return typeof model === "string" && model.length > 0 ? model : null
    } catch {
      return null
    }
  }

  // The decision context: role identity and the role's configured chain. The
  // resolver turns a bare model id into a route; decide() does the choosing.
  const contextFor = (agent) => ({
    role: roleOf(agent),
    chain: chainForDecision(),
    resolve: resolveRoleModel,
    speedFor,
    load: loadFactsNow(),
    sessionMainModel: sessionMainModelOf(agent)
  })

  const policyInput = () => {
    try {
      const policy = readPolicy()
      if (isPolicy(policy)) return { policy, error: null }
      return { policy: fallbackPolicy, error: new Error("invalid policy state") }
    } catch (error) {
      return { policy: fallbackPolicy, error }
    }
  }

  const policyFailureDecision = (policy, error, context) => {
    const base = decide(policy, null, context)
    return {
      ...base,
      reason: `policy read failed (${errorMessage(error)}); ${base.reason}`
    }
  }

  const telemetryFailureDecision = (policy, error, context) => {
    const base = decide(policy, null, context)
    return {
      ...base,
      reason: `telemetry unavailable (${error?.kind ?? error?.name ?? "error"}: ${errorMessage(error)}); ${base.reason}`
    }
  }

  const decisionSync = (telemetry, agent) => {
    const { policy, error } = policyInput()
    const context = contextFor(agent)
    if (error !== null) {
      return { decision: policyFailureDecision(policy, error, context), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    return { decision: decide(policy, telemetry, context), policy, policyError: null, telemetry, telemetryError: null }
  }

  const decisionFresh = async (signal, agent) => {
    const { policy, error } = policyInput()
    const context = contextFor(agent)
    if (error !== null) {
      return { decision: policyFailureDecision(policy, error, context), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    if (readTelemetry === undefined) {
      return { decision: decide(policy, null, context), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    try {
      const snapshot = await readTelemetry({ signal })
      if (snapshot === null || snapshot === undefined) {
        return { decision: decide(policy, null, context), policy, policyError: null, telemetry: null, telemetryError: null }
      }
      if (!isTelemetry(snapshot)) {
        throw new Error("invalid telemetry snapshot")
      }
      return { decision: decide(policy, snapshot, context), policy, policyError: null, telemetry: snapshot, telemetryError: null }
    } catch (telemetryError) {
      return {
        decision: telemetryFailureDecision(policy, telemetryError, context),
        policy,
        policyError: null,
        telemetry: null,
        telemetryError
      }
    }
  }

  const decisionForCache = (agent) => {
    const { policy, error } = policyInput()
    const context = contextFor(agent)
    if (error !== null) {
      return { decision: policyFailureDecision(policy, error, context), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    const telemetry = cache.peek()
    if (telemetry === null && cache.error() !== null) {
      return {
        decision: telemetryFailureDecision(policy, cache.error(), context),
        policy,
        policyError: null,
        telemetry: null,
        telemetryError: cache.error()
      }
    }
    return { decision: decide(policy, telemetry, context), policy, policyError: null, telemetry, telemetryError: null }
  }

  const routeFor = (decision) => mapper.map(decision)

  const attemptSelect = (agent, route) => {
    if (route === null) {
      return {
        applied: false,
        notAppliedReason: NOT_APPLIED_REASONS.noRoute,
        limitation: NO_ROUTE_LIMITATION,
        error: null
      }
    }
    if (agent === undefined || agent === null) {
      return {
        applied: false,
        notAppliedReason: NOT_APPLIED_REASONS.agentNotReady,
        limitation: NO_AGENT_LIMITATION,
        error: null
      }
    }
    if (agent.model === undefined || typeof agent.model.select !== "function") {
      return {
        applied: false,
        notAppliedReason: NOT_APPLIED_REASONS.selectUnavailable,
        limitation: SELECT_UNAVAILABLE_LIMITATION,
        error: null
      }
    }
    try {
      agent.model.select(route)
      return { applied: true, notAppliedReason: null, limitation: null, error: null }
    } catch (error) {
      return {
        applied: false,
        notAppliedReason: NOT_APPLIED_REASONS.selectThrew,
        limitation: `agent.model.select failed: ${errorMessage(error)}`,
        error
      }
    }
  }

  const applySelection = (pending, selection, appliedBy) => {
    if (selection.applied) {
      pending.applied = true
      pending.appliedBy = appliedBy
      pending.notAppliedReason = null
      pending.limitation = null
      pending.error = null
    } else {
      pending.applied = false
      pending.appliedBy = null
      pending.notAppliedReason = selection.notAppliedReason ?? NOT_APPLIED_REASONS.stepFixed
      pending.limitation = selection.limitation
      pending.error = selection.error
    }
  }

  const makePending = (input) => ({
    decision: input.decision,
    route: input.route,
    turn: input.turn,
    requestId: input.turn === null || input.turn === undefined ? null : `${input.sessionId}:${input.turn}`,
    applied: false,
    appliedBy: null,
    notAppliedReason: null,
    limitation: null,
    error: null,
    policyError: input.policyError ?? null,
    telemetry: input.telemetry ?? null,
    telemetryError: input.telemetryError ?? null,
    surface: input.surface,
    rowWritten: false,
    rowId: null,
    agentMissing: false,
    createdAt: now().getTime()
  })

  const handleStatus = (payload = {}) => {
    if (payload.status !== "running") return null
    const agent = payload.agent
    const sessionId = sessionIdOfAgent(agent)
    if (sessionId === null) return null
    if (!isRouted(sessionId, agent)) return null
    const state = stateFor(sessionId)
    const result = decisionForCache(agent)
    const route = routeFor(result.decision)
    const pending = makePending({
      decision: result.decision,
      route,
      turn: null,
      sessionId,
      policyError: result.policyError,
      telemetry: result.telemetry,
      telemetryError: result.telemetryError,
      surface: "agent/status"
    })
    applySelection(pending, attemptSelect(agent, route), "agent/status")
    state.pending = pending
    return pending
  }

  const handleTurnStart = (session, event) => {
    // Capture the reported context size (F-36-10) so the next row records it.
    if (event?.type === "assistant/message") {
      const inputTokens = event?.usage?.inputTokens ?? event?.message?.usage?.inputTokens
      if (typeof inputTokens === "number" && Number.isFinite(inputTokens) && inputTokens >= 0) {
        lastContextTokens.set(sessionIdOfSession(session), Math.trunc(inputTokens))
      }
    }
    if (event?.type !== "turn/start") {
      if (event?.type === "turn/end") {
        const sessionId = sessionIdOfSession(session)
        if (sessionId !== null) {
          const state = states.get(sessionId)
          if (state !== undefined) state.pending = null
          activeLocalSessionIds.delete(sessionId)
        }
      }
      return null
    }
    const sessionId = sessionIdOfSession(session)
    if (sessionId === null) return null
    if (!isRouted(sessionId)) return null
    const turn = event.data?.turn
    const state = stateFor(sessionId)
    let agent
    try {
      agent = resolveAgent?.(sessionId)
    } catch {
      agent = undefined
    }
    let pending = state.pending
    if (pending === null || pending.rowWritten === true) {
      const result = decisionForCache(agent)
      const route = routeFor(result.decision)
      pending = makePending({
        decision: result.decision,
        route,
        turn,
        sessionId,
        policyError: result.policyError,
        telemetry: result.telemetry,
        telemetryError: result.telemetryError,
        surface: "turn/start"
      })
      pending.limitation = TURN_START_LIMITATION
      state.pending = pending
    } else {
      pending.turn = turn
      pending.requestId = `${sessionId}:${turn}`
      if (pending.surface === "agent/status" && pending.applied) {
        pending.notAppliedReason = null
        pending.limitation = null
      }
      if (pending.route === null) pending.route = routeFor(pending.decision)
    }

    if ((agent === undefined || agent === null) && !pending.applied) {
      pending.agentMissing = true
      pending.notAppliedReason = NOT_APPLIED_REASONS.agentNotReady
      pending.limitation = NO_AGENT_LIMITATION
    }
    noteLocalActivity(sessionId, pending.decision)
    state.lastTurn = turn
    return pending
  }

  const handleClaimed = (payload = {}) => {
    const agent = payload.agent
    const turn = payload.turn
    const sessionId = sessionIdOfAgent(agent)
    if (sessionId === null) return null
    if (!isRouted(sessionId, agent)) return null
    const state = stateFor(sessionId)
    let pending = state.pending
    if (pending === null || (pending.turn !== null && pending.turn !== turn)) {
      const result = decisionForCache(agent)
      const route = routeFor(result.decision)
      pending = makePending({
        decision: result.decision,
        route,
        turn,
        sessionId,
        policyError: result.policyError,
        telemetry: result.telemetry,
        telemetryError: result.telemetryError,
        surface: "agent/inbox/claimed"
      })
      state.pending = pending
    } else if (pending.turn === null) {
      pending.turn = turn
      pending.requestId = `${sessionId}:${turn}`
    }
    if (pending.agentMissing) {
      const result = decisionForCache(agent)
      pending.decision = result.decision
      pending.route = routeFor(result.decision)
      pending.telemetry = result.telemetry
      pending.telemetryError = result.telemetryError
      pending.policyError = result.policyError
      pending.agentMissing = false
      pending.notAppliedReason = null
      pending.limitation = null
    }
    if (pending.applied) return pending

    if (pending.route === null) pending.route = routeFor(pending.decision)
    pending.surface = pending.surface === "agent/status" || pending.surface === "turn/start"
      ? "agent/inbox/claimed"
      : pending.surface
    applySelection(pending, attemptSelect(agent, pending.route), "agent/inbox/claimed")
    return pending
  }

  const handlePreStep = async (payload = {}, next) => {
    const stepDecision = await next()
    if (stepDecision?.kind === "reject" || payload.signal?.aborted === true) return stepDecision

    const agent = payload.agent
    const sessionId = sessionIdOfAgent(agent)
    if (sessionId === null) return stepDecision
    if (!isRouted(sessionId, agent)) return stepDecision
    const turn = payload.turn
    const step = payload.step
    const state = stateFor(sessionId)
    let pending = state.pending
    let usedFreshTelemetry = false

    if (pending === null || pending.turn !== turn) {
      usedFreshTelemetry = true
      const result = await decisionFresh(payload.signal, agent)
      const route = routeFor(result.decision)
      pending = makePending({
        decision: result.decision,
        route,
        turn,
        sessionId,
        policyError: result.policyError,
        telemetry: result.telemetry,
        telemetryError: result.telemetryError,
        surface: "pre-step"
      })
      pending.notAppliedReason = NOT_APPLIED_REASONS.stepFixed
      pending.limitation = PRE_STEP_LIMITATION
      state.pending = pending
    }

    if (pending.agentMissing) {
      usedFreshTelemetry = true
      const result = await decisionFresh(payload.signal, agent)
      pending.decision = result.decision
      pending.route = routeFor(result.decision)
      pending.telemetry = result.telemetry
      pending.telemetryError = result.telemetryError
      pending.policyError = result.policyError
      pending.agentMissing = false
      pending.notAppliedReason = null
      pending.limitation = null
    }

    let mismatchLimitation = null
    if (pending.applied && pending.route !== null && !sameSelection(payload.modelSelection, pending.route)) {
      mismatchLimitation = "the step's fixed modelSelection does not match the applied router selection"
      pending.applied = false
      pending.appliedBy = null
      pending.notAppliedReason = NOT_APPLIED_REASONS.stepFixed
      pending.limitation = mismatchLimitation
    }

    if (!pending.applied && !pending.rowWritten) {
      if (pending.route === null) pending.route = routeFor(pending.decision)
      if (pending.route !== null && agent?.model !== undefined && typeof agent.model.select === "function") {
        const selection = attemptSelect(agent, pending.route)
        if (selection.applied) {
          // The current step already read its selection, so the model is
          // selected for the NEXT step. The current step is still not applied.
          pending.applied = false
          pending.appliedBy = "agent/pre-step"
          pending.notAppliedReason = NOT_APPLIED_REASONS.stepFixed
          pending.limitation =
            mismatchLimitation === null
              ? PRE_STEP_LIMITATION
              : mismatchLimitation + "; " + PRE_STEP_LIMITATION
          pending.error = null
        } else {
          pending.notAppliedReason = selection.notAppliedReason
          pending.limitation = selection.limitation
          pending.error = selection.error
        }
      } else if (pending.limitation === null) {
        pending.notAppliedReason =
          pending.route === null ? NOT_APPLIED_REASONS.noRoute : NOT_APPLIED_REASONS.selectUnavailable
        pending.limitation = pending.route === null ? NO_ROUTE_LIMITATION : SELECT_UNAVAILABLE_LIMITATION
      }
    }

    if (!pending.rowWritten) {
      const row = buildDecisionRow({
        id: newId(),
        requestId: pending.requestId ?? `${sessionId}:${turn}`,
        sessionId,
        agentId: sessionId,
        decision: pending.decision,
        contextTokens: lastContextTokens.get(sessionId) ?? 0,
        latencyMs: Math.max(0, now().getTime() - pending.createdAt),
        at: now().toISOString(),
        turn,
        step,
        applied: pending.applied,
        appliedBy: pending.appliedBy,
        notAppliedReason: pending.applied
          ? null
          : pending.notAppliedReason ?? NOT_APPLIED_REASONS.stepFixed,
        limitation: pending.limitation,
        provider: pending.route?.provider ?? null,
        selectedModel: pending.route?.model ?? null,
        surface: pending.surface
      })
      const ledger = recordDecision(runtime, row)
      if (ledger.ok) {
        pending.rowWritten = true
        pending.rowId = row.id
      } else if (typeof logger?.warn === "function") {
        logger.warn(`router harness ledger write failed: ${ledger.error.message}`)
      }
      if (usedFreshTelemetry) {
        if (pending.telemetry !== null && pending.telemetry !== undefined) {
          cache.prime(pending.telemetry)
        }
      } else {
        void cache.refresh()
      }
    }

    // Run 37 (F-37-04, PROVEN LIMITATION): the step decision is passed through
    // UNCHANGED. DSH records the request contextWindow exclusively from the LLM
    // adapter's model metadata, and no plugin surface can cap it below the
    // model's window:
    //   - dsh-agent-loop buildRequest reads preparedCall.context.contextWindow
    //     (dsh-agent-loop/lib/index.js:1079) and appends the request/context
    //     record at :1088 - the only writer of that record.
    //   - preparedCall is llm.prepareCall's return (dsh-agent-loop:1018), NOT the
    //     pre-step waterfall result; the pre-step decision carries only
    //     kind/messages (dsh-agent-loop:706-721).
    //   - preparedCall.context comes from resolveCallWithInfo's info.context
    //     (dsh-llm/lib/index.js:2315) - the adapter's declared window. The
    //     agent/request config's context field is never read there.
    //   - compaction prices its budget from ctx.llm.resolveModelInfo
    //     (compaction-basic:955-959), the same adapter path.
    // The role's contextWindow therefore stays an advisory Roles-page setting
    // (null = no cap, DEC-37-05) and the Roles page carries the limitation note;
    // injecting it anywhere would be a dead field, not a cap.
    return stepDecision
  }

  const handleSessionDisposed = (session) => {
    const sessionId = sessionIdOfSession(session)
    if (sessionId !== null) {
      states.delete(sessionId)
      activeLocalSessionIds.delete(sessionId)
    }
  }

  return {
    cache,
    mapper,
    handleStatus,
    handleTurnStart,
    handleClaimed,
    handlePreStep,
    handleSessionDisposed,
    primeTelemetry: (snapshot, at) => cache.prime(snapshot, at),
    refreshTelemetry: () => cache.refresh(),
    stateFor,
    pendingFor: (sessionId) => states.get(sessionId)?.pending ?? null,
    // R-36-10: sessions currently sharing the local engine (the ceiling input).
    activeLocalSessions: () => activeLocalSessionIds.size
  }
}
