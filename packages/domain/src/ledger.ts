import { Schema } from "effect"
import { GateSchema } from "./routing.ts"

export const LedgerDecisionSchema = Schema.Literals(["local", "remote"])

/**
 * The gates a NEW ledger row may carry. Run 36 (R-36-01, DEC-36-05) dropped the
 * scope gate: the routing engine has four gates, so a new write has four.
 */
export const LedgerGateSchema = GateSchema

/**
 * The gates a row READ from disk may carry. Older rows recorded the removed
 * scope gate, and index.js keeps them (DEC-36-05): without this union a single
 * legacy row would make the activity page drop its history. New writes never
 * produce scope - validateRow accepts GATES only.
 */
export const LedgerGateLoadSchema = Schema.Union([GateSchema, Schema.Literal("scope")])

/**
 * The legacy local/remote scope a row recorded before Run 36. The policy no
 * longer carries a scope, but the column stays optional so an old row keeps
 * loading and renders as history.
 */
export const LedgerScopeSchema = Schema.Literals([
  "localAndRemote",
  "localOnly",
  "remoteOnly"
])

export const LedgerSurfaceSchema = Schema.Literals([
  "pre-step",
  "router_route",
  "agent/status",
  "agent/inbox/claimed",
  "turn/start"
])

/**
 * The role a decision governed. Run 36 (DEC-36-12) records an unreadable depth
 * as "unknown" rather than guessing L1; the advisor is a spawn role.
 */
export const LedgerRoleSchema = Schema.Literals(["l1", "l2", "l3", "advisor", "unknown"])

/**
 * One candidate the role chain skipped, and why (DEC-36-08/15). The row's role
 * says which chain these candidates belong to, so the skip itself carries the
 * model and the reason only.
 */
export const LedgerSkipSchema = Schema.Struct({
  model: Schema.String,
  reason: Schema.String
})
export type LedgerSkip = typeof LedgerSkipSchema.Type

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
  gate: Schema.optional(LedgerGateLoadSchema),
  scope: Schema.optional(LedgerScopeSchema),
  policyRev: Schema.optional(Schema.Number),
  role: Schema.optional(LedgerRoleSchema),
  roleReason: Schema.optional(Schema.String),
  skips: Schema.optional(Schema.Array(LedgerSkipSchema)),
  turn: Schema.optional(Schema.Number),
  step: Schema.optional(Schema.Number),
  applied: Schema.optional(Schema.Boolean),
  surface: Schema.optional(LedgerSurfaceSchema),
  limitation: Schema.optional(Schema.String),
  notAppliedReason: Schema.optional(Schema.String),
  appliedBy: Schema.optional(Schema.String),
  provider: Schema.optional(Schema.String),
  selectedModel: Schema.optional(Schema.String)
})

export type LedgerRow = typeof LedgerRowSchema.Type

export const decodeLedgerRow = Schema.decodeUnknownSync(LedgerRowSchema)
