import { Effect, Ref } from "effect"
import type { Policy } from "../../domain/src/policy.ts"

export class PolicyConflict extends Error {
  readonly _tag = "PolicyConflict"
  readonly current: Policy
  constructor(current: Policy) {
    super("policy revision conflict")
    this.current = current
  }
}

export class PolicyInvalid extends Error {
  readonly _tag = "PolicyInvalid"
  readonly field: "floorTps"
  readonly value: number
  constructor(field: "floorTps", value: number) {
    super("invalid policy field: " + field)
    this.field = field
    this.value = value
  }
}

export type PolicyPatch = Partial<Omit<Policy, "rev">>

export interface PolicyApi {
  readonly get: Effect.Effect<Policy>
  readonly write: (patch: PolicyPatch, expectedRev: number) => Effect.Effect<Policy, PolicyConflict | PolicyInvalid>
}

const validFloor = (value: number): boolean =>
  Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= 100

export const createPolicyApi = (initial: Policy): Effect.Effect<PolicyApi> =>
  Effect.gen(function*() {
    const state = yield* Ref.make(initial)
    return {
      get: Ref.get(state),
      write: (patch, expectedRev) =>
        Effect.gen(function*() {
          const current = yield* Ref.get(state)
          if (current.rev !== expectedRev) return yield* Effect.fail(new PolicyConflict(current))
          if (patch.floorTps !== undefined && !validFloor(patch.floorTps)) {
            return yield* Effect.fail(new PolicyInvalid("floorTps", patch.floorTps))
          }
          const next: Policy = { ...current, ...patch, rev: current.rev + 1 }
          yield* Ref.set(state, next)
          return next
        })
    } satisfies PolicyApi
  })
