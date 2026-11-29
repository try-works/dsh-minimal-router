import { Schema } from "effect"
import { scopes, type Policy } from "./policy.ts"

/**
 * Routing decision engine.
 *
 * `decide` is pure: it takes the policy and one telemetry snapshot (or null)
 * and returns a fully explained decision. Gates are evaluated in a fixed order
 * so every branch has one named reason:
 *
 *   scope -> residency -> headroom -> floor -> fallback
 *
 * The two-argument contract evaluates the subagent scope
 * (`policy.subagentScope`), the only policy scope that can allow local work
 * (`localOnly`). The host pre-step applies its main-agent scope around this
 * result; this module never widens a route beyond the scope it is given.
 */

export const gates = ["scope", "residency", "headroom", "floor", "fallback"] as const
export type Gate = (typeof gates)[number]
export const GateSchema = Schema.Literals(gates)

export const routeTargets = ["local", "remote"] as const
export type RouteTarget = (typeof routeTargets)[number]
export const RouteTargetSchema = Schema.Literals(routeTargets)

export const PressureLevelSchema = Schema.Literals(["ok", "soft", "hard"])
export type PressureLevel = typeof PressureLevelSchema.Type

/**
 * The part of an oMLX telemetry snapshot that routing needs.
 * `TelemetrySnapshot` in `packages/plugin/host/telemetry.ts` structurally
 * satisfies this interface, so the pure engine never imports the I/O client.
 */
export interface RoutingTelemetry {
  readonly observedTps: number | null
  readonly headroomRatio: number
  readonly pressureLevel: PressureLevel
  readonly residentModels: ReadonlyArray<string>
  readonly preferredModel: string | null
}

export const DecisionSchema = Schema.Struct({
  target: RouteTargetSchema,
  provider: Schema.NullOr(Schema.String),
  model: Schema.NullOr(Schema.String),
  gate: GateSchema,
  reason: Schema.String,
  scope: Schema.Literals(scopes),
  policyRev: Schema.Number,
  floorTps: Schema.Number,
  observedTps: Schema.NullOr(Schema.Number)
})

export type Decision = typeof DecisionSchema.Type

export const decodeDecision = Schema.decodeUnknownSync(DecisionSchema)

/** A local route needs at least 15% of the memory ceiling free. */
export const MIN_HEADROOM_RATIO = 0.15

const round1 = (value: number): number => Math.round(value * 10) / 10
const formatTps = (value: number): string => `${round1(value).toFixed(1)} tps`
const formatPercent = (ratio: number): string => `${round1(ratio * 100).toFixed(1)}%`

const normalizeResidentModels = (models: ReadonlyArray<string>): ReadonlyArray<string> =>
  [...new Set(models.filter((id) => id.length > 0))].sort()

const pickLocalModel = (
  residents: ReadonlyArray<string>,
  preferred: string | null
): string | null => {
  if (preferred !== null && residents.includes(preferred)) return preferred
  return residents[0] ?? null
}

const LOCAL_ONLY_SUFFIX = "; localOnly scope has no local option, so remote is the fallback"

const remoteDecision = (
  policy: Policy,
  gate: Gate,
  reason: string,
  observedTps: number | null
): Decision => ({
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
  observedTps
})

const localDecision = (
  policy: Policy,
  model: string,
  gate: Gate,
  reason: string,
  observedTps: number
): Decision => ({
  target: "local",
  provider: null,
  model,
  gate,
  reason,
  scope: policy.subagentScope,
  policyRev: policy.rev,
  floorTps: policy.floorTps,
  observedTps
})

/**
 * Evaluate one routing decision.
 *
 * 1. scope: `remoteOnly` never evaluates local telemetry.
 * 2. residency: a local route needs a loaded local model.
 * 3. headroom: memory above the floor, and oMLX pressure level `ok`.
 * 4. floor: observed local tps must meet or exceed the policy floor.
 * 5. fallback: no telemetry at all routes to the configured remote model.
 *
 * A `localOnly` policy that cannot satisfy a local gate still routes remote,
 * but the reason says so explicitly rather than silently violating the policy.
 */
export const decide = (policy: Policy, telemetry: RoutingTelemetry | null): Decision => {
  // 1. Scope. A remote-only policy answers before any local evidence is read.
  if (policy.subagentScope === "remoteOnly") {
    return remoteDecision(
      policy,
      "scope",
      "remoteOnly scope only permits remote models",
      null
    )
  }

  if (telemetry !== null) {
    const observedTps = telemetry.observedTps

    // 2. Residency. The local pool must have a loaded, non-hidden model.
    const residents = normalizeResidentModels(telemetry.residentModels)
    const localModel = pickLocalModel(residents, telemetry.preferredModel)
    if (localModel === null) {
      return remoteDecision(policy, "residency", "no local model is resident", observedTps)
    }

    // 3. Headroom. Unknown ratio is unsafe; soft/hard pressure pauses admission
    // in oMLX, so only `ok` remains local.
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

    // 4. Floor. No sample is treated as no evidence of local speed.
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

  // 5. Fallback. Without telemetry there is no local evidence to trust.
  return remoteDecision(
    policy,
    "fallback",
    "telemetry unavailable; using the remote model",
    null
  )
}
