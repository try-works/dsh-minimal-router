import { Html, HtmlSubscription } from "@effect/ui/html"
import { Command, UiSchema } from "@effect/ui"
import { Effect, Schema } from "effect"
import { Meter, Popover, Select } from "@effect/ui-kit"
import { MainModelSchema, PolicySchema, mainScopes, project, sentence, scopes, validFloor, type MainModel, type Policy } from "../../domain/src/policy.ts"
import { PageFrame } from "./PageFrame.ts"

/**
 * P2 · kit adoption: the page carries no control CSS with !important and no
 * vendor overrides. The chip is the kit Select's trigger (or the kit Popover's
 * trigger for the floor editor), the status area is the kit Meter, and the
 * popover is the kit Popover placed by Positioning. Every value below is a
 * token from the approved design system (Paper p-1A-0 board 13RR-0).
 */
export const OverviewCss = [
  ".router-overview { position: relative; font-family: var(--font-prose); color: var(--color-ink); }",
  ".router-statements { margin: 0 0 var(--spacing-6); }",
  ".router-statement { position: relative; margin: 0 0 6px; max-width: 752px; font-family: var(--font-prose); font-size: var(--type-sentence-size); line-height: var(--type-sentence-line); letter-spacing: var(--tracking-sentence); color: var(--color-ink); }",
  ".router-rule { height: 1px; width: 100%; flex-shrink: 0; background: var(--color-line-rule); }",
  ".router-chip-anchor { display: inline-flex; align-items: center; vertical-align: baseline; min-width: 0; max-width: 100%; }",
  ".router-chip { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; height: var(--container-control-sm); padding: 0 var(--spacing-2); box-sizing: border-box; background: var(--color-bg); color: var(--color-ink); border: 1px solid var(--line); border-radius: var(--radius-chip); font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: -0.012em; white-space: nowrap; cursor: pointer; vertical-align: baseline; }",
  ".router-chip-value { color: inherit; min-width: 0; overflow: hidden; text-overflow: ellipsis; }",
  ".router-chip-icon { display: inline-flex; align-items: center; flex: 0 0 auto; }",
  ".router-chip-label { position: absolute; width: 1px; height: 1px; min-width: 0; max-width: 100%; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; text-overflow: ellipsis; border: 0; }",
  ".router-select-popup { min-width: 220px; max-width: calc(100vw - 32px); padding: 6px; background: var(--color-bg); border: 1px solid var(--stroke); border-radius: var(--radius-card); box-shadow: var(--elevation-popover); }",
  ".router-select-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 6px 8px; border-radius: var(--radius-chip); color: var(--color-body); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); cursor: pointer; }",
  ".router-select-item-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
  ".router-select-item[data-highlighted] { background: var(--color-subtle); color: var(--color-ink); }",
  ".router-select-item[data-selected] { color: var(--color-ink); }",
  ".router-select-item[data-disabled] { color: var(--color-disabled); cursor: not-allowed; }",
  ".router-editor-popover { display: flex; flex-direction: column; gap: 10px; width: 288px; max-width: calc(100vw - 32px); padding: var(--spacing-3); background: var(--color-bg); border: 1px solid var(--stroke); border-radius: var(--radius-popover); box-shadow: var(--elevation-popover); font-family: var(--font-prose); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-ink); }",
  ".router-editor-head { display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-3); }",
  ".router-editor-title { margin: 0; font-family: var(--font-mono); font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; font-weight: 400; color: var(--color-meta); }",
  ".router-editor-close { border: 0; background: transparent; color: var(--color-meta); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); min-width: 24px; min-height: 24px; padding: 0 2px; cursor: pointer; }",
  ".router-editor-row { display: flex; align-items: center; gap: 10px; }",
  ".router-editor-range { flex: 1 1 auto; min-height: 24px; accent-color: var(--color-ink); }",
  ".router-editor-readout { min-width: 52px; text-align: right; font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); }",
  ".router-editor-actions { display: flex; gap: 8px; padding-top: 2px; }",
  ".router-editor-primary { font: inherit; padding: 4px 10px; border-radius: var(--radius-input); border: 1px solid var(--color-ink); background: var(--color-ink); color: var(--color-bg); cursor: pointer; }",
  ".router-editor-secondary { font: inherit; padding: 4px 10px; border-radius: var(--radius-input); border: 1px solid var(--stroke); background: var(--color-bg); color: var(--color-ink); cursor: pointer; }",
  ".router-editor-error { color: var(--color-danger); font-size: var(--text-meta); line-height: var(--leading-meta); }",
  ".router-conflict-notice { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 6px; border: 1px solid var(--stroke); border-radius: var(--radius-input); background: var(--color-subtle); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-ink); }",
  ".router-conflict-action { font: inherit; padding: 2px 8px; border-radius: var(--radius-input); border: 1px solid var(--color-ink); background: var(--color-ink); color: var(--color-bg); cursor: pointer; white-space: nowrap; }",
  ".router-meter { display: flex; flex-direction: column; gap: 10px; width: 100%; padding-bottom: var(--spacing-6); }",
  ".router-meter > span[role=\"presentation\"] { text-overflow: ellipsis; }",
  ".router-meter-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--spacing-4); width: 100%; }",
  ".router-meter-label { font-family: var(--font-mono); font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }",
  ".router-meter-value { font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-ink); }",
  ".router-meter-track { position: relative; width: 100%; height: 6px; flex-shrink: 0; border-radius: var(--radius-pill); background: var(--color-line-panel); }",
  ".router-meter-indicator { border-radius: var(--radius-pill); }",
  ".router-meter-tick { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--color-bg); }",
  ".router-meter-status { font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); overflow-wrap: anywhere; }",
  ".router-save-error { margin: 0 0 10px; color: var(--color-danger); font-size: var(--text-meta); line-height: var(--leading-meta); }"
].join("\n")

const ScopeSchema = Schema.Literals(["localAndRemote", "localOnly", "remoteOnly"])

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
    fetchedAt: Schema.optional(Schema.NullOr(Schema.String)),
    // P2: the engine status Meter reads observed throughput and memory
    // headroom from the same projection; both are optional so an older host
    // payload still decodes (the meter then reads unavailable).
    engineTps: Schema.optional(Schema.NullOr(Schema.Number)),
    engineTpsSource: Schema.optional(Schema.NullOr(Schema.Literals(["live", "historical"]))),
    headroomRatio: Schema.optional(Schema.NullOr(Schema.Number))
  })
)

type OverviewView = typeof OverviewViewSchema.Type

export const OverviewMessage = UiSchema.TaggedEnum({
  CommittedScope: { scope: ScopeSchema },
  PickedOption: { key: Schema.String, value: Schema.String },
  RequestedOpenSelect: { key: Schema.String },
  RequestedCloseSelect: { key: Schema.String },
  PickedSelectChoice: { key: Schema.String, value: Schema.String },
  OpenEditor: { key: Schema.String, value: Schema.String },
  CloseEditor: {},
  SetDraft: { value: Schema.String },
  UseReloadedValue: {},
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

type OverviewMessageType = typeof OverviewMessage.Type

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
 * Announces whether an editor is open, so the shell can choose a remount (no
 * editor, no draft to lose) or an in-place refresh event (editor open) on
 * Refresh (Run 20, R-20-01). Escape, outside press and focus return are the
 * kit Popover's; this event only feeds the shell's refresh decision.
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

/**
 * The Meter's data, derived from the policy and the overview projection.
 * Observed throughput is the engine's measurement; the floor is a tick on the
 * same 0..100 scale, never a second control (DEC-34-06, DEC-34-11). No value
 * is invented: without a snapshot the readout is unavailable.
 */
export type EngineStatus = {
  readonly tps: number | null
  readonly floorTps: number
  readonly readout: string
  readonly statusLine: string
  readonly valuePercent: number
  readonly floorPercent: number
  readonly belowFloor: boolean
}

const round1 = (value: number): number => Math.round(value * 10) / 10

const tpsText = (value: number | null): string =>
  value === null || !Number.isFinite(value) ? "—" : String(round1(value))

export const engineStatus = ({ policy, overview }: {
  readonly policy: Policy
  readonly overview: OverviewView
}): EngineStatus => {
  const floorTps = policy.floorTps
  const floorPercent = Math.min(100, Math.max(0, floorTps))
  const tps = overview === null ? null : overview.engineTps ?? null
  const headroom = overview === null ? null : overview.headroom
  const ratio = overview === null ? null : overview.headroomRatio ?? null
  const valuePercent = tps === null ? 0 : Math.min(100, Math.max(0, tps))
  const readout = tpsText(tps) + " tps"
  const belowFloor = tps !== null && tps < floorTps
  if (headroom === null) {
    return {
      tps,
      floorTps,
      readout,
      statusLine: "engine " + tpsText(tps) + " tps · floor " + floorTps + " tps · headroom unavailable",
      valuePercent,
      floorPercent,
      belowFloor
    }
  }
  const used = headroom.used
  const slots = headroom.engineMax ?? headroom.atFloor
  const open = headroom.atFloor === null || used === null ? null : Math.max(0, headroom.atFloor - used)
  const headroomText = ratio === null ? "—%" : Math.round(ratio * 100) + "%"
  const statusLine =
    "engine " + tpsText(tps) + " tps · floor " + floorTps + " tps · headroom " + headroomText +
    " · " + (used === null ? "—" : used) + " of " + (slots === null ? "—" : slots) + " local slots used" +
    " · " + (open === null ? "—" : open) + " open at this context"
  return { tps, floorTps, readout, statusLine, valuePercent, floorPercent, belowFloor }
}

type H = Html.H<OverviewMessageType>

const chevron = (h: H) =>
  h.svg
    .attr("width", "8")
    .attr("height", "6")
    .attr("viewBox", "0 0 9 6")
    .attr("aria-hidden", "true")
    .children(
      h.path
        .attr("d", "M1 1.5 L4.5 5 L8 1.5")
        .attr("fill", "none")
        .attr("stroke", "var(--color-meta)")
        .attr("stroke-width", "1.2")
        .attr("stroke-linecap", "round")
        .attr("stroke-linejoin", "round")
    )

/**
 * One sentence chip backed by a kit Select. The chip IS the Select's trigger,
 * and the hidden kit label names it (the design shows no visible chip label).
 * The chip text is the sentence fragment from the domain projection, so the
 * copy in the sentence does not change when the kit renders it.
 */
const SelectChip = (h: H, options: {
  readonly name: string
  readonly text: string
  readonly value: string
  readonly items: ReadonlyArray<{ readonly value: string; readonly label: string }>
  readonly key: string
  readonly open: boolean
  readonly danger: boolean
  readonly onOpen: OverviewMessageType
  readonly onClose: OverviewMessageType
  readonly onPick: (value: string) => OverviewMessageType
}) =>
  Select(h, {
    key: options.key,
    props: {
      open: options.open,
      value: options.value === "" ? null : options.value,
      items: options.items,
      placeholder: "no model selected",
      modal: false,
      side: "bottom",
      align: "start",
      sideOffset: 6,
      alignItemWithTrigger: false
    },
    onEmit: {
      RequestedOpen: () => options.onOpen,
      RequestedClose: () => options.onClose,
      Picked: ({ value }) => options.onPick(String(value)),
      Settled: () => undefined
    },
    view: (select) =>
      h.span.class("router-chip-anchor").children(
        select.label(h.div.class("router-chip-label")).children(options.name),
        select.trigger(h.button.class("router-chip")).style(
          options.danger ? { borderColor: "var(--color-danger)", color: "var(--color-danger)" } : {}
        ).children(
          select.value(h.span.class("router-chip-value")).children(options.text),
          select.icon(h.span.class("router-chip-icon")).children(chevron(h))
        ),
        select.positioner(h.div).children(
          select.popup(h.div.class("router-select-popup")).children(
            ...options.items.map((item) =>
              select.item({ element: h.div.class("router-select-item"), value: item.value }).children(
                select.itemText(h.div.class("router-select-item-text")).children(item.label),
                select.itemIndicator({ element: h.span, value: item.value })?.children("✓")
              )
            )
          )
        )
      )
  })

/**
 * The floor (and any in-place) editor chip: the chip is the kit Popover's
 * trigger, and the popup is a kit Positioner + Popup. Escape, outside press
 * and focus return are the Popover's Dialog mount; the page only stores what
 * RequestedOpen and RequestedClose ask for.
 */
const EditorChip = (h: H, options: {
  readonly editKey: string
  readonly text: string
  readonly value: string
  readonly open: boolean
  readonly title: string
  readonly draft: string
  readonly committedFloor: number
  readonly conflict: { readonly rev: number; readonly value: string } | null
  readonly policyError: string | null
}) => {
  const floor = options.editKey === "floorTps"
  return Popover(h, {
    key: options.editKey,
    props: {
      open: options.open,
      modal: false,
      side: "bottom",
      align: "start",
      sideOffset: 6
    },
    onEmit: {
      RequestedOpen: () => OverviewMessage.OpenEditor({ key: options.editKey, value: options.value }),
      RequestedClose: () => OverviewMessage.CloseEditor(),
      Settled: () => undefined
    },
    view: (popover) =>
      h.span.class("router-chip-anchor").children(
        popover.trigger({ element: h.button.class("router-chip") })
          .attr("aria-label", "Edit " + options.editKey)
          .children(
            h.span.class("router-chip-value").children(options.text),
            h.span.class("router-chip-icon").children(chevron(h))
          ),
        popover.portal(h.dialog)?.children(
          popover.positioner(h.div).children(
            popover.popup(h.div.class("router-editor-popover")).children(
              h.div.class("router-editor-head").children(
                popover.title(h.h2.class("router-editor-title")).children(options.title),
                popover.close(h.button.class("router-editor-close")).attr("aria-label", "Close editor").children("×")
              ),
              ...(options.conflict === null
                ? []
                : [
                    h.div.class("router-conflict-notice").children(
                      h.span("Policy changed (rev " + options.conflict.rev + ") — use the reloaded value?"),
                      h.button
                        .class("router-conflict-action")
                        .attr("type", "button")
                        .on("click", OverviewMessage.UseReloadedValue())
                        .children("Use " + options.conflict.value)
                    )
                  ]),
              ...(floor
                ? [
                    h.div.class("router-editor-row").children(
                      popover.initialFocus(h.input
                        .class("router-editor-range")
                        .attr("type", "range")
                        .attr("min", "0")
                        .attr("max", "100")
                        .attr("aria-label", "Edit floorTps")
                        .value(floorSliderValue(options.draft, options.committedFloor))
                        .on("input", ({ value }) => OverviewMessage.SetDraft({ value: String(value ?? "0") }))),
                      h.span.class("router-editor-readout").children(options.draft + " tps")
                    )
                  ]
                : []),
              h.div.class("router-editor-actions").children(
                h.button
                  .class("router-editor-primary")
                  .attr("type", "button")
                  .on("click", OverviewMessage.SaveEditor())
                  .children("Save"),
                h.button
                  .class("router-editor-secondary")
                  .attr("type", "button")
                  .on("click", OverviewMessage.CloseEditor())
                  .children("Cancel")
              ),
              ...(options.policyError === null
                ? []
                : [h.span.class("router-editor-error").children(options.policyError)])
            )
          )
        )
      )
  })
}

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
    selectOpen: Schema.NullOr(Schema.String),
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
    selectOpen: null,
    saveError: null,
    conflict: null,
    pending: false
  }),
  // The kit Popover owns Escape and outside-press dismissal, and its Dialog
  // returns focus to the chip. The page keeps only the refresh subscription: a
  // Refresh must reach a mounted page as a message so an open draft survives
  // (Run 20, R-20-01). The shell remounts instead when no editor is open, so
  // the subscription exists only while one is.
  subscriptions: ({ model }) => [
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
      let overview: OverviewView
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
    RequestedOpenSelect: ($, { key }) => $.evolve({ selectOpen: key }),
    RequestedCloseSelect: ($, { key }) =>
      $.model.selectOpen === key ? $.evolve({ selectOpen: null }) : $.model,
    PickedSelectChoice: ($, { key, value }) => {
      if ($.model.pending) return $.model
      // A pick is validated like a draft: an invalid value never dispatches.
      const invalid = draftError(key, value, $.model.models)
      if (invalid !== null) return $.evolve({ saveError: invalid, selectOpen: null })
      return $.evolve({ selectOpen: null, saveError: null, pending: true }).run(
        SavePolicy.make({ key, value, expectedRev: $.model.policy.rev, models: $.model.models })
      )
    },
    OpenEditor: ($, { key, value }) =>
      $.evolve({ editor: { key, draft: value }, conflict: null, selectOpen: null }).run(AnnounceEditorState.make({ open: true })),
    PickedOption: ($, { key, value }) => {
      if ($.model.pending) return $.model
      // A pick is validated like a draft: an invalid value never dispatches.
      const invalid = draftError(key, value, $.model.models)
      if (invalid !== null) return $.evolve({ saveError: invalid })
      return $.evolve({ selectOpen: null, editor: null, saveError: null, pending: true }).run(
        SavePolicy.make({ key, value, expectedRev: $.model.policy.rev, models: $.model.models })
      )
    },
    // Closing the editor is the kit Popover's dismissal, mapped here: the page
    // only decides that the editor is closed and tells the shell (refresh
    // decision). The kit restores focus to the trigger itself.
    CloseEditor: ($) => $.evolve({ editor: null, conflict: null, selectOpen: null }).run(AnnounceEditorState.make({ open: false })),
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
      $.evolve({ editor: null, selectOpen: null, policy, saveError: null, conflict: null, pending: false }).run(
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
    const overview = model.overview
    const recent = overview === null ? [] : overview.recent
    const status = engineStatus({ policy: model.policy, overview })
    // staleAt is a freshness deadline: data is stale only once fetchedAt is past it.
    const stale =
      overview !== null &&
      overview.staleAt !== null &&
      overview.fetchedAt !== null &&
      overview.fetchedAt !== undefined &&
      Date.parse(overview.fetchedAt) > Date.parse(overview.staleAt)
    const editorOpen = model.editor !== null
    const floorDraft = model.editor !== null && model.editor.key === "floorTps" ? model.editor.draft : String(model.policy.floorTps)
    const selectOpen = (key: string) => model.selectOpen === key
    const modelItems = model.models.map((entry) => ({ value: entry.model, label: entry.label }))
    const needsChoice = model.policy.mainModel === null && !model.buildMismatch
    const meter = Meter(h, {
      props: { value: status.valuePercent, min: 0, max: 100, valueText: status.readout },
      view: (engineMeter) =>
        engineMeter.root(h.div.class("router-meter"))
          .attr("data-engine-tps", status.tps === null ? "none" : String(status.tps))
          .attr("data-floor-tps", String(status.floorTps))
          .attr("data-below-floor", status.belowFloor ? "" : undefined)
          .children(
            h.div.class("router-meter-head").children(
              engineMeter.label(h.span.class("router-meter-label")).children("engine status"),
              engineMeter.value(h.span.class("router-meter-value"))
            ),
            engineMeter.track(h.div.class("router-meter-track")).children(
              engineMeter.indicator(
                h.div
                  .class("router-meter-indicator")
                  .attr("data-meter-indicator", "")
                  .style({ background: status.belowFloor ? "var(--color-danger)" : "var(--color-ink)" })
              ),
              // The floor is a tick on the same scale, never a second control.
              h.div
                .class("router-meter-tick")
                .attr("data-floor-tick", "")
                .style({ left: "calc(" + status.floorPercent + "% - 1px)" })
            ),
            h.div.class("router-meter-status").children(status.statusLine)
          )
    })
    const statementChip = (fragment: (typeof fragments)[number]) => {
      if (fragment.kind !== "chip") return h.span(fragment.text)
      if (fragment.key === "subagentScope") {
        return SelectChip(h, {
          name: "Subagent scope",
          text: fragment.text,
          value: model.policy.subagentScope,
          items: [
            { value: "localAndRemote", label: "Local and remote models" },
            { value: "localOnly", label: "Local models only" },
            { value: "remoteOnly", label: "Remote models only" }
          ],
          key: "subagentScope",
          open: selectOpen("subagentScope"),
          danger: false,
          onOpen: OverviewMessage.RequestedOpenSelect({ key: "subagentScope" }),
          onClose: OverviewMessage.RequestedCloseSelect({ key: "subagentScope" }),
          onPick: (value) =>
            value === "localAndRemote" || value === "localOnly" || value === "remoteOnly"
              ? OverviewMessage.CommittedScope({ scope: value })
              : OverviewMessage.RequestedCloseSelect({ key: "subagentScope" })
        })
      }
      if (fragment.key === "mainScope") {
        return SelectChip(h, {
          name: "Main scope",
          text: fragment.text,
          value: model.policy.mainScope,
          items: [
            { value: "localAndRemote", label: "Local and remote" },
            { value: "remoteOnly", label: "Remote models only" }
          ],
          key: "mainScope",
          open: selectOpen("mainScope"),
          danger: false,
          onOpen: OverviewMessage.RequestedOpenSelect({ key: "mainScope" }),
          onClose: OverviewMessage.RequestedCloseSelect({ key: "mainScope" }),
          onPick: (value) => OverviewMessage.PickedSelectChoice({ key: "mainScope", value })
        })
      }
      if (fragment.key === "mainModel") {
        return SelectChip(h, {
          name: "Main model",
          text: fragment.text,
          value: model.policy.mainModel?.model ?? "",
          items: modelItems,
          key: "mainModel",
          open: selectOpen("mainModel"),
          danger: needsChoice,
          onOpen: OverviewMessage.RequestedOpenSelect({ key: "mainModel" }),
          onClose: OverviewMessage.RequestedCloseSelect({ key: "mainModel" }),
          onPick: (value) => OverviewMessage.PickedSelectChoice({ key: "mainModel", value })
        })
      }
      // The floor chip is the only editor-backed chip on this page today; any
      // other editable key keeps the same Popover with an actions-only body.
      return EditorChip(h, {
        editKey: fragment.key,
        text: fragment.text,
        value: String(model.policy[fragment.key] ?? ""),
        open: editorOpen && model.editor?.key === fragment.key,
        title: fragment.key === "floorTps" ? "Floor" : "Main model",
        draft: floorDraft,
        committedFloor: model.policy.floorTps,
        conflict: model.conflict,
        policyError: model.policyError
      })
    }
    return PageFrame(h, {
      props: {
        variant: "railless",
        footer: { left: "router policy", right: "read-only · seven tabs" }
      },
      slots: { content:
        h.div.class("router-overview").children(
          h.el("style").children(OverviewCss),
          h.div
            .class("router-freshness")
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
            : [h.div.class("router-save-error").attr("role", "alert").attr("aria-live", "polite").children(model.saveError)]),
          h.div.class("router-statements").children(
            ...[...statements.entries()].map(([, parts]) =>
              h.div.class("router-statement").children(...parts.map(statementChip))
            )
          ),
          h.div.class("router-rule"),
          meter,
          h.div.class("router-rule"),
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
