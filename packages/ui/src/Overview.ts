import { Html, HtmlSubscription } from "@effect/ui/html"
import { Command, UiSchema } from "@effect/ui"
import { Effect, Schema } from "effect"
import { MainModelSchema, PolicySchema, mainScopes, project, sentence, scopes, validFloor, type MainModel, type Policy } from "../../domain/src/policy.ts"
import { PageFrame } from "./PageFrame.ts"

const ScopeStyle = `.router-edit-input {
  flex: 1 1 auto;
  font: inherit;
  padding: 4px 8px;
  border: 1px solid var(--stroke);
  border-radius: var(--radius-input);
  background: var(--bg);
  color: var(--ink);
}
.router-scope-chip ui-select { display: inline-flex; width: auto; }
.router-scope-chip ui-select-value { text-transform: lowercase; }
.router-scope-chip ui-select-label {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.router-scope-chip ui-select-trigger,
.router-scope-chip ui-select-trigger > button {
  font: inherit !important;
  padding: 0 !important;
  margin: 0 !important;
  border: 0 !important;
  background: transparent !important;
  height: 24px !important;
  min-height: 0 !important;
  max-height: 24px !important;
  line-height: var(--type-small-line) !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 0 !important;
  color: inherit !important;
  box-shadow: none !important;
}
.router-scope-chip ui-select-value {
  font: inherit !important;
  line-height: var(--type-small-line) !important;
  color: var(--ink) !important;
}
.router-scope-chip ui-select,
.router-scope-chip ui-select-trigger {
  height: 24px !important;
  min-height: 0 !important;
  max-height: 24px !important;
  width: auto !important;
  min-width: 0 !important;
}
.router-scope-chip ui-select-trigger > button {
  width: auto !important;
  min-width: 0 !important;
  justify-content: flex-start !important;
}
.router-scope-chip ui-select-value {
  width: auto !important;
  min-width: 0 !important;
  flex: 0 1 auto !important;
}
.router-scope-chip ui-select-indicator,
.router-scope-chip ui-select-trigger > *:not(button) { display: none !important; }
.router-scope-chip ui-select-trigger > button::after { content: none !important; display: none !important; }
.router-scope-chip ui-select-item-indicator { margin-left: auto; }
.router-scope-chip ui-select-list { display: flex; flex-direction: column; gap: 2px; width: 100%; }
.router-scope-chip ui-select-list > * { display: flex; width: 100%; box-sizing: border-box; justify-content: flex-start; }
.router-scope-chip ui-select-content {
  width: 360px;
  height: auto;
  overflow: visible;
  max-width: calc(100vw - 32px);
  padding: 12px 16px;
  background: var(--bg);
  border: 1px solid var(--stroke);
  border-radius: var(--radius-card);
  box-shadow: 0 18px 44px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06);
  color: var(--ink);
}
.router-scope-chip ui-select-list {
  display: flex;
  gap: 2px;
  padding: 2px;
  background: var(--subtle);
  border-radius: var(--radius-chip);
}
.router-scope-chip ui-select-item {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border-radius: var(--radius-chip);
  border: 1px solid transparent;
  font-size: var(--type-meta-size); line-height: var(--type-meta-line);
  color: var(--muted-label-2);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.router-scope-chip ui-select-item[data-highlighted],
.router-scope-chip ui-select-item[data-selected] {
  background: var(--bg);
  color: var(--ink);
  border: 1px solid var(--stroke);
  box-shadow: none;
}
.router-scope-help {
  margin-top: 8px;
  padding: 2px 2px 0;
  max-width: 100%;
  font-size: var(--type-mono-meta-size); line-height: var(--type-mono-meta-line);
  color: var(--muted);
  white-space: normal;
  overflow-wrap: anywhere;
  overflow: visible;
}
`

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

export const ModelSelect = Html.customElement({
  tag: "ui-select",
  properties: {
    items: Schema.Array(Schema.Struct({ value: Schema.String, label: Schema.String })),
    value: Schema.NullOr(Schema.String)
  },
  events: {
    valuechange: Schema.Struct({ value: Schema.NullOr(Schema.String) })
  }
})

const OverviewViewSchema = Schema.NullOr(
  Schema.Struct({
    headroom: Schema.Struct({
      used: Schema.NullOr(Schema.Number),
      atFloor: Schema.NullOr(Schema.Number),
      engineMax: Schema.NullOr(Schema.Number)
    }),
    recent: Schema.Array(
      Schema.Struct({
        at: Schema.String,
        requestId: Schema.String,
        decision: Schema.String,
        gate: Schema.NullOr(Schema.String),
        model: Schema.String
      })
    ),
    staleAt: Schema.NullOr(Schema.String),
    fetchedAt: Schema.optional(Schema.NullOr(Schema.String))
  })
)

export const OverviewMessage = UiSchema.TaggedEnum({
  CommittedScope: { scope: ScopeSchema },
  PickedOption: { key: Schema.String, value: Schema.String },
  OpenEditor: { key: Schema.String, value: Schema.String },
  CloseEditor: {},
  SetDraft: { value: Schema.String },
  UseReloadedValue: {},
  ClosedEditorWithEscape: {},
  EditorFocusReturned: {},
  SaveEditor: {},
  PolicySaved: { policy: PolicySchema },
  PolicySaveFailed: {
    key: Schema.String,
    status: Schema.Number,
    policy: Schema.NullOr(PolicySchema),
    field: Schema.NullOr(Schema.String),
    message: Schema.NullOr(Schema.String)
  },
  RefreshedOverview: {
    overview: OverviewViewSchema,
    policy: PolicySchema,
    models: Schema.Array(MainModelSchema),
    policyError: Schema.NullOr(Schema.String),
    buildMismatch: Schema.Boolean
  },
  EditorStateAnnounced: {}
})

export const patchFor = (key: string, value: string, models: ReadonlyArray<MainModel> = []): Record<string, unknown> =>
  key === "floorTps"
    ? { floorTps: Number(value) }
    : key === "mainScope"
      ? { mainScope: value }
      : key === "mainModel"
        ? { mainModel: models.find((model) => model.model === value) ?? null }
        : key === "subagentScope"
          ? { subagentScope: value }
          : {}

// A draft or picked value is checked before SavePolicy dispatches, so an
// invalid value from either path never reaches the write endpoint. The rules
// are imported, not mirrored: validFloor, scopes and mainScopes come from
// packages/domain/src/policy.ts, which imports only effect. The aggregate
// (Policy.aggregate.ts) imports the same module, so there is one definition;
// that file itself is not imported here because it pulls the Alchemy Domain
// runtime and its own Effect copy, which the client build guard rejects.
/** Normalise a floor draft: a numeric value is rounded and clamped to 0..100; non-numeric text is kept verbatim. */
const normaliseFloorDraft = (value: string): string => {
  if (value.trim() === "") return value
  const n = Number(value)
  if (!Number.isFinite(n)) return value
  return String(Math.min(100, Math.max(0, Math.round(n))))
}

/**
 * The value the floor range input renders. The draft stays verbatim in the
 * model (so "abc" is still refused by validation), but a range input cannot
 * display text: a non-numeric draft shows the committed floor, the closest
 * representable position, while the label keeps printing the raw draft.
 */
export const floorSliderValue = (draft: string, committedFloor: number): string => {
  // Number("") is 0, but an empty draft is not a value: treat it (and any
  // whitespace-only draft) as non-numeric and fall back to the committed floor.
  if (draft.trim() !== "") {
    const n = Number(draft)
    if (Number.isFinite(n)) return String(Math.min(100, Math.max(0, Math.round(n))))
  }
  const fallback = Number.isFinite(committedFloor) ? Math.round(committedFloor) : 0
  return String(Math.min(100, Math.max(0, fallback)))
}

/** The refusal for an invalid draft, or null when the draft may be saved. */
const draftError = (key: string, draft: string, models: ReadonlyArray<MainModel>): string | null => {
  if (key === "floorTps") {
    return validFloor(Number(draft)) ? null : "Floor must be a whole number between 0 and 100"
  }
  if (key === "subagentScope") {
    return (scopes as readonly string[]).includes(draft) ? null : "Scope must be local and remote, local only, or remote only"
  }
  if (key === "mainScope") {
    return (mainScopes as readonly string[]).includes(draft) ? null : "Main scope must be local and remote, or remote only"
  }
  if (key === "mainModel") {
    return models.some((model) => model.model === draft) ? null : "Unknown model"
  }
  return null
}

const decodePolicy = (value: unknown): { readonly policy: typeof PolicySchema.Type } | null => {
  try {
    return { policy: Schema.decodeUnknownSync(PolicySchema)(value) }
  } catch {
    return null
  }
}

/** Pure mapping from the policy API response to a message (unit-tested). */
export const saveResult = (key: string, status: number, ok: boolean, body: unknown) => {
  const record = body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null
  if (ok && record !== null && record.ok === true) {
    const decoded = decodePolicy(record.policy)
    if (decoded !== null) return OverviewMessage.PolicySaved({ policy: decoded.policy })
  }
  const conflictPolicy = record !== null && record.conflict === true ? decodePolicy(record.policy) : null
  // The write endpoint answers a rejected value with
  // {"ok":false,"error":{"field":"floorTps","message":"invalid policy value"}}.
  const error =
    record !== null && record.error !== null && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : null
  return OverviewMessage.PolicySaveFailed({
    key,
    status,
    policy: conflictPolicy === null ? null : conflictPolicy.policy,
    field: error !== null && typeof error.field === "string" ? error.field : null,
    message: error !== null && typeof error.message === "string" ? error.message : null
  })
}

/**
 * Announces that the editor closed, naming the chip that opened it. Focus is
 * restored by the shell, which owns the document: the page cannot reach an
 * element by itself, and a page-local Html.ref does not resolve for a chip
 * rendered inside an array (Run 17, F-17-01).
 */
export const AnnounceEditorClosed = Command.make(
  "AnnounceEditorClosed",
  { args: { key: Schema.String } },
  ({ key }) =>
    Effect.sync(() => {
      const scope = globalThis as {
        document?: { dispatchEvent?: (event: unknown) => boolean }
        CustomEvent?: new (type: string, init?: { detail?: unknown }) => unknown
      }
      const Ctor = scope.CustomEvent
      if (typeof scope.document?.dispatchEvent === "function" && Ctor !== undefined) {
        scope.document.dispatchEvent(new Ctor("router:editor-closed", { detail: { key } }))
      }
      return OverviewMessage.EditorFocusReturned()
    })
)

/**
 * Announces whether an editor is open, so the shell can choose a remount (no
 * editor, no draft to lose) or an in-place refresh event (editor open) on
 * Refresh (Run 20, R-20-01).
 */
export const AnnounceEditorState = Command.make(
  "AnnounceEditorState",
  { args: { open: Schema.Boolean } },
  ({ open }) =>
    Effect.sync(() => {
      const scope = globalThis as {
        document?: { dispatchEvent?: (event: unknown) => boolean }
        CustomEvent?: new (type: string, init?: { detail?: unknown }) => unknown
      }
      const Ctor = scope.CustomEvent
      if (typeof scope.document?.dispatchEvent === "function" && Ctor !== undefined) {
        scope.document.dispatchEvent(new Ctor("router:editor-state", { detail: { open } }))
      }
      return OverviewMessage.EditorStateAnnounced()
    })
)

export const SavePolicy = Command.make(
  "SavePolicy",
  { args: { key: Schema.String, value: Schema.String, expectedRev: Schema.Number, models: Schema.Array(MainModelSchema) } },
  ({ key, value, expectedRev, models }) =>
    Effect.gen(function*() {
      const response = yield* Effect.tryPromise({
        try: () =>
          globalThis.fetch("/api/router/policy", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({ expectedRev, patch: patchFor(key, value, models) })
          }),
        catch: () => null
      }).pipe(Effect.orElseSucceed(() => null))
      if (response === null) return saveResult(key, 0, false, null)
      const body = yield* Effect.tryPromise({ try: () => response.json(), catch: () => null }).pipe(
        Effect.orElseSucceed(() => null)
      )
      return saveResult(key, response.status, response.ok, body)
    })
)

const OverviewDef = Html.component({
  name: "Overview",
  props: Schema.Struct({
    initialPolicy: PolicySchema,
    overview: OverviewViewSchema,
    models: Schema.Array(MainModelSchema),
    policyError: Schema.NullOr(Schema.String),
    buildMismatch: Schema.optional(Schema.Boolean)
  }),
  model: Schema.Struct({
    policy: PolicySchema,
    overview: OverviewViewSchema,
    models: Schema.Array(MainModelSchema),
    policyError: Schema.NullOr(Schema.String),
    buildMismatch: Schema.Boolean,
    editor: Schema.NullOr(Schema.Struct({ key: Schema.String, draft: Schema.String })),
    saveError: Schema.NullOr(Schema.String),
    conflict: Schema.NullOr(
      Schema.Struct({ rev: Schema.Number, field: Schema.String, value: Schema.String })
    ),
    pending: Schema.Boolean
  }),
  message: OverviewMessage
})

export const Overview = OverviewDef.make({
  init: ({ props }) => ({
    policy: props.initialPolicy,
    overview: props.overview,
    models: props.models,
    policyError: props.policyError,
    buildMismatch: props.buildMismatch ?? false,
    editor: null,
    saveError: null,
    conflict: null,
    pending: false
  }),
  // Escape closes the open editor (R-17-04); Escape for the settings sheet is
  // handled by the shell, and a page without an editor ignores the key.
  subscriptions: ({ model }) => [
    model.editor !== null &&
      HtmlSubscription.onDocument("keydown", ({ key }) =>
        key === "Escape" ? OverviewMessage.ClosedEditorWithEscape() : undefined
      ),
    // The shell owns the pointer, so an outside click reaches the page as a
    // custom event instead of a document listener with a target (Run 17,
    // R-17-04): the shell dispatches it when a click lands outside the editor.
    model.editor !== null &&
      HtmlSubscription.onCustomEvent("router:close-editor", () => OverviewMessage.CloseEditor()),
    // A Refresh delivers a fresh payload as a document event the shell dispatches
    // (Run 20, R-20-01): the mounted root's props are fixed at mount, so the page
    // re-renders through this message instead of a remount, keeping an open editor.
    // Gated on the open editor: the shell remounts (fresh props) when no editor is
    // open, so this subscription exists only while an editor is open and cannot hold
    // the runtime alive after dispose.
    model.editor !== null &&
      HtmlSubscription.onCustomEvent("router:overview-refreshed", ({ detail }) => {
      const raw = detail as { overview?: unknown; models?: unknown; policyError?: unknown; buildMismatch?: unknown } | null
      if (raw === null || typeof raw !== "object") return undefined
      const overviewRaw = raw.overview
      const policy =
        overviewRaw !== null && typeof overviewRaw === "object"
          ? decodePolicy((overviewRaw as Record<string, unknown>).policy)
          : null
      if (policy === null) return undefined
      let overview: typeof OverviewViewSchema.Type
      try {
        overview = Schema.decodeUnknownSync(OverviewViewSchema)(overviewRaw ?? null)
      } catch {
        overview = null
      }
      let models: ReadonlyArray<MainModel>
      try {
        models = Schema.decodeUnknownSync(Schema.Array(MainModelSchema))(raw.models ?? [])
      } catch {
        models = []
      }
      const policyError = typeof raw.policyError === "string" ? raw.policyError : null
      const buildMismatch = raw.buildMismatch === true
      return OverviewMessage.RefreshedOverview({ overview, policy: policy.policy, models, policyError, buildMismatch })
    })
  ],
  update: {
    CommittedScope: ($, { scope }) =>
      $.model.pending
        ? $.model
        : $.evolve({ saveError: null, pending: true }).run(
            SavePolicy.make({ key: "subagentScope", value: scope, expectedRev: $.model.policy.rev, models: $.model.models })
          ),
    OpenEditor: ($, { key, value }) =>
      $.evolve({ editor: { key, draft: value }, conflict: null }).run(AnnounceEditorState.make({ open: true })),
    PickedOption: ($, { key, value }) => {
      if ($.model.pending) return $.model
      // A pick is validated like a draft: an invalid value never dispatches.
      const invalid = draftError(key, value, $.model.models)
      if (invalid !== null) return $.evolve({ saveError: invalid })
      return $.evolve({ editor: null, saveError: null, pending: true }).run(
        SavePolicy.make({ key, value, expectedRev: $.model.policy.rev, models: $.model.models })
      )
    },
    // Closing the editor returns focus to the chip that opened it (Run 17,
    // R-17-04): the ref belongs to the editable key that was open.
    // A pointer dismissal keeps whatever the user clicked focused; only a
    // keyboard dismissal returns focus to the chip, otherwise the restore would
    // steal focus from the control that closed the editor (F-R4-01).
    CloseEditor: ($) => $.evolve({ editor: null, conflict: null }).run(AnnounceEditorState.make({ open: false })),
    ClosedEditorWithEscape: ($) => {
      const key = $.model.editor?.key
      const next = $.evolve({ editor: null, conflict: null }).run(AnnounceEditorState.make({ open: false }))
      return key === null || key === undefined ? next : next.run(AnnounceEditorClosed.make({ key }))
    },
    EditorFocusReturned: ($) => $.model,
    EditorStateAnnounced: ($) => $.model,
    SetDraft: ($, { value }) => {
      const editor = $.model.editor
      if (editor === null) return $.model
      const draft = editor.key === "floorTps" ? normaliseFloorDraft(value) : value
      return $.evolve({ editor: { ...editor, draft } })
    },
    UseReloadedValue: ($) =>
      $.model.conflict === null || $.model.editor === null
        ? $.model
        : $.evolve({ editor: { ...$.model.editor, draft: $.model.conflict.value }, conflict: null }),
    SaveEditor: ($) => {
      const editor = $.model.editor
      if (editor === null) return $.model
      if ($.model.pending) return $.model
      // An invalid draft never dispatches: the editor stays open with the
      // draft intact and the reason replaces any earlier error.
      const invalid = draftError(editor.key, editor.draft, $.model.models)
      if (invalid !== null) return $.evolve({ saveError: invalid })
      // The editor stays open while the Command runs, so a rejected save
      // leaves the user's draft in place. PolicySaved closes it.
      return $.evolve({ saveError: null, pending: true }).run(
        SavePolicy.make({ key: editor.key, value: editor.draft, expectedRev: $.model.policy.rev, models: $.model.models })
      )
    },
    PolicySaved: ($, { policy }) =>
      $.evolve({ editor: null, policy, saveError: null, conflict: null, pending: false }).run(
        AnnounceEditorState.make({ open: false })
      ),
    PolicySaveFailed: ($, { key, status, policy, field, message }) => {
      const isConflict = status === 409 && policy !== null
      return $.evolve({
        // A 409 reloads the latest policy but keeps the editor open so the user
        // can review the reloaded value; other failures leave the draft intact.
        ...(policy === null ? {} : { policy }),
        conflict:
          isConflict && policy !== null
            ? { rev: policy.rev, field: key, value: String((policy as Record<string, unknown>)[key] ?? "") }
            : null,
        pending: false,
        saveError:
          status === 409
            ? policy === null
              ? "Policy changed elsewhere — reopen the editor"
              : "Policy changed elsewhere — the latest policy has been loaded"
            : status === 0
              ? "Could not reach the policy API"
              : message !== null && message !== ""
                ? $.model.buildMismatch && message === "invalid policy value"
                  ? "Host build differs from client build — restart DSH"
                  : message
                : field !== null
                  ? "Could not save " + field + " (status " + status + ")"
                  : "Could not save " + key + " (status " + status + ")"
      })
    },
    RefreshedOverview: ($, { overview, policy, models, policyError, buildMismatch }) =>
      $.evolve({ overview, policy, models, policyError, buildMismatch })
  },
  view: (h, model) => {
    const fragments = project(model.policy, { editableKeys: ["subagentScope"] })
    const statements = new Map<number, typeof fragments>()
    for (const fragment of fragments) {
      const current = statements.get(fragment.statement) ?? []
      statements.set(fragment.statement, [...current, fragment])
    }
    const editorStatement =
      model.editor === null
        ? -1
        : ([...statements.entries()].find(([, parts]) =>
            parts.some((fragment) => fragment.kind === "chip" && fragment.key === model.editor?.key)
          )?.[0] ?? -1)
    const floorTps = model.policy.floorTps
    const floorLeft = Math.min(100, Math.max(0, floorTps)) + "%"
    const overview = model.overview
    const headroom = overview === null ? null : overview.headroom
    const recent = overview === null ? [] : overview.recent
    // staleAt is a freshness deadline: data is stale only once fetchedAt is past it.
    const stale =
      overview !== null &&
      overview.staleAt !== null &&
      overview.fetchedAt !== null &&
      overview.fetchedAt !== undefined &&
      Date.parse(overview.fetchedAt) > Date.parse(overview.staleAt)
  const editorOverlay = model.editor === null
    ? null
    : h.div
            .class("router-editor-popover")
            .attr("data-router-editor", "")
            .style({
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              width: "320px",
              position: "absolute",
              top: "calc(100% - 6px)",
              left: "0",
              zIndex: "20",
              margin: "0",
              maxWidth: "calc(100vw - 48px)",
              padding: "10px",
              background: "var(--bg)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-popover)",
              boxShadow: "0 18px 44px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06)",
              fontFamily: "var(--font-prose)",
              fontSize: "var(--type-meta-size)", lineHeight: "var(--type-meta-line)",
              color: "var(--ink)"
            })
            .children(
              h.div
                .style({
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 2px 2px"
                })
                .children(
                  h.span.style({
                    fontFamily: "var(--font-mono)",
                    fontSize: "var(--type-mono-fine-size)",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "var(--muted)"
                  }).children(
                    model.editor.key === "floorTps"
                      ? "Floor"
                      : model.editor.key === "mainScope"
                        ? "Main scope"
                        : "Main model"
                  ),
                  h.button
                    .style({
                      border: "0",
                      background: "transparent",
                      color: "var(--muted)",
                      font: "inherit",
                      fontSize: "var(--type-body-size)", lineHeight: "var(--type-body-line)",
                      cursor: "pointer",
                      // 24x24 minimum target (Run 17, R-17-02)
                      minWidth: "24px",
                      minHeight: "24px",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "0 2px"
                    })
                    .attr("type", "button")
                    .attr("aria-label", "Close editor")
                    .on("click", OverviewMessage.CloseEditor())
                    .children("×")
                ),
              ...(model.conflict === null
                ? []
                : [
                    h.div
                      .class("router-conflict-notice")
                      .style({
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        padding: "4px 6px",
                        borderRadius: "var(--radius-input)",
                        border: "1px solid var(--line)",
                        background: "var(--subtle)",
                        fontSize: "var(--type-meta-size)", lineHeight: "var(--type-meta-line)",
                        color: "var(--ink)"
                      })
                      .children(
                        h.span(
                          "Policy changed (rev " + model.conflict.rev + ") — use the reloaded value?"
                        ),
                        h.button
                          .style({
                            font: "inherit",
                            padding: "2px 8px",
                            borderRadius: "var(--radius-input)",
                            border: "1px solid var(--ink)",
                            background: "var(--ink)",
                            color: "var(--bg)",
                            cursor: "pointer",
                            whiteSpace: "nowrap"
                          })
                          .attr("type", "button")
                          .on("click", OverviewMessage.UseReloadedValue())
                          .children("Use " + model.conflict.value)
                      )
                  ]),
              ...([
                      h.div.style({ display: "flex", alignItems: "center", gap: "10px" }).children(
                        h.input
                          .attr("type", "range")
                          .attr("min", "0")
                          .attr("max", "100")
                          .attr("aria-label", "Edit floorTps")
                          .value(floorSliderValue(model.editor.draft, model.policy.floorTps))
                          // 24px minimum target height (Run 17, R-17-02)
                          .style({ flex: "1 1 auto", minHeight: "24px", accentColor: "var(--ink)" })
                          .on("input", ({ value }) => OverviewMessage.SetDraft({ value: String(value ?? "0") })),
                        h.span.style({
                          fontFamily: "var(--font-mono)",
                          fontSize: "var(--type-meta-size)",
                          minWidth: "52px",
                          textAlign: "right"
                        }).children(model.editor.draft + " tps")
                      ),
                      h.div.style({ display: "flex", gap: "8px", paddingTop: "2px" }).children(
                        h.button
                          .style({
                            font: "inherit",
                            padding: "4px 10px",
                            borderRadius: "var(--radius-input)",
                            border: "1px solid var(--ink)",
                            background: "var(--ink)",
                            color: "var(--bg)",
                            cursor: "pointer"
                          })
                          .attr("type", "button")
                          .on("click", OverviewMessage.SaveEditor())
                          .children("Save"),
                        h.button
                          .style({
                            font: "inherit",
                            padding: "4px 10px",
                            borderRadius: "var(--radius-input)",
                            border: "1px solid var(--stroke)",
                            background: "var(--bg)",
                            color: "var(--ink)",
                            cursor: "pointer"
                          })
                          .attr("type", "button")
                          .on("click", OverviewMessage.CloseEditor())
                          .children("Cancel")
                      )
                    ]),
              model.policyError === null
                ? null
                : h.span.style({ color: "var(--danger)", fontSize: "var(--type-meta-size)" }).children(model.policyError)
            )
    return PageFrame(h, {
      props: {
        variant: "railless",
        footer: { left: "router policy", right: "read-only · seven tabs" }
      },
      slots: { content:
        h.div.class("router-overview").style({ position: "relative", fontFamily: "var(--font-prose)", color: "var(--ink)" }).children(
          h.el("style").children(ScopeStyle),
      h.div
        .style({
          display: "flex",
          alignItems: "center",
          gap: "8px",
          margin: "0 0 12px",
          fontFamily: "var(--font-mono)",
          fontSize: "var(--type-mono-meta-size)",
          lineHeight: "var(--type-mono-meta-line)",
          color: "var(--muted)"
        })
        .children(stale ? "STALE · showing last known" : "LIVE"),
      ...(model.saveError === null
        ? []
        : [
            h.div
              .class("router-save-error")
              .attr("role", "alert")
              .attr("aria-live", "polite")
              .style({ color: "var(--danger)", fontSize: "var(--type-meta-size)", lineHeight: "var(--type-meta-line)", margin: "0 0 10px" })
              .children(model.saveError)
          ]),
      ...[...statements.entries()].map(([statement, parts]) =>
        h.div.class("router-statement").style({ position: "relative", fontSize: "var(--type-sentence-size)", lineHeight: "var(--type-sentence-line)", letterSpacing: "-0.012em", margin: "0 0 6px", color: "var(--ink)", maxWidth: "752px", fontFamily: "var(--font-prose)" }).children(
          ...parts.map((fragment) => {
            if (fragment.kind === "text") return h.span(fragment.text)
            if (fragment.kind === "chip" && fragment.key === "subagentScope" && fragment.editable) {
              return h.span.class("router-scope-chip").style({ display: "inline-flex", alignItems: "center", verticalAlign: "baseline", background: "var(--bg)", border: "1px solid var(--stroke)", borderRadius: "var(--radius-chip)", padding: "0 7px", height: "26px", boxSizing: "border-box", gap: "4px", fontSize: "var(--type-small-size)", lineHeight: "var(--type-small-line)", fontFamily: "var(--font-mono)", whiteSpace: "nowrap" }).children(
                ScopeSelect(h)
                  .attr("aria-label", "Subagent scope")
                  .style({ display: "inline-flex", font: "inherit" })
                  .children(
                    h.el("ui-select-label").children("Subagent scope")
                  )
                  .items([
                    { value: "localAndRemote", label: "Local and remote models" },
                    { value: "localOnly", label: "Local models only" },
                    { value: "remoteOnly", label: "Remote models only" }
                  ])
                  .value(model.policy.subagentScope)
                  .on("valuechange", ({ value }) =>
                    value === null ? undefined : OverviewMessage.CommittedScope({ scope: value })
                  )
                  .children(
                    h.el("ui-select-trigger").children(
                      h.button
                        .style({ font: "inherit", color: "inherit", background: "transparent", border: "0", padding: "0", cursor: "pointer", fontFamily: "var(--font-mono)" })
                        .attr("type", "button")
                        .attr("aria-label", "Subagent scope")
                        .children(
                          h.el("ui-select-value"),
                          h.span.style({ marginLeft: "5px", fontSize: "var(--type-mono-fine-size)", lineHeight: "1", color: "var(--muted)" }).children("▾")
                        )
                    ),
                    h.el("ui-select-content").children(
                      h.el("ui-select-empty").children("No matching scope."),
                      h.el("ui-select-list"),
                      h.div.class("router-scope-help").children("Subagent tasks start on the local pool and escalate to remote when the local model runs slower than the floor.")
                    ),
                    h.el("template").children(
                      h.el("ui-select-item").children(
                        h.el("ui-select-item-indicator").children("✓")
                      )
                    )
                  )
              )
            }
            if (fragment.kind === "chip" && fragment.key === "mainScope") {
              return h.span.class("router-scope-chip").style({ display: "inline-flex", alignItems: "center", verticalAlign: "baseline", background: "var(--bg)", border: "1px solid var(--stroke)", borderRadius: "var(--radius-chip)", padding: "0 7px", height: "26px", boxSizing: "border-box", gap: "4px", fontSize: "var(--type-small-size)", lineHeight: "var(--type-small-line)", fontFamily: "var(--font-mono)", whiteSpace: "nowrap" }).children(
                ScopeSelect(h)
                  .attr("aria-label", "Main scope")
                  .style({ display: "inline-flex", font: "inherit" })
                  .children(
                    h.el("ui-select-label").children("Main scope")
                  )
                  .items([
                    { value: "localAndRemote", label: "Local and remote" },
                    { value: "remoteOnly", label: "Remote models only" }
                  ])
                  .value(model.policy.mainScope as "localAndRemote" | "remoteOnly")
                  .on("valuechange", ({ value }) => value === null ? undefined : OverviewMessage.PickedOption({ key: "mainScope", value }))
                  .children(
                    h.el("ui-select-trigger").children(
                      h.button
                        .style({ font: "inherit", color: "inherit", background: "transparent", border: "0", padding: "0", cursor: "pointer", fontFamily: "var(--font-mono)" })
                        .attr("type", "button")
                        .attr("aria-label", "Main scope")
                        .children(h.el("ui-select-value"), h.span.style({ marginLeft: "5px", fontSize: "var(--type-mono-fine-size)", lineHeight: "1", color: "var(--muted)" }).children("▾"))
                    ),
                    h.el("ui-select-content").children(
                      h.el("ui-select-empty").children("No matching scope."),
                      h.el("ui-select-list")
                    ),
                    h.el("template").children(
                      h.el("ui-select-item").children(
                        h.el("ui-select-item-indicator").children("✓")
                      )
                    )
                  )
              )
            }
            if (fragment.kind === "chip" && fragment.key === "mainModel") {
              // A null (or unresolved legacy) mainModel must read "no model selected",
              // never a blank pill: the ui-select-value placeholder carries the domain
              // fallback and the chip turns the danger colour so a choice is required
              // unmistakably (R-23-02 / R-23-05 null path).
              // Run 30 (DEC-30-04): suppress that danger state ONLY when the
              // host/client build differs — the null is then a decode artifact of
              // the skew, not a choice-required state. The real null case (a
              // matching host) stays exactly as it is.
              const needsChoice = model.policy.mainModel === null && !model.buildMismatch
              return h.span.class("router-scope-chip").style({ display: "inline-flex", alignItems: "center", verticalAlign: "baseline", background: "var(--bg)", border: "1px solid " + (needsChoice ? "var(--danger)" : "var(--stroke)"), borderRadius: "var(--radius-chip)", padding: "0 7px", height: "26px", boxSizing: "border-box", gap: "4px", fontSize: "var(--type-small-size)", lineHeight: "var(--type-small-line)", fontFamily: "var(--font-mono)", whiteSpace: "nowrap", color: needsChoice ? "var(--danger)" : "inherit" }).children(
                ModelSelect(h)
                  .attr("aria-label", "Main model")
                  .style({ display: "inline-flex", font: "inherit" })
                  .children(
                    h.el("ui-select-label").children("Main model")
                  )
                  .items(model.models.map((entry) => ({ value: entry.model, label: entry.label })))
                  .value(model.policy.mainModel?.model ?? "")
                  .on("valuechange", ({ value }) => value === null ? undefined : OverviewMessage.PickedOption({ key: "mainModel", value }))
                  .children(
                    h.el("ui-select-trigger").children(
                      h.button
                        .style({ font: "inherit", color: "inherit", background: "transparent", border: "0", padding: "0", cursor: "pointer", fontFamily: "var(--font-mono)" })
                        .attr("type", "button")
                        .attr("aria-label", "Main model")
                        .children(h.el("ui-select-value").children(...(needsChoice ? ["no model selected"] : [])), h.span.style({ marginLeft: "5px", fontSize: "var(--type-mono-fine-size)", lineHeight: "1", color: "var(--muted)" }).children("▾"))
                    ),
                    h.el("ui-select-content").children(
                      h.el("ui-select-empty").children("No matching model."),
                      h.el("ui-select-list")
                    ),
                    h.el("template").children(
                      h.el("ui-select-item").children(
                        h.el("ui-select-item-indicator").children("✓")
                      )
                    )
                  )
              )
            }
            if (!fragment.editable) {
              // Every chip maps to one policy key; clicking opens its editor.
              return h.button
                .class("router-chip")
                .attr("type", "button")
                .attr("aria-label", "Edit " + fragment.key)
                .style({ display: "inline-flex", alignItems: "center", gap: "4px", background: "var(--bg)", color: "var(--ink)", border: "1px solid var(--stroke)", borderRadius: "var(--radius-chip)", padding: "0 7px", height: "26px", boxSizing: "border-box", fontSize: "var(--type-small-size)", lineHeight: "var(--type-small-line)", fontFamily: "var(--font-mono)", whiteSpace: "nowrap", cursor: "pointer" })
                .on("click", OverviewMessage.OpenEditor({ key: fragment.key, value: String(model.policy[fragment.key] ?? "") }))
                .children(
                  fragment.text,
                  h.span.style({ fontSize: "var(--type-mono-fine-size)", lineHeight: "1", color: "var(--muted)" }).children("▾")
                )
            }
            // Focus return is done by the shell, not by a page-local ref: a ref
            // on a chip rendered inside an array never resolved (F-17-01).
            const chip = h.button
              .class("router-chip")
              .attr("type", "button")
              .attr("aria-label", "Edit " + fragment.key)
              .style({ display: "inline-flex", alignItems: "center", gap: "4px", background: "var(--bg)", color: "var(--ink)", border: "1px solid var(--stroke)", borderRadius: "var(--radius-chip)", padding: "0 7px", height: "26px", boxSizing: "border-box", fontSize: "var(--type-small-size)", lineHeight: "var(--type-small-line)", fontFamily: "var(--font-mono)", whiteSpace: "nowrap", cursor: "pointer" })
              .on("click", OverviewMessage.OpenEditor({ key: fragment.key, value: String(model.policy[fragment.key] ?? "") }))
            return chip
              .children(
                fragment.text,
                h.span.style({ fontSize: "var(--type-mono-fine-size)", lineHeight: "1", color: "var(--muted)" }).children("▾")
              )
          }),
          ...(statement === editorStatement && editorOverlay !== null ? [editorOverlay] : []),
        )
      ),
      h.div.style({ borderTop: "1px solid var(--line)", margin: "28px 0 16px" }).children(),
      h.p.style({ fontSize: "var(--type-body-size)", lineHeight: "var(--type-body-line)", fontFamily: "var(--font-prose)", color: "var(--body)", margin: "0 0 24px", maxWidth: "840px" }).children("Subagents start on the local pool and escalate to remote when the local model is slower than the threshold. Main agents always run remote."),
      h.div.style({ display: "flex", alignItems: "center", gap: "16px", margin: "0 0 8px", maxWidth: "840px" }).children(
        h.span.style({ fontSize: "var(--type-meta-size)", lineHeight: "var(--type-meta-line)", color: "var(--muted)", fontFamily: "var(--font-mono)" }).children("0"),
        h.div.style({ flex: "1", position: "relative", height: "18px" }).children(
          h.div.style({ position: "absolute", left: "0", right: "0", top: "8px", height: "1px", background: "var(--ink)" }).children(),
          h.div.style({ position: "absolute", left: floorLeft, top: "4px", width: "9px", height: "9px", borderRadius: "var(--radius-round)", background: "var(--ink)" }).children()
        ),
        h.span.style({ fontSize: "var(--type-meta-size)", lineHeight: "var(--type-meta-line)", color: "var(--muted)", fontFamily: "var(--font-mono)" }).children("100 tps")
      ),
      h.div.style({ display: "flex", justifyContent: "space-between", fontSize: "var(--type-mono-meta-size)", lineHeight: "var(--type-mono-meta-line)", color: "var(--muted)", margin: "0 0 2px", maxWidth: "840px" }).children(
        h.span.children("above " + floorTps + " tps requests stay local — anything slower escalates to remote"),
        h.span.style({ fontFamily: "var(--font-mono)" }).children(floorTps + " TPS FLOOR")
      ),
      h.div.style({ margin: "0 0 24px", fontFamily: "var(--font-mono)", fontSize: "var(--type-mono-meta-size)", lineHeight: "var(--type-mono-meta-line)", color: "var(--muted)", maxWidth: "840px" }).children("at " + floorTps + " tps · a longer context lowers the ceiling"),
      h.div.style({ display: "flex", alignItems: "center", gap: "8px", margin: "0 0 10px", maxWidth: "840px", overflowWrap: "anywhere" }).children(
        h.el("meter")
          .attr("value", String(headroom === null ? 0 : Math.max(0, (headroom.atFloor ?? 0) - (headroom.used ?? 0))))
          .attr("max", "3")
          .attr("aria-label", "Local headroom")
          .attr("aria-valuetext", headroom === null ? "headroom unavailable" : `${Math.max(0, (headroom.atFloor ?? 0) - (headroom.used ?? 0))} of 3 slots open`)
          .attr("style", "width:72px;height:5px;accent-color:var(--ink);")
          .children(),
        h.span.style({
          color: "var(--muted-label-2)",
          fontFamily: "var(--font-ui)",
          fontSize: "var(--type-caption-size)", lineHeight: "var(--type-caption-line)",
          marginLeft: "4px"
        }).children(
          headroom === null
            ? "headroom unavailable"
            : (headroom.used ?? 0) +
                " of " +
                (headroom.engineMax ?? headroom.atFloor ?? "—") +
                " local slots used · " +
                Math.max(0, (headroom.atFloor ?? 0) - (headroom.used ?? 0)) +
                " open at this context"
        )
      ),
      h.div.style({ borderTop: "1px solid var(--line)", margin: "20px 0 0" }).children(),
      ...(recent.length === 0
        ? [
            h.div
              .style({
                borderTop: "1px solid var(--row-line)",
                padding: "8px 0",
                fontSize: "var(--type-meta-size)",
                color: "var(--muted)",
                maxWidth: "840px"
              })
              .children("No calls yet")
          ]
        : recent.map((row) =>
            h.div
              .style({
                display: "flex",
                alignItems: "center",
                gap: "12px",
                borderTop: "1px solid var(--row-line)",
                padding: "8px 0",
                fontSize: "var(--type-meta-size)",
                maxWidth: "840px"
              })
              .children(
                h.span.style({ width: "44px", color: "var(--muted)", fontFamily: "var(--font-mono)" }).children(
                  row.at.length >= 16 ? row.at.slice(11, 16) : row.at
                ),
                h.span.style({ flex: "1", color: "var(--ink)" }).children(row.requestId),
                h.span.style({ color: "var(--muted)", fontFamily: "var(--font-mono)" }).children(
                  row.decision + " · " + row.model + (row.gate === null ? "" : " · " + row.gate)
                )
              )
          ))
        )
      }
    })
  }
})

export { sentence }
