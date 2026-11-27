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
  recordDecision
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
  mainModel: "DeepSeek 4.1 Flash",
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

const currentSelection = (agent) => {
  try {
    const value = agent?.model?.current?.()
    return toSelection(value)
  } catch {
    return null
  }
}

const toSelection = (value) => {
  if (
    value === null ||
    value === undefined ||
    typeof value.provider !== "string" ||
    value.provider.length === 0 ||
    typeof value.model !== "string" ||
    value.model.length === 0
  ) {
    return null
  }
  const selection = { provider: value.provider, model: value.model }
  if (typeof value.reasoningEffort === "string" && value.reasoningEffort.length > 0) {
    selection.reasoningEffort = value.reasoningEffort
  }
  return selection
}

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
  const remoteProvider = options.remoteProvider
  const remoteModel = options.remoteModel
  const remoteFixed =
    typeof remoteProvider === "string" &&
    remoteProvider.length > 0 &&
    typeof remoteModel === "string" &&
    remoteModel.length > 0
      ? {
          provider: remoteProvider,
          model: remoteModel,
          ...typeof options.remoteReasoningEffort === "string" && options.remoteReasoningEffort.length > 0
            ? { reasoningEffort: options.remoteReasoningEffort }
            : {}
        }
      : null
  const localProviders = new Set(
    [
      ...(Array.isArray(options.localProviders) ? options.localProviders : DEFAULT_LOCAL_PROVIDERS),
      localProvider
    ].filter((provider) => typeof provider === "string" && provider.length > 0)
  )
  const isLocalProvider = (provider) => localProviders.has(provider)

  const map = (decision, input = {}) => {
    if (decision.target === "local") {
      if (typeof localProvider !== "string" || localProvider.length === 0) return null
      if (typeof decision.model !== "string" || decision.model.length === 0) return null
      return { provider: localProvider, model: decision.model }
    }
    const current = input.currentSelection ?? null
    // Preserve the session's own remote selection first — the user may have
    // deliberately picked flash (or another remote model), and the router must
    // not override it with the configured remote pin. The synthetic "router"
    // provider (Router/Auto) is not a real route, so fall through to the pin.
    if (current !== null && current.provider !== "router" && !isLocalProvider(current.provider)) return current
    // No (or a local / synthetic) current selection: use the configured remote pin,
    // then the remote baseline captured before the first router selection.
    if (remoteFixed !== null) return remoteFixed
    return input.remoteSelection ?? null
  }

  return { localProvider, remoteFixed, isLocalProvider, map }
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
  // Routing defaults off: the host never selects a model unless enabled. The
  // master switch is the global toggle; individual sessions are additionally
  // gated by the session model selector (router/auto) or a per-session latch.
  const masterEnabled = options.enabled ?? (() => true)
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
      state = { sessionId, remoteSelection: null, pending: null, lastTurn: null, managed: false, lastRoute: null }
      states.set(sessionId, state)
    }
    return state
  }

  const isRouterAuto = (selection) =>
    selection !== null && selection.provider === "router" && selection.model === "auto"

  const enabledFor = (agent, state) => {
    if (!masterEnabled()) return false
    const selection = agent === undefined || agent === null ? null : currentSelection(agent)
    if (selection === null) return state.managed === true
    if (isRouterAuto(selection)) return true
    if (state.managed === true) {
      if (sameSelection(selection, state.lastRoute)) return true
      // The user picked a concrete model on a managed session: pass through.
      state.managed = false
      state.lastRoute = null
    }
    return false
  }

  const markManaged = (state, route) => {
    if (route === null) return
    state.managed = true
    state.lastRoute = { provider: route.provider, model: route.model }
  }

  const isSubagent = (agent) => agent?.session?.header?.origin === "subagent"

  // Main agents are governed by mainScope; subagents by subagentScope. The
  // pure decide() signature takes one scope, so narrow the policy view first.
  const policyForAgent = (policy, agent) =>
    isSubagent(agent) ? policy : { ...policy, subagentScope: policy.mainScope }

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
      `policy read failed (${errorMessage(error)}); falling back to remote ${policy.mainModel}`
    )
  })

  const telemetryFailureDecision = (policy, error) => ({
    ...decide(policy, null),
    reason: withLocalOnlySuffix(
      policy,
      `telemetry unavailable (${error?.kind ?? error?.name ?? "error"}: ${errorMessage(error)}); falling back to remote ${policy.mainModel}`
    )
  })

  const decisionSync = (telemetry, agent) => {
    const { policy, error } = policyInput()
    const scoped = policyForAgent(policy, agent)
    if (error !== null) {
      return { decision: policyFailureDecision(scoped, error), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    if (scoped.subagentScope === "remoteOnly") {
      return { decision: decide(scoped, null), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    return { decision: decide(scoped, telemetry), policy, policyError: null, telemetry, telemetryError: null }
  }

  const decisionFresh = async (signal, agent) => {
    const { policy, error } = policyInput()
    const scoped = policyForAgent(policy, agent)
    if (error !== null) {
      return { decision: policyFailureDecision(scoped, error), policy, policyError: error, telemetry: null, telemetryError: null }
    }
    if (scoped.subagentScope === "remoteOnly") {
      return { decision: decide(scoped, null), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    if (readTelemetry === undefined) {
      return { decision: decide(scoped, null), policy, policyError: null, telemetry: null, telemetryError: null }
    }
    try {
      const snapshot = await readTelemetry({ signal })
      if (snapshot === null || snapshot === undefined) {
        return { decision: decide(scoped, null), policy, policyError: null, telemetry: null, telemetryError: null }
      }
      if (!isTelemetry(snapshot)) {
        throw new Error("invalid telemetry snapshot")
      }
      return { decision: decide(scoped, snapshot), policy, policyError: null, telemetry: snapshot, telemetryError: null }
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
      return { decision: decide(scoped, null), policy, policyError: null, telemetry: null, telemetryError: null }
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

  const captureRemote = (agent, state) => {
    if (state.remoteSelection !== null) return state.remoteSelection
    if (mapper.remoteFixed !== null) {
      state.remoteSelection = mapper.remoteFixed
      return state.remoteSelection
    }
    const current = currentSelection(agent)
    // Never capture the synthetic Router/Auto selection or any local selection
    // (the routed local provider or any other local provider) as the remote baseline.
    if (current !== null && current.provider !== "router" && !mapper.isLocalProvider(current.provider)) {
      state.remoteSelection = current
    }
    return state.remoteSelection
  }

  const routeFor = (decision, agent, state) => {
    captureRemote(agent, state)
    return mapper.map(decision, {
      currentSelection: currentSelection(agent),
      remoteSelection: state.remoteSelection
    })
  }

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
    const state = stateFor(sessionId)
    if (!enabledFor(agent, state)) return null
    captureRemote(agent, state)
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
    const statusSelection = attemptSelect(agent, route)
    if (statusSelection.applied) markManaged(state, route)
    applySelection(pending, statusSelection, "agent/status")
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
    const turn = event.data?.turn
    const state = stateFor(sessionId)
    if (!masterEnabled()) return null
    let agent
    try {
      agent = resolveAgent?.(sessionId)
    } catch {
      agent = undefined
    }
    if (!enabledFor(agent, state)) return null
    if (agent !== undefined && agent !== null) captureRemote(agent, state)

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
    const state = stateFor(sessionId)
    if (!enabledFor(agent, state)) return null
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

    captureRemote(agent, state)
    if (pending.route === null) pending.route = routeFor(pending.decision, agent, state)
    pending.surface = pending.surface === "agent/status" || pending.surface === "turn/start"
      ? "agent/inbox/claimed"
      : pending.surface
    const claimedSelection = attemptSelect(agent, pending.route)
    if (claimedSelection.applied) markManaged(state, pending.route)
    applySelection(pending, claimedSelection, "agent/inbox/claimed")
    return pending
  }

  const handlePreStep = async (payload = {}, next) => {
    const stepDecision = await next()
    if (stepDecision?.kind === "reject" || payload.signal?.aborted === true) return stepDecision

    const agent = payload.agent
    const sessionId = sessionIdOfAgent(agent)
    if (sessionId === null) return stepDecision
    const turn = payload.turn
    const step = payload.step
    const state = stateFor(sessionId)
    if (!enabledFor(agent, state)) return stepDecision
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
      captureRemote(agent, state)
      if (pending.route === null) pending.route = routeFor(pending.decision, agent, state)
      if (pending.route !== null && agent?.model !== undefined && typeof agent.model.select === "function") {
        const selection = attemptSelect(agent, pending.route)
        if (selection.applied) {
          markManaged(state, pending.route)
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
