import { Schema } from "effect"

export const LedgerDecisionSchema = Schema.Literals(["local", "remote"])

export const LedgerGateSchema = Schema.Literals([
  "scope",
  "residency",
  "headroom",
  "floor",
  "fallback"
])

export const LedgerSurfaceSchema = Schema.Literals(["pre-step", "router_route"])

export const LedgerRowSchema = Schema.Struct({
  id: Schema.String,
  requestId: Schema.String,
  omlxRequestId: Schema.NullOr(Schema.String),
  agentId: Schema.NullOr(Schema.String),
  decision: LedgerDecisionSchema,
  model: Schema.String,
  reason: Schema.String,
  contextTokens: Schema.Number,
  floorTps: Schema.Number,
  latencyMs: Schema.Number,
  at: Schema.String,
  gate: Schema.optional(LedgerGateSchema),
  policyRev: Schema.optional(Schema.Number),
  turn: Schema.optional(Schema.Number),
  step: Schema.optional(Schema.Number),
  applied: Schema.optional(Schema.Boolean),
  surface: Schema.optional(LedgerSurfaceSchema),
  limitation: Schema.optional(Schema.String)
})

export type LedgerRow = typeof LedgerRowSchema.Type

export const decodeLedgerRow = Schema.decodeUnknownSync(LedgerRowSchema)
