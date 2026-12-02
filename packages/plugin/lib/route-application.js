// DSH route application for the dsh-local-router host.
//
// DSH source evidence (0.2.2-rc.5):
//   dsh-agent-loop/src/agent.ts:235-256  wakeDriver emits agent/status before kick
//   dsh-agent-loop/src/agent.ts:333-353  append turn/start, then preStep
//   dsh-agent-loop/src/agent.ts:289-295  claim, then read modelSelection
//   dsh-agent-loop/src/inbox.ts:103-111  agent/inbox/claimed before selection
//   dsh-session/src/index.ts:404-420     session/event observers are observe-only
//   dsh-session/src/index.ts:952-963     append reentrancy throws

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
// turn decision; pre-step records it and is the documented deferred fallback.

import {
  buildDecisionRow,
  decide,
  isPolicy,
  isTelemetry,
  mainModelLabel,
  policyForRole,
  policyForScope,
  recordDecision,
  roleOf
} from "./routing.js"

export const TURN_START_LIMITATION =
  "session/event turn/start cannot append a model selection (the session append is still publishing); selection is applied from agent/inbox/claimed immediately before pre-step reads modelSelection"

export const NO_AGENT_LIMITATION =
  "ctx.agents.get(session.id) returned undefined at turn/start; selection is deferred to agent/pre-step for the next step"

export const NO_ROUTE_LIMITATION =
  "no remote baseline selection or local provider route is available; model.select was not called"

export const SELECT_UNAVAILABLE_LIMITATION =
  "agent.model.select is unavailable; the step keeps its fixed selection"

export const PRE_STEP_DEFERRED_LIMITATION =
  "agent/pre-step runs after the step's model selection is fixed; model.select was called for the next step"

const LOCAL_ONLY_SUFFIX = "; localOnly scope has no local option, so remote is the fallback"

const DEFAULT_FALLBACK_POLICY = {
  subagentScope: "localAndRemote",
  mainScope: "remoteOnly",
  floorTps: 50,
  mainModel: null,
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}

const withLocalOnlySuffix = (policy, reason) =>
  policy.subagentScope === "localOnly" ? reason + LOCAL_ONLY_SUFFIX : reason

const errorMessage = (error) =>
  error instanceof Error ? error.message : error === undefined || error === null ? "unknown error" : String(error)

const sessionIdOfAgent = (agent) => {
  const id = agent?.id ?? agent?.session?.id ?? agent?.session?.header?.id
  return typeof id === "string" ? id : null
}

const sessionIdOfSession = (session) => (typeof session?.id === "string" ? session.id : null)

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
        // A failed refresh invalidates the snapshot: routing uses the explicit
        // remote fallback instead of stale speed/headroom evidence.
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
      return { provider: localSelectionProvider, model: decision.model }
    }
    // A remote decision applies exactly the policy's provider/model, carried on
    // the decision. There is no config pin, session preserve, or remote baseline:
    // the policy is the single source of truth (Run 23).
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
 * deferred fallback when selection could not be applied before the step.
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
  // the model is unavailable).
  const readRoles = typeof options.readRoles === "function" ? options.readRoles : () => undefined
  const resolveRoleModel = typeof options.resolveRoleModel === "function" ? options.resolveRoleModel : () => null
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

  const isSubagent = (agent) => agent?.session?.header?.origin === "subagent"

  // Main agents are governed by mainScope; subagents by subagentScope. The
  // pure decide() signature takes one scope, so narrow the policy view first.
  // Run 25 T1: the role view applies the per-role floor on top, never into the
  // policy object.
  const policyForAgent = (policy, agent) => {
    const scoped = policyForScope(policy, isSubagent(agent) ? "subagent" : "main")
    let chain
    try {
      chain = readRoles()
    } catch {
      chain = undefined
    }
    return policyForRole(scoped, chain, roleOf(agent))
  }

  /**
   * Run 25 T3 (DEC-25-10): the role's model chain replaces the policy model for
   * CHILD agents only (depth 0 keeps the mainModel/advisoryModel path). The gates
   * have already decided local versus remote, so the chain only supplies a model
   * of the same target; a role that is off falls back to the global path and
   * records why. The policy object is never mutated.
   */
  const rolePlanFor = (agent) => {
    const role = roleOf(agent)
    if (role === "l1") return null
    let chain
    try {
      chain = readRoles()
    } catch {
      chain = undefined
    }
    const entry = chain !== null && typeof chain === "object" && !Array.isArray(chain) ? chain[role] : undefined
    if (entry === null || typeof entry !== "object") {
      return { role, candidates: [], reason: "roles." + role + " is not configured; using the global model" }
    }
    if (entry.enabled !== true) {
      return { role, candidates: [], reason: "roles." + role + " is off; using the global main model" }
    }
    const candidates = [entry.model, ...(Array.isArray(entry.fallbacks) ? entry.fallbacks : [])]
      .filter((id) => typeof id === "string" && id.length > 0)
    return { role, candidates, reason: null }
  }

  const withRoleModel = (decision, agent) => {
    const plan = rolePlanFor(agent)
    if (plan === null) return decision
    const roleDecision = { ...decision, role: plan.role }
    if (plan.reason !== null) return { ...roleDecision, roleReason: plan.reason }
    for (let index = 0; index < plan.candidates.length; index += 1) {
      const id = plan.candidates[index]
      const route = resolveRoleModel(id)
      if (route === null || typeof route !== "object") continue
      // A role model never overrides the local/remote decision the gates made.
      if (route.target !== decision.target) continue
      const roleReason =
        index === 0
          ? undefined
          : "roles." + plan.role + " primary unavailable; using fallback " + id
      return {
        ...roleDecision,
        model: route.model,
        provider: decision.target === "local" ? null : route.provider,
        ...roleReason === undefined ? {} : { roleReason }
      }
    }
    return {
      ...roleDecision,
      roleReason: "no roles." + plan.role + " model is available for a " + decision.target + " route; using the global model"
    }
  }

  const policyInput = () => {
    try {
      const policy = readPolicy()
      if (isPolicy(policy)) return { policy, error: null }
      return { policy: fallbackPolicy, error: new Error("invalid policy state") }
    } catch (error) {
      return { policy: fallbackPolicy, error }
    }
  }

  const policyFailureDecision = (policy, error) => ({
    ...decide(policy, null),
    gate: "fallback",
    reason: withLocalOnlySuffix(
      policy,
      `policy read failed (${errorMessage(error)}); falling back to remote ${mainModelLabel(policy)}`
    )
  })

  const telemetryFailureDecision = (policy, error) => ({
    ...decide(policy, null),
    reason: withLocalOnlySuffix(
      policy,
      `telemetry unavailable (${error?.kind ?? error?.name ?? "error"}: ${errorMessage(error)}); falling back to remote ${mainModelLabel(policy)}`
    )
  })

  const decisionSync = (telemetry, agent) => {
    const { policy, error } = policyInput()
    const scoped = policyForAgent(policy, agent)
    if (error !== null) {
      return { decision: policyFailureDecision(scoped, error), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    if (scoped.subagentScope === "remoteOnly") {
      return { decision: withRoleModel(decide(scoped, null), agent), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    return { decision: withRoleModel(decide(scoped, telemetry), agent), policy, policyError: null, telemetry, telemetryError: null }
  }

  const decisionFresh = async (signal, agent) => {
    const { policy, error } = policyInput()
    const scoped = policyForAgent(policy, agent)
    if (error !== null) {
      return { decision: policyFailureDecision(scoped, error), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    if (scoped.subagentScope === "remoteOnly") {
      return { decision: withRoleModel(decide(scoped, null), agent), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    if (readTelemetry === undefined) {
      return { decision: withRoleModel(decide(scoped, null), agent), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    try {
      const snapshot = await readTelemetry({ signal })
      if (snapshot === null || snapshot === undefined) {
        return { decision: withRoleModel(decide(scoped, null), agent), policy, policyError: null, telemetry: null, telemetryError: null }
      }
      if (!isTelemetry(snapshot)) {
        throw new Error("invalid telemetry snapshot")
      }
      return { decision: withRoleModel(decide(scoped, snapshot), agent), policy, policyError: null, telemetry: snapshot, telemetryError: null }
    } catch (telemetryError) {
      return {
        decision: telemetryFailureDecision(scoped, telemetryError),
        policy,
        policyError: null,
        telemetry: null,
        telemetryError
      }
    }
  }

  const decisionForCache = (agent) => {
    const { policy, error } = policyInput()
    const scoped = policyForAgent(policy, agent)
    if (error !== null) {
      return { decision: policyFailureDecision(scoped, error), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    // Scope is the first gate, even when telemetry failed. Otherwise a
    // remoteOnly main agent records a telemetry reason and a scope gate.
    if (scoped.subagentScope === "remoteOnly") {
      return { decision: withRoleModel(decide(scoped, null), agent), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    const telemetry = cache.peek()
    if (telemetry === null && cache.error() !== null) {
      return {
        decision: telemetryFailureDecision(scoped, cache.error()),
        policy,
        policyError: null,
        telemetry: null,
        telemetryError: cache.error()
      }
    }
    return decisionSync(telemetry, agent)
  }

  // A remote decision maps directly to the policy's provider/model (Run 23).
  // There is no session-preserve override, no config pin and no remote baseline:
  // the policy is the single source of truth for the applied remote route.
  const routeFor = (decision) => mapper.map(decision)

  const attemptSelect = (agent, route) => {
    if (route === null) return { applied: false, limitation: NO_ROUTE_LIMITATION, error: null }
    if (agent === undefined || agent === null) {
      return { applied: false, limitation: NO_AGENT_LIMITATION, error: null }
    }
    if (agent.model === undefined || typeof agent.model.select !== "function") {
      return { applied: false, limitation: SELECT_UNAVAILABLE_LIMITATION, error: null }
    }
    try {
      agent.model.select(route)
      return { applied: true, limitation: null, error: null }
    } catch (error) {
      return {
        applied: false,
        limitation: `agent.model.select failed: ${errorMessage(error)}`,
        error
      }
    }
  }

  const applySelection = (pending, selection, appliedBy) => {
    if (selection.applied) {
      pending.applied = true
      pending.appliedBy = appliedBy
      pending.deferredTo = null
      pending.limitation = null
      pending.error = null
    } else {
      pending.applied = false
      pending.appliedBy = null
      pending.deferredTo = "next-step"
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
    deferredTo: "next-step",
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
    const route = routeFor(result.decision, agent, state)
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
    if (event?.type !== "turn/start") {
      if (event?.type === "turn/end") {
        const sessionId = sessionIdOfSession(session)
        if (sessionId !== null) {
          const state = states.get(sessionId)
          if (state !== undefined) state.pending = null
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
      const route = routeFor(result.decision, agent, state)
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
        pending.deferredTo = null
        pending.limitation = null
      }
      if (pending.route === null) pending.route = routeFor(pending.decision, agent, state)
    }

    if ((agent === undefined || agent === null) && !pending.applied) {
      pending.agentMissing = true
      pending.deferredTo = "next-step"
      pending.limitation = NO_AGENT_LIMITATION
    }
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
      const route = routeFor(result.decision, agent, state)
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
      pending.route = routeFor(result.decision, agent, state)
      pending.telemetry = result.telemetry
      pending.telemetryError = result.telemetryError
      pending.policyError = result.policyError
      pending.agentMissing = false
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
      const route = routeFor(result.decision, agent, state)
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
      pending.deferredTo = "next-step"
      pending.limitation = PRE_STEP_DEFERRED_LIMITATION
      state.pending = pending
    }

    if (pending.agentMissing) {
      usedFreshTelemetry = true
      const result = await decisionFresh(payload.signal, agent)
      pending.decision = result.decision
      pending.route = routeFor(result.decision, agent, state)
      pending.telemetry = result.telemetry
      pending.telemetryError = result.telemetryError
      pending.policyError = result.policyError
      pending.agentMissing = false
      pending.limitation = null
    }

    let mismatchLimitation = null
    if (pending.applied && pending.route !== null && !sameSelection(payload.modelSelection, pending.route)) {
      mismatchLimitation = "the step's fixed modelSelection does not match the applied router selection"
      pending.applied = false
      pending.appliedBy = null
      pending.deferredTo = "next-step"
      pending.limitation = mismatchLimitation
    }

    if (!pending.applied && !pending.rowWritten) {
      if (pending.route === null) pending.route = routeFor(pending.decision)
      if (pending.route !== null && agent?.model !== undefined && typeof agent.model.select === "function") {
        const selection = attemptSelect(agent, pending.route)
        if (selection.applied) {
          pending.appliedBy = "agent/pre-step"
          pending.deferredTo = "next-step"
          pending.limitation =
            mismatchLimitation === null
              ? PRE_STEP_DEFERRED_LIMITATION
              : mismatchLimitation + "; " + PRE_STEP_DEFERRED_LIMITATION
          pending.error = null
        } else {
          pending.limitation = selection.limitation
          pending.error = selection.error
        }
      } else if (pending.limitation === null) {
        pending.limitation = pending.route === null ? NO_ROUTE_LIMITATION : SELECT_UNAVAILABLE_LIMITATION
      }
    }

    if (!pending.rowWritten) {
      const row = buildDecisionRow({
        id: newId(),
        requestId: pending.requestId ?? `${sessionId}:${turn}`,
        agentId: sessionId,
        decision: pending.decision,
        contextTokens: 0,
        latencyMs: Math.max(0, now().getTime() - pending.createdAt),
        at: now().toISOString(),
        turn,
        step,
        applied: pending.applied,
        appliedBy: pending.appliedBy,
        deferredTo: pending.deferredTo,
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

    return stepDecision
  }

  const handleSessionDisposed = (session) => {
    const sessionId = sessionIdOfSession(session)
    if (sessionId !== null) states.delete(sessionId)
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
    pendingFor: (sessionId) => states.get(sessionId)?.pending ?? null
  }
}
