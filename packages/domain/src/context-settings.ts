import { Schema } from "effect"

/**
 * The Context page value object (spec board 14 · Context — spec).
 *
 * One declaration per field so the page, the Save command and the host read the
 * same shape. Defaults are the approved page values; validation is a pure
 * function so the UI renders field errors without a round trip.
 */

export const ContextDefaults = { trimAbove: 20000, keepHead: 10000, keepTail: 4000 } as const

/**
 * The nine core DSH tool ids the page shows (DEC-35-02). skill and
 * ask_user_question are reached via run_code, not named here. The host writes
 * this list into the agent profile, so a name DSH does not expose would be
 * ignored with one warning at spawn and restrict nothing. The page, the Save
 * command and the host settings store share this vocabulary.
 */
export const DEFAULT_TOOLS = [
  "read",
  "write",
  "edit",
  "bash",
  "grep",
  "glob",
  "todo_write",
  "working_directory",
  "subagent"
] as const

export const PruneModes = ["reference", "summary", "off"] as const
export const PruneTriggers = ["auto", "always", "off"] as const
export const IdentifierModes = ["index", "drop"] as const

export const ToolSubsetSchema = Schema.Struct({
  enabled: Schema.Boolean,
  tools: Schema.Array(Schema.String)
})

export const PruneSchema = Schema.Struct({
  enabled: Schema.Boolean,
  mode: Schema.Literals(PruneModes),
  trigger: Schema.Literals(PruneTriggers),
  trimAbove: Schema.Number,
  keepHead: Schema.Number,
  keepTail: Schema.Number,
  spill: Schema.Boolean
})

/** "agent" means the agent own model, resolved per turn rather than pinned here. */
export const LazySummarySchema = Schema.Struct({
  enabled: Schema.Boolean,
  model: Schema.String,
  reserve: Schema.Number,
  perResult: Schema.Number,
  identifiers: Schema.Literals(IdentifierModes)
})

export const ContextSettingsSchema = Schema.Struct({
  toolSubset: ToolSubsetSchema,
  prune: PruneSchema,
  lazySummary: LazySummarySchema
})

export type ToolSubset = typeof ToolSubsetSchema.Type
export type Prune = typeof PruneSchema.Type
export type LazySummary = typeof LazySummarySchema.Type
export type ContextSettings = typeof ContextSettingsSchema.Type

export const defaultContextSettings: ContextSettings = {
  toolSubset: { enabled: true, tools: [...DEFAULT_TOOLS] },
  prune: {
    enabled: true,
    mode: "reference",
    trigger: "auto",
    trimAbove: ContextDefaults.trimAbove,
    keepHead: ContextDefaults.keepHead,
    keepTail: ContextDefaults.keepTail,
    spill: true
  },
  lazySummary: { enabled: true, model: "agent", reserve: 4096, perResult: 1, identifiers: "index" }
}

/** A field-scoped problem; the page renders it under the control it names. */
export type ContextIssue = { readonly field: string; readonly message: string }

/**
 * Validation from spec card 07. windowTokens is the model window when the host
 * knows it; without it the reserve cap is skipped rather than guessed.
 */
export const validateContext = (settings: ContextSettings, windowTokens?: number): ContextIssue[] => {
  const issues: ContextIssue[] = []
  const { prune, toolSubset, lazySummary } = settings

  if (prune.keepHead + prune.keepTail > prune.trimAbove) {
    issues.push({ field: "prune.keepTail", message: "head + tail exceed trim above" })
  }
  if (toolSubset.enabled && toolSubset.tools.length === 0) {
    issues.push({ field: "toolSubset.tools", message: "choose at least one tool" })
  }
  if (typeof windowTokens === "number" && lazySummary.reserve > windowTokens / 4) {
    issues.push({ field: "lazySummary.reserve", message: "reserve exceeds a quarter of the window" })
  }
  if (lazySummary.perResult < 1) {
    issues.push({ field: "lazySummary.perResult", message: "at least one per turn" })
  }
  return issues
}

/** Mode off means nothing is pruned, so the trigger is forced off rather than left stale. */
export const normaliseContext = (settings: ContextSettings): ContextSettings =>
  settings.prune.mode === "off" && settings.prune.trigger !== "off"
    ? { ...settings, prune: { ...settings.prune, trigger: "off" } }
    : settings
