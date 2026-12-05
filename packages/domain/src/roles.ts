import { Schema } from "effect"
import { validFloor } from "./policy.ts"

/**
 * The Roles page value object (spec board 13 · Roles — spec).
 *
 * L1 and L2 are always on and carry no switch; L3 and the Advisor may be
 * switched. The Advisor is a subagent the Controller spawns on demand: it has
 * no level index and answers only to the Controller.
 */

export const levels = ["l1", "l2", "l3"] as const
export const roleIds = ["l1", "l2", "l3", "advisor"] as const
export type Level = (typeof levels)[number]
export type RoleId = (typeof roleIds)[number]

// R-37-03: per-role context window (tokens). It is a role property applied to
// whatever model the role uses, not a per-model pin.
export const DEFAULT_ROLE_WINDOW = 131000

export const RoleSettingsSchema = Schema.Struct({
  model: Schema.String,
  fallbacks: Schema.Array(Schema.String),
  enabled: Schema.Boolean,
  floorTps: Schema.Number,
  contextWindow: Schema.Number
})

export const AdvisorSchema = Schema.Struct({
  model: Schema.String,
  fallbacks: Schema.Array(Schema.String),
  enabled: Schema.Boolean,
  floorTps: Schema.Number,
  // DEC-37-05: the Advisor is a larger remote model and must not be capped.
  // null means no cap, so the host injects no context window at spawn.
  contextWindow: Schema.NullOr(Schema.Number),
  parent: Schema.Literal("l1")
})

export const RoleChainSchema = Schema.Struct({
  l1: RoleSettingsSchema,
  l2: RoleSettingsSchema,
  l3: RoleSettingsSchema,
  advisor: AdvisorSchema
})

export type RoleSettings = typeof RoleSettingsSchema.Type
export type Advisor = typeof AdvisorSchema.Type
export type RoleChain = typeof RoleChainSchema.Type

export const defaultRoleChain: RoleChain = {
  l1: { model: "deepseek-flash", fallbacks: ["deepseek-v4-pro", "flash-next"], enabled: true, floorTps: 35, contextWindow: DEFAULT_ROLE_WINDOW },
  l2: { model: "flash-next", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 45, contextWindow: DEFAULT_ROLE_WINDOW },
  l3: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 40, contextWindow: DEFAULT_ROLE_WINDOW },
  // DEC-37-05: the Advisor is a larger remote model, so it defaults to no cap
  // (null) instead of the 131k the numbered levels default to.
  advisor: { model: "deepseek-v4-pro", fallbacks: [], enabled: true, floorTps: 30, contextWindow: null, parent: "l1" }
}

/**
 * L1, L2 and the Advisor run on every request: no switch, no off state. The
 * advisor is spawned on demand by the Controller, not by depth, but it is
 * always available (Owner, 2026-12-03) - only L3 carries a switch.
 */
export const alwaysOn = (role: RoleId): boolean => role === "l1" || role === "l2" || role === "advisor"

export const hasSwitch = (role: RoleId): boolean => !alwaysOn(role)

/**
 * L1, L2 and the Advisor cannot be off (Owner, 2026-12-03). A document served by
 * an older host - or stored before the rule existed - can still say otherwise,
 * and the page has no control to fix it, so it would be permanently unsaveable.
 * Repair such a chain before it reaches the Model or the validator.
 */
export const withAlwaysOn = (chain: RoleChain): RoleChain => {
  const next = { ...chain } as Record<string, unknown>
  for (const role of ["l1", "l2", "advisor"] as const) {
    const entry = (chain as unknown as Record<string, { enabled?: boolean }>)[role]
    if (entry !== null && typeof entry === "object" && entry.enabled !== true) {
      next[role] = { ...entry, enabled: true }
    }
  }
  return next as unknown as RoleChain
}

/** A field-scoped problem; the page renders it under the control it names. */
export type RoleIssue = { readonly field: string; readonly message: string }

const chainOf = (role: RoleId, chain: RoleChain): RoleSettings | Advisor =>
  role === "advisor" ? chain.advisor : chain[role]

/**
 * Validation from spec card 08. catalogue is the known model ids when the host
 * has them; without it membership is skipped rather than assumed.
 */
export const validateRoles = (chain: RoleChain, catalogue?: readonly string[]): RoleIssue[] => {
  const issues: RoleIssue[] = []
  for (const role of roleIds) {
    const settings = chainOf(role, chain)
    const seen = new Set<string>([settings.model])
    settings.fallbacks.forEach((model, index) => {
      if (seen.has(model)) {
        issues.push({ field: role + ".fallbacks." + index, message: "already in this chain" })
        return
      }
      seen.add(model)
    })
    if (!validFloor(settings.floorTps)) {
      issues.push({ field: role + ".floorTps", message: "floor must be 0-100 tps" })
    }
    if (alwaysOn(role) && settings.enabled !== true) {
      issues.push({ field: role + ".enabled", message: role === "advisor" ? "the Advisor is always on" : "L1 and L2 are always on" })
    }
    if (catalogue !== undefined) {
      // Name the actual offending entry: a bad fallback must not be reported on the
      // primary row (the page marks the field it is given, and a primary-only path
      // pointed at a read-only row on the roles page).
      if (!catalogue.includes(settings.model)) {
        issues.push({ field: role + ".model", message: "not in the catalogue" })
      } else {
        const badIndex = settings.fallbacks.findIndex((model) => !catalogue.includes(model))
        if (badIndex >= 0) {
          issues.push({ field: role + ".fallbacks." + String(badIndex), message: "not in the catalogue" })
        }
      }
    }
  }
  return issues
}
