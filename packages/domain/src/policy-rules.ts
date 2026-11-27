import { Schema } from "effect"

export const FloorInput = Schema.Struct({ floorTps: Schema.Number, observedTps: Schema.Number })
export type FloorInput = typeof FloorInput.Type

/** A local request may stay local only when it meets or exceeds the configured floor. */
export const floorAllowsLocal = ({ floorTps, observedTps }: FloorInput): boolean => observedTps >= floorTps

/** A local request below the floor is escalated to the remote pool. */
export const shouldEscalate = ({ floorTps, observedTps }: FloorInput): boolean => observedTps < floorTps

/** Headroom shown in the Overview. Longer contexts reduce the number of local slots. */
export const headroomCeiling = (contextTokens: number): 1 | 2 | 3 =>
  contextTokens <= 32_000 ? 3 : contextTokens <= 128_000 ? 2 : 1
