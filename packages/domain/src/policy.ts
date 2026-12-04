import { Schema } from "effect"
import type { RoleChain } from "./roles.ts"

/**
 * The policy document: one model identity for the Controller, one for the
 * Advisor, the speed floor and the revision. Run 36 (DEC-36-01/09) removed the
 * local/remote scopes: routing is by model and role, so a policy no longer
 * carries subagentScope or mainScope.
 */

/** The domain floor rule: a finite integer between 0 and 100. */
export const validFloor = (floorTps: number): boolean =>
  Number.isFinite(floorTps) && Number.isInteger(floorTps) && floorTps >= 0 && floorTps <= 100

/**
 * The applicable identity of the main model. provider and model are what the
 * host applies to a remote decision; label is what the sentence renders. They
 * live in one object so the displayed label and the applied route can never
 * disagree (the Run 23 defect was exactly two copies of this value drifting).
 */
export const MainModelSchema = Schema.Struct({
  provider: Schema.String,
  model: Schema.String,
  label: Schema.String
})
export type MainModel = typeof MainModelSchema.Type

export const PolicySchema = Schema.Struct({
  floorTps: Schema.Number,
  mainModel: Schema.NullOr(MainModelSchema),
  advisoryModel: Schema.NullOr(Schema.String),
  rev: Schema.Number
})
export type Policy = {
  readonly floorTps: number
  readonly mainModel: MainModel | null
  readonly advisoryModel: string | null
  readonly rev: number
}

/**
 * The chips the model-and-role sentence can edit. Keys name the settings
 * document field a chip writes, so the page and the store can never drift:
 * a role model, the Assistants switch, or the two policy model identities.
 */
export type SentenceKey =
  | "mainModel"
  | "roles.l2.model"
  | "roles.l3.enabled"
  | "roles.l3.model"
  | "advisoryModel"

export type Fragment =
  | { readonly kind: "text"; readonly statement: 1 | 2 | 3 | 4 | 5; readonly text: string }
  | {
      readonly kind: "chip"
      readonly statement: 1 | 2 | 3 | 4 | 5
      readonly key: SentenceKey
      readonly text: string
      readonly variant: "menu" | "model"
      readonly editable: boolean
    }

export interface SentenceOptions {
  /** The engine label for the closing line; omitted when no engine is known. */
  readonly engine?: string | null
  readonly editableKeys?: ReadonlyArray<SentenceKey>
}

export const fixturePolicy: Policy = {
  floorTps: 50,
  mainModel: { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" },
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}

const chip = (
  statement: 1 | 2 | 3 | 4 | 5,
  key: SentenceKey,
  text: string,
  variant: "menu" | "model",
  editable: boolean
): Fragment => ({ kind: "chip", statement, key, text, variant, editable })

const text = (statement: 1 | 2 | 3 | 4 | 5, value: string): Fragment => ({
  kind: "text",
  statement,
  text: value
})

const mainModelText = (policy: Policy): string => {
  const label = policy.mainModel?.label
  if (typeof label === "string" && label.length > 0) return label
  const model = policy.mainModel?.model
  if (typeof model === "string" && model.length > 0) return model
  return "no model selected"
}

const advisorText = (policy: Policy, roles: RoleChain): string =>
  typeof policy.advisoryModel === "string" && policy.advisoryModel.length > 0
    ? policy.advisoryModel
    : roles.advisor.model

/**
 * Project the sentence to fragments: Controller, Workers, Assistants and the
 * Advisor each name a model (or are enabled/disabled), followed by the engine
 * line. No statement carries a local/remote scope (DEC-36-09).
 */
export const project = (
  policy: Policy,
  roles: RoleChain,
  options: SentenceOptions = {}
): ReadonlyArray<Fragment> => {
  const editable = new Set(options.editableKeys ?? [])
  const isEditable = (key: SentenceKey): boolean => editable.has(key)
  const fragments: Fragment[] = [
    text(1, "Controller agent runs on "),
    chip(1, "mainModel", mainModelText(policy), "model", isEditable("mainModel")),
    text(1, "."),
    text(2, "Workers use the "),
    chip(2, "roles.l2.model", roles.l2.model, "model", isEditable("roles.l2.model")),
    text(2, " model."),
    text(3, "Assistants are "),
    chip(
      3,
      "roles.l3.enabled",
      roles.l3.enabled ? "enabled" : "disabled",
      "menu",
      isEditable("roles.l3.enabled")
    ),
    text(3, " and use "),
    chip(3, "roles.l3.model", roles.l3.model, "model", isEditable("roles.l3.model")),
    text(3, "."),
    text(4, "An advisory agent is available running on "),
    chip(4, "advisoryModel", advisorText(policy, roles), "model", isEditable("advisoryModel")),
    text(4, ".")
  ]
  const engine = options.engine
  if (typeof engine === "string" && engine.length > 0) {
    fragments.push(text(5, "Local models run on "), text(5, engine), text(5, "."))
  }
  return fragments
}

export const sentence = (
  policy: Policy,
  roles: RoleChain,
  options: SentenceOptions = {}
): string => {
  const statements = new Map<number, string[]>()
  for (const fragment of project(policy, roles, options)) {
    const current = statements.get(fragment.statement) ?? []
    current.push(fragment.text)
    statements.set(fragment.statement, current)
  }
  return [...statements.values()].map((parts) => parts.join("")).join(" ")
}
