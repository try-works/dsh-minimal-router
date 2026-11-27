import { Schema } from "effect"

export const LedgerDecisionSchema = Schema.Literals(["local", "remote"])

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
  at: Schema.String
})

export type LedgerRow = typeof LedgerRowSchema.Type

export const decodeLedgerRow = Schema.decodeUnknownSync(LedgerRowSchema)
