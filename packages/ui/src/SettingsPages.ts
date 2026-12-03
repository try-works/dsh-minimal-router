import { Html } from "@effect/ui/html"
import { Field, NumberField, Select, Slider, Switch } from "@effect/ui-kit"
import { PageFrame } from "./PageFrame.ts"
import { Command, UiSchema } from "@effect/ui"
import { Effect, Schema } from "effect"
import { ContextSettingsSchema, DEFAULT_TOOLS, normaliseContext, validateContext, type ContextSettings } from "../../domain/src/context-settings.ts"
import { RoleChainSchema, hasSwitch, roleIds, validateRoles, withAlwaysOn, type RoleChain, type RoleId } from "../../domain/src/roles.ts"
// Run 34 (DEC-34-13): the settings document schema, the dotted-path edit and the
// ONE write (PUT + If-Match + 409-adopt) are shared with the Overview, so the
// two pages cannot drift into two stores or two payloads.
import { SettingsDocSchema, putSettings, setPath, type SettingsDoc } from "./settings-save.ts"
export { SettingsDocSchema, setPath, pathValue, type SettingsDoc } from "./settings-save.ts"

/**
 * Router Settings pages (spec boards 13 · Roles and 14 · Context).
 *
 * Rows are a data table (contextRows / rolesRows) so the spec can be asserted
 * without a DOM, and the view renders that table. Editing is local; Save
 * dispatches the settings command with the rev the page loaded, so a stale page
 * cannot overwrite a newer write.
 *
 * Run 25 behaviour: the tool subset renders as read-only chips and edits in an
 * inline editor, fallbacks are one select per existing entry (an added slot is
 * an empty string that blocks Save), a section switch off disables its rows,
 * and an invalid draft names its row as well as the footer.
 */

const MONO = "var(--font-mono)"
const SANS = "var(--font-ui)"
const INK = "var(--ink)"
const MUTED = "var(--muted-label-2)"
const FAINT = "var(--meta)"
const HAIRLINE = "var(--line)"
const NOTE = "var(--text-note)"
const PLACEHOLDER = "var(--placeholder)"
// Run 34 P2: the control grammar is the kit's, drawn from the approved
// component board (Paper p-1A-0 / 13RS-0): md 30 control height, 6px radius,
// the field hairline, one drawn chevron, right-aligned numbers. Nothing here
// declares a pixel the token table does not name.
const CONTROL = {
  boxSizing: "border-box",
  height: "var(--container-control-md)",
  display: "inline-flex",
  alignItems: "center",
  borderStyle: "solid",
  borderWidth: "1px",
  borderRadius: "var(--radius-input)",
  fontFamily: SANS,
  fontSize: "var(--text-label)",
  lineHeight: "var(--leading-label)"
} as const
const CONTROL_WIDTH = "146px"
const LABEL = { fontFamily: SANS, fontSize: "var(--type-caption-size)", fontWeight: "500", color: INK } as const
const SUB = { fontFamily: SANS, fontSize: "var(--type-mono-fine-size)", lineHeight: "var(--type-mono-fine-line)", color: FAINT } as const
/** The drawn chevron the board replaces the OS select arrow with (13RS-0). */
const chevron = (h: any) =>
  h.svg.attr("width", "9").attr("height", "6").attr("viewBox", "0 0 9 6").attr("aria-hidden", "true")
    .style({ display: "block", flexShrink: "0" }).children(
      h.path.attr("d", "M1 1.5 L4.5 5 L8 1.5").attr("fill", "none").attr("stroke", "var(--color-meta)")
        .attr("stroke-width", "1.2").attr("stroke-linecap", "round").attr("stroke-linejoin", "round")
    )
// flexWrap + minWidth: 0 let a row fold a control onto its own line instead of
// painting past the gutter (a native select sizes to its widest model id).
// Run 34 P3: the row rule moved out of the inline style into the panel rule, so
// a panel's first row has no doubled edge. The panel and block are the body's
// units, and the PAGE FRAME owns the spacing between them (F-34-20).
const ROWBAR = { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", minWidth: "0", paddingBlock: "8px" } as const
const SETTINGS_CSS = `
/* The carrier adds no box, so its blocks are the frame's flex children and the
   frame's one gap spaces them (13RT-0 §01 "body slot"; F-34-20). */
.router-settings { display: contents; }
.router-settings-block { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.router-settings-label { font-family: var(--font-mono); font-size: var(--type-mono-fine-size); line-height: var(--type-mono-fine-line); letter-spacing: 0.1em; color: var(--text-eyebrow); }
/* One panel per block: the board's raised surface — bg, 1px panel hairline,
   radius-card — with one internal rule between rows, never inside an edge. */
.router-settings-panel { display: flex; flex-direction: column; min-width: 0; padding-inline: var(--spacing-4); background: var(--color-bg); border: 1px solid var(--color-line-panel); border-radius: var(--radius-card); }
.router-settings-panel > * + * { border-top: 1px solid var(--line); }
/* The frame's footer action cluster (DEC-34-03): Reset is the quiet action,
   Save changes the primary one; both are the board's control-lg height. */
.router-footer-button { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; height: var(--container-control-lg); padding-inline: var(--spacing-3); border: 1px solid var(--color-line-field); border-radius: var(--radius-input); background: var(--color-bg); color: var(--color-ink); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); cursor: pointer; }
.router-footer-button[data-primary="true"] { background: var(--color-ink); border-color: var(--color-ink); color: var(--color-bg); }
.router-footer-button[aria-disabled="true"] { background: var(--color-subtle); border-color: var(--color-line-field); color: var(--color-disabled); cursor: not-allowed; }
`

export const SettingsPageSchema = Schema.Literals(["context", "roles"])
export type SettingsPageKind = typeof SettingsPageSchema.Type

export type SettingsRow =
  | { readonly kind: "eyebrow"; readonly text: string }
  | { readonly kind: "switch"; readonly label: string; readonly path: string; readonly value: boolean; readonly editable?: boolean }
  | { readonly kind: "select"; readonly label: string; readonly path: string; readonly value: string; readonly options: ReadonlyArray<string>; readonly sub?: string; readonly placeholder?: string; readonly editable?: boolean }
  | { readonly kind: "number"; readonly label: string; readonly path: string; readonly value: number }
  | { readonly kind: "slider"; readonly label: string; readonly path: string; readonly value: number; readonly sub?: string; readonly editable?: boolean }
  | { readonly kind: "value"; readonly label: string; readonly value: string; readonly sub?: string }
  | { readonly kind: "action"; readonly label: string; readonly path: string; readonly editable?: boolean }
  | { readonly kind: "chips"; readonly path: string; readonly values: ReadonlyArray<string> }
  | { readonly kind: "note"; readonly text: string }

/** The tools the inline subset editor offers: the domain's default lean set. */
export const KnownTools = DEFAULT_TOOLS

export const contextRows = (context: ContextSettings): ReadonlyArray<SettingsRow> => [
  { kind: "eyebrow", text: "TOOL SUBSET FOR SUBAGENTS" },
  { kind: "switch", label: "restrict child tools", path: "context.toolSubset.enabled", value: context.toolSubset.enabled },
  { kind: "action", label: "Edit subset · " + String(context.toolSubset.tools.length) + " of 26", path: "context.toolSubset.tools" },
  { kind: "chips", path: "context.toolSubset.tools", values: context.toolSubset.tools },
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

const uniqueValues = (values: ReadonlyArray<string>): string[] => {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    if (seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

export const rolesRows = (roles: RoleChain, catalogue?: ReadonlyArray<string> | null): ReadonlyArray<SettingsRow> => {
  const rows: SettingsRow[] = []
  const known = catalogue == null ? [] : [...catalogue]
  // No catalogue means the host cannot tell us what it accepts, so the page
  // keeps the current values and says why.
  if (catalogue == null) rows.push({ kind: "note", text: "catalogue unreachable — showing current values" })
  const block = (role: RoleId, eyebrow: string, note: string, fallbackModels: ReadonlyArray<string>): void => {
    const settings = role === "advisor" ? roles.advisor : roles[role]
    // Every block is editable; the always-on blocks simply carry no switch.
    rows.push({ kind: "eyebrow", text: eyebrow })
    // L1, L2 and the Advisor are permanently on: only L3 carries a switch.
    if (role === "l3") rows.push({ kind: "switch", label: "active", path: "roles.l3.enabled", value: settings.enabled })
    // DEC-25-18: the L1 model is the policy's main model, the same slot the
    // Overview edits; the sub says so instead of letting two selectors drift.
    const modelSub = role === "l1" ? { sub: "the main model — the same slot as Overview" } : role === "advisor" ? { sub: "strong — the best you have" } : {}
    rows.push({ kind: "select", label: "model", path: "roles." + role + ".model", value: settings.model, options: uniqueValues([...known, settings.model]), ...modelSub })
    if (role === "advisor") rows.push({ kind: "value", label: "called by", value: "Controller", sub: "spawned on demand" })
    if (role === "advisor") rows.push({ kind: "note", text: "planned — the router has no advisor spawn path yet" })
    // One row per existing fallback. A slot added on the page is the empty
    // string, so its select shows the "choose" placeholder until a model is picked.
    settings.fallbacks.forEach((fallback, index) => {
      const base = fallback === "" ? ["", "none", ...known] : ["none", ...known]
      // An existing value the host did not list stays selectable so the
      // document always renders; picking a new id replaces it.
      const options = fallback === "" || fallback === "none" ? base : uniqueValues([...base, fallback])
      rows.push({
        kind: "select",
        label: "fallback " + String(index + 1),
        path: "roles." + role + ".fallbacks." + String(index),
        value: fallback,
        options,
        placeholder: "choose"
      })
    })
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

export const isDirty = (doc: SettingsDoc, draft: SettingsDoc): boolean =>
  JSON.stringify([doc.context, doc.roles]) !== JSON.stringify([draft.context, draft.roles])

export type DraftIssue = { readonly field: string; readonly message: string }

/**
 * Page-level rules that are not domain rules: a fallback slot the user added
 * but has not filled yet. The domain keeps an empty slot valid because the host
 * never stores one; the page blocks Save until a model is chosen.
 */
const emptyFallbackIssues = (roles: RoleChain): DraftIssue[] => {
  const issues: DraftIssue[] = []
  for (const role of roleIds) {
    const settings = role === "advisor" ? roles.advisor : roles[role]
    settings.fallbacks.forEach((model, index) => {
      if (model === "") issues.push({ field: "roles." + role + ".fallbacks." + String(index), message: "choose a model" })
    })
  }
  return issues
}

export const draftErrors = (draft: SettingsDoc, windowTokens?: number): DraftIssue[] => [
  ...validateContext(draft.context, windowTokens).map((issue) => ({ field: "context." + issue.field, message: issue.message })),
  ...emptyFallbackIssues(draft.roles),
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
  message: Schema.NullOr(Schema.String),
  // The inline tool-subset editor: null when closed, otherwise its working copy.
  editor: Schema.NullOr(Schema.Struct({ open: Schema.Boolean, draft: Schema.Array(Schema.String), snapshot: Schema.Array(Schema.String) })),
  // Run 34 P2: the path of the kit Select whose popup is open, or null. The
  // kit Select is controlled, so its open state is page Model state.
  openSelect: Schema.NullOr(Schema.String),
  // The model window when the host reported one; null is the no-telemetry state.
  windowTokens: Schema.NullOr(Schema.Number),
  // The served model catalogue; null is the catalogue-stale state.
  catalogue: Schema.NullOr(Schema.Array(Schema.String))
})

export const SettingsMessage = UiSchema.TaggedEnum({
  OpenedPage: { page: SettingsPageSchema },
  Toggled: { path: Schema.String, value: Schema.Boolean },
  PickedOption: { path: Schema.String, value: Schema.String },
  RequestedOpenSelect: { path: Schema.String },
  RequestedCloseSelect: { path: Schema.String },
  ChangedNumber: { path: Schema.String, value: Schema.Number },
  ActionPressed: { path: Schema.String },
  OpenSubsetEditor: {},
  ToggledTool: { tool: Schema.String, checked: Schema.Boolean },
  ApplySubset: {},
  CancelSubset: {},
  ResetDraft: {},
  RequestedSave: {},
  SaveFailed: { status: Schema.Number, field: Schema.String, message: Schema.String, current: SettingsDocSchema },
  SaveSucceeded: {
    doc: SettingsDocSchema,
    // A post-save application issue (e.g. subagent.maxDepth); the document is saved.
    issue: Schema.optional(Schema.NullOr(Schema.Struct({ field: Schema.String, message: Schema.String })))
  }
})

/**
 * Run 34 (DEC-34-13): the Roles page's Save is the shared settings write from
 * ./settings-save.ts, mapped into this page's messages. The Overview issues the
 * same request through the same module, so one change cannot produce two
 * payloads; only the message wrapper differs.
 */
export const SaveSettings = Command.make(
  "SaveSettings",
  { args: { expectedRev: Schema.Number, context: ContextSettingsSchema, roles: RoleChainSchema } },
  ({ expectedRev, context, roles }) =>
    putSettings(expectedRev, context, roles).pipe(
      Effect.map((outcome) =>
        outcome.kind === "saved"
          ? // The document write succeeded; an issue is the follow-up application
            // (subagent.maxDepth) failing, so the save still counts as saved.
            outcome.issue === null
            ? SettingsMessage.SaveSucceeded({ doc: outcome.doc })
            : SettingsMessage.SaveSucceeded({ doc: outcome.doc, issue: outcome.issue })
          : SettingsMessage.SaveFailed({
              status: outcome.status,
              field: outcome.field,
              message: outcome.message,
              current: outcome.current
            })
      )
    )
)

const windowArg = (model: { readonly windowTokens: number | null }): number | undefined =>
  model.windowTokens === null ? undefined : model.windowTokens

/** The page-level issue for a draft, or undefined when it may be saved. */
const firstIssue = ($: any, draft: SettingsDoc): DraftIssue | undefined => draftErrors(draft, windowArg($.model))[0]

/** Replace the draft and recompute dirty/field/status from it. */
const withDraft = ($: any, draft: SettingsDoc, extra: Record<string, unknown> = {}) => {
  const issue = firstIssue($, draft)
  return $.evolve({ ...extra, draft, dirty: isDirty($.model.doc, draft), field: issue?.field ?? null, message: issue?.message ?? null, status: issue === undefined ? "idle" : "blocked" })
}

const openSubsetEditor = ($: any) =>
  $.evolve({ editor: { open: true, draft: [...$.model.draft.context.toolSubset.tools], snapshot: [...$.model.draft.context.toolSubset.tools] } })

/** Whether a path belongs to a section whose switch is off. */
const sectionOff = (draft: SettingsDoc, path: string): boolean => {
  if (path.startsWith("context.toolSubset.")) return !draft.context.toolSubset.enabled
  if (path.startsWith("context.prune.")) return !draft.context.prune.enabled
  if (path.startsWith("context.lazySummary.")) return !draft.context.lazySummary.enabled
  const match = /^roles\.(l1|l2|l3|advisor)\./.exec(path)
  if (match === null) return false
  const role = match[1] as RoleId
  return hasSwitch(role) && !(draft.roles as unknown as Record<string, { readonly enabled: boolean }>)[role].enabled
}

/** The switch that turns a section on; it always stays live. */
const isSectionSwitch = (path: string): boolean =>
  path === "context.toolSubset.enabled" ||
  path === "context.prune.enabled" ||
  path === "context.lazySummary.enabled" ||
  path === "roles.l3.enabled" ||
  path === "roles.advisor.enabled"

/**
 * A switch is inert when the section it governs is off or the prune block has
 * no reported window. The view renders aria-disabled and update refuses the
 * toggle, so a click cannot change the draft even without a native disabled
 * attribute.
 */
const switchDisabled = (model: { readonly draft: SettingsDoc; readonly windowTokens: number | null }, path: string): boolean =>
  !isSectionSwitch(path) && (sectionOff(model.draft, path) || (path.startsWith("context.prune.") && model.windowTokens === null))

/** Paths Roles only shows: the L1 policy-owned rows and the planned Advisor block. */
/**
 * L1, L2 and the Advisor run on every request (spec 13): their on/off is not a
 * field the page may write, and none of them renders a switch. Everything else
 * on those blocks — model, fallbacks and floor — is user configurable
 * (Erik, 2026-12-03, superseding the read-only half of DEC-25-13).
 */
const readOnlyPath = (path: string): boolean =>
  path === "roles.l1.enabled" || path === "roles.l2.enabled" || path === "roles.advisor.enabled"

const applyEdit = ($: any, path: string, value: unknown) => {
  const draft = setPath($.model.draft, path, value)
  const next = path.startsWith("context.") ? { ...draft, context: normaliseContext(draft.context) } : draft
  return withDraft($, next)
}

export const SettingsPage = Html.component({
  name: "SettingsPage",
  props: Schema.Struct({ doc: SettingsDocSchema, page: SettingsPageSchema, windowTokens: Schema.optional(Schema.NullOr(Schema.Number)) }),
  model: SettingsModel,
  message: SettingsMessage
}).make({
  init: ({ props }) => {
    // A served document may still carry an always-on role switched off (an older
    // host, a document stored before the rule). The page has no control for it,
    // so repair it here: otherwise every save is blocked by a field the user
    // cannot reach.
    const served = { ...props.doc, roles: withAlwaysOn(props.doc.roles) }
    return {
    doc: served,
    draft: served,
    page: props.page,
    docRev: props.doc.rev,
    dirty: false,
    status: "idle" as const,
    field: null,
    message: null,
    editor: null,
    openSelect: null,
    windowTokens: props.windowTokens ?? null,
    catalogue: props.doc.catalogue ?? null
    }
  },
  update: {
    OpenedPage: ($, { page }) => $.evolve({ page, editor: null, openSelect: null }),
    Toggled: ($, { path, value }) => switchDisabled($.model, path) || readOnlyPath(path) ? $.model : applyEdit($, path, value),
    // The kit Select is controlled: it asks, and the page owns whether a popup
    // is open. Opening is interaction state, not a draft edit, so it never
    // marks the page dirty.
    RequestedOpenSelect: ($, { path }) => readOnlyPath(path) ? $.model : $.evolve({ openSelect: path }),
    RequestedCloseSelect: ($, { path }) => $.model.openSelect === path ? $.evolve({ openSelect: null }) : $.model,
    PickedOption: ($, { path, value }) => {
      if (readOnlyPath(path)) return $.model
      // A pick closes the popup it came from; the draft change is unchanged.
      if (value === "none" && /fallbacks\.\d+$/.test(path)) {
        const segments = path.split(".")
        const index = Number(segments[segments.length - 1])
        const role = segments[1] as RoleId
        const chain = $.model.draft.roles as unknown as Record<string, { readonly fallbacks: readonly string[] }>
        const current = chain[role]
        if (current === undefined) return $.model
        const fallbacks = current.fallbacks.filter((_, i) => i !== index)
        return withDraft($, setPath($.model.draft, "roles." + role + ".fallbacks", fallbacks), { openSelect: null })
      }
      return applyEdit($, path, value).evolve({ openSelect: null })
    },
    ChangedNumber: ($, { path, value }) => readOnlyPath(path) ? $.model : applyEdit($, path, value),
    ActionPressed: ($, { path }) => {
      if (readOnlyPath(path)) return $.model
      if (path === "context.toolSubset.tools") return openSubsetEditor($)
      if (/^roles\.[a-z0-9]+\.fallbacks$/.test(path)) {
        const role = path.split(".")[1] as RoleId
        const chain = $.model.draft.roles as unknown as Record<string, { readonly fallbacks: readonly string[] }>
        const current = chain[role]?.fallbacks ?? []
        return applyEdit($, path, [...current, ""])
      }
      return $.model
    },
    OpenSubsetEditor: ($) => openSubsetEditor($),
    ToggledTool: ($, { tool, checked }) => {
      const editor = $.model.editor
      if (editor === null) return $.model
      const draftTools = checked
        ? (editor.draft.includes(tool) ? editor.draft : [...editor.draft, tool])
        : editor.draft.filter((entry: string) => entry !== tool)
      const draft = setPath($.model.draft, "context.toolSubset.tools", draftTools)
      return withDraft($, draft, { editor: { open: true, draft: draftTools, snapshot: [...editor.snapshot] } })
    },
    ApplySubset: ($) => $.evolve({ editor: null }),
    CancelSubset: ($) => {
      // Restore what the draft held when the editor opened: an earlier Apply
      // must survive reopening and cancelling a second edit.
      const editor = $.model.editor
      const tools = editor === null ? $.model.draft.context.toolSubset.tools : editor.snapshot
      const draft = setPath($.model.draft, "context.toolSubset.tools", [...tools])
      return withDraft($, draft, { editor: null })
    },
    ResetDraft: ($) => $.evolve({ draft: $.model.doc, dirty: false, status: "idle", field: null, message: null, editor: null, openSelect: null }),
    RequestedSave: ($) => {
      // A second click while the first PUT is in flight would carry a stale
      // If-Match and turn into a spurious conflict; share the one write.
      if ($.model.status === "saving") return $.model
      const issue = firstIssue($, $.model.draft)
      if (issue !== undefined) return $.evolve({ status: "blocked", field: issue.field, message: issue.message })
      if (!$.model.dirty) return $.model
      return $.evolve({ status: "saving", field: null, message: null }).run(
        SaveSettings.make({ expectedRev: $.model.docRev, context: $.model.draft.context, roles: $.model.draft.roles })
      )
    },
    SaveSucceeded: ($, { doc, issue }) => $.evolve({
      doc,
      draft: doc,
      docRev: doc.rev,
      dirty: false,
      status: "saved",
      // A success issue keeps status saved and dirty clean, but the named row
      // and the footer still show the application failure.
      field: issue === undefined || issue === null ? null : issue.field,
      message: issue === undefined || issue === null ? null : issue.message,
      editor: null,
      openSelect: null,
      catalogue: doc.catalogue ?? $.model.catalogue
    }),
    SaveFailed: ($, { status, field, message, current }) =>
      status === 409
        // A conflict means another write is the saved document; adopt it.
        ? $.evolve({ doc: current, docRev: current.rev, status: "conflict", field, message })
        // Any other failure still keeps the last saved document as `doc`, so
        // Reset returns to what is actually saved; the server rev (when the
        // response carries one) is kept for the next If-Match.
        : $.evolve({ doc: $.model.doc, docRev: current.rev, status: "error", field, message })
  },
  view: (h, model) => {
    const rows = model.page === "context" ? contextRows(model.draft.context) : rolesRows(model.draft.roles, model.catalogue)
    const noWindow = model.windowTokens === null
    // The section switch itself stays live; everything it governs turns disabled.
    const disabledFor = (row: SettingsRow): boolean => {
      if (row.kind === "switch") return switchDisabled(model, row.path)
      if (row.kind === "eyebrow" || row.kind === "note" || row.kind === "value") return false
      const path = row.path
      return sectionOff(model.draft, path) || (path.startsWith("context.prune.") && noWindow)
    }
    const issueIndex = model.field === null ? -1 : rows.findIndex((row) => "path" in row && row.path === model.field)
    const labelColor = (disabled: boolean): string => disabled ? PLACEHOLDER : INK
    const labelled = (label: string, sub: string | undefined, disabled: boolean) =>
      h.div.style({ display: "flex", flexDirection: "column", gap: "2px" }).children(
        h.div.style({ ...LABEL, color: labelColor(disabled) }).children(label),
        ...(sub === undefined ? [] : [h.div.style({ ...SUB, color: labelColor(disabled) }).children(sub)])
      )
    // The board's select trigger look (13RS-0): md 30, 6px radius, the field
    // hairline, the drawn chevron, white ground. Disabled takes the board's
    // disabled recipe (surface fill, line-rule edge, placeholder text); an
    // invalid row takes the danger edge. The page never writes a literal.
    const selectLook = (inert: boolean, invalid: boolean, open: boolean, empty: boolean) => ({
      ...CONTROL,
      minWidth: CONTROL_WIDTH,
      maxWidth: "100%",
      gap: "8px",
      justifyContent: "space-between",
      paddingInline: "10px",
      // The enabled, closed ground and its hover live in the recipe sheet
      // (.router-select-trigger), because a <button> has no white UA ground;
      // the disabled and open grounds are inline state.
      ...(inert
        ? { background: "var(--color-surface)", borderColor: "var(--color-line-rule)" }
        : open
          ? { background: "var(--color-subtle)", borderColor: "var(--color-line-field)" }
          : { borderColor: "var(--color-line-field)" }),
      ...(invalid ? { borderColor: "var(--color-danger)" } : {}),
      // An unset value reads as the placeholder inside the control, as it did
      // in the native select's "choose" option (board 13RS-0, invalid/disabled).
      color: inert || empty ? PLACEHOLDER : INK,
      cursor: inert ? "not-allowed" : "pointer"
    })
    const numberLook = (inert: boolean, invalid: boolean) => ({
      width: CONTROL_WIDTH,
      height: "var(--container-control-md)",
      boxSizing: "border-box",
      margin: "0",
      paddingInline: "10px",
      textAlign: "right",
      fontFamily: MONO,
      fontSize: "var(--text-meta)",
      lineHeight: "var(--leading-meta)",
      color: inert ? "var(--color-disabled)" : INK,
      ...(inert ? { background: "var(--color-surface)" } : {}),
      borderStyle: "solid",
      borderWidth: "1px",
      borderRadius: "var(--radius-input)",
      borderColor: invalid ? "var(--color-danger)" : inert ? "var(--color-line-rule)" : "var(--color-line-field)"
    })
    const render = (row: SettingsRow, disabled: boolean): any => {
      // Run 34 P4 (F-34-12): the one error role is attached to the control it
      // names — aria-invalid plus aria-describedby pointing at the error line.
      const rowPath = "path" in row ? row.path : null
      const rowInvalid = rowPath !== null && model.field === rowPath
      const errorId = rowPath === null ? "" : "router-field-error-" + rowPath.replace(/[^A-Za-z0-9_-]/g, "-")
      if (row.kind === "eyebrow") {
        // The block label: it sits above its panel, inside the block (13RT-0).
        return h.div.class("router-settings-label").children(row.text)
      }
      if (row.kind === "note") {
        return h.div.style({ fontFamily: SANS, fontSize: "var(--type-caption-size)", lineHeight: "150%", color: NOTE, paddingBlock: "8px" }).children(row.text)
      }
      if (row.kind === "value") {
        return h.div.style(ROWBAR).children(
          labelled(row.label, row.sub, false),
          h.div.style({ marginLeft: "auto", fontFamily: MONO, fontSize: "var(--type-caption-size)", color: INK }).children(row.value)
        )
      }
      if (row.kind === "chips") {
        return h.div.style({ display: "flex", flexWrap: "wrap", gap: "4px", paddingBlock: "6px" }).children(
          ...row.values.map((tool) =>
            h.span.attr("data-tool", tool).style({ display: "inline-flex", alignItems: "center", background: "var(--subtle)", color: labelColor(disabled), border: "1px solid " + HAIRLINE, borderRadius: "var(--radius-chip)", padding: "2px 6px", fontFamily: MONO, fontSize: "var(--type-mono-meta-size)", lineHeight: "var(--type-mono-meta-line)" }).children(tool)
          )
        )
      }
      if (row.kind === "switch") {
        // Kit Switch: role=switch + aria-checked, the board's track and knob
        // (line-panel track, line-field border, surface knob; ink track when
        // on; surface track and disabled knob when inert).
        const inert = disabled || row.editable === false
        return h.div.style(ROWBAR).children(
          labelled(row.label, undefined, inert),
          Switch(h, {
            props: { checked: row.value, disabled: inert },
            onToggle: ({ checked }) => SettingsMessage.Toggled({ path: row.path, value: checked }),
            view: (parts) =>
              parts.root(h.button
                .attr("aria-label", row.label)
                .attr("data-control", row.path)
                .attr("aria-invalid", rowInvalid ? "true" : undefined)
                .attr("aria-describedby", rowInvalid ? errorId : undefined)
                .style({
                  marginLeft: "auto",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: row.value ? "flex-end" : "flex-start",
                  width: "32px",
                  height: "18px",
                  padding: "0 2px",
                  boxSizing: "border-box",
                  borderRadius: "var(--radius-pill)",
                  borderStyle: "solid",
                  borderWidth: "1px",
                  borderColor: "var(--color-line-field)",
                  background: inert ? "var(--color-surface)" : row.value ? INK : "var(--color-line-panel)",
                  cursor: inert ? "not-allowed" : "pointer"
                })
              ).children(
                parts.thumb(h.span.style({
                  display: "block",
                  width: "12px",
                  height: "12px",
                  borderRadius: "var(--radius-round)",
                  background: inert ? "var(--color-disabled)" : "var(--color-surface)"
                }))
              )
          })
        )
      }
      if (row.kind === "select") {
        // Kit Select: one grammar for every choice row (Context choices, the
        // role models and the fallback slots). It owns the ARIA, focus,
        // placement, typeahead and dismissal; the page owns open and value.
        const inert = disabled || row.editable === false
        const invalid = rowInvalid
        const open = model.openSelect === row.path
        const items = row.options.map((option) => ({
          value: option,
          label: option === "" ? (row.placeholder ?? "choose") : option
        }))
        return Select(h, {
          key: row.path,
          props: {
            open,
            value: row.value,
            items,
            placeholder: row.placeholder ?? "choose",
            disabled: inert,
            modal: false,
            alignItemWithTrigger: false,
            side: "bottom",
            align: "end",
            sideOffset: 4
          },
          onEmit: {
            RequestedOpen: () => SettingsMessage.RequestedOpenSelect({ path: row.path }),
            RequestedClose: () => SettingsMessage.RequestedCloseSelect({ path: row.path }),
            Picked: ({ value }) => SettingsMessage.PickedOption({ path: row.path, value: String(value ?? "") }),
            Settled: () => undefined
          },
          view: (select) => h.div.style(ROWBAR).children(
            h.div.style({ display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" }).children(
              select.label(h.div.style({ ...LABEL, color: labelColor(inert) })).children(row.label),
              ...(row.sub === undefined ? [] : [h.div.style({ ...SUB, color: labelColor(inert) }).children(row.sub)])
            ),
            h.div.style({ marginLeft: "auto", display: "flex", alignItems: "center" }).children(
              select.trigger(h.button
                .class("router-select-trigger")
                .attr("data-control", row.path)
                .attr("aria-invalid", invalid ? "true" : undefined)
                .attr("aria-describedby", invalid ? errorId : undefined)
                .style(selectLook(inert, invalid, open, row.value === ""))
              ).children(
                select.value(h.span.style({ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })),
                select.icon(h.span.style({ display: "inline-flex", flexShrink: "0" })).children(chevron(h))
              ),
              // A manual popover in the top layer: reset the UA's popover box
              // and style the popup, not the positioner (kit Select docs).
              select.positioner(h.div.style({ margin: "0", padding: "0", border: "none", background: "transparent", overflow: "visible" })).children(
                select.popup(h.div
                  .attr("data-select-popup", row.path)
                  .style({
                    minWidth: "var(--anchor-width, " + CONTROL_WIDTH + ")",
                    maxHeight: "260px",
                    overflowY: "auto",
                    padding: "4px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                    background: "var(--color-bg)",
                    border: "1px solid var(--color-line-panel)",
                    borderRadius: "var(--radius-input)",
                    boxShadow: "var(--elevation-popover)"
                  })
                ).children(
                  ...items.map((item) =>
                    select.item({
                      element: h.div
                        .class("router-interactive")
                        .attr("data-control", row.path + ":" + item.value)
                        .attr("data-option", item.value)
                        .style({
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "4px 8px",
                          borderRadius: "var(--radius-chip)",
                          fontFamily: SANS,
                          fontSize: "var(--text-label)",
                          lineHeight: "var(--leading-label)",
                          color: item.value === row.value ? INK : "var(--color-body)",
                          ...(item.value === row.value ? { background: "var(--color-subtle)" } : {}),
                          cursor: "pointer"
                        }),
                      value: item.value
                    }).children(
                      select.itemText(h.div.style({ flex: "1 1 auto" })).children(item.label),
                      select.itemIndicator({
                        element: h.span.style({ color: INK, fontFamily: MONO }),
                        value: item.value
                      })?.children("✓")
                    )
                  )
                )
              )
            )
          )
        })
      }
      if (row.kind === "number") {
        // Kit NumberField wrapping the kit Field: the Field names the input
        // (label for / id), carries the invalid state and owns the row error,
        // so the page writes no aria wiring. NumberField keeps the text being
        // typed, formats the value and owns the stepping; the page still writes
        // the draft on each step, and the domain validators decide what saves.
        const invalid = model.field === row.path
        return NumberField(h, {
          key: row.path,
          props: { value: row.value, disabled, format: { useGrouping: false } },
          onEmit: {
            Updated: ({ value }) => SettingsMessage.ChangedNumber({ path: row.path, value: value ?? 0 }),
            Committed: () => undefined
          },
          view: (numberField) => Field(h, {
            props: { disabled, invalid: invalid ? true : undefined },
            view: (field) => {
              // The footer is the one live region for an invalid draft, so the
              // row message drops the Field error's alert role (chained after
              // the part, which is what wins).
              const shown = invalid && model.message !== null
                ? field.error(h.div.class("router-field-error").attr("data-field", row.path))
                : undefined
              const errorNode = shown === undefined ? undefined : shown.attr("role", undefined)
              return h.div.children(
                h.div.style(ROWBAR).children(
                  field.label(h.label.style({ ...LABEL, color: labelColor(disabled) })).children(row.label),
                  numberField.root(h.div.style({ marginLeft: "auto", display: "inline-flex", alignItems: "center", height: "var(--container-control-md)" })).children(
                    numberField.group(h.div.style({ display: "inline-flex", alignItems: "center" })).children(
                      numberField.input(
                        field.control(h.input)
                          .attr("role", "spinbutton")
                          .attr("aria-valuenow", String(row.value))
                          .attr("data-control", row.path)
                          .style(numberLook(disabled, invalid))
                      )
                    )
                  )
                ),
                ...(errorNode === undefined ? [] : [errorNode.children(model.message)])
              )
            }
          })
        })
      }
      if (row.kind === "slider") {
        // Kit Slider: the board's 4px rule track with the ink fill and the
        // 14px ring thumb; the native input it lays in the thumb keeps focus,
        // the keys and aria-valuenow. The numeric label stays T6 mono.
        const inert = disabled || row.editable === false
        const role = row.path.split(".")[1] ?? ""
        return Slider(h, {
          key: row.path,
          props: { value: row.value, min: 0, max: 100, step: 1, largeStep: 10, disabled: inert },
          onEmit: {
            Moved: ({ value }) => SettingsMessage.ChangedNumber({
              path: row.path,
              value: typeof value === "number" ? value : Number(value[0] ?? 0)
            }),
            Committed: () => undefined
          },
          view: (slider) => h.div.style(ROWBAR).children(
            labelled(row.label, row.sub, inert),
            slider.root(h.div.style({ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "8px", width: "200px", maxWidth: "100%" })).children(
              slider.control(h.div.style({
                position: "relative",
                flex: "1 1 auto",
                height: "14px",
                display: "flex",
                alignItems: "center",
                cursor: inert ? "not-allowed" : "pointer",
                touchAction: "none"
              })).children(
                slider.track(h.div.style({ position: "relative", width: "100%", height: "4px", borderRadius: "var(--radius-pill)", background: "var(--color-line-rule)" })).children(
                  slider.indicator(h.div.style({
                    position: "absolute",
                    left: "0",
                    top: "0",
                    height: "4px",
                    width: "var(--slider-indicator-size, 0%)",
                    borderRadius: "var(--radius-pill)",
                    background: inert ? "var(--color-disabled)" : "var(--color-ink)"
                  })),
                  slider.thumb({
                    element: h.div.class("router-slider-thumb").style({
                      position: "absolute",
                      top: "-5px",
                      left: "calc(var(--slider-thumb-position, 0%) - 7px)",
                      width: "14px",
                      height: "14px",
                      boxSizing: "border-box",
                      borderRadius: "var(--radius-round)",
                      borderStyle: "solid",
                      borderWidth: "2px",
                      borderColor: inert ? "var(--color-disabled)" : INK,
                      background: "var(--color-bg)",
                      cursor: inert ? "not-allowed" : "grab"
                    }),
                    input: h.input
                      .attr("aria-label", row.label + " " + role)
                      .attr("data-control", row.path)
                      .attr("data-floor", role)
                      .attr("aria-invalid", rowInvalid ? "true" : undefined)
                      .attr("aria-describedby", rowInvalid ? errorId : undefined)
                  })
                )
              ),
              h.span.style({
                fontFamily: MONO,
                fontSize: "var(--text-meta)",
                lineHeight: "var(--leading-meta)",
                color: labelColor(inert),
                minWidth: "52px",
                textAlign: "right"
              }).children(String(row.value) + " tps")
            )
          )
        })
      }
      const role = row.path.split(".")[1] ?? ""
      const ariaLabel = row.path.startsWith("roles.") ? row.label + " " + role : row.label
      const opensEditor = row.path === "context.toolSubset.tools"
      const inert = disabled || row.editable === false
      return h.button.attr("type", "button").attr("aria-label", ariaLabel).attr("data-control", row.path).attr("aria-invalid", rowInvalid ? "true" : undefined).attr("aria-describedby", rowInvalid ? errorId : undefined).disabled(inert)
        .style({ display: "block", width: "100%", textAlign: "left", border: "none", background: "transparent", padding: "10px 0", fontFamily: SANS, fontSize: "var(--type-caption-size)", fontWeight: "500", color: labelColor(inert), cursor: inert ? "default" : "pointer" })
        .on("click", opensEditor ? SettingsMessage.OpenSubsetEditor() : SettingsMessage.ActionPressed({ path: row.path }))
        .children(row.label)
    }
    // Run 34 P3 (F-34-20): the body is one block per section label, and the
    // blocks are the frame's children — the frame's single gap spaces them, no
    // margin here does. The page's state rides a display:contents carrier so a
    // test or DevTools reads it without adding a box between the blocks.
    const blocks: Array<{ label: string | null; children: Array<any> }> = []
    const currentBlock = (): { label: string | null; children: Array<any> } => {
      if (blocks.length === 0) blocks.push({ label: null, children: [] })
      return blocks[blocks.length - 1]!
    }
    rows.forEach((row, index) => {
      const disabled = disabledFor(row)
      if (row.kind === "eyebrow") {
        blocks.push({ label: row.text, children: [] })
        if (row.text === "PRUNE TOOL RESULTS AT APPEND" && noWindow) {
          currentBlock().children.push(h.div.attr("role", "note").style({ fontFamily: SANS, fontSize: "var(--type-caption-size)", lineHeight: "150%", color: NOTE, paddingBlock: "8px" }).children("window unknown — prune stays disabled until the host reports the model window"))
        }
        return
      }
      const block = currentBlock()
      block.children.push(render(row, disabled))
      if (row.kind === "action" && row.path === "context.toolSubset.tools" && model.editor !== null) {
        block.children.push(h.div.attr("data-subset-editor", "").style({ display: "flex", flexDirection: "column", gap: "4px", paddingBlock: "8px" }).children(
          ...KnownTools.map((tool) =>
            h.label.style({ display: "flex", alignItems: "center", gap: "6px", fontFamily: MONO, fontSize: "var(--type-mono-meta-size)", lineHeight: "var(--type-mono-meta-line)", color: INK }).children(
              h.input.attr("type", "checkbox").attr("aria-label", tool).checked(model.editor !== null && model.editor.draft.includes(tool))
                .on("change", ({ checked }) => SettingsMessage.ToggledTool({ tool, checked: Boolean(checked) })),
              h.span.children(tool)
            )
          ),
          h.div.style({ display: "flex", gap: "8px", paddingTop: "4px" }).children(
            h.button.attr("type", "button").style({ height: "26px", paddingInline: "12px", borderRadius: "var(--radius-input)", border: "none", background: INK, color: "var(--bg)", fontFamily: SANS, fontSize: "var(--type-caption-size)", cursor: "pointer" })
              .on("click", SettingsMessage.ApplySubset()).children("Apply"),
            h.button.attr("type", "button").style({ height: "26px", paddingInline: "12px", borderRadius: "var(--radius-input)", border: "1px solid " + HAIRLINE, background: "transparent", color: MUTED, fontFamily: SANS, fontSize: "var(--type-caption-size)", cursor: "pointer" })
              .on("click", SettingsMessage.CancelSubset()).children("Cancel")
          )
        ))
      }
      // The number rows own their error inside the kit Field; every other row
      // keeps the page-level row error (the approved .router-field-error role).
      if (index === issueIndex && model.message !== null && row.kind !== "number") {
        // The same error role as every other surface (F-34-12), with the id the
        // row control points at through aria-describedby.
        const errorPath = "path" in row ? row.path : ""
        const errorId = "router-field-error-" + errorPath.replace(/[^A-Za-z0-9_-]/g, "-")
        block.children.push(h.div.attr("id", errorId).attr("data-field", model.field ?? "").class("router-field-error").style({ paddingBottom: "6px" }).children(model.message))
      }
    })
    const canSave = model.dirty && model.status !== "saving"
    // DEC-34-03: the footer is an action cluster only. No saved/rev/unsaved hint
    // line — the Save control's own aria-disabled state carries it.
    const footerActions = [
      h.button.attr("type", "button").class("router-footer-button").attr("data-control", "settings-reset")
        .on("click", SettingsMessage.ResetDraft()).children("Reset"),
      h.button.attr("type", "button").class("router-footer-button").attr("data-control", "settings-save").attr("data-primary", "true")
        .attr("aria-label", "Save changes").attr("aria-disabled", canSave ? "false" : "true").disabled(model.status === "saving")
        .on("click", SettingsMessage.RequestedSave())
        .children(model.status === "saving" ? "Saving…" : "Save changes")
    ]
    return PageFrame(h, {
      // Both settings tabs mount inside the one frame (F-34-09): the same 1180
      // column, gutter, gap, ground and font as the other five.
      props: { variant: "railless", footer: "actions" },
      slots: {
        content: [
          h.el("style").children(SETTINGS_CSS),
          h.div.class("router-settings")
            .attr("data-settings-page", model.page)
            .attr("data-dirty", String(model.dirty))
            .attr("data-status", model.status)
            .attr("data-rev", String(model.docRev))
            .style({ display: "contents" })
            .children(
              ...blocks.map((entry) => h.div.class("router-settings-block").attr("data-settings-block", "").children(
                ...(entry.label === null ? [] : [h.div.class("router-settings-label").children(entry.label)]),
                h.div.class("router-settings-panel").children(...entry.children)
              )),
              ...(model.message === null
                ? []
                : [
                    h.div.class("router-field-error").attr("role", "alert").style({ paddingBlock: "4px 0" })
                      .children(model.field === null ? model.message : model.field + " — " + model.message)
                  ])
            )
        ],
        footer: footerActions
      }
    })
  }
})