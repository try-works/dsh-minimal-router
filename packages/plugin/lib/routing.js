// Plain-JS routing host runtime for the DSH profile.
//
// The canonical, Effect-typed decision engine is packages/domain/src/routing.ts
// (26 tests). The DSH host cannot load TypeScript or the workspace's effect
// package, so this file is a faithful port of decide() plus the host-side
// decision writer and pre-step adapter. Keep the gate order, thresholds and
// reason strings in sync with the typed engine.

export const GATES = ["scope", "residency", "headroom", "floor", "fallback"]
export const PRESSURE_LEVELS = ["ok", "soft", "hard"]
export const MIN_HEADROOM_RATIO = 0.15

export const PRE_STEP_LIMITATION =
  "DSH fixes provider/model selection before agent/pre-step; the decision is recorded but cannot be applied to the current step"

export const ROUTER_ROUTE_LIMITATION =
  "router_route reports the decision; DSH fixes the step's provider/model before pre-step, so the tool cannot change the current step's model"

const SCOPES = ["localAndRemote", "localOnly", "remoteOnly"]

const round1 = (value) => Math.round(value * 10) / 10
const formatTps = (value) => `${round1(value).toFixed(1)} tps`
const formatPercent = (ratio) => `${round1(ratio * 100).toFixed(1)}%`

const normalizeResidentModels = (models) =>
  [...new Set(models.filter((id) => typeof id === "string" && id.length > 0))].sort()

const pickLocalModel = (residents, preferred) => {
  if (typeof preferred === "string" && residents.includes(preferred)) return preferred
  return residents[0] ?? null
}

const LOCAL_ONLY_SUFFIX = "; localOnly scope has no local option, so remote is the fallback"

const withLocalOnlySuffix = (policy, reason) =>
  policy.subagentScope === "localOnly" ? reason + LOCAL_ONLY_SUFFIX : reason

const remoteDecision = (policy, gate, reason, observedTps) => ({
  target: "remote",
  model: policy.mainModel,
  gate,
  reason:
    policy.subagentScope === "localOnly" && gate !== "scope"
      ? reason + LOCAL_ONLY_SUFFIX
      : reason,
  scope: policy.subagentScope,
  policyRev: policy.rev,
  floorTps: policy.floorTps,
  observedTps
})

const localDecision = (policy, model, gate, reason, observedTps) => ({
  target: "local",
  model,
  gate,
  reason,
  scope: policy.subagentScope,
  policyRev: policy.rev,
  floorTps: policy.floorTps,
  observedTps
})

/** Faithful JS port of packages/domain/src/routing.ts decide(). */
export const decide = (policy, telemetry) => {
  if (policy.subagentScope === "remoteOnly") {
    return remoteDecision(policy, "scope", "remoteOnly scope only permits remote models", null)
  }

  if (telemetry !== null && telemetry !== undefined) {
    const observedTps = telemetry.observedTps

    const residents = normalizeResidentModels(telemetry.residentModels)
    const localModel = pickLocalModel(residents, telemetry.preferredModel)
    if (localModel === null) {
      return remoteDecision(policy, "residency", "no local model is resident", observedTps)
    }

    if (!Number.isFinite(telemetry.headroomRatio)) {
      return remoteDecision(policy, "headroom", "local memory headroom is unknown", observedTps)
    }
    if (telemetry.headroomRatio < MIN_HEADROOM_RATIO) {
      return remoteDecision(
        policy,
        "headroom",
        `local memory headroom ${formatPercent(telemetry.headroomRatio)} is below ${formatPercent(MIN_HEADROOM_RATIO)}`,
        observedTps
      )
    }
    if (telemetry.pressureLevel !== "ok") {
      return remoteDecision(
        policy,
        "headroom",
        `local memory pressure is ${telemetry.pressureLevel}`,
        observedTps
      )
    }

    if (observedTps === null || !Number.isFinite(observedTps)) {
      return remoteDecision(policy, "floor", "no local speed sample yet", null)
    }
    if (observedTps < policy.floorTps) {
      return remoteDecision(
        policy,
        "floor",
        `local ${formatTps(observedTps)} is below floor ${formatTps(policy.floorTps)}`,
        observedTps
      )
    }

    return localDecision(
      policy,
      localModel,
      "floor",
      `local ${formatTps(observedTps)} meets floor ${formatTps(policy.floorTps)}`,
      observedTps
    )
  }

  return remoteDecision(policy, "fallback", "telemetry unavailable; using the remote model", null)
}

const DEFAULT_FALLBACK_POLICY = {
  subagentScope: "localAndRemote",
  mainScope: "remoteOnly",
  floorTps: 50,
  mainModel: "DeepSeek 4.1 Flash",
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}

const isPolicy = (policy) =>
  policy !== null &&
  typeof policy === "object" &&
  SCOPES.includes(policy.subagentScope) &&
  typeof policy.mainModel === "string" &&
  policy.mainModel.length > 0 &&
  typeof policy.floorTps === "number" &&
  Number.isFinite(policy.floorTps) &&
  typeof policy.rev === "number" &&
  Number.isFinite(policy.rev)

const isTelemetry = (telemetry) =>
  telemetry !== null &&
  typeof telemetry === "object" &&
  (telemetry.observedTps === null ||
    (typeof telemetry.observedTps === "number" && Number.isFinite(telemetry.observedTps))) &&
  typeof telemetry.headroomRatio === "number" &&
  Number.isFinite(telemetry.headroomRatio) &&
  PRESSURE_LEVELS.includes(telemetry.pressureLevel) &&
  Array.isArray(telemetry.residentModels) &&
  telemetry.residentModels.every((id) => typeof id === "string") &&
  (telemetry.preferredModel === null || typeof telemetry.preferredModel === "string")

const errorInfo = (error) => {
  if (error === null || error === undefined) return null
  if (typeof error !== "object") return { name: "Error", message: String(error) }
  const info = { name: error.name ?? "Error", message: error.message ?? String(error) }
  if (error.kind !== undefined) info.kind = error.kind
  if (error.status !== undefined) info.status = error.status
  if (error.attempts !== undefined) info.attempts = error.attempts
  return info
}

const defaultNow = () => new Date()
let defaultSequence = 0
const defaultNewId = () => `route-${Date.now().toString(36)}-${(++defaultSequence).toString(36)}`

const telemetrySummary = (telemetry) =>
  telemetry === null || telemetry === undefined
    ? null
    : {
        observedTps: telemetry.observedTps,
        headroomRatio: telemetry.headroomRatio,
        pressureLevel: telemetry.pressureLevel,
        residentModels: [...telemetry.residentModels],
        preferredModel: telemetry.preferredModel
      }

/**
 * Route one step and write exactly one ledger row through the existing host
 * ledger runtime. Telemetry and policy failures always produce an explicit
 * remote fallback plus a row. A ledger failure returns the decision and a typed
 * ledgerError instead of dropping the decision.
 */
export const createRoutingController = (options = {}) => {
  const runtime = options.runtime
  if (runtime === undefined || typeof runtime.record !== "function") {
    throw new TypeError("createRoutingController needs a ledger runtime")
  }
  const readPolicy = options.readPolicy ?? (() => runtime.get())
  const readTelemetry = options.readTelemetry
  const fallbackPolicy = options.fallbackPolicy ?? DEFAULT_FALLBACK_POLICY
  const now = options.now ?? defaultNow
  const newId = options.newId ?? defaultNewId
  const logger = options.logger

  const recordRow = (row) => {
    try {
      const result = runtime.record(row)
      if (result !== null && typeof result === "object" && result.invalid === true) {
        return {
          ok: false,
          error: {
            code: "LEDGER_WRITE_FAILED",
            field: result.field,
            value: result.value,
            message: `ledger rejected decision row field "${result.field}"`
          }
        }
      }
      return { ok: true, error: null }
    } catch (error) {
      return {
        ok: false,
        error: {
          code: "LEDGER_WRITE_FAILED",
          message: error instanceof Error ? error.message : String(error)
        }
      }
    }
  }

  const route = async (input = {}) => {
    const startedAt = now().getTime()
    let policy = null
    let policyError = null
    try {
      const candidate = readPolicy()
      if (isPolicy(candidate)) policy = candidate
      else policyError = new Error("invalid policy state")
    } catch (error) {
      policyError = error
    }

    let telemetry = null
    let telemetryError = null
    let decision

    if (policyError !== null) {
      const base = isPolicy(fallbackPolicy) ? fallbackPolicy : DEFAULT_FALLBACK_POLICY
      decision = {
        ...decide(base, null),
        gate: "fallback",
        reason: withLocalOnlySuffix(
          base,
          `policy read failed (${errorInfo(policyError).message}); falling back to remote ${base.mainModel}`
        )
      }
    } else if (policy.subagentScope === "remoteOnly") {
      // Scope answers before any local evidence is read.
      decision = decide(policy, null)
    } else {
      if (readTelemetry !== undefined) {
        try {
          const candidate = await readTelemetry({ signal: input.signal })
          if (candidate === null || candidate === undefined) {
            telemetry = null
          } else if (isTelemetry(candidate)) {
            telemetry = candidate
          } else {
            telemetryError = new Error("invalid telemetry snapshot")
          }
        } catch (error) {
          telemetryError = error
        }
      }

      if (telemetryError !== null) {
        const info = errorInfo(telemetryError)
        decision = {
          ...decide(policy, null),
          reason: withLocalOnlySuffix(
            policy,
            `telemetry unavailable (${info.kind ?? info.name}: ${info.message}); falling back to remote ${policy.mainModel}`
          )
        }
      } else {
        decision = decide(policy, telemetry)
      }
    }

    const latencyMs = Math.max(0, now().getTime() - startedAt)
    const requestId =
      input.requestId !== undefined && typeof input.requestId === "string" && input.requestId.length > 0
        ? input.requestId
        : `${input.agentId ?? "agent"}:${input.turn ?? "?"}:${input.step ?? "?"}:${decision.gate}`

    const row = {
      id: newId(),
      requestId,
      omlxRequestId: input.omlxRequestId ?? null,
      agentId: input.agentId ?? null,
      decision: decision.target,
      model: decision.model,
      reason: decision.reason,
      contextTokens:
        typeof input.contextTokens === "number" && Number.isFinite(input.contextTokens)
          ? input.contextTokens
          : 0,
      floorTps: decision.floorTps,
      latencyMs,
      at: now().toISOString(),
      gate: decision.gate,
      policyRev: decision.policyRev,
      applied: input.applied === true,
      surface: input.surface ?? "router_route",
      limitation: input.limitation ?? ROUTER_ROUTE_LIMITATION
    }
    if (typeof input.turn === "number") row.turn = input.turn
    if (typeof input.step === "number") row.step = input.step

    const ledger = recordRow(row)
    if (!ledger.ok && logger !== undefined && typeof logger.warn === "function") {
      logger.warn(`router ledger write failed: ${ledger.error.message}`)
    }

    return {
      ok: true,
      decision,
      row: ledger.ok ? row : null,
      ledgerError: ledger.error,
      policyError: errorInfo(policyError),
      telemetryError: errorInfo(telemetryError),
      telemetry: telemetrySummary(telemetry),
      latencyMs
    }
  }

  return { route }
}

/**
 * DSH agent/pre-step adapter. Model selection is already frozen by the loop,
 * so the hook records one decision + ledger row and returns the original
 * decision unchanged. It never edits messages and never breaks the agent.
 */
export const createPreStepHandler = (options = {}) => {
  const routing = options.routing
  const logger = options.logger
  return async (payload, next) => {
    const decision = await next()
    if (decision.kind === "reject" || payload.signal?.aborted === true) return decision

    const agent = payload.agent
    const sessionId = agent?.session?.id ?? agent?.session?.header?.id ?? null
    const agentId = agent?.id ?? null
    const turn = payload.turn
    const step = payload.step
    const requestId = `${sessionId ?? agentId ?? "agent"}:${turn}:${step}`

    try {
      const result = await routing.route({
        requestId,
        agentId,
        turn,
        step,
        contextTokens: 0,
        surface: "pre-step",
        applied: false,
        limitation: PRE_STEP_LIMITATION,
        signal: payload.signal
      })
      if (result.ledgerError !== null && result.ledgerError !== undefined && typeof logger?.warn === "function") {
        logger.warn(`router pre-step ledger write failed: ${result.ledgerError.message}`)
      }
    } catch (error) {
      if (typeof logger?.warn === "function") {
        logger.warn(`router pre-step routing failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return decision
  }
}
