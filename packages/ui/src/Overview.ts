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
    return h.div.class("router-overview").style({ position: "relative", background: "#FFFFFF", color: "#111111", width: "100%", minHeight: "100vh", height: "100%", padding: "40px 44px 48px", boxSizing: "border-box", fontFamily: "Geist, Inter, sans-serif" }).children(
      h.el("style").children("@media (max-width: 600px) {\n  .router-overview { padding: 18px 20px 32px !important; }\n  .router-tabs { gap: 12px !important; margin-bottom: 18px !important; }\n  .router-tab { font-size: 12px !important; }\n  .router-status { font-size: 9px !important; }\n  .router-statement { font-size: 15px !important; line-height: 28px !important; }\n  .router-menu { left: 16px !important; top: 410px !important; width: calc(100vw - 32px) !important; }\n}"),
      h.div.class("router-tabs").style({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px", borderBottom: "1px solid #E3E3E1", paddingBottom: "10px", marginBottom: "26px", maxWidth: "920px" }).children(
        h.span.class("router-tab").style({ fontSize: "13px", color: "#111111", borderBottom: "2px solid #111111", paddingBottom: "9px", marginBottom: "-11px" }).children("Overview"),
        h.span.class("router-tab").style({ fontSize: "13px", color: "#777777" }).children("Models"),
        h.span.class("router-tab").style({ fontSize: "13px", color: "#777777" }).children("Routing"),
        h.span.class("router-tab").style({ fontSize: "13px", color: "#777777" }).children("Activity"),
        h.span.class("router-status").style({ marginLeft: "auto", fontSize: "10px", color: "#888888" }).children("● healthy    Refresh    ⚙")
      ),
      ...[...statements.values()].map((parts) =>
        h.p.class("router-statement").style({ fontSize: "16px", lineHeight: "32px", margin: "0", color: "#111111" }).children(
          ...parts.map((fragment) => {
            if (fragment.kind === "text") return h.span(fragment.text)
            const content = fragment.editable
              ? h.button
                  .style({ font: "inherit", color: "inherit", background: "transparent", border: "0", padding: "0", cursor: "pointer" })
                  .attr("type", "button")
                  .attr("aria-label", `Subagent scope: ${fragment.text}`)
                  .attr("aria-haspopup", "menu")
                  .attr("aria-controls", "router-scope-menu")
                  .attr("aria-expanded", model.open ? "true" : "false")
                  .on("click", OverviewMessage.ClickedScope())
                  .children(fragment.text)
              : fragment.text
            return h.span.style({ background: "#F5F5F3", border: "1px solid #DDDDD9", borderRadius: "5px", padding: "1px 7px" }).children(content)
          })
        )
      ),
      h.div.style({ borderTop: "1px solid #E3E3E1", margin: "28px 0 18px" }).children(),
      h.p.style({ fontSize: "13px", lineHeight: "21px", color: "#555555", margin: "0 0 22px", maxWidth: "760px" }).children("Subagents start on the local pool and escalate to remote when the local model is slower than the threshold. Main agents always run remote."),
      h.div.style({ display: "flex", alignItems: "center", gap: "16px", margin: "0 0 8px" }).children(
        h.span.style({ fontSize: "11px", color: "#888888", fontFamily: "Geist Mono, monospace" }).children("0"),
        h.div.style({ flex: "1", position: "relative", height: "18px" }).children(
          h.div.style({ position: "absolute", left: "0", right: "0", top: "8px", height: "1px", background: "#111111" }).children(),
          h.div.style({ position: "absolute", left: "50%", top: "4px", width: "9px", height: "9px", borderRadius: "50%", background: "#111111" }).children()
        ),
        h.span.style({ fontSize: "11px", color: "#888888", fontFamily: "Geist Mono, monospace" }).children("100 tps")
      ),
      h.div.style({ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#888888", margin: "0 0 2px" }).children(
        h.span.children("above 50 tps requests stay local — anything slower escalates to remote"),
        h.span.style({ fontFamily: "Geist Mono, monospace" }).children("50 TPS FLOOR")
      ),
      h.div.style({ margin: "0 0 24px", fontFamily: "Geist Mono, monospace", fontSize: "10px", color: "#888888" }).children("at 50 tps · a longer context lowers the ceiling to 2"),
      h.div.style({ display: "flex", alignItems: "center", gap: "14px", margin: "0 0 10px" }).children(
        ...[1, 2, 3].map((n) =>
          h.div.style({ width: "30px", height: "4px", borderRadius: "1px", background: n === 3 ? "#E3E3E1" : "#111111" }).children()
        ),
        h.span.style({ fontSize: "12px", color: "#555555" }).children("2 of 3 slots open · one more subagent stays local at this context")
      ),
      h.div.style({ borderTop: "1px solid #E3E3E1", margin: "20px 0 0" }).children(),
      ...[
        ["14:32", "Refactor auth tests", "local · 62 tps"],
        ["14:31", "Summarise incident 2481", "remote · deepseek 4.1 flash"],
        ["14:29", "Pricing comparison draft", "remote · escalated at 33 tps"],
        ["14:27", "Advisory: schema review", "advisory · gpt 6.1 sol"]
      ].map(([time, task, result]) =>
        h.div.style({ display: "flex", alignItems: "center", gap: "12px", borderTop: "1px solid #F0F0EE", padding: "8px 0", fontSize: "12px" }).children(
          h.span.style({ width: "44px", color: "#888888", fontFamily: "Geist Mono, monospace" }).children(time),
          h.span.style({ flex: "1", color: "#111111" }).children(task),
          h.span.style({ color: "#888888", fontFamily: "Geist Mono, monospace" }).children(result)
        )
      ),
      model.open &&
        h.div.class("router-overlay").style({ position: "fixed", inset: "0", zIndex: "9", background: "transparent" }).attr("data-testid", "router-overlay").on("click", OverviewMessage.Dismissed()).children(),
      model.open &&
        h.div.class("router-menu").attr("role", "group").attr("aria-label", "Edit subagent scope").style({ position: "absolute", top: "255px", left: "146px", zIndex: "10", width: "360px", background: "#FFFFFF", color: "#111111", border: "1px solid #111111", borderRadius: "8px", padding: "6px", boxShadow: "0 14px 34px rgba(0,0,0,.12), 0 2px 6px rgba(0,0,0,.05)" }).attr("id", "router-scope-menu").children(
          ScopeSelect(h)
            .attr("aria-label", "Subagent scope")
            .style({ display: "block", width: "100%" })
            .items([
              { value: "localAndRemote", label: "Local and remote models" },
              { value: "localOnly", label: "Local models only" },
              { value: "remoteOnly", label: "Remote models only" }
            ])
            .value(model.draft)
            .attr("open", "")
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
          h.div.class("router-menu-footer").style({ display: "flex", gap: "6px", borderTop: "1px solid #EAEAE8", marginTop: "4px", paddingTop: "6px" }).children(
            h.button.style({ font: "inherit", fontSize: "12px", padding: "6px 10px", border: "1px solid #111111", borderRadius: "5px", background: "#111111", color: "#FFFFFF", cursor: "pointer" }).attr("type", "button").on("click", OverviewMessage.ClickedSave()).children("Save scope"),
            h.button.style({ font: "inherit", fontSize: "12px", padding: "6px 10px", border: "1px solid #DFDFDD", borderRadius: "5px", background: "#FFFFFF", color: "#111111", cursor: "pointer" }).attr("type", "button").on("click", OverviewMessage.Dismissed()).children("Cancel")
          )
        )
    )
  }
})

export { sentence }
