// Plain-JS routing host runtime for the DSH profile.
//
// Run 36 (DEC-36-01/02/08/14/15): routing is model-only. The canonical,
// Effect-typed decision engine is packages/domain/src/routing.ts; the DSH host
// cannot load TypeScript, so this file is a faithful port of decide() plus the
// host-side decision writer and pre-step adapter.
//
// Gate order: residency -> headroom -> floor -> fallback. There is no scope
// gate: a role's configured chain picks the model, and the gates decide whether
// a local candidate can serve. A candidate that cannot serve is skipped to the
// NEXT model in that role's chain, whatever its target. Host application
// failures are integration facts recorded as notAppliedReason; they never
// replace the decision.

export const GATES = ["residency", "headroom", "floor", "fallback"]

// Run 36 (DEC-36-05): an old row READ from disk may still carry the removed
// scope gate; it must keep loading as history. New writes use GATES only, so
// host validateRow accepts LOAD_GATES for loads and GATES for records.
export const LOAD_GATES = [...GATES, "scope"]

export const PRESSURE_LEVELS = ["ok", "soft", "hard"]
export const MIN_HEADROOM_RATIO = 0.15

export const ROUTER_ROUTE_LIMITATION =
  "router_route reports the decision; DSH fixes the step's provider/model before pre-step, so the tool cannot change the current step's model"

export const ROLE_IDS = ["l1", "l2", "l3"]
const CHAIN_ROLES = ["l1", "l2", "l3", "advisor"]
const TPS_SOURCES = ["measured", "probe", "unknown"]

const round1 = (value) => Math.round(value * 10) / 10
const formatTps = (value) => `${round1(value).toFixed(1)} tps`
const formatPercent = (ratio) => `${round1(ratio * 100).toFixed(1)}%`

const normalizeResidentModels = (models) =>
  Array.isArray(models)
    ? [...new Set(models.filter((id) => typeof id === "string" && id.length > 0))].sort()
    : []

const finiteOrNull = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null)

const nonEmptyString = (value) => typeof value === "string" && value.length > 0

const roleEntry = (chain, role) =>
  chain !== null && typeof chain === "object" && !Array.isArray(chain) ? chain[role] : undefined

const validFloor = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100

const isRoleOn = (role, entry) => {
  if (entry === null || typeof entry !== "object") return true
  if (role === "l3") return entry.enabled === true
  return entry.enabled !== false
}

/**
 * The floor gate for a role. L1 keeps the policy floor as its only writer
 * (DEC-25-11); L2/L3/Advisor use their configured floor when the role is on.
 */
export const floorForRole = (policy, chain, role) => {
  if (role !== "l2" && role !== "l3" && role !== "advisor") return policy.floorTps
  const entry = roleEntry(chain, role)
  if (entry === null || typeof entry !== "object" || !isRoleOn(role, entry)) return policy.floorTps
  return validFloor(entry.floorTps) ? entry.floorTps : policy.floorTps
}

const defaultCandidates = (policy) =>
  policy.mainModel !== null && policy.mainModel !== undefined ? [policy.mainModel] : []

const defaultNote = (policy, why) =>
  `${why}; using the policy default ${mainModelLabel(policy)}`

/**
 * The ordered candidate chain for a role (DEC-36-14):
 *   l1      -> policy mainModel, then roles.l1.fallbacks
 *   l2/l3   -> roles.<role>.model, then roles.<role>.fallbacks (l3 only when on)
 *   advisor -> roles.advisor.model, then roles.advisor.fallbacks
 * An empty or off role falls back to the policy default ONLY because the role
 * has no usable model of its own, and the decision says so.
 */
export const chainForRole = (policy, chain, role) => {
  if (role === "unknown") {
    return {
      candidates: defaultCandidates(policy),
      note: `role unknown: delegation depth unavailable; using the policy default ${mainModelLabel(policy)}`
    }
  }
  if (role === "l1") {
    const entry = roleEntry(chain, "l1")
    const fallbacks = entry !== null && typeof entry === "object" && Array.isArray(entry.fallbacks)
      ? entry.fallbacks.filter(nonEmptyString)
      : []
    return {
      candidates: [...defaultCandidates(policy), ...fallbacks],
      note: null
    }
  }
  if (!CHAIN_ROLES.includes(role)) {
    return { candidates: defaultCandidates(policy), note: null }
  }
  const entry = roleEntry(chain, role)
  if (entry === null || typeof entry !== "object") {
    return { candidates: defaultCandidates(policy), note: defaultNote(policy, `roles.${role} is not configured`) }
  }
  if (!isRoleOn(role, entry)) {
    return { candidates: defaultCandidates(policy), note: defaultNote(policy, `roles.${role} is off`) }
  }
  const candidates = [entry.model, ...(Array.isArray(entry.fallbacks) ? entry.fallbacks : [])].filter(nonEmptyString)
  if (candidates.length === 0) {
    return { candidates: defaultCandidates(policy), note: defaultNote(policy, `roles.${role} has no model`) }
  }
  return { candidates, note: null }
}

/**
 * Run 25 T1 (DEC-25-10) + Run 36 DEC-36-12: a role is a delegation depth, not a
 * profile concept. depth 0 is L1 (the controller), 1 is L2, 2 is L3. When the
 * depth cannot be read the role is `unknown`, never a silent L1: the caller
 * records that fact and routes by the policy default. The Advisor is a spawn
 * role, not a depth, so it never appears here.
 */
export const roleOf = (agent) => {
  const depth = agent?.session?.header?.delegationDepth
  if (depth === 0) return "l1"
  if (depth === 1) return "l2"
  if (depth === 2) return "l3"
  return "unknown"
}

const safeResolve = (resolve, model) => {
  if (typeof resolve !== "function") return null
  try {
    const resolved = resolve(model)
    return resolved !== null && typeof resolved === "object" && !Array.isArray(resolved) ? resolved : null
  } catch {
    return null
  }
}

const normalizeCandidate = (policy, telemetry, raw, resolve) => {
  let ref
  if (nonEmptyString(raw)) ref = { model: raw }
  else if (raw !== null && typeof raw === "object" && !Array.isArray(raw) && nonEmptyString(raw.model)) ref = raw
  else return null

  const model = ref.model
  const resolved = safeResolve(resolve, model)
  const residents = normalizeResidentModels(telemetry?.residentModels)
  const target =
    resolved !== null && (resolved.target === "local" || resolved.target === "remote")
      ? resolved.target
      : ref.target === "local" || ref.target === "remote"
        ? ref.target
        : residents.includes(model)
          ? "local"
          : "remote"

  let provider = null
  if (target === "remote") {
    if (resolved !== null && nonEmptyString(resolved.provider)) provider = resolved.provider
    else if (nonEmptyString(ref.provider)) provider = ref.provider
  }
  const label =
    resolved !== null && nonEmptyString(resolved.label)
      ? resolved.label
      : nonEmptyString(ref.label)
        ? ref.label
        : model
  return { model, target, provider, label }
}

const tpsSourceOf = (telemetry, observedTps) => {
  if (telemetry === null || telemetry === undefined) return "unknown"
  const declared = telemetry.observedTpsSource
  if (nonEmptyString(declared) && TPS_SOURCES.includes(declared)) return declared
  return observedTps !== null ? "measured" : "unknown"
}

const FRESH_TPS_SOURCES = ["measured", "probe"]

// R-36-07 (DEC-36-06/07): a fresh per-model probe sample is the floor gate's
// preferred evidence. An expired or unknown sample reads as unknown, so it can
// never skip a model on its own.
const freshSpeedSample = (speedFor, model) => {
  if (typeof speedFor !== "function") return null
  let sample
  try {
    sample = speedFor(model)
  } catch {
    return null
  }
  if (sample === null || typeof sample !== "object" || Array.isArray(sample)) return null
  if (sample.expired === true) return null
  if (typeof sample.tps !== "number" || !Number.isFinite(sample.tps)) return null
  if (!FRESH_TPS_SOURCES.includes(sample.source)) return null
  return { tps: sample.tps, source: sample.source }
}

const telemetrySpeed = (telemetry) => {
  const tps = finiteOrNull(telemetry?.observedTps)
  if (tps === null) return null
  return { tps, source: tpsSourceOf(telemetry, tps) }
}

// A fresh probe sample first; telemetry.observedTps only when none exists.
const resolveFloorSpeed = (model, telemetry, speedFor) => {
  const fresh = freshSpeedSample(speedFor, model)
  if (fresh !== null) return fresh
  return telemetrySpeed(telemetry)
}

/**
 * The four gates, applied to one local candidate. Null means it can serve.
 * Residency is pool-level (is ANY local model resident), matching the canonical
 * engine: the role chain, not the telemetry snapshot, names which local model
 * serves. The floor gate writes the speed evidence it used into `evidence`.
 */
const localGateFailure = (candidate, telemetry, floorTps, speedFor, evidence) => {
  if (telemetry === null || telemetry === undefined) {
    return { gate: "fallback", reason: `telemetry unavailable; local ${candidate.model} cannot be verified` }
  }
  const residents = normalizeResidentModels(telemetry.residentModels)
  if (residents.length === 0) {
    return { gate: "residency", reason: "no local model is resident" }
  }
  if (typeof telemetry.headroomRatio !== "number" || !Number.isFinite(telemetry.headroomRatio)) {
    return { gate: "headroom", reason: "local memory headroom is unknown" }
  }
  if (telemetry.headroomRatio < MIN_HEADROOM_RATIO) {
    return {
      gate: "headroom",
      reason: `local memory headroom ${formatPercent(telemetry.headroomRatio)} is below ${formatPercent(MIN_HEADROOM_RATIO)}`
    }
  }
  if (telemetry.pressureLevel !== "ok") {
    return { gate: "headroom", reason: `local memory pressure is ${telemetry.pressureLevel}` }
  }
  const speed = resolveFloorSpeed(candidate.model, telemetry, speedFor)
  if (speed === null) {
    return { gate: "floor", reason: `no local speed sample yet for ${candidate.model}` }
  }
  // The floor gate's evidence is whichever sample it used: probe or telemetry.
  evidence.observedTps = speed.tps
  evidence.tpsSource = speed.source
  if (speed.tps < floorTps) {
    return {
      gate: "floor",
      reason: `local ${candidate.model} ${formatTps(speed.tps)} is below floor ${formatTps(floorTps)}`
    }
  }
  return null
}

const withNote = (note, reason) => (note === null ? reason : `${note}; ${reason}`)

const decisionOf = (fields) => ({
  target: fields.target,
  provider: fields.target === "remote" ? fields.provider : null,
  model: fields.model,
  gate: fields.gate,
  reason: fields.reason,
  skips: fields.skips,
  floorTps: fields.floorTps,
  observedTps: fields.observedTps,
  tpsSource: fields.tpsSource,
  policyRev: fields.policyRev,
  role: fields.role
})

/**
 * Evaluate one routing decision by walking a role's configured chain in order.
 * The first candidate the gates can serve wins; a local candidate that cannot
 * serve is pushed onto skips with its gate and reason and the walk continues.
 * A remote candidate needs no local evidence, so it always serves. When the
 * chain is exhausted the decision is one explicit "no usable model".
 */
export const decide = (policy, telemetry, context = {}) => {
  const requestedRole = context.role
  const role =
    requestedRole === "unknown"
      ? "unknown"
      : CHAIN_ROLES.includes(requestedRole)
        ? requestedRole
        : CHAIN_ROLES.includes(policy?.role)
          ? policy.role
          : "l1"
  const chain = context.chain
  const resolve = context.resolve
  const snapshot = telemetry !== null && typeof telemetry === "object" ? telemetry : null
  const floorTps = floorForRole(policy, chain, role)
  const speedFor = context.speedFor
  const telemetryEvidence = telemetrySpeed(snapshot)
  // The speed evidence the decision reports: the fresh probe/telemetry sample
  // the floor gate actually used, or the telemetry default before the floor.
  const evidence = {
    observedTps: telemetryEvidence?.tps ?? null,
    tpsSource: telemetryEvidence?.source ?? "unknown"
  }
  const { candidates, note } = chainForRole(policy, chain, role)
  // A skip carries only the model and its reason (domain LedgerSkipSchema); the
  // decision's gate is the gate that triggered the last skip.
  const skips = []
  let lastGate = null

  for (const raw of candidates) {
    const candidate = normalizeCandidate(policy, snapshot, raw, resolve)
    if (candidate === null) continue

    if (candidate.target === "local") {
      const failure = localGateFailure(candidate, snapshot, floorTps, speedFor, evidence)
      if (failure !== null) {
        skips.push({ model: candidate.model, reason: failure.reason })
        lastGate = failure.gate
        continue
      }
      const trigger = skips.length === 0 ? null : skips[skips.length - 1]
      const met = `local ${candidate.model} ${formatTps(evidence.observedTps)} meets floor ${formatTps(floorTps)}`
      return decisionOf({
        target: "local",
        provider: null,
        model: candidate.model,
        gate: lastGate ?? "floor",
        reason: withNote(note, trigger === null ? met : `${trigger.reason}; ${met}`),
        skips: [...skips],
        floorTps,
        observedTps: evidence.observedTps,
        tpsSource: evidence.tpsSource,
        policyRev: policy.rev,
        role
      })
    }

    const trigger = skips.length === 0 ? null : skips[skips.length - 1]
    const base =
      trigger === null
        ? snapshot === null
          ? `telemetry unavailable; using remote ${candidate.model} (the ${role} primary)`
          : `remote ${candidate.model} is the ${role} primary`
        : `${trigger.reason}; using remote ${candidate.model} (next in the ${role} chain)`
    return decisionOf({
      target: "remote",
      provider: candidate.provider,
      model: candidate.model,
      gate: lastGate ?? "fallback",
      reason: withNote(note, base),
      skips: [...skips],
      floorTps,
      observedTps: evidence.observedTps,
      tpsSource: evidence.tpsSource,
      policyRev: policy.rev,
      role
    })
  }

  const detail =
    skips.length === 0
      ? `the ${role} chain is empty`
      : skips.map((skip) => `${skip.model} (${skip.reason})`).join("; ")
  return decisionOf({
    target: "remote",
    provider: null,
    model: null,
    gate: "fallback",
    reason: withNote(note, `no usable model for ${role}: ${detail}`),
    skips,
    floorTps,
    observedTps: evidence.observedTps,
    tpsSource: evidence.tpsSource,
    policyRev: policy.rev,
    role
  })
}

/**
 * Run 25 T1/T2: a per-role floor as a derived policy view. The policy object is
 * never mutated; a missing or disabled role keeps the global floor verbatim.
 */
export const policyForRole = (policy, chain, role) => {
  if (role !== "l2" && role !== "l3" && role !== "advisor") return policy
  const floor = floorForRole(policy, chain, role)
  if (floor === policy.floorTps) return policy
  return { ...policy, floorTps: floor, role }
}

const DEFAULT_FALLBACK_POLICY = {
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

// A policy is scopeless: the old local/remote scope fields are ignored if an
// old document still carries them. Requiring one here was the
// fall-back-everything trap (A-36-01).
export const isPolicy = (policy) =>
  policy !== null &&
  typeof policy === "object" &&
  !Array.isArray(policy) &&
  (policy.mainModel === null || policy.mainModel === undefined || isMainModelRef(policy.mainModel)) &&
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
        observedTpsSource: telemetry.observedTpsSource ?? null,
        headroomRatio: telemetry.headroomRatio,
        pressureLevel: telemetry.pressureLevel,
        residentModels: [...telemetry.residentModels],
        preferredModel: telemetry.preferredModel
      }

/**
 * Build one ledger row for a decision. Optional fields are omitted when absent
 * so an older row shape stays valid. The row carries the whole decision
 * (role, gate, skips, tps and source); host application facts live in
 * notAppliedReason/limitation, never as a routing outcome.
 */
export const buildDecisionRow = (fields) => {
  const decision = fields.decision ?? {}
  const row = {
    id: fields.id,
    requestId: fields.requestId,
    omlxRequestId: fields.omlxRequestId ?? null,
    agentId: fields.agentId ?? null,
    decision: decision.target,
    model: typeof decision.model === "string" ? decision.model : "",
    reason: decision.reason,
    contextTokens:
      typeof fields.contextTokens === "number" && Number.isFinite(fields.contextTokens)
        ? fields.contextTokens
        : 0,
    floorTps: decision.floorTps,
    latencyMs:
      typeof fields.latencyMs === "number" && Number.isFinite(fields.latencyMs)
        ? Math.max(0, fields.latencyMs)
        : 0,
    at: fields.at,
    gate: decision.gate,
    policyRev: decision.policyRev,
    applied: fields.applied === true,
    surface: fields.surface
  }
  if (typeof decision.role === "string") row.role = decision.role
  if (typeof decision.roleReason === "string") row.roleReason = decision.roleReason
  row.skips = Array.isArray(decision.skips) ? decision.skips : []
  if (typeof decision.tpsSource === "string") row.tpsSource = decision.tpsSource
  if (typeof decision.observedTps === "number" && Number.isFinite(decision.observedTps)) {
    row.observedTps = decision.observedTps
  }
  if (fields.limitation !== undefined && fields.limitation !== null) row.limitation = fields.limitation
  if (fields.notAppliedReason !== undefined && fields.notAppliedReason !== null) {
    row.notAppliedReason = fields.notAppliedReason
  }
  if (fields.appliedBy !== undefined && fields.appliedBy !== null) row.appliedBy = fields.appliedBy
  if (fields.provider !== undefined && fields.provider !== null) row.provider = fields.provider
  if (fields.selectedModel !== undefined && fields.selectedModel !== null) {
    row.selectedModel = fields.selectedModel
  }
  if (typeof fields.turn === "number") row.turn = fields.turn
  if (typeof fields.step === "number") row.step = fields.step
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
 * Route one step and write exactly one ledger row. Telemetry and policy
 * failures still walk the role chain and produce an explicit decision plus a
 * row. A ledger failure returns the decision and a typed ledgerError instead
 * of dropping the decision.
 */
export const createRoutingController = (options = {}) => {
  const runtime = options.runtime
  if (runtime === undefined || typeof runtime.record !== "function") {
    throw new TypeError("createRoutingController needs a ledger runtime")
  }
  const readPolicy = options.readPolicy ?? (() => runtime.get())
  const readTelemetry = options.readTelemetry
  const readChain = typeof options.readChain === "function" ? options.readChain : undefined
  const resolveModel = typeof options.resolveModel === "function" ? options.resolveModel : undefined
  const speedFor = typeof options.speedFor === "function" ? options.speedFor : undefined
  const fallbackPolicy = options.fallbackPolicy ?? DEFAULT_FALLBACK_POLICY
  const now = options.now ?? defaultNow
  const newId = options.newId ?? defaultNewId
  const logger = options.logger

  const contextFor = (input) => {
    let chain = input.chain
    if (chain === undefined && readChain !== undefined) {
      try {
        chain = readChain()
      } catch {
        chain = undefined
      }
    }
    const role = nonEmptyString(input.role) ? input.role : "l1"
    return { role, chain, resolve: resolveModel, speedFor }
  }

  const policyFailureDecision = (policy, error, context) => {
    const base = decide(policy, null, context)
    return {
      ...base,
      reason: `policy read failed (${errorInfo(error).message}); ${base.reason}`
    }
  }

  const telemetryFailureDecision = (policy, telemetryError, context) => {
    const info = errorInfo(telemetryError)
    const base = decide(policy, null, context)
    return {
      ...base,
      reason: `telemetry unavailable (${info.kind ?? info.name}: ${info.message}); ${base.reason}`
    }
  }

  const route = async (input = {}) => {
    const startedAt = now().getTime()
    const context = contextFor(input)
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
      decision = policyFailureDecision(base, policyError, context)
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
      decision =
        telemetryError !== null
          ? telemetryFailureDecision(policy, telemetryError, context)
          : decide(policy, telemetry, context)
    }

    const latencyMs = Math.max(0, now().getTime() - startedAt)
    const requestId =
      input.requestId !== undefined && typeof input.requestId === "string" && input.requestId.length > 0
        ? input.requestId
        : `${input.agentId ?? "agent"}:${input.turn ?? "?"}:${input.step ?? "?"}:${decision.gate}`

    const applied = input.applied === true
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
      applied,
      surface: input.surface ?? "router_route",
      limitation: input.limitation ?? ROUTER_ROUTE_LIMITATION,
      notAppliedReason: applied ? undefined : input.notAppliedReason ?? "step fixed",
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
