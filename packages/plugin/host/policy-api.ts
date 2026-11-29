import { Effect, Ref, Schema } from "effect"
import { MainModelSchema, type MainModel, type Policy } from "../../domain/src/policy.ts"
import { MainScopeSchema, ScopeSchema, validFloor } from "../../domain/src/Policy.aggregate.ts"

export class PolicyConflict extends Error {
  readonly _tag = "PolicyConflict"
  readonly current: Policy
  constructor(current: Policy) {
    super("policy revision conflict")
    this.current = current
  }
}

const validMainModel = (value: MainModel | null): boolean =>
  value === null ||
  (typeof value.provider === "string" && value.provider.length > 0 &&
    typeof value.model === "string" && value.model.length > 0 &&
    typeof value.label === "string" && value.label.length > 0)

export class PolicyInvalid extends Error {
  readonly _tag = "PolicyInvalid"
  readonly field: string
  readonly value: unknown
  constructor(field: string, value: unknown) {
    super("invalid policy field: " + field)
    this.field = field
    this.value = value
  }
}

export const PolicyPatchSchema = Schema.Struct({
  subagentScope: Schema.optional(ScopeSchema),
  mainScope: Schema.optional(MainScopeSchema),
  floorTps: Schema.optional(Schema.Number),
  mainModel: Schema.optional(Schema.NullOr(MainModelSchema)),
  advisoryModel: Schema.optional(Schema.NullOr(Schema.String))
})

const PATCH_KEYS = new Set(["subagentScope", "mainScope", "floorTps", "mainModel", "advisoryModel"])

export type PolicyPatch = typeof PolicyPatchSchema.Type

export interface PolicyApi {
  readonly get: Effect.Effect<Policy>
  readonly write: (patch: PolicyPatch, expectedRev: number) => Effect.Effect<Policy, PolicyConflict | PolicyInvalid>
}

export const createPolicyApi = (initial: Policy): Effect.Effect<PolicyApi> =>
  Effect.gen(function*() {
    const state = yield* Ref.make(initial)
    return {
      get: Ref.get(state),
      write: (patch, expectedRev) =>
        Effect.gen(function*() {
          const current = yield* Ref.get(state)
          if (current.rev !== expectedRev) return yield* Effect.fail(new PolicyConflict(current))
          const unknown = Object.keys(patch).find((key) => !PATCH_KEYS.has(key))
          if (unknown !== undefined) return yield* Effect.fail(new PolicyInvalid(unknown, patch[unknown as keyof PolicyPatch]))
          let decoded: PolicyPatch
          try {
            decoded = Schema.decodeUnknownSync(PolicyPatchSchema)(patch)
          } catch {
            return yield* Effect.fail(new PolicyInvalid("patch", patch))
          }
          if (decoded.floorTps !== undefined && !validFloor(decoded.floorTps)) {
            return yield* Effect.fail(new PolicyInvalid("floorTps", decoded.floorTps))
          }
          if (decoded.mainModel !== undefined && !validMainModel(decoded.mainModel)) {
            return yield* Effect.fail(new PolicyInvalid("mainModel", decoded.mainModel))
          }
          const changed = (Object.keys(decoded) as Array<keyof PolicyPatch>).some(
            (key) => decoded[key] !== current[key as keyof Policy]
          )
          if (!changed) return current
          const next: Policy = {
            subagentScope: decoded.subagentScope ?? current.subagentScope,
            mainScope: decoded.mainScope ?? current.mainScope,
            floorTps: decoded.floorTps ?? current.floorTps,
            mainModel: decoded.mainModel === undefined ? current.mainModel : decoded.mainModel,
            advisoryModel: decoded.advisoryModel === undefined ? current.advisoryModel : decoded.advisoryModel,
            rev: current.rev + 1
          }
          yield* Ref.set(state, next)
          return next
        })
    } satisfies PolicyApi
  })
