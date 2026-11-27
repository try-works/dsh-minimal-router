import { Html } from "@effect/ui/html"
import { HtmlSubscription } from "@effect/ui/html"
import { UiSchema } from "@effect/ui"
import { Schema } from "effect"
import { PolicySchema, project, sentence, type Policy } from "../../domain/src/policy.ts"

const ScopeSchema = Schema.Literals(["localAndRemote", "localOnly", "remoteOnly"])

export const OverviewMessage = UiSchema.TaggedEnum({
  ClickedScope: {},
  ChangedScope: { scope: ScopeSchema },
  ClickedSave: {},
  Dismissed: {}
})

const OverviewDef = Html.component({
  name: "Overview",
  props: Schema.Struct({ initialPolicy: PolicySchema }),
  model: Schema.Struct({
    policy: PolicySchema,
    open: Schema.Boolean,
    draft: ScopeSchema
  }),
  message: OverviewMessage
})

export const Overview = OverviewDef.make({
  init: ({ props }) => ({
    policy: props.initialPolicy,
    open: false,
    draft: props.initialPolicy.subagentScope
  }),
  subscriptions: ({ model }) => [
    model.open &&
      HtmlSubscription.onDocument("keydown", (event) =>
        event.key === "Escape" ? OverviewMessage.Dismissed() : undefined
      )
  ],
  update: {
    ClickedScope: ($) => $.evolve({ open: true, draft: $.model.policy.subagentScope }),
    ChangedScope: ($, { scope }) => $.evolve({ draft: scope }),
    ClickedSave: ($) =>
      $.evolve({
        policy: { ...$.model.policy, subagentScope: $.model.draft },
        open: false
      }),
    Dismissed: ($) => $.evolve({ open: false, draft: $.model.policy.subagentScope })
  },
  view: (h, model) => {
    const fragments = project(model.policy, { editableKeys: ["subagentScope"] })
    const statements = new Map<number, typeof fragments>()
    for (const fragment of fragments) {
      const current = statements.get(fragment.statement) ?? []
      statements.set(fragment.statement, [...current, fragment])
    }
    return h.div.class("router-overview").children(
      ...[...statements.values()].map((parts) =>
        h.p.class("router-statement").children(
          ...parts.map((fragment) =>
            fragment.kind === "text" || !fragment.editable
              ? h.span(fragment.text)
              : h.button
                  .attr("type", "button")
                  .attr("aria-label", `Subagent scope: ${fragment.text}`)
                  .attr("aria-haspopup", "menu")
                  .attr("aria-controls", "router-scope-menu")
                  .attr("aria-expanded", model.open ? "true" : "false")
                  .on("click", OverviewMessage.ClickedScope())
                  .children(fragment.text)
          )
        )
      ),
      model.open &&
        h.div.class("router-overlay").attr("data-testid", "router-overlay").on("click", OverviewMessage.Dismissed()).children(),
      model.open &&
        h.div.class("router-menu").attr("id", "router-scope-menu").attr("role", "menu").attr("aria-label", "Subagent scope").children(
          h.button.attr("type", "button").attr("role", "menuitemradio").attr("aria-checked", model.draft === "localAndRemote" ? "true" : "false").on("click", OverviewMessage.ChangedScope({ scope: "localAndRemote" })).children("Local and remote models"),
          h.button.attr("type", "button").attr("role", "menuitemradio").attr("aria-checked", model.draft === "localOnly" ? "true" : "false").on("click", OverviewMessage.ChangedScope({ scope: "localOnly" })).children("Local models only"),
          h.button.attr("type", "button").attr("role", "menuitemradio").attr("aria-checked", model.draft === "remoteOnly" ? "true" : "false").on("click", OverviewMessage.ChangedScope({ scope: "remoteOnly" })).children("Remote models only"),
          h.div.class("router-menu-footer").children(
            h.button.attr("type", "button").on("click", OverviewMessage.ClickedSave()).children("Save scope"),
            h.button.attr("type", "button").on("click", OverviewMessage.Dismissed()).children("Cancel")
          )
        )
    )
  }
})

export { sentence }
