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
  provider: policy.mainModel?.provider ?? null,
  model: policy.mainModel?.model ?? null,
  gate,
  reason:
    policy.subagentScope === "localOnly" && gate !== "scope"
      ? reason + LOCAL_ONLY_SUFFIX
      : reason,
  scope: policy.subagentScope,
  policyRev: policy.rev,
  floorTps: policy.floorTps,
  role: policy.role ?? null,
  observedTps
})

const localDecision = (policy, model, gate, reason, observedTps) => ({
  target: "local",
  provider: null,
  model,
  gate,
  reason,
  scope: policy.subagentScope,
  policyRev: policy.rev,
  floorTps: policy.floorTps,
  role: policy.role ?? null,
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

export const policyForScope = (policy, scope) =>
  scope === "main" ? { ...policy, subagentScope: policy.mainScope } : policy

export const ROLE_IDS = ["l1", "l2", "l3"]

/**
 * Run 25 T1 (DEC-25-10): a role is a delegation depth, not a profile concept.
 * depth 0 is L1 (the controller), 1 is L2, 2 is L3. The Advisor is a spawn role,
 * not a depth, so it never appears here.
 */
export const roleOf = (agent) => {
  const depth = agent?.session?.header?.delegationDepth
  if (depth === 2) return "l3"
  if (depth === 1) return "l2"
  return "l1"
}

/**
 * Run 25 T1/T2: per-role floors as a derived policy view beside policyForScope.
 * The policy object is never mutated and roles never enter it, so isPolicy()
 * (and therefore the fall-back-everything trap) is untouched. decide() already
 * reads policy.floorTps for its floor gate, so a role floor needs no change to
 * the gate order. A missing, disabled or out-of-range role keeps the global
 * floor by returning the policy verbatim.
 */
export const policyForRole = (policy, chain, role) => {
  // DEC-25-11: depth 0 (l1) keeps policy.floorTps as its only writer; the Roles
  // page renders roles.l1.floorTps read-only and routing never reads it. L2 and
  // L3 have no other floor source, so they keep their own.
  if (!ROLE_IDS.includes(role) || role === "l1") return policy
  const entry = chain !== null && typeof chain === "object" && !Array.isArray(chain) ? chain[role] : undefined
  if (entry === null || typeof entry !== "object" || entry.enabled !== true) return policy
  const floor = entry.floorTps
  if (typeof floor !== "number" || !Number.isFinite(floor) || floor < 0 || floor > 100) return policy
  return { ...policy, floorTps: floor, role }
}

const DEFAULT_FALLBACK_POLICY = {
  subagentScope: "localAndRemote",
  mainScope: "remoteOnly",
  floorTps: 50,
  mainModel: null,
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}

export const isMainModelRef = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  typeof value.provider === "string" &&
  value.provider.length > 0 &&
  typeof value.model === "string" &&
  value.model.length > 0 &&
  typeof value.label === "string" &&
  value.label.length > 0

export const mainModelLabel = (policy) =>
  typeof policy?.mainModel?.label === "string" && policy.mainModel.label.length > 0
    ? policy.mainModel.label
    : typeof policy?.mainModel?.model === "string" && policy.mainModel.model.length > 0
      ? policy.mainModel.model
      : "no model selected"

export const isPolicy = (policy) =>
  policy !== null &&
  typeof policy === "object" &&
  SCOPES.includes(policy.subagentScope) &&
  (policy.mainModel === null || isMainModelRef(policy.mainModel)) &&
  typeof policy.floorTps === "number" &&
  Number.isFinite(policy.floorTps) &&
  typeof policy.rev === "number" &&
  Number.isFinite(policy.rev)

export const isTelemetry = (telemetry) =>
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
 * Build one ledger row for a decision. Optional fields are omitted when absent
 * so an older row shape stays valid.
 */
export const buildDecisionRow = (fields) => {
  const row = {
    id: fields.id,
    requestId: fields.requestId,
    omlxRequestId: fields.omlxRequestId ?? null,
    agentId: fields.agentId ?? null,
    decision: fields.decision.target,
    model: fields.decision.model ?? "",
    reason: fields.decision.reason,
    contextTokens:
      typeof fields.contextTokens === "number" && Number.isFinite(fields.contextTokens)
        ? fields.contextTokens
        : 0,
    floorTps: fields.decision.floorTps,
    latencyMs:
      typeof fields.latencyMs === "number" && Number.isFinite(fields.latencyMs)
        ? Math.max(0, fields.latencyMs)
        : 0,
    at: fields.at,
    gate: fields.decision.gate,
    scope: fields.decision.scope,
    policyRev: fields.decision.policyRev,
    applied: fields.applied === true,
    surface: fields.surface
  }
  if (fields.limitation !== undefined && fields.limitation !== null) row.limitation = fields.limitation
  if (fields.deferredTo !== undefined && fields.deferredTo !== null) row.deferredTo = fields.deferredTo
  if (fields.appliedBy !== undefined && fields.appliedBy !== null) row.appliedBy = fields.appliedBy
  if (fields.provider !== undefined && fields.provider !== null) row.provider = fields.provider
  if (fields.selectedModel !== undefined && fields.selectedModel !== null) {
    row.selectedModel = fields.selectedModel
  }
  if (typeof fields.turn === "number") row.turn = fields.turn
  if (typeof fields.step === "number") row.step = fields.step
  // Run 25 T2: the role that governed the floor/model, and (when the role chain
  // changed the route) why the ledger shows this model.
  if (typeof fields.decision.role === "string") row.role = fields.decision.role
  if (typeof fields.decision.roleReason === "string") row.roleReason = fields.decision.roleReason
  return row
}

/** Record a row through the host ledger runtime without throwing. */
export const recordDecision = (runtime, row) => {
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
    const scope = input.scope === "main" ? "main" : "subagent"

    if (policyError !== null) {
      const base = policyForScope(
        isPolicy(fallbackPolicy) ? fallbackPolicy : DEFAULT_FALLBACK_POLICY,
        scope
      )
      decision = {
        ...decide(base, null),
        gate: "fallback",
        reason: withLocalOnlySuffix(
          base,
          `policy read failed (${errorInfo(policyError).message}); falling back to remote ${mainModelLabel(base)}`
        )
      }
    } else {
      const activePolicy = policyForScope(policy, scope)
      if (activePolicy.subagentScope === "remoteOnly") {
        // Scope answers before any local evidence is read.
        decision = decide(activePolicy, null)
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
            ...decide(activePolicy, null),
            reason: withLocalOnlySuffix(
              activePolicy,
              `telemetry unavailable (${info.kind ?? info.name}: ${info.message}); falling back to remote ${mainModelLabel(activePolicy)}`
            )
          }
        } else {
          decision = decide(activePolicy, telemetry)
        }
      }
    }

    const latencyMs = Math.max(0, now().getTime() - startedAt)
    const requestId =
      input.requestId !== undefined && typeof input.requestId === "string" && input.requestId.length > 0
        ? input.requestId
        : `${input.agentId ?? "agent"}:${input.turn ?? "?"}:${input.step ?? "?"}:${decision.gate}`

    const row = buildDecisionRow({
      id: newId(),
      requestId,
      omlxRequestId: input.omlxRequestId,
      agentId: input.agentId,
      decision,
      contextTokens: input.contextTokens,
      latencyMs,
      at: now().toISOString(),
      turn: input.turn,
      step: input.step,
      applied: input.applied === true,
      surface: input.surface ?? "router_route",
      limitation: input.limitation ?? ROUTER_ROUTE_LIMITATION,
      deferredTo: input.deferredTo ?? "next-step",
      appliedBy: input.appliedBy,
      provider: input.provider
    })

    const ledger = recordDecision(runtime, row)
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
