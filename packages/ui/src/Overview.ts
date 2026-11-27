import { Html } from "@effect/ui/html"
import { UiSchema } from "@effect/ui"
import { Schema } from "effect"
import { PolicySchema, project, sentence, type Policy } from "../../domain/src/policy.ts"

const ScopeStyle = `.router-scope-chip ui-select { display: inline-flex; }
.router-scope-chip ui-select-value { text-transform: lowercase; }
.router-scope-chip ui-select-content {
  width: 360px;
  height: auto;
  overflow: visible !important;
  max-width: calc(100vw - 32px);
  padding: 14px 16px;
  background: #FFFFFF;
  border: 1px solid #E6E6E6;
  border-radius: 8px;
  box-shadow: 0 16px 40px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.05);
  color: #111111;
}
.router-scope-chip ui-select-list {
  display: flex;
  gap: 2px;
  padding: 2px;
  background: #F2F2F0;
  border-radius: 5px;
}
.router-scope-chip ui-select-item {
  flex: 1;
  min-width: 0;
  padding: 3px 6px;
  border-radius: 4px;
  border: 1px solid transparent;
  font-size: 11px;
  line-height: 18px;
  color: #666666;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.router-scope-chip ui-select-item[data-highlighted],
.router-scope-chip ui-select-item[data-selected] {
  background: #FFFFFF;
  color: #111111;
  border: 1px solid #E6E6E6;
  box-shadow: none;
}
.router-scope-help {
  margin-top: 8px;
  padding: 2px 2px 0;
  max-width: 100%;
  font-size: 10px;
  line-height: 15px;
  color: #777777;
  white-space: normal;
  overflow-wrap: anywhere;
  overflow: visible;
}
@media (max-width: 600px) {
  .router-overview { padding: 18px 20px 32px !important; }
  .router-statement { font-size: 15px !important; line-height: 28px !important; }
}`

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
  CommittedScope: { scope: ScopeSchema },
  RequestedToggle: {}
})

const OverviewDef = Html.component({
  name: "Overview",
  props: Schema.Struct({ initialPolicy: PolicySchema, enabled: Schema.Boolean }),
  model: Schema.Struct({ policy: PolicySchema, enabled: Schema.Boolean }),
  message: OverviewMessage
})

export const Overview = OverviewDef.make({
  init: ({ props }) => ({ policy: props.initialPolicy, enabled: props.enabled }),
  update: {
    CommittedScope: ($, { scope }) =>
      $.evolve({ policy: { ...$.model.policy, subagentScope: scope, rev: $.model.policy.rev + 1 } }),
    RequestedToggle: ($) => $.evolve({ enabled: !$.model.enabled })
  },
  view: (h, model) => {
    const fragments = project(model.policy, { editableKeys: ["subagentScope"] })
    const statements = new Map<number, typeof fragments>()
    for (const fragment of fragments) {
      const current = statements.get(fragment.statement) ?? []
      statements.set(fragment.statement, [...current, fragment])
    }
    return h.div.class("router-overview").style({ position: "relative", background: "#FFFFFF", color: "#111111", width: "100%", minHeight: "100vh", height: "100%", padding: "40px 44px 48px", boxSizing: "border-box", fontFamily: "Geist, Inter, sans-serif" }).children(
      h.el("style").children(ScopeStyle),
      h.div.class("router-routing-toggle").style({ display: "flex", alignItems: "center", gap: "14px", maxWidth: "840px", margin: "0 0 22px", padding: "14px 16px", border: "1px solid #DFDFDD", borderRadius: "8px", background: "#FAFAF9" }).children(
        h.button
          .class("router-toggle-button")
          .attr("type", "button")
          .attr("role", "switch")
          .attr("aria-checked", String(model.enabled))
          .attr("data-router-toggle", "")
          .on("click", OverviewMessage.RequestedToggle())
          .style({ fontFamily: "Geist Mono, monospace", fontSize: "12px", lineHeight: "18px", color: "#111111", background: "#111111", border: "0", borderRadius: "4px", padding: "5px 10px", cursor: "pointer" })
          .children(
            h.span.style({ color: "#FFFFFF" }).children(model.enabled ? "Routing On" : "Routing Off")
          ),
        h.span.class("router-toggle-status").style({ fontSize: "13px", lineHeight: "18px", color: "#555555" }).children(
          model.enabled ? "Routing decides model selection." : "Routing off — your model selection is untouched."
        )
      ),
      ...[...statements.values()].map((parts) =>
        h.div.class("router-statement").style({ fontSize: "16px", lineHeight: "32px", margin: "0", color: "#111111", maxWidth: "840px" }).children(
          ...parts.map((fragment) => {
            if (fragment.kind === "text") return h.span(fragment.text)
            if (!fragment.editable) {
              return h.span.class("router-chip").style({ display: "inline-flex", alignItems: "center", gap: "4px", background: "#FFFFFF", border: "1px solid #E6E6E6", borderRadius: "5px", padding: "3px 7px", fontSize: "13px", lineHeight: "18px", fontFamily: "Geist Mono, monospace", whiteSpace: "nowrap" }).children(
                fragment.text,
                h.span.style({ fontSize: "9px", lineHeight: "1", color: "#777777" }).children("▾")
              )
            }
            return h.span.class("router-scope-chip").style({ display: "inline-flex", alignItems: "center", verticalAlign: "baseline", background: "#FFFFFF", border: "1px solid #E6E6E6", borderRadius: "5px", padding: "3px 7px", fontSize: "13px", lineHeight: "18px", fontFamily: "Geist Mono, monospace", whiteSpace: "nowrap" }).children(
              ScopeSelect(h)
                .attr("aria-label", "Subagent scope")
                .style({ display: "inline-flex", font: "inherit" })
                .items([
                  { value: "localAndRemote", label: "Local and remote models" },
                  { value: "remoteOnly", label: "Remote models only" }
                ])
                .value(model.policy.subagentScope)
                .on("valuechange", ({ value }) =>
                  value === null ? undefined : OverviewMessage.CommittedScope({ scope: value })
                )
                .children(
                  h.el("ui-select-trigger").children(
                    h.button
                      .style({ font: "inherit", color: "inherit", background: "transparent", border: "0", padding: "0", cursor: "pointer", fontFamily: "Geist Mono, monospace" })
                      .attr("type", "button")
                      .attr("aria-label", "Subagent scope")
                      .children(
                        h.el("ui-select-value"),
                        h.span.style({ marginLeft: "5px", fontSize: "9px", lineHeight: "1", color: "#777777" }).children("▾")
                      )
                  ),
                  h.el("ui-select-content").children(
                    h.el("ui-select-list"),
                    h.div.class("router-scope-help").children("Subagent tasks start on the local pool and escalate to remote when the local model runs slower than the floor.")
                  )
                )
            )
          })
        )
      ),
      h.div.style({ borderTop: "1px solid #E3E3E1", margin: "28px 0 18px" }).children(),
      h.p.style({ fontSize: "13px", lineHeight: "21px", color: "#555555", margin: "0 0 22px", maxWidth: "840px" }).children("Subagents start on the local pool and escalate to remote when the local model is slower than the threshold. Main agents always run remote."),
      h.div.style({ display: "flex", alignItems: "center", gap: "16px", margin: "0 0 8px", maxWidth: "840px" }).children(
        h.span.style({ fontSize: "11px", color: "#888888", fontFamily: "Geist Mono, monospace" }).children("0"),
        h.div.style({ flex: "1", position: "relative", height: "18px" }).children(
          h.div.style({ position: "absolute", left: "0", right: "0", top: "8px", height: "1px", background: "#111111" }).children(),
          h.div.style({ position: "absolute", left: "50%", top: "4px", width: "9px", height: "9px", borderRadius: "50%", background: "#111111" }).children()
        ),
        h.span.style({ fontSize: "11px", color: "#888888", fontFamily: "Geist Mono, monospace" }).children("100 tps")
      ),
      h.div.style({ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#888888", margin: "0 0 2px", maxWidth: "840px" }).children(
        h.span.children("above 50 tps requests stay local — anything slower escalates to remote"),
        h.span.style({ fontFamily: "Geist Mono, monospace" }).children("50 TPS FLOOR")
      ),
      h.div.style({ margin: "0 0 24px", fontFamily: "Geist Mono, monospace", fontSize: "10px", color: "#888888", maxWidth: "840px" }).children("at 50 tps · a longer context lowers the ceiling to 2"),
      h.div.style({ display: "flex", alignItems: "center", gap: "14px", margin: "0 0 10px", maxWidth: "840px" }).children(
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
        h.div.style({ display: "flex", alignItems: "center", gap: "12px", borderTop: "1px solid #F0F0EE", padding: "8px 0", fontSize: "12px", maxWidth: "840px" }).children(
          h.span.style({ width: "44px", color: "#888888", fontFamily: "Geist Mono, monospace" }).children(time),
          h.span.style({ flex: "1", color: "#111111" }).children(task),
          h.span.style({ color: "#888888", fontFamily: "Geist Mono, monospace" }).children(result)
        )
      )
    )
  }
})

export { sentence }
