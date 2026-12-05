import { Html } from "@effect/ui/html"
import { Command, UiSchema } from "@effect/ui"
import { Effect, Schema } from "effect"
import { Button, Checkbox, Meter, Select, Separator } from "@effect/ui-kit"
import { MainModelSchema, PolicySchema, type MainModel, type Policy } from "../../domain/src/policy.ts"
import { RoleChainSchema, roleIds, type RoleId } from "../../domain/src/roles.ts"
import { SettingsDocSchema, pathValue, putSettings, withRoleSetting, type SettingsDoc } from "./settings-save.ts"
import { PageFrame } from "./PageFrame.ts"
import { injectRouterSheet } from "./tokens.ts"

/**
 * Run 34 (DEC-34-08 / DEC-34-09 / DEC-34-10 / DEC-34-13): the Overview sentence
 * names the local engine and the same four role seats the Roles page configures.
 *
 * Owner, 2026-12-03: "the sentences and selects here should mirror the roles on
 * Roles page" and "roles page and overview page needs to be changing the same
 * settings". The chips therefore read and write the settings document
 * (roles.l1/l2/l3/advisor.model and roles.l3.enabled) through the ONE shared
 * write in ./settings-save.ts, with the loaded rev as If-Match and the Roles
 * page's 409-adopt-current discipline. The host mirrors roles.l1.model to
 * policy.mainModel (DEC-25-18); this page never writes the policy.
 *
 * Every value below is a token or a kit part; the chip IS the kit Select's
 * trigger and the status area IS the kit Meter (P2 kit adoption).
 */
export const OverviewCss = [
  ".router-overview { position: relative; font-family: var(--font-prose); color: var(--color-ink); }",
  ".router-statements { margin: 0 0 var(--spacing-6); }",
  /* One sentence line: text and chips flow, and at 390 the chips fold onto the
     next line instead of painting past the gutter. */
  /* P8 (ui-review minor 16): the board's line pitch is the sentence line plus
     its own box padding — 24 + 5 + 5 = 34 at 1440 (16MZ-0), 24 + 6 + 6 = 36 at
     390 (1734-0/17OV-0). The live page used a flat 6px margin at both widths. */
  ".router-statement { display: flex; flex-wrap: wrap; align-items: center; margin: 0 0 5px; padding-top: 5px; max-width: 752px; font-family: var(--font-prose); font-size: var(--text-sentence); line-height: var(--leading-sentence); letter-spacing: var(--tracking-sentence); color: var(--color-ink); }",
  ".router-sentence-text { white-space: pre-wrap; text-wrap: pretty; }",
  ".router-sentence-value { font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); }",
  ".router-rule { height: 1px; width: 100%; flex-shrink: 0; background: var(--color-line-rule); }",
  ".router-chip-anchor { display: inline-flex; align-items: center; vertical-align: baseline; min-width: 0; max-width: 100%; }",
  ".router-chip { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; height: var(--container-control-sm); padding: 0 var(--spacing-2); box-sizing: border-box; background: var(--color-bg); color: var(--color-ink); border: 1px solid var(--color-line-field); border-radius: var(--radius-chip); font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); white-space: nowrap; cursor: pointer; vertical-align: baseline; }",
  /* P8 (minor 18): 16N2-0 keeps the sentence tracking on the chip value. */
  ".router-chip-value { color: inherit; min-width: 0; overflow: hidden; text-overflow: ellipsis; letter-spacing: var(--tracking-sentence); }",
  ".router-chip-icon { display: inline-flex; align-items: center; flex: 0 0 auto; }",
  ".router-chip-label { position: absolute; width: 1px; height: 1px; min-width: 0; max-width: 100%; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; text-overflow: ellipsis; border: 0; }",
  /* The popup is a DOM child of the sentence (the kit renders it in place and
     lifts it in the top layer), so it must declare its own tracking: otherwise
     the sentence's -0.228px would be inherited by 13px options (F-34-04). */
  ".router-select-popup { min-width: 220px; max-width: calc(100vw - 32px); padding: 6px; background: var(--color-bg); border: 1px solid var(--color-line-panel); border-radius: var(--radius-card); box-shadow: var(--elevation-popover); letter-spacing: var(--tracking-none); }",
  ".router-select-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 6px 8px; border-radius: var(--radius-chip); color: var(--color-body); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); letter-spacing: var(--tracking-none); cursor: pointer; }",
  ".router-select-item-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
  ".router-select-item[data-highlighted] { background: var(--color-subtle); color: var(--color-ink); }",
  ".router-select-item[data-selected] { color: var(--color-ink); }",
  ".router-select-item[data-disabled] { color: var(--color-disabled); cursor: not-allowed; }",
  ".router-conflict-notice { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 10px; padding: 4px 6px; border: 1px solid var(--color-line-panel); border-radius: var(--radius-input); background: var(--color-subtle); font-family: var(--font-ui); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-ink); }",
  ".router-conflict-action { font: inherit; padding: 2px 8px; border-radius: var(--radius-input); border: 1px solid var(--color-ink); background: var(--color-ink); color: var(--color-bg); cursor: pointer; white-space: nowrap; }",
  ".router-meter { display: flex; flex-direction: column; gap: 10px; width: 100%; padding-bottom: var(--spacing-6); }",
  ".router-meter > span[role=\"presentation\"] { text-overflow: ellipsis; }",
  ".router-meter-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--spacing-4); width: 100%; }",
  ".router-meter-label { font-family: var(--font-mono); font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }",
  /* P8 (minor 17): the board's value box is 27px (19QU-0); the 16px box shortened
     the meter head by 11px. */
  ".router-meter-value { display: inline-flex; align-items: center; height: 27px; font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-ink); }",
  ".router-meter-track { position: relative; width: 100%; height: 6px; flex-shrink: 0; border-radius: var(--radius-pill); background: var(--color-line-panel); }",
  ".router-meter-indicator { border-radius: var(--radius-pill); }",
  ".router-meter-tick { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--color-bg); }",
  /* F-37-51: the session list reads like the recent-calls list - one row per
     session, the kit checkbox first, the id reduced to its tail. */
  ".router-sessions { display: flex; flex-direction: column; gap: 0; width: 100%; }",
  ".router-sessions-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--spacing-4); padding-bottom: var(--spacing-2); }",
  ".router-sessions-label { font-family: var(--font-mono); font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }",
  ".router-sessions-count { font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }",
  ".router-session-row { display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-4); border-top: 1px solid var(--color-line-rule); padding: 10px 0; transition-property: background-color; transition-duration: 120ms; transition-timing-function: ease; }",
  ".router-session-row:hover { background: var(--color-subtle); }",
  ".router-session-row:focus-within { background: var(--color-subtle); }",
  ".router-session-control { display: flex; align-items: center; gap: var(--spacing-3); flex: 1 1 auto; min-width: 0; cursor: pointer; padding-block: 4px; }",
  ".router-session-control:focus-within .router-session-check { outline: 2px solid var(--color-ink); outline-offset: 2px; }",
  ".router-session-check { width: 15px; height: 15px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; padding: 0; background: transparent; border: 1px solid var(--color-line-field); border-radius: var(--radius-chip); color: transparent; }",
  ".router-session-check[aria-checked=\"true\"] { background: var(--color-ink); border-color: var(--color-ink); color: var(--color-bg); }",
  ".router-session-tick { font-family: var(--font-mono); font-size: var(--text-caps); line-height: var(--leading-caps); }",
  ".router-session-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-ink); }",
  ".router-session-state { font-family: var(--font-mono); font-size: var(--text-meta); color: var(--color-meta); flex-shrink: 0; }",
  ".router-session-row[data-session-state=\"on\"] .router-session-state { color: var(--color-ink); }",
  ".router-session-meta { flex-shrink: 0; font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }",
  ".router-session-empty { border-top: 1px solid var(--color-line-rule); padding: 8px 0; font-family: var(--font-ui); font-size: var(--text-meta); color: var(--color-meta); }",
  ".router-meter-status { font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); overflow-wrap: anywhere; }",
  /* The page's own error line (the one error role) and the recent-calls list:
     classes, not inline styles (F-34-15). The two remaining inline values are
     the meter's computed danger fill and the floor tick's computed position. */
  /* P8 (ui-review blocker 3): the board's rows span the card (166N-0 measured
     1114 inside the 1180 frame); the 720px measure cap was deleted in P6, so the
     stale 840px max-width left the rule and the meter's right third empty. */
  ".router-recent-empty { border-top: 1px solid var(--color-line-rule); padding: 8px 0; font-family: var(--font-ui); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }",
  ".router-recent-row { display: flex; align-items: center; gap: var(--spacing-4); border-top: 1px solid var(--color-line-rule); padding: 8px 0; font-family: var(--font-ui); font-size: var(--text-meta); line-height: var(--leading-meta); }",
  ".router-recent-time { width: 44px; flex-shrink: 0; font-family: var(--font-mono); color: var(--color-meta); }",
  /* P8 (ui-review finding 14 + §5): 166P-0/175S-0 the id is Inter 13/18. */
  ".router-recent-id { flex: 1 1 auto; min-width: 0; font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-ink); overflow: hidden; text-overflow: ellipsis; }",
  ".router-recent-meta { font-family: var(--font-mono); color: var(--color-meta); }",
  /* P8 (ui-review finding 14): 175Q-0 stacks the 390 recent row — time + id on
     the first line, the meta on its own full-width second line — so a request id
     can no longer wrap mid-token. 1756-0's meter block tightens to gap 8 / pad 20. */
  "@media (max-width: 760px) {",
  "  .router-recent-row { flex-wrap: wrap; gap: 2px; }",
  "  .router-recent-time { order: 2; }",
  "  .router-recent-id { order: 1; }",
  "  .router-recent-meta { order: 3; flex: 0 0 100%; width: 100%; }",
  "  .router-statement { padding-top: 0; padding-bottom: 6px; margin-bottom: 6px; }",
  "  .router-meter { gap: var(--spacing-2); padding-bottom: var(--spacing-5); }",
  "}"
].join("\n")

/** The local engine the sentence names: the adapter the host runs and its endpoint. */
export const EngineInfoSchema = Schema.Struct({
  kind: Schema.String,
  label: Schema.NullOr(Schema.String),
  endpoint: Schema.NullOr(Schema.String)
})
export type EngineInfo = typeof EngineInfoSchema.Type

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
    // The host sends null when it has no telemetry snapshot (never a guessed
    // source), so the field accepts null as well as absence.
    engineTpsSource: Schema.optional(Schema.NullOr(Schema.Literals(["live", "historical"]))),
    headroomRatio: Schema.optional(Schema.NullOr(Schema.Number)),
    // F-37-51: routing is per session, so the Overview lists the recent sessions
    // and their state instead of claiming a global on/off.
    sessions: Schema.optional(
      Schema.Array(
        Schema.Struct({
          id: Schema.String,
          title: Schema.NullOr(Schema.String),
          updatedAt: Schema.NullOr(Schema.String),
          live: Schema.Boolean,
          enabled: Schema.Boolean
        })
      )
    ),
    // DEC-34-13: the same settings document the Roles page loads, mirrored to
    // policy.mainModel by the host on every read.
    settings: Schema.optional(Schema.NullOr(SettingsDocSchema)),
    engine: Schema.optional(Schema.NullOr(EngineInfoSchema))
  })
)

type OverviewView = typeof OverviewViewSchema.Type

export const OverviewMessage = UiSchema.TaggedEnum({
  RequestedOpenSelect: { path: Schema.String },
  RequestedCloseSelect: { path: Schema.String },
  PickedRoleSetting: { path: Schema.String, value: Schema.String },
  SavedRoleSettings: {
    settings: SettingsDocSchema,
    issue: Schema.NullOr(Schema.Struct({ field: Schema.String, message: Schema.String }))
  },
  RoleSettingsSaveFailed: {
    path: Schema.String,
    // The value the save was carrying, kept so a 409's retry preserves it.
    value: Schema.String,
    status: Schema.Number,
    current: SettingsDocSchema,
    field: Schema.String,
    message: Schema.String
  },
  RetryRoleSave: {},
  // F-37-51: the per-session routing toggle. It writes the same store the model
  // picker writes, so the two can never disagree.
  RequestedToggleSession: { sessionId: Schema.String, enabled: Schema.Boolean },
  SessionRoutingChanged: {
    sessions: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        title: Schema.NullOr(Schema.String),
        updatedAt: Schema.NullOr(Schema.String),
        live: Schema.Boolean,
        enabled: Schema.Boolean
      })
    )
  }
})

type OverviewMessageType = typeof OverviewMessage.Type

/**
 * The endpoint as the sentence shows it: host and port, never the scheme or the
 * admin path ("http://127.0.0.1:8000/admin/api" reads "127.0.0.1:8000"). With
 * no endpoint reported the line names the configured engine rather than
 * inventing an address.
 */
export const engineHost = (endpoint: string | null): string => {
  if (endpoint === null) return "the configured engine"
  const trimmed = endpoint.trim()
  if (trimmed === "") return "the configured engine"
  return trimmed.replace(/^[a-z]+:\/\//iu, "").replace(/\/.*$/u, "")
}

/**
 * The sentence as data: five lines, each a flow of text and at most one chip
 * per control. The Overview renders this; the Story tests assert it; the Roles
 * page's four blocks configure the exact same paths.
 */
export type SentenceChip = {
  readonly kind: "model" | "enabled" | "adapter"
  readonly path: string
  readonly name: string
  readonly value: string
  // What the trigger prints when it differs from the stored value: the adapter
  // stores its kind ("omlx") but the sentence names the product ("oMLX").
  readonly label?: string
  readonly items: ReadonlyArray<{ readonly value: string; readonly label: string; readonly disabled?: boolean }>
}
export type SentencePart =
  | { readonly kind: "text"; readonly text: string; readonly mono?: boolean }
  | { readonly kind: "chip"; readonly chip: SentenceChip }
export type SentenceLine = { readonly key: string; readonly parts: ReadonlyArray<SentencePart> }

const textPart = (value: string, mono = false): SentencePart => ({ kind: "text", text: value, ...(mono ? { mono: true } : {}) })
const chipPart = (chip: SentenceChip): SentencePart => ({ kind: "chip", chip })

/** Every model the page may offer: the served catalogue plus every current role model. */
const modelItems = (settings: SettingsDoc): ReadonlyArray<{ readonly value: string; readonly label: string }> => {
  const seen = new Set<string>()
  const out: Array<{ value: string; label: string }> = []
  const add = (value: unknown): void => {
    if (typeof value !== "string" || value.length === 0 || seen.has(value)) return
    seen.add(value)
    out.push({ value, label: value })
  }
  for (const id of settings.catalogue ?? []) add(id)
  for (const role of roleIds) add(settings.roles[role].model)
  return out
}

const adapterItems = (engine: EngineInfo): ReadonlyArray<{ readonly value: string; readonly label: string; readonly disabled?: boolean }> => {
  const current = { value: engine.kind, label: engine.label ?? engine.kind }
  // DEC-34-09: the adapter chip offers the running adapter and the later
  // adapters as disabled options; nothing here is a live write target today.
  const later = ["mtplx", "mlx-serve"]
    .filter((kind) => kind !== engine.kind)
    .map((kind) => ({ value: kind, label: kind, disabled: true }))
  return [current, ...later]
}

const enabledItems = [
  { value: "enabled", label: "enabled" },
  { value: "disabled", label: "disabled" }
]

export const roleSentence = ({ settings, engine }: {
  readonly settings: SettingsDoc
  readonly engine: EngineInfo | null
}): ReadonlyArray<SentenceLine> => {
  const models = modelItems(settings)
  const modelChip = (role: RoleId, name: string): SentencePart =>
    chipPart({
      kind: "model",
      path: "roles." + role + ".model",
      name,
      value: settings.roles[role].model,
      items: models
    })
  const lines: SentenceLine[] = []
  if (engine !== null) {
    lines.push({
      key: "engine",
      parts: [
        textPart("Local models run on "),
        chipPart({
          kind: "adapter",
          path: "engine.kind",
          name: "Local engine",
          value: engine.kind,
          label: engine.label ?? engine.kind,
          items: adapterItems(engine)
        }),
        textPart(" at "),
        textPart(engineHost(engine.endpoint), true),
        textPart(".")
      ]
    })
  }
  lines.push({ key: "l1", parts: [textPart("Controller agent runs on "), modelChip("l1", "Controller model"), textPart(".")] })
  lines.push({ key: "l2", parts: [textPart("Workers use the "), modelChip("l2", "Workers model"), textPart(" model.")] })
  lines.push({
    key: "l3",
    parts: [
      textPart("Assistants are "),
      chipPart({
        kind: "enabled",
        path: "roles.l3.enabled",
        name: "Assistants",
        value: settings.roles.l3.enabled ? "enabled" : "disabled",
        items: enabledItems
      }),
      textPart(" and use "),
      modelChip("l3", "Assistants model"),
      textPart(".")
    ]
  })
  lines.push({ key: "advisor", parts: [textPart("An advisory agent is available running on "), modelChip("advisor", "Advisor model"), textPart(".")] })
  return lines
}

/** The value a failed save was carrying, for the conflict's retry action. */
export const roleAttemptedValue = (settings: SettingsDoc, roles: typeof RoleChainSchema.Type, path: string): string =>
  path === "roles.l3.enabled"
    ? roles.l3.enabled ? "enabled" : "disabled"
    : String(pathValue({ ...settings, roles }, path) ?? "")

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
 * The chip text is the value the settings document holds, so the sentence and
 * the Roles page's block for the same seat can never disagree.
 */
const SelectChip = (h: H, options: {
  readonly name: string
  readonly text: string
  readonly value: string
  readonly items: ReadonlyArray<{ readonly value: string; readonly label: string; readonly disabled?: boolean }>
  readonly key: string
  readonly open: boolean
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
        select.trigger(h.button.class("router-chip")).children(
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
 * The ONE settings write (DEC-34-13). The body is the shared request in
 * ./settings-save.ts: the same URL, the same If-Match rev and the same whole
 * document the Roles page's Save sends, so for the same change the two pages
 * produce byte-identical payloads. A 409 adopts the returned current document.
 */
export const SaveSettings = Command.make(
  "SaveSettings",
  { args: { settings: SettingsDocSchema, roles: RoleChainSchema, path: Schema.String } },
  ({ settings, roles, path }) =>
    putSettings(settings.rev, settings.context, roles).pipe(
      Effect.map((outcome) =>
        outcome.kind === "saved"
          ? OverviewMessage.SavedRoleSettings({ settings: outcome.doc, issue: outcome.issue })
          : OverviewMessage.RoleSettingsSaveFailed({
              path,
              value: roleAttemptedValue({ ...settings, roles }, roles, path),
              status: outcome.status,
              current: outcome.current,
              field: outcome.field,
              message: outcome.message
            })
      )
    )
)

/**
 * F-37-51: toggle one session's routing through /api/router/session-routing - the
 * same endpoint and body the model picker's auto-routing switch posts, so the two
 * controls share one store and cannot disagree.
 */
export const ToggleSessionRouting = Command.make(
  "ToggleSessionRouting",
  { args: { sessionId: Schema.String, enabled: Schema.Boolean } },
  ({ sessionId, enabled }) =>
    Effect.gen(function* () {
      const response = yield* Effect.tryPromise({
        try: () =>
          fetch("/api/router/session-routing", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({ sessionId, enabled })
          }),
        catch: () => "network"
      }).pipe(Effect.catch(() => Effect.succeed(null)))
      if (response === null || typeof response.json !== "function") {
        return OverviewMessage.SessionRoutingChanged({ sessions: [] })
      }
      const settled = yield* Effect.tryPromise({
        try: () => response.json(),
        catch: () => null
      }).pipe(Effect.catch(() => Effect.succeed(null)))
      const listed = yield* Effect.tryPromise({
        try: () =>
          fetch("/api/router/session-routing", {
            credentials: "same-origin",
            cache: "no-store",
            headers: { accept: "application/json" }
          }).then((res) => res.json()),
        catch: () => null
      }).pipe(Effect.catch(() => Effect.succeed(null)))
      const rows = listed !== null && typeof listed === "object" && Array.isArray(listed.sessions) ? listed.sessions : []
      return OverviewMessage.SessionRoutingChanged({
        sessions: rows.filter((row: { id?: unknown }) => row !== null && typeof row === "object" && typeof row.id === "string").map((row: { id: string; title?: unknown; updatedAt?: unknown; live?: unknown; enabled?: unknown }) => ({
          id: row.id,
          title: typeof row.title === "string" ? row.title : null,
          updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
          live: row.live === true,
          enabled: row.enabled === true
        }))
      })
    })
)

/** F-37-51: a session row's label - the title when it has one, else its id. */
export const OverviewSessionLabel = (row: { id: string; title: string | null }): string =>
  row.title !== null && row.title.length > 0 ? row.title : OverviewSessionShortId(row.id)

/** F-37-51: a session id shortened to its tail - a full UUID never leads a row. */
export const OverviewSessionShortId = (id: string): string => (id.length <= 8 ? id : "…" + id.slice(-8))

/**
 * F-37-51: the row's meta line - liveness and update time, plus the id tail only
 * when the label is a title (an untitled row already leads with its id tail, and
 * repeating it would print the same id twice in one row).
 */
export const OverviewSessionMeta = (row: {
  id: string
  title: string | null
  updatedAt: string | null
  live: boolean
}): string => {
  const at = row.updatedAt === null ? "" : row.updatedAt.slice(11, 16)
  const hasTitle = row.title !== null && row.title.length > 0
  return [row.live ? "live" : null, at.length === 0 ? null : at, hasTitle ? OverviewSessionShortId(row.id) : null]
    .filter((part) => part !== null)
    .join(" · ")
}

/** F-37-51: the routing state word a row's toggle carries. */
export const OverviewSessionStateText = (row: { enabled: boolean }): string =>
  row.enabled ? "Routing on" : "Routing off"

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
    // The settings document the role chips read and write; null when the host
    // did not carry one (the page then says so instead of inventing values).
    settings: Schema.NullOr(SettingsDocSchema),
    engine: Schema.NullOr(EngineInfoSchema),
    // F-37-51: the recent-session rows the toggle list renders.
    sessions: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        title: Schema.NullOr(Schema.String),
        updatedAt: Schema.NullOr(Schema.String),
        live: Schema.Boolean,
        enabled: Schema.Boolean
      })
    ),
    selectOpen: Schema.NullOr(Schema.String),
    pending: Schema.Boolean,
    saveError: Schema.NullOr(Schema.String),
    // A 409's attempted change, offered as a retry against the adopted rev.
    conflict: Schema.NullOr(
      Schema.Struct({ path: Schema.String, value: Schema.String, rev: Schema.Number })
    )
  }),
  message: OverviewMessage
})

export const Overview = OverviewDef.make({
  init: ({ props }) => ({
    policy: props.initialPolicy,
    sessions: Array.isArray(props.overview?.sessions) ? props.overview.sessions : [],
    overview: props.overview,
    models: props.models,
    policyError: props.policyError,
    buildMismatch: props.buildMismatch ?? false,
    settings: props.overview?.settings ?? null,
    engine: props.overview?.engine ?? null,
    selectOpen: null,
    pending: false,
    saveError: null,
    conflict: null
  }),
  // No subscription: the page holds no draft (the role chips commit through the
  // one settings write), so a Refresh reaches it as a remount with the fresh
  // document; there is nothing to preserve in place (Run 20 R-20-01 retired the
  // editor that needed it).
  update: {
    RequestedToggleSession: ($, { sessionId, enabled }) => {
      // Optimistic: the row flips at once, then the command re-reads the list.
      const flipped = $.model.sessions.map((row) => (row.id === sessionId ? { ...row, enabled } : row))
      return $.evolve({ sessions: flipped }).run(ToggleSessionRouting.make({ sessionId, enabled }))
    },
    SessionRoutingChanged: ($, { sessions }) => ($.model.sessions.length === 0 && sessions.length === 0 ? $.model : $.evolve({ sessions })),
    RequestedOpenSelect: ($, { path }) => $.evolve({ selectOpen: path }),
    RequestedCloseSelect: ($, { path }) =>
      $.model.selectOpen === path ? $.evolve({ selectOpen: null }) : $.model,
    PickedRoleSetting: ($, { path, value }) => {
      // A second pick while the first write is in flight would carry a stale
      // If-Match and become a spurious conflict; share the one write.
      if ($.model.pending) return $.model
      const settings = $.model.settings
      if (settings === null) return $.model
      // The adapter chip has no second adapter to select today: a pick closes.
      if (path === "engine.kind") return $.evolve({ selectOpen: null })
      if (path === "roles.l3.enabled") {
        if (value !== "enabled" && value !== "disabled") return $.evolve({ selectOpen: null })
      } else if (!modelItems(settings).some((item) => item.value === value)) {
        // A value the document may not offer never dispatches, exactly like the
        // Roles page's catalogue rule.
        return $.evolve({ selectOpen: null, saveError: "Unknown model" })
      }
      const next = withRoleSetting(settings, path, value)
      return $.evolve({ selectOpen: null, saveError: null, conflict: null, pending: true }).run(
        SaveSettings.make({ settings, roles: next.roles, path })
      )
    },
    SavedRoleSettings: ($, { settings, issue }) =>
      $.evolve({
        settings,
        pending: false,
        conflict: null,
        saveError: issue === null ? null : issue.message
      }),
    RoleSettingsSaveFailed: ($, { path, value, status, current, field, message }) => {
      const isConflict = status === 409
      // A 409 adopts the served document, exactly like the Roles page; the
      // attempt is kept and offered as a retry so it is never lost silently.
      return $.evolve({
        ...(isConflict ? { settings: current } : {}),
        conflict: isConflict ? { path, value, rev: current.rev } : null,
        pending: false,
        saveError: isConflict
          ? "Settings changed elsewhere — the latest document has been loaded"
          : status === 0
            ? "Could not reach the host"
            : message !== ""
              ? message
              : "Could not save " + path + " (status " + status + ")"
      })
    },
    RetryRoleSave: ($) => {
      const settings = $.model.settings
      const conflict = $.model.conflict
      if (settings === null || conflict === null || $.model.pending) return $.model
      const next = withRoleSetting(settings, conflict.path, conflict.value)
      return $.evolve({ conflict: null, saveError: null, pending: true }).run(
        SaveSettings.make({ settings, roles: next.roles, path: conflict.path })
      )
    }
  },
  view: (h, model) => {
    const status = engineStatus({ policy: model.policy, overview: model.overview })
    const settings = model.settings
    const lines = settings === null ? [] : roleSentence({ settings, engine: model.engine })
    const selectOpen = (path: string) => model.selectOpen === path
    const renderPart = (part: SentencePart) => {
      if (part.kind === "text") {
        return h.span.class(part.mono === true ? "router-sentence-value" : "router-sentence-text").children(part.text)
      }
      const chip = part.chip
      return SelectChip(h, {
        name: chip.name,
        text: chip.label ?? chip.value,
        value: chip.value,
        items: chip.items,
        key: chip.path,
        open: selectOpen(chip.path),
        onOpen: OverviewMessage.RequestedOpenSelect({ path: chip.path }),
        onClose: OverviewMessage.RequestedCloseSelect({ path: chip.path }),
        onPick: (value) => OverviewMessage.PickedRoleSetting({ path: chip.path, value })
      })
    }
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
    const sessions = model.sessions
    // F-37-51: routing is per session, so the page lists the recent sessions and
    // their own state. A toggle writes the same store the model picker writes.
    // F-37-51 (Owner, 2026-12-05): the card is a session list, not a per-page
    // switch. Each row is a kit Checkbox - the accessible control for an on/off
    // state - named by its <label>, with the id shortened to its tail so five
    // UUIDs no longer dominate the page.
    const onCount = sessions.filter((row: { enabled: boolean }) => row.enabled).length
    const sessionsCard = h.div
      .class("router-sessions")
      .attr("data-sessions-card", "")
      .children(
        h.div.class("router-sessions-head").children(
          h.span.class("router-sessions-label").children("Sessions · routing"),
          h.span.class("router-sessions-count").children(
            sessions.length === 0 ? "none" : `${onCount} of ${sessions.length} on`
          )
        ),
        ...(sessions.length === 0
          ? [h.p.class("router-session-empty").children("No recent sessions")]
          : sessions.map((row: { id: string; title: string | null; updatedAt: string | null; live: boolean; enabled: boolean }) =>
              h.div
                .class("router-session-row")
                .attr("data-session-row", row.id)
                .attr("data-session-state", row.enabled ? "on" : "off")
                .children(
                  Checkbox(h, {
                    key: "session-routing-" + row.id,
                    props: { checked: row.enabled, id: "session-routing-" + row.id },
                    onEmit: {
                      Toggled: ({ checked }) =>
                        OverviewMessage.RequestedToggleSession({ sessionId: row.id, enabled: checked })
                    },
                    view: (checkbox) =>
                      h.label.class("router-session-control").children(
                        checkbox
                          .root(h.button.class("router-session-check"))
                          .children(checkbox.indicator(h.span.class("router-session-tick"))),
                        h.span.class("router-session-title").children(OverviewSessionLabel(row)),
                        h.span.class("router-session-state").children(row.enabled ? "on" : "off")
                      )
                  }),
                  h.span.class("router-session-meta").children(OverviewSessionMeta(row))
                )
            ))
      )
    const recent = model.overview === null ? [] : model.overview.recent
    return PageFrame(h, {
      // Run 34 P3 (DEC-34-04 / DEC-34-07): no footer status line and no page
      // badge — the body starts on the sentence, as on the approved artboard.
      props: { variant: "railless" },
      slots: { content:
        h.div.class("router-overview").children(
          // The sentence is the page's first content unit (DEC-34-07): the
          // statements come first, and a state notice follows them rather than
          // opening the page.
          h.div.class("router-statements").children(
            ...(settings === null
              ? [
                  h.div
                    .class("router-field-error")
                    .attr("data-error-layout", "page")
                    .attr("role", "alert")
                    .children("The settings document is unavailable — refresh to reload it")
                ]
              : lines.map((line) =>
                  h.div.class("router-statement").attr("data-sentence", line.key).children(
                    ...line.parts.map(renderPart)
                  )
                ))
          ),
          ...(model.saveError === null
            ? []
            : [h.div.class("router-field-error").attr("data-error-layout", "page").attr("role", "alert").attr("aria-live", "polite").children(model.saveError)]),
          ...(model.conflict === null
            ? []
            : [
                h.div.class("router-conflict-notice").attr("role", "status").children(
                  h.span("Settings changed elsewhere — the latest document has been loaded"),
                  Button(h, { onPress: OverviewMessage.RetryRoleSave() })
                    .class("router-conflict-action")
                    .attr("data-control", "")
                    .children("Use " + model.conflict.value)
                )
              ]),
          Separator(h).class("router-rule"),
          meter,
          // Owner review (2026-12-05): the session list and the recent-calls list
          // are two tables. Each is its own raised panel with its own heading, so
          // they can never read as one continuous list.
          h.div.class("router-card router-panel").attr("data-surface", "raised").attr("data-table", "sessions").children(sessionsCard),
          h.div.class("router-card router-panel").attr("data-surface", "raised").attr("data-table", "recent").children(
            h.div.class("router-card-head").children(
              h.span.class("router-caps-label").children("Recent calls"),
              h.span.class("router-card-meta").children(recent.length === 0 ? "none" : String(recent.length))
            ),
            ...(recent.length === 0
              ? [
                  h.div.class("router-recent-empty").children("No calls yet")
                ]
              : recent.map((row) =>
                  h.div.class("router-recent-row").children(
                    h.span.class("router-recent-time").children(
                      row.at.length >= 16 ? row.at.slice(11, 16) : row.at
                    ),
                    h.span.class("router-recent-id").children(row.requestId),
                    h.span.class("router-recent-meta").children(
                      row.decision + " · " + row.model + (row.gate === null ? "" : " · " + row.gate)
                    )
                  )
                ))
          )
        )
      }
    })
  }
})

// The Overview stylesheet is injected once per document (F-34-10).
if (typeof document !== "undefined" && document.head !== null) {
  injectRouterSheet(document, "overview", OverviewCss)
}
