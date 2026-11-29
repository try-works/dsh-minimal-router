import { Schema } from "effect"

export const scopes = ["localAndRemote", "localOnly", "remoteOnly"] as const
export type Scope = (typeof scopes)[number]
export const mainScopes = ["localAndRemote", "remoteOnly"] as const
export type MainScope = (typeof mainScopes)[number]
/** The domain floor rule: a finite integer between 0 and 100. */
export const validFloor = (floorTps: number): boolean =>
  Number.isFinite(floorTps) && Number.isInteger(floorTps) && floorTps >= 0 && floorTps <= 100

export type PolicyKey = "subagentScope" | "mainScope" | "floorTps" | "mainModel" | "advisoryModel"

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
  subagentScope: Schema.Literals(scopes),
  mainScope: Schema.Literals(mainScopes),
  floorTps: Schema.Number,
  mainModel: Schema.NullOr(MainModelSchema),
  advisoryModel: Schema.NullOr(Schema.String),
  rev: Schema.Number
})
export type Policy = {
  readonly subagentScope: Scope
  readonly mainScope: MainScope
  readonly floorTps: number
  readonly mainModel: MainModel | null
  readonly advisoryModel: string | null
  readonly rev: number
}
export type Fragment =
  | { readonly kind: "text"; readonly statement: 1 | 2 | 3 | 4 | 5; readonly text: string }
  | {
      readonly kind: "chip"
      readonly statement: 1 | 2 | 3 | 4 | 5
      readonly key: PolicyKey
      readonly text: string
      readonly variant: "menu" | "number" | "model"
      readonly editable: boolean
    }
export const fixturePolicy: Policy = {
  subagentScope: "localAndRemote",
  mainScope: "remoteOnly",
  floorTps: 50,
  mainModel: { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" },
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}
const scopeText = (scope: Scope): string =>
  scope === "localAndRemote"
    ? "local and remote models"
    : scope === "localOnly"
      ? "local models only"
      : "remote models only"
const mainScopeText = (scope: MainScope): string =>
  scope === "localAndRemote" ? "local and remote" : "remote models only"
const chip = (
  statement: 1 | 2 | 3 | 4 | 5,
  key: PolicyKey,
  text: string,
  variant: "menu" | "number" | "model",
  editable: boolean
): Fragment => ({ kind: "chip", statement, key, text, variant, editable })
const text = (statement: 1 | 2 | 3 | 4 | 5, value: string): Fragment => ({
  kind: "text",
  statement,
  text: value
})
export const project = (
  policy: Policy,
  options: { readonly editableKeys?: ReadonlyArray<PolicyKey> } = {}
): ReadonlyArray<Fragment> => {
  const editable = new Set(options.editableKeys ?? [])
  const isEditable = (key: PolicyKey): boolean => editable.has(key)
  const fragments: Fragment[] = [
    text(1, "Subagents can use "),
    chip(1, "subagentScope", scopeText(policy.subagentScope), "menu", isEditable("subagentScope")),
    text(1, "."),
    text(2, "Main agents can use "),
    chip(2, "mainScope", mainScopeText(policy.mainScope), "menu", isEditable("mainScope")),
    text(2, "."),
    text(3, "The minimum local speed is "),
    chip(3, "floorTps", `${policy.floorTps} tps`, "number", isEditable("floorTps")),
    text(3, " before falling back to remote."),
    text(4, "Main model is "),
    chip(4, "mainModel", policy.mainModel?.label ?? "no model selected", "model", isEditable("mainModel")),
    text(4, ".")
  ]
  if (policy.advisoryModel !== null) {
    fragments.push(
      text(5, "An advisory agent is available running on "),
      chip(5, "advisoryModel", policy.advisoryModel, "model", isEditable("advisoryModel")),
      text(5, ".")
    )
  }
  return fragments
}
export const sentence = (policy: Policy, options?: { readonly editableKeys?: ReadonlyArray<PolicyKey> }): string => {
  const statements = new Map<number, string[]>()
  for (const fragment of project(policy, options)) {
    const current = statements.get(fragment.statement) ?? []
    current.push(fragment.text)
    statements.set(fragment.statement, current)
  }
  return [...statements.values()].map((parts) => parts.join("")).join(" ")
}
