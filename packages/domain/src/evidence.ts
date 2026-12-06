import { Schema } from "effect"
import {
  LedgerDecisionSchema,
  LedgerGateLoadSchema,
  LedgerRoleSchema,
  LedgerRowSchema,
  LedgerSkipSchema
} from "./ledger.ts"
import { PolicySchema } from "./policy.ts"
import { GateSchema, PressureLevelSchema } from "./routing.ts"

/**
 * Backend-agnostic evidence view-model shared by the Models, Routing and
 * Activity pages.
 *
 * One model carries the policy, the ledger and one telemetry snapshot. The
 * snapshot deliberately drops the host telemetry snapshot's `source` (the
 * backend base URL), so a backend endpoint can never leak into the UI: only
 * normalized values and the adapter's `kind` label cross the host boundary.
 *
 * `staleAt` is the instant the telemetry cache entry stops being fresh
 * (`readAt + cacheMaxAgeMs`), or null when no snapshot has been read yet. The
 * UI compares it with the envelope `fetchedAt` to show the stale state.
 */

export const tpsSources = ["live", "historical"] as const
export const TpsSourceSchema = Schema.Literals(tpsSources)

export const EvidenceStatsSchema = Schema.Struct({
  avgGenerationTps: Schema.Number,
  avgPrefillTps: Schema.Number,
  totalRequests: Schema.Number,
  totalCachedTokens: Schema.Number,
  cacheEfficiency: Schema.Number,
  uptimeSeconds: Schema.Number
})

export const EvidenceActivitySchema = Schema.Struct({
  activeRequests: Schema.Number,
  waitingRequests: Schema.Number,
  memoryUsedBytes: Schema.Number,
  memoryMaxBytes: Schema.Number,
  // F-37-48: the engine's soft memory limit (the guard), null when unreported.
  memorySoftBytes: Schema.optional(Schema.NullOr(Schema.Number))
})

export const EvidenceDeviceSchema = Schema.Struct({
  chipName: Schema.String,
  memoryGb: Schema.Number,
  gpuCores: Schema.Number
})

export const EvidenceModelSchema = Schema.Struct({
  id: Schema.String,
  preferred: Schema.Boolean,
  pinned: Schema.Boolean,
  contextLength: Schema.NullOr(Schema.Number),
  sizeBytes: Schema.NullOr(Schema.Number),
  tps: Schema.NullOr(Schema.Number)
})

export const EvidenceTelemetrySchema = Schema.Struct({
  fetchedAt: Schema.String,
  observedTps: Schema.NullOr(Schema.Number),
  observedTpsSource: Schema.NullOr(TpsSourceSchema),
  headroomRatio: Schema.Number,
  engineMax: Schema.optional(Schema.NullOr(Schema.Number)),
  pressureLevel: PressureLevelSchema,
  residentModels: Schema.Array(Schema.String),
  models: Schema.Array(EvidenceModelSchema),
  preferredModel: Schema.NullOr(Schema.String),
  stats: EvidenceStatsSchema,
  activity: EvidenceActivitySchema,
  device: EvidenceDeviceSchema
})

export type EvidenceTelemetry = typeof EvidenceTelemetrySchema.Type

export const telemetryErrorKinds = [
  "http",
  "network",
  "timeout",
  "parse",
  "validation",
  "unknown"
] as const

export const EvidenceTelemetryErrorSchema = Schema.Struct({
  kind: Schema.Literals(telemetryErrorKinds),
  message: Schema.String,
  status: Schema.NullOr(Schema.Number),
  retryable: Schema.Boolean
})

export type EvidenceTelemetryError = typeof EvidenceTelemetryErrorSchema.Type

export const EvidenceTelemetryStateSchema = Schema.Struct({
  snapshot: Schema.NullOr(EvidenceTelemetrySchema),
  error: Schema.NullOr(EvidenceTelemetryErrorSchema),
  readAt: Schema.NullOr(Schema.String)
})

export type EvidenceTelemetryState = typeof EvidenceTelemetryStateSchema.Type

export const EvidenceSchema = Schema.Struct({
  fetchedAt: Schema.String,
  staleAt: Schema.NullOr(Schema.String),
  policy: PolicySchema,
  ledger: Schema.Struct({
    rows: Schema.Array(LedgerRowSchema)
  }),
  telemetry: EvidenceTelemetryStateSchema
})

export type Evidence = typeof EvidenceSchema.Type

export const BackendSchema = Schema.Struct({
  kind: Schema.String
})

export type EvidenceBackend = typeof BackendSchema.Type

export const TelemetryStateNameSchema = Schema.Literals([
  "ok",
  "stale",
  "empty",
  "error"
])

export type TelemetryStateName = typeof TelemetryStateNameSchema.Type

export const ModelsStatusSchema = Schema.Literals([
  "ready",
  "degraded",
  "stale",
  "empty",
  "error"
])

export type ModelsStatus = typeof ModelsStatusSchema.Type

export const ModelsKpisSchema = Schema.Struct({
  observedTps: Schema.NullOr(Schema.Number),
  observedTpsSource: Schema.NullOr(TpsSourceSchema),
  headroomRatio: Schema.Number,
  engineMax: Schema.optional(Schema.NullOr(Schema.Number)),
  pressureLevel: PressureLevelSchema,
  activeRequests: Schema.Number,
  waitingRequests: Schema.Number,
  totalRequests: Schema.Number,
  cacheEfficiency: Schema.Number,
  uptimeSeconds: Schema.Number,
  memoryUsedBytes: Schema.Number,
  memoryMaxBytes: Schema.Number,
  // F-37-48: the engine's soft memory limit (the guard) for the Models header.
  memorySoftBytes: Schema.optional(Schema.NullOr(Schema.Number))
})

const ModelCapabilityFields = {
  contextWindow: Schema.optional(Schema.NullOr(Schema.Number)),
  inputModalities: Schema.optional(Schema.NullOr(Schema.Array(Schema.String)))
}

export const ModelsResidentSchema = Schema.Struct({
  id: Schema.String,
  preferred: Schema.Boolean,
  selected: Schema.Boolean,
  // F-37-48: the role ids whose settings chain routes to this model, so the page
  // can label it by what it actually serves (l1 | l2 | l3 | advisor).
  roles: Schema.optional(Schema.Array(Schema.String)),
  // F-37-48: the fresh probe/measured reading for this model (null when none).
  tps: Schema.optional(Schema.NullOr(Schema.Number)),
  ...ModelCapabilityFields
})

export const RemoteModelSchema = Schema.Struct({
  provider: Schema.String,
  model: Schema.String,
  role: Schema.Literals(["main", "advisory"]),
  roles: Schema.optional(Schema.Array(Schema.String)),
  label: Schema.optional(Schema.String)
})

export const ModelsViewSchema = Schema.Struct({
  status: ModelsStatusSchema,
  selectedModel: Schema.String,
  preferredModel: Schema.NullOr(Schema.String),
  residents: Schema.Array(ModelsResidentSchema),
  remoteModels: Schema.Array(RemoteModelSchema),
  pool: Schema.optional(Schema.Struct({ models: Schema.Number, residents: Schema.Number, remote: Schema.Number })),
  models: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        local: Schema.Boolean,
        preferred: Schema.Boolean,
        selected: Schema.Boolean,
        ...ModelCapabilityFields
      })
    )
  ),
  selected: Schema.optional(Schema.String),
  pressure: Schema.optional(Schema.NullOr(Schema.Literals(["ok", "soft", "hard"]))),
  staleAt: Schema.optional(Schema.NullOr(Schema.String)),
  capabilities: Schema.optional(Schema.Unknown),
  kpis: Schema.NullOr(ModelsKpisSchema)
})

export type ModelsView = typeof ModelsViewSchema.Type
export type RemoteModel = typeof RemoteModelSchema.Type

/**
 * Where the observed tps on the current decision came from (R-36-07,
 * DEC-36-06): real traffic ("measured"), the boot/catalogue probe ("probe"), or
 * "unknown" when no sample is fresh. The floor gate reads the number; the
 * Routing page shows its provenance. Optional so a payload from a host that
 * predates Run 36 still decodes.
 */
export const DecisionTpsSourceSchema = Schema.Literals(["measured", "probe", "unknown"])

/**
 * The row the Routing page renders. A legacy row can still carry the removed
 * scope gate, so the gate accepts the load set (GateLoad) while the order the
 * page draws stays the four gates of the current engine.
 */
export const CurrentDecisionSchema = Schema.Struct({
  id: Schema.String,
  requestId: Schema.String,
  decision: LedgerDecisionSchema,
  gate: Schema.NullOr(LedgerGateLoadSchema),
  model: Schema.String,
  reason: Schema.String,
  at: Schema.String,
  applied: Schema.NullOr(Schema.Boolean),
  role: Schema.optional(LedgerRoleSchema),
  skips: Schema.optional(Schema.Array(LedgerSkipSchema)),
  notAppliedReason: Schema.optional(Schema.String),
  tpsSource: Schema.optional(DecisionTpsSourceSchema),
  /**
   * The session ceiling the decision was admitted under (R-36-10). Optional and
   * nullable so a payload recorded before the ceiling existed still decodes.
   */
  concurrencyCeiling: Schema.optional(Schema.NullOr(Schema.Number))
})

export const RoutingViewSchema = Schema.Struct({
  gates: Schema.Array(GateSchema),
  policyRev: Schema.Number,
  current: Schema.NullOr(CurrentDecisionSchema),
  counts: Schema.Struct({
    local: Schema.Number,
    remote: Schema.Number,
    total: Schema.Number
  }),
  policy: Schema.optional(
    Schema.Struct({
      floorTps: Schema.Number,
      mainModel: Schema.String,
      rev: Schema.Number
    })
  ),
  order: Schema.optional(
    Schema.Array(
      Schema.Struct({ n: Schema.Number, name: Schema.String, description: Schema.String, source: Schema.String })
    )
  ),
  escapes: Schema.optional(Schema.Array(Schema.Struct({ gate: Schema.String, count: Schema.Number }))),
  ceiling: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        model: Schema.NullOr(Schema.String),
        observedTps: Schema.NullOr(Schema.Number),
        active: Schema.Number,
        waiting: Schema.Number,
        slots: Schema.optional(Schema.Number),
        contextBucket: Schema.optional(Schema.String)
      })
    )
  ),
  contextBuckets: Schema.optional(Schema.Array(Schema.Struct({ label: Schema.String, admitted: Schema.Number }))),
  limits: Schema.optional(
    Schema.Struct({
      floorTps: Schema.Number,
      engineMax: Schema.NullOr(Schema.Number),
      memoryMaxBytes: Schema.NullOr(Schema.Number)
    })
  ),
  pinned: Schema.optional(Schema.Array(Schema.String))
})

export type RoutingView = typeof RoutingViewSchema.Type

export const ActivityViewSchema = Schema.Struct({
  nextCursor: Schema.optional(Schema.NullOr(Schema.String)),
  rows: Schema.optional(Schema.Array(Schema.Unknown)),
  joined: Schema.optional(
    Schema.Struct({ total: Schema.Number, linked: Schema.Number, missing: Schema.Number })
  ),
  kpis: Schema.Struct({
    total: Schema.Number,
    local: Schema.Number,
    remote: Schema.Number,
    applied: Schema.Number,
    lastAt: Schema.NullOr(Schema.String)
  })
})

export type ActivityView = typeof ActivityViewSchema.Type

export const ModelsPayloadSchema = Schema.Struct({
  kind: Schema.Literals(["models"]),
  backend: BackendSchema,
  evidence: EvidenceSchema,
  view: ModelsViewSchema
})

export const RoutingPayloadSchema = Schema.Struct({
  kind: Schema.Literals(["routing"]),
  backend: BackendSchema,
  evidence: EvidenceSchema,
  view: RoutingViewSchema
})

export const ActivityPayloadSchema = Schema.Struct({
  kind: Schema.Literals(["activity"]),
  backend: BackendSchema,
  evidence: EvidenceSchema,
  view: ActivityViewSchema
})

/**
 * Engine is the fifth tab and the only surface allowed backend field names
 * (R-05-05). It reports the local adapter configuration, never the remote
 * catalog and never policy fields.
 */
export const EngineAdapterEntrySchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  current: Schema.Boolean,
  enabled: Schema.Boolean
})

export const EngineAdapterSchema = Schema.Struct({
  kind: Schema.String,
  label: Schema.String,
  version: Schema.String,
  adapters: Schema.Array(EngineAdapterEntrySchema)
})

export const EngineConnectionSchema = Schema.Struct({
  endpoint: Schema.String,
  authKind: Schema.Literals(["bearer", "none"]),
  keyPresent: Schema.Boolean,
  keyHint: Schema.String,
  source: Schema.Literals(["config", "environment", "default"])
})

const CapabilityReportSchema = Schema.Struct({
  fetchedAt: Schema.optional(Schema.NullOr(Schema.Number)),
  sources: Schema.optional(
    Schema.Struct({
      models: Schema.optional(Schema.Boolean),
      admin: Schema.optional(Schema.Boolean)
    })
  ),
  advertised: Schema.optional(Schema.Number),
  excluded: Schema.optional(Schema.Unknown),
  stale: Schema.optional(Schema.Boolean),
  drift: Schema.optional(Schema.Unknown)
})

const HealthCapabilitySummarySchema = Schema.Struct({
  sources: Schema.Struct({ models: Schema.optional(Schema.Boolean), admin: Schema.optional(Schema.Boolean) }),
  advertised: Schema.Number,
  excluded: Schema.Number,
  drift: Schema.optional(Schema.NullOr(Schema.Boolean)),
  driftKeys: Schema.optional(Schema.Array(Schema.String))
})

export const EngineHealthSchema = Schema.Struct({
  status: Schema.Literals(["healthy", "unreachable", "unknown"]),
  httpStatus: Schema.NullOr(Schema.Number),
  latencyMs: Schema.NullOr(Schema.Number),
  checkedAt: Schema.NullOr(Schema.String),
  message: Schema.NullOr(Schema.String)
})

export const EngineModelSchema = Schema.Struct({
  id: Schema.String,
  default: Schema.Boolean,
  loaded: Schema.Boolean
})

export const EnginePayloadSchema = Schema.Struct({
  kind: Schema.Literals(["engine"]),
  backend: BackendSchema,
  adapter: EngineAdapterSchema,
  connection: EngineConnectionSchema,
  health: EngineHealthSchema,
  capabilities: Schema.optional(Schema.NullOr(CapabilityReportSchema)),
  models: Schema.Array(EngineModelSchema),
  discovery: Schema.Struct({
    discovered: Schema.Number,
    resident: Schema.Number
  }),
  config: Schema.Struct({
    writable: Schema.Boolean,
    note: Schema.String
  }),
  evidence: EvidenceSchema
})

export const EngineSavePayloadSchema = Schema.Struct({
  endpoint: Schema.String,
  apiKey: Schema.String
})

export const EngineSaveErrorSchema = Schema.Struct({
  ok: Schema.Literal(false),
  error: Schema.Struct({
    field: Schema.String,
    message: Schema.String
  })
})

export const EngineSaveResponseSchema = Schema.Union([EnginePayloadSchema, EngineSaveErrorSchema])


/**
 * Run 40: the Telemetry page payload. Every series is computed host-side from the
 * ledger and the request observations (DEC-40-02); a series that could not be
 * computed is unavailable WITH a reason rather than empty or zero (R-40-01).
 */
const TelemetrySourceSchema = Schema.Struct({
  available: Schema.Boolean,
  reason: Schema.NullOr(Schema.String)
})

const TelemetryBandSchema = Schema.Struct({ band: Schema.String, count: Schema.Number })

export const TelemetrySeriesSchema = Schema.Struct({
  range: Schema.Literals(["24h", "7d", "all"]),
  windowStart: Schema.NullOr(Schema.String),
  fetchedAt: Schema.String,
  sources: Schema.Struct({ ledger: TelemetrySourceSchema, observations: TelemetrySourceSchema }),
  kpis: Schema.Struct({
    medianDecodeTps: Schema.NullOr(Schema.Number),
    p90DecodeTps: Schema.NullOr(Schema.Number),
    remoteShare: Schema.NullOr(Schema.Number),
    medianDecisionMs: Schema.NullOr(Schema.Number),
    p99DecisionMs: Schema.NullOr(Schema.Number),
    observations: Schema.Number,
    decisions: Schema.Number,
    unavailable: Schema.Array(Schema.String)
  }),
  speed: Schema.Struct({
    available: Schema.Boolean,
    reason: Schema.optional(Schema.NullOr(Schema.String)),
    n: Schema.Number,
    bands: Schema.Array(TelemetryBandSchema),
    over: Schema.optional(Schema.Number),
    median: Schema.optional(Schema.NullOr(Schema.Number)),
    p90: Schema.optional(Schema.NullOr(Schema.Number)),
    max: Schema.optional(Schema.NullOr(Schema.Number)),
    floor: Schema.optional(Schema.Number),
    belowFloor: Schema.optional(Schema.Number)
  }),
  prompt: Schema.Struct({
    available: Schema.Boolean,
    reason: Schema.optional(Schema.NullOr(Schema.String)),
    n: Schema.Number,
    bands: Schema.Array(TelemetryBandSchema),
    over: Schema.optional(Schema.Number),
    median: Schema.optional(Schema.NullOr(Schema.Number)),
    p90: Schema.optional(Schema.NullOr(Schema.Number)),
    max: Schema.optional(Schema.NullOr(Schema.Number)),
    window: Schema.optional(Schema.Number)
  }),
  gates: Schema.Struct({
    available: Schema.Boolean,
    reason: Schema.optional(Schema.NullOr(Schema.String)),
    total: Schema.optional(Schema.Number),
    gates: Schema.Array(Schema.Struct({ gate: Schema.String, count: Schema.Number }))
  }),
  latency: Schema.Struct({
    available: Schema.Boolean,
    reason: Schema.optional(Schema.NullOr(Schema.String)),
    n: Schema.optional(Schema.Number),
    p50: Schema.optional(Schema.NullOr(Schema.Number)),
    p90: Schema.optional(Schema.NullOr(Schema.Number)),
    p99: Schema.optional(Schema.NullOr(Schema.Number)),
    max: Schema.optional(Schema.NullOr(Schema.Number))
  }),
  traffic: Schema.Struct({
    available: Schema.Boolean,
    reason: Schema.optional(Schema.NullOr(Schema.String)),
    hours: Schema.Array(Schema.Struct({ hour: Schema.String, count: Schema.Number, quiet: Schema.Boolean })),
    quiet: Schema.optional(Schema.Number),
    busiest: Schema.optional(Schema.NullOr(Schema.Struct({ hour: Schema.String, count: Schema.Number, quiet: Schema.Boolean })))
  }),
  scatter: Schema.Struct({
    available: Schema.Boolean,
    reason: Schema.optional(Schema.NullOr(Schema.String)),
    n: Schema.Number,
    plotted: Schema.optional(Schema.Number),
    points: Schema.Array(Schema.Struct({ promptTokens: Schema.Number, tps: Schema.Number, model: Schema.NullOr(Schema.String) })),
    floor: Schema.optional(Schema.Number),
    xMax: Schema.optional(Schema.Number)
  })
})

export type TelemetrySeries = typeof TelemetrySeriesSchema.Type

export const TelemetryPayloadSchema = Schema.Struct({
  kind: Schema.Literals(["telemetry"]),
  backend: BackendSchema,
  evidence: EvidenceSchema,
  view: TelemetrySeriesSchema
})

export const EvidencePayloadSchema = Schema.Union([
  ModelsPayloadSchema,
  RoutingPayloadSchema,
  ActivityPayloadSchema,
  EnginePayloadSchema,
  TelemetryPayloadSchema
])

export type ModelsPayload = typeof ModelsPayloadSchema.Type
export type RoutingPayload = typeof RoutingPayloadSchema.Type
export type ActivityPayload = typeof ActivityPayloadSchema.Type
export type EnginePayload = typeof EnginePayloadSchema.Type
export type TelemetryPayload = typeof TelemetryPayloadSchema.Type
export type EvidencePayload = typeof EvidencePayloadSchema.Type

export const HealthSchema = Schema.Struct({
  ok: Schema.Boolean,
  name: Schema.String,
  buildId: Schema.optional(Schema.String),
  now: Schema.String,
  backend: BackendSchema,
  policyRev: Schema.Number,
  ledgerRows: Schema.Number,
  telemetry: TelemetryStateNameSchema,
  staleAt: Schema.NullOr(Schema.String),
  capabilities: Schema.optional(Schema.NullOr(HealthCapabilitySummarySchema)),
  routing: Schema.Struct({
    enabled: Schema.Boolean
  })
})

export type Health = typeof HealthSchema.Type

export const decodeEvidence = Schema.decodeUnknownSync(EvidenceSchema)
export const decodeModelsPayload = Schema.decodeUnknownSync(ModelsPayloadSchema)
export const decodeRoutingPayload = Schema.decodeUnknownSync(RoutingPayloadSchema)
export const decodeActivityPayload = Schema.decodeUnknownSync(ActivityPayloadSchema)
export const decodeEnginePayload = Schema.decodeUnknownSync(EnginePayloadSchema)
export const decodeEngineSaveResponse = Schema.decodeUnknownSync(EngineSaveResponseSchema)
export const decodeTelemetryPayload = Schema.decodeUnknownSync(TelemetryPayloadSchema)
export const decodeEvidencePayload = Schema.decodeUnknownSync(EvidencePayloadSchema)
export const decodeHealth = Schema.decodeUnknownSync(HealthSchema)
