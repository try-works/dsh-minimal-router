import { Html } from "@effect/ui/html"
import { Command, UiSchema } from "@effect/ui"
import { Effect, Schema } from "effect"
import { ContextSettingsSchema, normaliseContext, validateContext, type ContextSettings } from "../../domain/src/context-settings.ts"
import { RoleChainSchema, hasSwitch, validateRoles, type RoleChain, type RoleId } from "../../domain/src/roles.ts"

/**
 * Router Settings pages (spec boards 13 · Roles and 14 · Context).
 *
 * Rows are a data table (contextRows / rolesRows) so the spec can be asserted
 * without a DOM, and the view renders that table. Editing is local; Save
 * dispatches the settings command with the rev the page loaded, so a stale page
 * cannot overwrite a newer write.
 */

const MONO = "var(--font-mono)"
const SANS = "var(--font-ui)"
const INK = "var(--ink)"
const MUTED = "var(--muted-label-2)"
const FAINT = "var(--meta)"
const HAIRLINE = "var(--line)"
const FIELD = { height: "26px", border: "1px solid " + HAIRLINE, borderRadius: "var(--radius-input)", fontFamily: MONO, fontSize: "var(--type-mono-meta-size)", color: INK, paddingInline: "8px" } as const
const LABEL = { fontFamily: SANS, fontSize: "var(--type-caption-size)", fontWeight: "500", color: INK } as const
const ROWBAR = { display: "flex", alignItems: "center", gap: "10px", borderTop: "1px solid " + HAIRLINE, paddingBlock: "8px" } as const

export const SettingsPageSchema = Schema.Literals(["context", "roles"])
export type SettingsPageKind = typeof SettingsPageSchema.Type
export const SettingsDocSchema = Schema.Struct({ context: ContextSettingsSchema, roles: RoleChainSchema, rev: Schema.Number })
export type SettingsDoc = typeof SettingsDocSchema.Type

export type SettingsRow =
  | { readonly kind: "eyebrow"; readonly text: string }
  | { readonly kind: "switch"; readonly label: string; readonly path: string; readonly value: boolean }
  | { readonly kind: "select"; readonly label: string; readonly path: string; readonly value: string; readonly options: ReadonlyArray<string> }
  | { readonly kind: "number"; readonly label: string; readonly path: string; readonly value: number }
  | { readonly kind: "slider"; readonly label: string; readonly path: string; readonly value: number }
  | { readonly kind: "value"; readonly label: string; readonly value: string }
  | { readonly kind: "action"; readonly label: string; readonly path: string }
  | { readonly kind: "note"; readonly text: string }

export const contextRows = (context: ContextSettings): ReadonlyArray<SettingsRow> => [
  { kind: "eyebrow", text: "TOOL SUBSET FOR SUBAGENTS" },
  { kind: "switch", label: "restrict child tools", path: "context.toolSubset.enabled", value: context.toolSubset.enabled },
  { kind: "action", label: "Edit subset · " + String(context.toolSubset.tools.length) + " of 26", path: "context.toolSubset.tools" },
  { kind: "note", text: "Measured 6,814 → 2,970 tokens (−56%) on the 9-tool set; code_run + list_tools deltas are unmeasured." },
  { kind: "eyebrow", text: "PRUNE TOOL RESULTS AT APPEND" },
  { kind: "switch", label: "prune at append", path: "context.prune.enabled", value: context.prune.enabled },
  { kind: "select", label: "mode", path: "context.prune.mode", value: context.prune.mode, options: ["reference", "summary", "off"] },
  { kind: "select", label: "trigger", path: "context.prune.trigger", value: context.prune.trigger, options: ["auto", "always", "off"] },
  { kind: "number", label: "trim above", path: "context.prune.trimAbove", value: context.prune.trimAbove },
  { kind: "number", label: "keep head", path: "context.prune.keepHead", value: context.prune.keepHead },
  { kind: "number", label: "keep tail", path: "context.prune.keepTail", value: context.prune.keepTail },
  { kind: "switch", label: "spill to disk", path: "context.prune.spill", value: context.prune.spill },
  { kind: "note", text: "Runs at tools/post-execute: 54,321-char read → 246-char pointer · −44% prompt, −40% uncached, peak −49% (n=3)." },
  { kind: "eyebrow", text: "LAZY LOCAL SUMMARY" },
  { kind: "switch", label: "summarise locally", path: "context.lazySummary.enabled", value: context.lazySummary.enabled },
  { kind: "select", label: "model", path: "context.lazySummary.model", value: context.lazySummary.model, options: ["agent", "local", "remote"] },
  { kind: "number", label: "reserve", path: "context.lazySummary.reserve", value: context.lazySummary.reserve },
  { kind: "number", label: "per result", path: "context.lazySummary.perResult", value: context.lazySummary.perResult },
  { kind: "select", label: "identifiers", path: "context.lazySummary.identifiers", value: context.lazySummary.identifiers, options: ["index", "drop"] },
  { kind: "note", text: "Only when the window is tight and the body is already in context, so the summary is warm; the identifier index is built by the plugin, not the model. 0.6s compaction." }
]

export const rolesRows = (roles: RoleChain): ReadonlyArray<SettingsRow> => {
  const rows: SettingsRow[] = []
  const block = (role: RoleId, eyebrow: string, note: string, options: ReadonlyArray<string>): void => {
    const settings = role === "advisor" ? roles.advisor : roles[role]
    rows.push({ kind: "eyebrow", text: eyebrow })
    if (hasSwitch(role)) rows.push({ kind: "switch", label: "active", path: "roles." + role + ".enabled", value: settings.enabled })
    rows.push({ kind: "select", label: "model", path: "roles." + role + ".model", value: settings.model, options })
    if (role === "advisor") rows.push({ kind: "value", label: "called by", value: "Controller" })
    for (let i = 0; i < 3; i++) {
      rows.push({ kind: "select", label: "fallback " + String(i + 1), path: "roles." + role + ".fallbacks." + String(i), value: settings.fallbacks[i] ?? "none", options: ["none", ...options] })
    }
    rows.push({ kind: "action", label: "+ add fallback", path: "roles." + role + ".fallbacks" })
    rows.push({ kind: "slider", label: "floor", path: "roles." + role + ".floorTps", value: settings.floorTps })
    rows.push({ kind: "note", text: note })
  }
  const models = ["deepseek-flash", "deepseek-v4-pro", "flash-next"]
  block("l1", "L1 · CONTROLLER — ALWAYS ON", "The main agent — the session you talk to. Owns the task, delegates, reviews, reports back. Fallbacks are tried top to bottom and fire only when the primary is resident-blocked, over headroom or below its floor.", models)
  block("l2", "L2 · WORKER — ALWAYS ON", "First-level subagent — spawned by the Controller with a brief, does the work, reports back.", models)
  block("l3", "L3 · ASSISTANT", "Spawned by a Worker for a slice of its task; reports to that Worker, never directly to the Controller.", models)
  block("advisor", "ADVISOR — OUTSIDE THE LEVELS", "A subagent, not a level: the Controller spawns it when it needs advice, a review or a second opinion, and it answers only to the Controller. It sits outside the L1/L2/L3 chain — nothing delegates to it, and it delegates nothing.", models)
  return rows
}

export const pathValue = (doc: SettingsDoc, path: string): unknown => {
  let cursor: unknown = doc
  for (const segment of path.split(".")) {
    if (cursor === null || cursor === undefined) return undefined
    cursor = (cursor as Record<string, unknown>)[segment]
  }
  return cursor
}

export const setPath = (doc: SettingsDoc, path: string, value: unknown): SettingsDoc => {
  const segments = path.split(".")
  const copy = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>
  let cursor = copy
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i] as string
    if (cursor[segment] === undefined || cursor[segment] === null) cursor[segment] = {}
    cursor = cursor[segment] as Record<string, unknown>
  }
  cursor[segments[segments.length - 1] as string] = value
  return copy as unknown as SettingsDoc
}

export const isDirty = (doc: SettingsDoc, draft: SettingsDoc): boolean =>
  JSON.stringify([doc.context, doc.roles]) !== JSON.stringify([draft.context, draft.roles])

export type DraftIssue = { readonly field: string; readonly message: string }

export const draftErrors = (draft: SettingsDoc, windowTokens?: number): DraftIssue[] => [
  ...validateContext(draft.context, windowTokens).map((issue) => ({ field: "context." + issue.field, message: issue.message })),
  ...validateRoles(draft.roles).map((issue) => ({ field: "roles." + issue.field, message: issue.message }))
]

export const SettingsStatusSchema = Schema.Literals(["idle", "blocked", "saving", "saved", "conflict", "error"])

export const SettingsModel = Schema.Struct({
  doc: SettingsDocSchema,
  draft: SettingsDocSchema,
  page: SettingsPageSchema,
  docRev: Schema.Number,
  dirty: Schema.Boolean,
  status: SettingsStatusSchema,
  field: Schema.NullOr(Schema.String),
  message: Schema.NullOr(Schema.String)
})

export const SettingsMessage = UiSchema.TaggedEnum({
  OpenedPage: { page: SettingsPageSchema },
  Toggled: { path: Schema.String, value: Schema.Boolean },
  PickedOption: { path: Schema.String, value: Schema.String },
  ChangedNumber: { path: Schema.String, value: Schema.Number },
  ResetDraft: {},
  RequestedSave: {},
  SaveFailed: { status: Schema.Number, field: Schema.String, message: Schema.String, current: SettingsDocSchema },
  SaveSucceeded: { doc: SettingsDocSchema }
})

export const SaveSettings = Command.make(
  "SaveSettings",
  { args: { expectedRev: Schema.Number, context: ContextSettingsSchema, roles: RoleChainSchema } },
  ({ expectedRev, context, roles }) =>
    Effect.gen(function*() {
      const response = yield* Effect.tryPromise({
        try: () =>
          globalThis.fetch("/api/router/settings/pages", {
            method: "PUT",
            credentials: "same-origin",
            headers: { "content-type": "application/json", accept: "application/json", "if-match": String(expectedRev) },
            body: JSON.stringify({ expectedRev, context, roles })
          }),
        catch: () => null
      }).pipe(Effect.orElseSucceed(() => null))
      if (response === null) {
        return SettingsMessage.SaveFailed({ status: 0, field: "network", message: "Could not reach the host", current: { context, roles, rev: expectedRev } })
      }
      const body = yield* Effect.tryPromise({ try: () => response.json(), catch: () => null }).pipe(Effect.orElseSucceed(() => null))
      const parsed = body as { rev?: number; context?: ContextSettings; roles?: RoleChain; current?: SettingsDoc; error?: { field?: string; message?: string }; ok?: boolean } | null
      if (response.ok && parsed !== null && typeof parsed.rev === "number") {
        return SettingsMessage.SaveSucceeded({ doc: { context: parsed.context ?? context, roles: parsed.roles ?? roles, rev: parsed.rev } })
      }
      return SettingsMessage.SaveFailed({
        status: response.status,
        field: String(parsed?.error?.field ?? "rev"),
        message: String(parsed?.error?.message ?? "Save failed"),
        current: parsed?.current ?? (parsed !== null && typeof parsed === "object" && parsed.rev !== undefined ? (parsed as SettingsDoc) : { context, roles, rev: expectedRev })
      })
    })
)

const applyEdit = ($: any, path: string, value: unknown) => {
  const draft = setPath($.model.draft, path, value)
  const next = path.startsWith("context.") ? { ...draft, context: normaliseContext(draft.context) } : draft
  const issue = draftErrors(next)[0]
  return $.evolve({ draft: next, dirty: isDirty($.model.doc, next), field: issue?.field ?? null, message: issue?.message ?? null, status: issue === undefined ? "idle" : "blocked" })
}

export const SettingsPage = Html.component({
  name: "SettingsPage",
  props: Schema.Struct({ doc: SettingsDocSchema, page: SettingsPageSchema }),
  model: SettingsModel,
  message: SettingsMessage
}).make({
  init: ({ props }) => ({
    doc: props.doc,
    draft: props.doc,
    page: props.page,
    docRev: props.doc.rev,
    dirty: false,
    status: "idle" as const,
    field: null,
    message: null
  }),
  update: {
    OpenedPage: ($, { page }) => $.evolve({ page }),
    Toggled: ($, { path, value }) => applyEdit($, path, value),
    PickedOption: ($, { path, value }) => {
      if (value === "none" && /fallbacks\.\d+$/.test(path)) {
        const segments = path.split(".");
        const index = Number(segments[segments.length - 1]);
        const role = segments[1] as RoleId;
        const chain = $.model.draft.roles as unknown as Record<string, { readonly fallbacks: readonly string[] }>;
        const current = chain[role];
        if (current === undefined) return $.model;
        const fallbacks = current.fallbacks.filter((_, i) => i !== index);
        const draft = setPath($.model.draft, "roles." + role + ".fallbacks", fallbacks);
        const issue = draftErrors(draft)[0];
        return $.evolve({ draft, dirty: isDirty($.model.doc, draft), field: issue?.field ?? null, message: issue?.message ?? null, status: issue === undefined ? "idle" : "blocked" });
      }
      return applyEdit($, path, value);
    },
    ChangedNumber: ($, { path, value }) => applyEdit($, path, value),
    ResetDraft: ($) => $.evolve({ draft: $.model.doc, dirty: false, status: "idle", field: null, message: null }),
    RequestedSave: ($) => {
      const issue = draftErrors($.model.draft)[0]
      if (issue !== undefined) return $.evolve({ status: "blocked", field: issue.field, message: issue.message })
      if (!$.model.dirty) return $.model
      return $.evolve({ status: "saving", field: null, message: null }).run(
        SaveSettings.make({ expectedRev: $.model.docRev, context: $.model.draft.context, roles: $.model.draft.roles })
      )
    },
    SaveSucceeded: ($, { doc }) => $.evolve({ doc, draft: doc, docRev: doc.rev, dirty: false, status: "saved", field: null, message: null }),
    SaveFailed: ($, { status, field, message, current }) =>
      $.evolve({ doc: current, docRev: current.rev, status: status === 409 ? "conflict" : "error", field, message })
  },
  view: (h, model) => {
    const rows = model.page === "context" ? contextRows(model.draft.context) : rolesRows(model.draft.roles)
    const nodes = rows.map((row) => {
      if (row.kind === "eyebrow") {
        return h.div.style({ fontFamily: MONO, fontSize: "var(--type-mono-fine-size)", letterSpacing: "0.1em", color: "var(--placeholder)", paddingTop: "12px" }).children(row.text)
      }
      if (row.kind === "note") {
        return h.div.style({ fontFamily: SANS, fontSize: "var(--type-caption-size)", lineHeight: "150%", color: "var(--placeholder)", paddingBlock: "8px" }).children(row.text)
      }
      if (row.kind === "value") {
        return h.div.style(ROWBAR).children(
          h.div.style(LABEL).children(row.label),
          h.div.style({ marginLeft: "auto", fontFamily: MONO, fontSize: "var(--type-caption-size)", color: INK }).children(row.value)
        )
      }
      if (row.kind === "switch") {
        return h.div.style(ROWBAR).children(
          h.div.style(LABEL).children(row.label),
          h.button.attr("type", "button").attr("aria-label", row.label).attr("aria-pressed", row.value ? "true" : "false")
            .style({ marginLeft: "auto", width: "32px", height: "18px", borderRadius: "var(--radius-pill)", border: "none", padding: "2px", display: "flex", alignItems: "center", cursor: "pointer", background: row.value ? INK : "var(--stroke)" })
            .on("click", SettingsMessage.Toggled({ path: row.path, value: !row.value }))
            .children(h.div.style({ width: "14px", height: "14px", borderRadius: "var(--radius-round)", background: "var(--bg)", marginLeft: row.value ? "auto" : "0" }).children())
        )
      }
      if (row.kind === "select") {
        return h.div.style(ROWBAR).children(
          h.div.style(LABEL).children(row.label),
          h.select.attr("aria-label", row.label).style({ ...FIELD, marginLeft: "auto" }).value(row.value)
            .on("change", ({ value }) => SettingsMessage.PickedOption({ path: row.path, value: String(value ?? "") }))
            .children(...row.options.map((option) => h.option.attr("value", option).children(option)))
        )
      }
      if (row.kind === "number") {
        return h.div.style(ROWBAR).children(
          h.div.style(LABEL).children(row.label),
          h.input.attr("type", "number").attr("aria-label", row.label).value(String(row.value))
            .style({ ...FIELD, marginLeft: "auto", width: "96px", background: "var(--surface)", textAlign: "right" })
            .on("input", ({ value }) => SettingsMessage.ChangedNumber({ path: row.path, value: Number(value ?? 0) }))
        )
      }
      if (row.kind === "slider") {
        return h.div.style(ROWBAR).children(
          h.div.style(LABEL).children(row.label),
          h.input.attr("type", "range").attr("min", "0").attr("max", "100").attr("aria-label", row.label).value(String(row.value))
            .style({ marginLeft: "auto", flex: "1 1 auto", maxWidth: "200px", minHeight: "24px", accentColor: INK })
            .on("input", ({ value }) => SettingsMessage.ChangedNumber({ path: row.path, value: Number(value ?? 0) })),
          h.span.style({ fontFamily: MONO, fontSize: "var(--type-mono-meta-size)", color: INK, minWidth: "52px", textAlign: "right" }).children(String(row.value) + " tps")
        )
      }
      return h.button.attr("type", "button")
        .style({ display: "block", width: "100%", textAlign: "left", border: "none", borderTop: "1px solid " + HAIRLINE, background: "transparent", padding: "10px 0", fontFamily: SANS, fontSize: "var(--type-caption-size)", fontWeight: "500", color: INK, cursor: "pointer" })
        .children(row.label)
    })
    const hint =
      model.status === "saved"
        ? "saved · rev " + String(model.docRev)
        : model.status === "conflict"
          ? "conflict — changed elsewhere, rev " + String(model.docRev)
          : model.dirty
            ? "unsaved changes"
            : "no changes"
    const footer = h.div.style({ display: "flex", alignItems: "center", gap: "12px", borderTop: "1px solid " + HAIRLINE, marginTop: "18px", paddingTop: "12px" }).children(
      h.span.style({ fontFamily: MONO, fontSize: "var(--type-mono-meta-size)", color: FAINT }).children(hint),
      h.button.attr("type", "button").style({ marginLeft: "auto", border: "none", background: "transparent", fontFamily: SANS, fontSize: "var(--type-caption-size)", color: MUTED, cursor: "pointer" })
        .on("click", SettingsMessage.ResetDraft()).children("Reset"),
      h.button.attr("type", "button").attr("aria-disabled", model.dirty ? "false" : "true")
        .style({ height: "26px", paddingInline: "12px", borderRadius: "var(--radius-input)", border: "none", background: model.dirty ? INK : "var(--stroke)", color: model.dirty ? "var(--bg)" : MUTED, fontFamily: SANS, fontSize: "var(--type-caption-size)", cursor: model.dirty ? "pointer" : "default" })
        .on("click", SettingsMessage.RequestedSave())
        .children(model.status === "saving" ? "Saving…" : "Save changes")
    )
    return h.div.class("router-settings").style({ width: "100%", maxWidth: "620px", boxSizing: "border-box", display: "flex", flexDirection: "column", fontFamily: SANS }).children(
      ...nodes,
      footer,
      model.message === null
        ? h.span.children()
        : h.div.attr("role", "alert").style({ fontFamily: SANS, fontSize: "var(--type-caption-size)", color: "var(--danger)", paddingTop: "6px" })
            .children(model.field === null ? model.message : model.field + " — " + model.message)
    )
  }
})
