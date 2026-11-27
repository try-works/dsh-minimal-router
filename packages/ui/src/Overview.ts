import { Html } from "@effect/ui/html"
import { HtmlSubscription } from "@effect/ui/html"
import { UiSchema } from "@effect/ui"
import { Schema } from "effect"
import { PolicySchema, project, sentence, type Policy } from "../../domain/src/policy.ts"

const ScopeSchema = Schema.Literals(["localAndRemote", "localOnly", "remoteOnly"])

export const ScopeSelect = Html.customElement({
  tag: "ui-select",
  properties: {
    items: Schema.Array(Schema.Struct({ value: ScopeSchema, label: Schema.String })),
    value: Schema.NullOr(ScopeSchema)
  },
  events: {
    valuechange: Schema.Struct({ value: Schema.NullOr(ScopeSchema) })
  }
})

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
        h.div.class("router-menu").attr("id", "router-scope-menu").children(
          ScopeSelect(h)
            .attr("aria-label", "Subagent scope")
            .items([
              { value: "localAndRemote", label: "Local and remote models" },
              { value: "localOnly", label: "Local models only" },
              { value: "remoteOnly", label: "Remote models only" }
            ])
            .value(model.draft)
            .on("valuechange", ({ value }) =>
              OverviewMessage.ChangedScope({ scope: value ?? model.policy.subagentScope })
            )
            .children(
              h.el("ui-select-trigger").children(
                h.el("button")
                  .attr("type", "button")
                  .attr("aria-label", "Subagent scope")
                  .children(h.el("ui-select-value"))
              ),
              h.el("ui-select-content").children(h.el("ui-select-list"))
            ),
          h.div.class("router-menu-footer").children(
            h.button.attr("type", "button").on("click", OverviewMessage.ClickedSave()).children("Save scope"),
            h.button.attr("type", "button").on("click", OverviewMessage.Dismissed()).children("Cancel")
          )
        )
    )
  }
})

export { sentence }
