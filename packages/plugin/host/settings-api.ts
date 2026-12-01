import { Effect, Ref, Schema } from "effect"
import { ContextSettingsSchema, validateContext, type ContextSettings } from "../../domain/src/context-settings.ts"
import { RoleChainSchema, validateRoles, type RoleChain } from "../../domain/src/roles.ts"

/**
 * The settings document behind the Router Settings pages (spec boards 13/14).
 *
 * Two fragments and one rev: the Context fragment (tool subset, prune, lazy
 * summary) and the Roles fragment (L1/L2/L3 plus the Advisor). The rev is the
 * If-Match guard, so a page that loaded rev N cannot overwrite a newer write.
 */

export const RouterSettingsSchema = Schema.Struct({
  context: ContextSettingsSchema,
  roles: RoleChainSchema,
  rev: Schema.Number
})

export type RouterSettings = typeof RouterSettingsSchema.Type

export const SettingsPatchSchema = Schema.Struct({
  context: Schema.optional(ContextSettingsSchema),
  roles: Schema.optional(RoleChainSchema)
})

export type SettingsPatch = typeof SettingsPatchSchema.Type

const PATCH_KEYS = new Set(["context", "roles"])

export class SettingsConflict extends Error {
  readonly _tag = "SettingsConflict"
  readonly current: RouterSettings
  constructor(current: RouterSettings) {
    super("settings revision conflict")
    this.current = current
  }
}

export class SettingsInvalid extends Error {
  readonly _tag = "SettingsInvalid"
  readonly field: string
  readonly value: unknown
  constructor(field: string, value: unknown) {
    super("invalid settings field: " + field)
    this.field = field
    this.value = value
  }
}

export interface SettingsApi {
  readonly get: Effect.Effect<RouterSettings>
  readonly write: (patch: SettingsPatch, expectedRev: number) => Effect.Effect<RouterSettings, SettingsConflict | SettingsInvalid>
}

/**
 * windowTokens is passed per write when the host knows the model window; the
 * reserve cap is only enforced with a real window, never guessed.
 */
export const createSettingsApi = (initial: RouterSettings, windowTokens?: number): Effect.Effect<SettingsApi> =>
  Effect.gen(function*() {
    const state = yield* Ref.make(initial)
    return {
      get: Ref.get(state),
      write: (patch, expectedRev) =>
        Effect.gen(function*() {
          const current = yield* Ref.get(state)
          if (current.rev !== expectedRev) return yield* Effect.fail(new SettingsConflict(current))
          const unknown = Object.keys(patch).find((key) => !PATCH_KEYS.has(key))
          if (unknown !== undefined) return yield* Effect.fail(new SettingsInvalid(unknown, (patch as Record<string, unknown>)[unknown]))
          let decoded: SettingsPatch
          try {
            decoded = Schema.decodeUnknownSync(SettingsPatchSchema)(patch)
          } catch {
            return yield* Effect.fail(new SettingsInvalid("patch", patch))
          }
          if (decoded.context !== undefined) {
            const issue = validateContext(decoded.context as ContextSettings, windowTokens)[0]
            if (issue !== undefined) return yield* Effect.fail(new SettingsInvalid("context." + issue.field, decoded.context))
          }
          if (decoded.roles !== undefined) {
            const issue = validateRoles(decoded.roles as RoleChain)[0]
            if (issue !== undefined) return yield* Effect.fail(new SettingsInvalid("roles." + issue.field, decoded.roles))
          }
          const changed =
            (decoded.context !== undefined && JSON.stringify(decoded.context) !== JSON.stringify(current.context)) ||
            (decoded.roles !== undefined && JSON.stringify(decoded.roles) !== JSON.stringify(current.roles))
          if (!changed) return current
          const next: RouterSettings = {
            context: decoded.context ?? current.context,
            roles: decoded.roles ?? current.roles,
            rev: current.rev + 1
          }
          yield* Ref.set(state, next)
          return next
        })
    } satisfies SettingsApi
  })
