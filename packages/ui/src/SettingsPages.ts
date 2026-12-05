import { Html } from "@effect/ui/html"
import { Button, Checkbox, Field, NumberField, Select, Slider, Switch } from "@effect/ui-kit"
import { PageFrame } from "./PageFrame.ts"
import { Command, UiSchema } from "@effect/ui"
import { Effect, Schema } from "effect"
import { ContextSettingsSchema, normaliseContext, validateContext, type ContextSettings } from "../../domain/src/context-settings.ts"
import { RoleChainSchema, hasSwitch, roleIds, validateRoles, withAlwaysOn, type RoleChain, type RoleId } from "../../domain/src/roles.ts"
// Run 34 (DEC-34-13): the settings document schema, the dotted-path edit and the
// ONE write (PUT + If-Match + 409-adopt) are shared with the Overview, so the
// two pages cannot drift into two stores or two payloads.
import { SettingsDocSchema, putSettings, setPath, type SettingsDoc } from "./settings-save.ts"
import { injectRouterSheet } from "./tokens.ts"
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

// Run 34 P2: the control grammar is the kit's, drawn from the approved
// component board (Paper p-1A-0 / 13RS-0): md 30 control height, 6px radius,
// the field hairline, one drawn chevron, right-aligned numbers. Nothing here
// declares a pixel the token table does not name.
//
// Run 34 P5 (F-34-15): every surface below is a class. The page's view writes
// no inline style at all; the row carries its state as data attributes
// (data-inert / data-open / data-empty / data-selected) and the sheet owns the
// look, so the recipes sheet's hover and focus rules can reach the controls.
/** The drawn chevron the board replaces the OS select arrow with (13RS-0). */
const chevron = (h: any) =>
  h.svg.class("router-select-chevron").attr("width", "9").attr("height", "6").attr("viewBox", "0 0 9 6").attr("aria-hidden", "true").children(
    h.path.attr("d", "M1 1.5 L4.5 5 L8 1.5").attr("fill", "none").attr("stroke", "var(--color-meta)")
      .attr("stroke-width", "1.2").attr("stroke-linecap", "round").attr("stroke-linejoin", "round")
  )
export const SettingsCss = `
/* The carrier adds no box, so its blocks are the frame's flex children and the
   frame's one gap spaces them (13RT-0 §01 "body slot"; F-34-20). */
.router-settings { display: contents; }
.router-settings-block { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.router-settings-label { font-family: var(--font-mono); font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); color: var(--color-meta); }
/* One panel per block: the board's raised surface — bg, 1px panel hairline,
   radius-card — with one internal rule between rows, never inside an edge. */
.router-settings-panel { display: flex; flex-direction: column; min-width: 0; padding-inline: var(--spacing-4); }
.router-settings-panel > * + * { border-top: 1px solid var(--color-line-rule); }
/* A row: the label block on the left, the control on the right. Flex wrap lets
   a row fold its control onto its own line instead of painting past the gutter. */
/* P8 (ui-review major 12/13): 197Z-0/19CD-0 the row is min-height 44 with a 16px
   gap (12 at 390); the label block takes the free column so the control sits
   right instead of the block collapsing to a 205px strip. */
.router-settings-row { display: flex; align-items: center; gap: var(--spacing-4); flex-wrap: wrap; min-width: 0; min-height: var(--container-row); padding-block: 0; }
.router-settings-row-label-block { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
/* P8 (major 12/13): 1981-0/19DE-0 the row label is Inter 13/18 400 body ink. */
.router-settings-row-label { font-family: var(--font-ui); font-size: var(--text-label); font-weight: 400; line-height: var(--leading-label); color: var(--color-body); }
/* P8 (major 13): 19H3-0/19LO-0 the sub-line is Inter 12/16 meta. */
.router-settings-row-sub { font-family: var(--font-ui); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }
.router-settings-row[data-inert="true"] .router-settings-row-label,
.router-settings-row[data-inert="true"] .router-settings-row-sub { color: var(--color-placeholder); }
.router-settings-value { margin-left: auto; font-family: var(--font-mono); font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-ink); }
/* P8 (major 12/13): 198U-0/19D8-0/19HR-0/19MC-0 the note is Inter 13/18 meta with
   the board's 800px measure. */
.router-settings-note { font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-meta); max-width: 800px; padding-block: 8px; }
/* Run 35 (R-35-04): the runtime line each block opens with. It is state, not a
   control, so it takes the meta role; the warn tone (a block that is NOT
   applied) takes ink so it cannot be mistaken for an aside. */
.router-settings-effective { font-family: var(--font-ui); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); max-width: 800px; }
.router-settings-effective[data-tone="warn"] { color: var(--color-ink); }
.router-settings-chips { display: flex; flex-wrap: wrap; gap: 4px; padding-block: 6px; }
/* P8 (major 12): 1987-0/19CL-0 the tool chips are 24px on the page ground with
   the chip corner and 8px inline padding (1988-0 text mono 10.5/14 ink). */
.router-settings-chip { display: inline-flex; align-items: center; height: var(--container-control-sm); box-sizing: border-box; background: var(--color-bg); color: var(--color-ink); border: 1px solid var(--color-line-field); border-radius: var(--radius-chip); padding: 0 var(--spacing-2); font-family: var(--font-mono); font-size: var(--text-caption); line-height: var(--leading-caption); }
.router-settings-chips[data-inert="true"] .router-settings-chip { color: var(--color-placeholder); }
/* The kit Switch's drawn track and knob (13RS-0): line-field edge, line-panel
   track, surface knob, ink track when on, surface track and disabled knob inert. */
.router-switch { margin-left: auto; display: flex; align-items: center; justify-content: flex-start; width: 32px; height: 18px; padding: 0 2px; box-sizing: border-box; border: 1px solid var(--color-line-field); border-radius: var(--radius-pill); background: var(--color-line-panel); cursor: pointer; transition: background 120ms ease; }
.router-switch[aria-checked="true"] { justify-content: flex-end; background: var(--color-ink); }
.router-switch[data-inert="true"] { background: var(--color-surface); cursor: not-allowed; }
.router-switch-thumb { display: block; width: 12px; height: 12px; border-radius: var(--radius-round); background: var(--color-surface); }
.router-switch[data-inert="true"] .router-switch-thumb { background: var(--color-disabled); }
/* The kit Select's trigger, value, chevron, popup and options (13RS-0). A
   <button> trigger has no white UA ground, so the closed ground is declared
   here; the hover is the recipes sheet's, and the disabled and open grounds are
   row state attributes. */
.router-select-trigger { box-sizing: border-box; height: var(--container-control-md); display: inline-flex; align-items: center; justify-content: space-between; min-width: 146px; max-width: 100%; gap: 8px; padding-inline: var(--spacing-2); border-style: solid; border-width: 1px; border-color: var(--color-line-field); border-radius: var(--radius-input); background: var(--color-bg); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-ink); cursor: pointer; }
.router-select-trigger[data-inert="true"] { background: var(--color-surface); border-color: var(--color-line-rule); color: var(--color-placeholder); cursor: not-allowed; }
.router-select-trigger[data-open="true"] { background: var(--color-subtle); border-color: var(--color-line-field); }
.router-select-trigger[data-empty="true"] { color: var(--color-placeholder); }
.router-select-trigger[aria-invalid="true"] { border-color: var(--color-danger); }
.router-select-anchor { margin-left: auto; display: flex; align-items: center; }
.router-select-value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.router-select-icon { display: inline-flex; flex-shrink: 0; }
.router-select-chevron { display: block; flex-shrink: 0; }
.router-select-positioner { margin: 0; padding: 0; border: none; background: transparent; overflow: visible; }
.router-settings-popup { min-width: var(--anchor-width, 146px); max-height: 260px; overflow-y: auto; padding: 4px; display: flex; flex-direction: column; gap: 2px; background: var(--color-bg); border: 1px solid var(--color-line-panel); border-radius: var(--radius-input); box-shadow: var(--elevation-popover); letter-spacing: var(--tracking-none); }
.router-settings-option { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: var(--radius-chip); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); letter-spacing: var(--tracking-none); color: var(--color-body); cursor: pointer; }
.router-settings-option[data-selected="true"] { background: var(--color-subtle); color: var(--color-ink); }
.router-settings-option-text { flex: 1 1 auto; }
.router-settings-option-check { color: var(--color-ink); font-family: var(--font-mono); }
/* The kit NumberField: md 30, right-aligned mono, the field hairline. */
.router-number { margin-left: auto; display: inline-flex; align-items: center; height: var(--container-control-md); }
.router-number-group { display: inline-flex; align-items: center; }
.router-number-input { width: 146px; height: var(--container-control-md); box-sizing: border-box; margin: 0; padding-inline: 10px; text-align: right; font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-ink); border-style: solid; border-width: 1px; border-color: var(--color-line-field); border-radius: var(--radius-input); background: var(--color-bg); }
.router-number-input[data-inert="true"] { color: var(--color-disabled); background: var(--color-surface); border-color: var(--color-line-rule); }
/* The kit Slider: the 4px rule track, the ink fill and the 14px ring thumb. The
   kit writes the two position variables as inline styles on the parts; the sheet
   reads them, so the page writes no inline style at all. */
/* P8 (major 13): 19HM-0 track 180x4 at 1440, 150x4 at 390 — the 240/210 wrapper
   is the track plus the 52px value column and its 8px gap. */
.router-slider { margin-left: auto; display: inline-flex; align-items: center; gap: 8px; width: 240px; max-width: 100%; }
.router-slider-control { position: relative; flex: 1 1 auto; height: 14px; display: flex; align-items: center; cursor: pointer; touch-action: none; }
.router-slider-control[data-inert="true"] { cursor: not-allowed; }
/* Board 19HM-0 draws a 2px corner on the 4px track; no token names 2px, so the
   corner is derived from the chip radius (calc(4px / 2) computes to the board's
   2px) instead of adding a raw literal to the closed token table. */
.router-slider-track { position: relative; width: 100%; height: 4px; border-radius: calc(var(--radius-chip) / 2); background: var(--color-line-rule); }
.router-slider-indicator { position: absolute; left: 0; top: 0; height: 4px; border-radius: calc(var(--radius-chip) / 2); background: var(--color-ink); }
.router-slider-indicator[data-inert="true"] { background: var(--color-disabled); }
.router-slider-thumb { position: absolute; top: -5px; left: calc(var(--slider-thumb-position, 0%) - 7px); width: 14px; height: 14px; box-sizing: border-box; border-radius: var(--radius-round); border: 2px solid var(--color-ink); background: var(--color-bg); cursor: grab; }
.router-slider-thumb[data-inert="true"] { border-color: var(--color-disabled); cursor: not-allowed; }
/* P8 (minor 22): 19HP-0/19MA-0 the value is the body role, not ink. */
.router-slider-value { font-family: var(--font-mono); font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-body); min-width: 52px; text-align: right; }
.router-slider-value[data-inert="true"] { color: var(--color-placeholder); }
/* The one row action ("Edit subset", "+ add fallback"): a full-width row button. */
/* P8 (major 12/13): 1985-0/19CJ-0/19HG-0/19M1-0 the row action is Inter 13/18
   500 and owns the 44px row. */
.router-settings-action { display: flex; align-items: center; width: 100%; min-height: var(--container-row); text-align: left; border: none; background: transparent; padding: 0; font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); font-weight: 500; color: var(--color-ink); cursor: pointer; }
.router-settings-action[data-inert="true"] { color: var(--color-placeholder); cursor: default; }
/* D7 (P6, board 19M1-0): the fallback action sits right-aligned in its
   row; the subset editor action stays a full-width row button. */
.router-settings-action-end { width: fit-content; margin-left: auto; text-align: right; }
/* The inline tool-subset editor. */
.router-subset-editor { display: flex; flex-direction: column; gap: 4px; padding-block: 8px; }
.router-subset-tool { display: flex; align-items: center; gap: 6px; font-family: var(--font-mono); font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-ink); }
/* F-34-17 repair: the kit Checkbox root is a button, so the page draws the
   board box: field-role hairline, chip corner, ink ground when checked. The
   indicator marks with the page ground so it reads on ink. [data-control] on
   the root carries the shared hover and focus recipes (F-34-06/07). */
.router-subset-check { box-sizing: border-box; width: 14px; height: 14px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 1px solid var(--color-line-field); border-radius: var(--radius-chip); background: var(--color-bg); cursor: pointer; transition: background 120ms ease, border-color 120ms ease; }
.router-subset-check[aria-checked="true"] { background: var(--color-ink); border-color: var(--color-ink); }
.router-subset-check-box { display: none; width: 6px; height: 6px; border-radius: var(--radius-chip); background: var(--color-bg); }
.router-subset-check[aria-checked="true"] .router-subset-check-box { display: block; }
.router-subset-actions { display: flex; gap: 8px; padding-top: 4px; }
.router-subset-button { box-sizing: border-box; height: var(--container-control-sm); padding-inline: var(--spacing-3); border-radius: var(--radius-input); border: 1px solid var(--color-line-field); background: transparent; color: var(--color-body); font-family: var(--font-ui); font-size: var(--text-caption); cursor: pointer; }
.router-subset-button[data-primary="true"] { border-color: var(--color-ink); background: var(--color-ink); color: var(--color-bg); }
/* The frame's footer action cluster (DEC-34-03): Reset is the quiet action,
   Save changes the primary one; both are the board's control-lg height. */
.router-footer-button { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; height: var(--container-control-lg); padding-inline: var(--spacing-3); border: 1px solid var(--color-line-field); border-radius: var(--radius-input); background: var(--color-bg); color: var(--color-ink); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-meta); cursor: pointer; }
.router-footer-button[data-primary="true"] { background: var(--color-ink); border-color: var(--color-ink); color: var(--color-bg); }
.router-footer-button[aria-disabled="true"] { background: var(--color-subtle); border-color: var(--color-line-field); color: var(--color-disabled); cursor: not-allowed; }
/* P8 (ui-review major 12/13, minor 24): 19CC-0/19LK-0 the 390 panel pads 12 and
   the rows gap 12; the Roles slider track is 150 (19M6-0), i.e. 210 minus the
   52px value column and its 8px gap. */
@media (max-width: 760px) {
  .router-settings-panel { padding-inline: var(--spacing-3); }
  /* ui-review second pass R1 (board 19LL): the row is 324x54 with the label
     block 166 wide and the control BESIDE it - never wrapped under the label. */
  .router-settings-row { gap: var(--spacing-3); flex-wrap: nowrap; min-height: 54px; }
  .router-settings-row-label-block { flex: 0 1 auto; max-width: 166px; }
  .router-slider { width: 210px; }
}
`
export const SettingsPageSchema = Schema.Literals(["context", "roles"])
export type SettingsPageKind = typeof SettingsPageSchema.Type

export type SettingsRow =
  | { readonly kind: "eyebrow"; readonly text: string }
  | { readonly kind: "switch"; readonly label: string; readonly path: string; readonly value: boolean; readonly editable?: boolean }
  | { readonly kind: "select"; readonly label: string; readonly path: string; readonly value: string; readonly options: ReadonlyArray<string>; readonly sub?: string; readonly placeholder?: string; readonly editable?: boolean; readonly labels?: Readonly<Record<string, string>> }
  | { readonly kind: "number"; readonly label: string; readonly path: string; readonly value: number }
  | { readonly kind: "slider"; readonly label: string; readonly path: string; readonly value: number; readonly sub?: string; readonly editable?: boolean }
  | { readonly kind: "value"; readonly label: string; readonly value: string; readonly sub?: string }
  | { readonly kind: "action"; readonly label: string; readonly path: string; readonly editable?: boolean }
  | { readonly kind: "chips"; readonly path: string; readonly values: ReadonlyArray<string> }
  | { readonly kind: "note"; readonly text: string }
  // Run 35 (R-35-04): the runtime-state line a block opens with. It is not a
  // control - it says what the host will actually do, in the block's own words.
  | { readonly kind: "effective"; readonly path: string; readonly text: string; readonly tone: "state" | "warn" }

/**
 * Run 35 (DEC-35-11): the subset editor offers the 9 core DSH tool ids - the
 * lean allowlist the host's settings store defaults to. skill and ask_user_question
 * are NOT offered by default, and `code_run`/`list_tools` are not DSH tools at
 * all; `run_code` is the always-on PTC transport (tools.restrict() refuses to
 * mask it), so the page never offers any of them. A served document that still
 * carries an unknown id is named under the chips instead of being silently
 * dropped, because the runtime ignores ids it cannot select.
 */
export const KNOWN_TOOLS: ReadonlyArray<string> = [
  "read",
  "write",
  "edit",
  "bash",
  "grep",
  "glob",
  "todo_write",
  "working_directory",
  "subagent"
]

/** The subset is an allowlist: the child gets only the selected named tools. */
export const SUBSET_LIMITATION = "the child's context gets only the 9 core tools"

export const EFFECTIVE_MISSING = "runtime state not reported — the host sent no effective block"

/**
 * Run 35 slice D (R-35-04): the `effective` block the settings payload will
 * carry, one fragment per block of the page. The page renders it verbatim when
 * the host sends it; a host that sends `null` is saying it cannot tell, and the
 * page says that instead of guessing. Until the route field lands the page
 * derives the same rules from the saved document (deriveEffective), so the live
 * page cannot render an inert switch.
 */
export const EffectivePruneSchema = Schema.Struct({
  enabled: Schema.Boolean,
  mode: Schema.String,
  trigger: Schema.String,
  reason: Schema.String
})
// `applied` is the host's extra key: the saved subset resolved to at least one
// restrictable global tool. Optional, because the page must render a host that
// sends only supported/limitation - and it must not claim "applied" for it.
export const EffectiveSubsetSchema = Schema.Struct({
  supported: Schema.Boolean,
  limitation: Schema.String,
  applied: Schema.optional(Schema.Boolean)
})
export const EffectiveSummarySchema = Schema.Struct({ supported: Schema.Boolean, model: Schema.String })
export const EffectiveSchema = Schema.Struct({
  prune: EffectivePruneSchema,
  subset: EffectiveSubsetSchema,
  summary: EffectiveSummarySchema
})
export type Effective = typeof EffectiveSchema.Type
export type EffectivePrune = typeof EffectivePruneSchema.Type
export type EffectiveSubset = typeof EffectiveSubsetSchema.Type
export type EffectiveSummary = typeof EffectiveSummarySchema.Type

/**
 * The one line the prune block opens with. The page's vocabulary is the
 * document's (reference/summary/off); the runtime's is the pruner's
 * (off/reference/summarise/headTail), and the effective mode is the runtime's.
 */
export const pruneEffectiveLine = (prune: EffectivePrune): string => {
  if (prune.enabled) return "mode " + prune.mode + " · trigger " + prune.trigger + " — tool results are pruned"
  const why = prune.reason === "" ? "" : " · " + prune.reason
  return (prune.mode === "off" ? "mode off — nothing is pruned" : "off — nothing is pruned") + why
}

/**
 * The subset is an allowlist: one line states how it applies. A subset the host
 * resolved to nothing (disabled, or only ids it cannot select) is NOT applied,
 * so the line does not claim the restriction either.
 */
export const subsetEffectiveLine = (subset: EffectiveSubset): string => {
  if (!subset.supported) return "not applied — " + (subset.limitation === "" ? "this host cannot restrict a child's tools" : subset.limitation)
  if (subset.applied === false) return "not applied — no selected tool can be restricted"
  return "applied — " + (subset.limitation === "" ? SUBSET_LIMITATION : subset.limitation)
}

/** Whether the subset's line is a live state or an "it did not apply" warning. */
export const subsetApplied = (subset: EffectiveSubset): boolean => subset.supported && subset.applied !== false

/** Summarisation is either a real per-result model call or it is not offered. */
export const summaryEffectiveLine = (summary: EffectiveSummary): string =>
  summary.supported
    ? "per-result summary · model " + summary.model
    : "unsupported on this platform — results are not summarised"

/**
 * The page-side mirror of the host's resolvePrunePlan, used only while the route
 * sends no effective block. Load-bearing rules, the same ones the host implements:
 * an unsupported mode (including summary without the inline summariser) disables
 * pruning and carries its reason; enabled is false when the switch is off, the
 * mode is off or unsupported, or the trigger is off.
 */
export const deriveEffective = (context: ContextSettings): Effective => {
  const requested = context.prune.mode
  const summariseAvailable = context.lazySummary.enabled
  const known = requested === "reference" || requested === "summary" || requested === "off"
  const invalidSummary = requested === "summary" && !summariseAvailable
  const invalid = !known || invalidSummary
  const mode = invalidSummary || !known ? "off" : requested === "summary" ? "summarise" : requested
  const enabled = context.prune.enabled && !invalid && mode !== "off" && context.prune.trigger !== "off"
  const reason = invalidSummary
    ? "summary needs the inline summariser — enable the lazy-summary block or choose reference"
    : !known
      ? "unknown mode " + String(requested)
      : context.prune.enabled === false
        ? "the switch is off"
        : context.prune.trigger === "off" && mode !== "off"
          ? "trigger is off"
          : ""
  return {
    prune: { enabled, mode, trigger: context.prune.trigger, reason },
    subset: { supported: true, limitation: SUBSET_LIMITATION },
    summary: { supported: summariseAvailable, model: context.lazySummary.model }
  }
}

/** The ids in a saved subset outside the page's 9-core vocabulary. */
export const unknownTools = (tools: ReadonlyArray<string>): ReadonlyArray<string> =>
  tools.filter((tool) => !KNOWN_TOOLS.includes(tool))

export const contextRows = (
  context: ContextSettings,
  effective: Effective | null = deriveEffective(context)
): ReadonlyArray<SettingsRow> => {
  const rows: SettingsRow[] = []
  // The line a block opens with: only when the runtime state is known, and the
  // warn tone whenever the block is not applied.
  const state = (path: string, text: string, ok: boolean): void => {
    rows.push({ kind: "effective", path, text, tone: ok ? "state" : "warn" })
  }
  if (effective === null) rows.push({ kind: "note", text: EFFECTIVE_MISSING })
  const unknown = unknownTools(context.toolSubset.tools)
  rows.push({ kind: "eyebrow", text: "TOOL SUBSET FOR SUBAGENTS" })
  if (effective !== null) state("subset", subsetEffectiveLine(effective.subset), subsetApplied(effective.subset))
  rows.push(
    { kind: "switch", label: "restrict child tools", path: "context.toolSubset.enabled", value: context.toolSubset.enabled },
    { kind: "action", label: "Edit subset · " + String(context.toolSubset.tools.length) + " selected", path: "context.toolSubset.tools" },
    { kind: "chips", path: "context.toolSubset.tools", values: context.toolSubset.tools }
  )
  // A served document may still carry an id the runtime cannot restrict; it is
  // named instead of being dropped behind the user's back.
  if (unknown.length > 0) state("tools", "not a DSH tool: " + unknown.join(", ") + " — ignored at spawn", false)
  rows.push({ kind: "note", text: "Can reduce context size at spawn time by >50%." })
  rows.push({ kind: "eyebrow", text: "PRUNE TOOL RESULTS AT APPEND" })
  if (effective !== null) state("prune", pruneEffectiveLine(effective.prune), effective.prune.enabled)
  rows.push(
    { kind: "switch", label: "prune at append", path: "context.prune.enabled", value: context.prune.enabled },
    // The page's mode vocabulary is the domain's. "summary" is a working mode
    // only while the inline summariser exists - i.e. while the lazy-summary
    // block is on (host: resolvePrunePlan maps summary -> the pruner's
    // "summarise" only then, and refuses it otherwise). It is kept because the
    // summariser shipped in run 35 slice C; when it cannot run the effective
    // line above says the mode is refused, so the option is never a silent lie.
    { kind: "select", label: "mode", path: "context.prune.mode", value: context.prune.mode, options: ["reference", "summary", "off"] },
    { kind: "select", label: "trigger", path: "context.prune.trigger", value: context.prune.trigger, options: ["auto", "always", "off"] },
    { kind: "number", label: "trim above", path: "context.prune.trimAbove", value: context.prune.trimAbove },
    { kind: "number", label: "keep head", path: "context.prune.keepHead", value: context.prune.keepHead },
    { kind: "number", label: "keep tail", path: "context.prune.keepTail", value: context.prune.keepTail },
    { kind: "switch", label: "spill to disk", path: "context.prune.spill", value: context.prune.spill },
    { kind: "note", text: "Reduces the context size of tool results by >40%." }
  )
  rows.push({ kind: "eyebrow", text: "LAZY LOCAL SUMMARY" })
  if (effective !== null) state("summary", summaryEffectiveLine(effective.summary), effective.summary.supported)
  rows.push(
    { kind: "switch", label: "summarise locally", path: "context.lazySummary.enabled", value: context.lazySummary.enabled },
    { kind: "select", label: "model", path: "context.lazySummary.model", value: context.lazySummary.model, options: ["agent", "local", "remote"] },
    { kind: "number", label: "reserve", path: "context.lazySummary.reserve", value: context.lazySummary.reserve },
    { kind: "number", label: "per result", path: "context.lazySummary.perResult", value: context.lazySummary.perResult },
    { kind: "select", label: "identifiers", path: "context.lazySummary.identifiers", value: context.lazySummary.identifiers, options: ["index", "drop"] },
    { kind: "note", text: "Let subagents summarize their own context. Takes only around 0.6 seconds as the model is already warm." }
  )
  return rows
}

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

// R-37-03: the per-role context-window tiers. The value stored on the role is
// the token count; the label is the human tier the select shows. Default 131k
// mirrors the domain's DEFAULT_ROLE_WINDOW.
export const CONTEXT_WINDOWS = ["131000", "262000", "512000"] as const
export const CONTEXT_WINDOW_LABELS: Readonly<Record<string, string>> = {
  "131000": "131k",
  "262000": "262k",
  "512000": "512k"
}
// DEC-37-05: the Advisor is a larger remote model and must not be capped. Its
// select adds a "no cap" tier whose option value is the "none" sentinel (the kit
// Select shows the placeholder for an empty-string value, so the sentinel must be
// non-empty); picking it stores null on the role, and the Advisor defaults to it.
export const NO_CAP_VALUE = "none"
export const NO_CAP_LABEL = "no cap"
// Run 37 (F-37-04, proven limitation): DSH records the request context window
// only from the LLM adapter's model metadata and exposes no per-role/per-session
// cap, so a numeric tier cannot lower the recorded window below the model's.
// The Roles page says so next to a capped role instead of implying a cap that
// the runtime does not honour.
export const CONTEXT_WINDOW_LIMITATION_NOTE =
  "advisory only — DSH records the model's own context window and cannot be capped per role"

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
    // DEC-37-05: the Advisor's select adds a "no cap" tier (stored null) and
    // defaults to it; L1/L2/L3 keep the three numeric tiers (default 131k).
    const windowValue = settings.contextWindow === null ? NO_CAP_VALUE : String(settings.contextWindow)
    const windowOptions = role === "advisor" ? [NO_CAP_VALUE, ...CONTEXT_WINDOWS] : [...CONTEXT_WINDOWS]
    const windowLabels = role === "advisor" ? { [NO_CAP_VALUE]: NO_CAP_LABEL, ...CONTEXT_WINDOW_LABELS } : CONTEXT_WINDOW_LABELS
    rows.push({ kind: "select", label: "context window", path: "roles." + role + ".contextWindow", value: windowValue, options: uniqueValues([...windowOptions, windowValue]), labels: windowLabels })
    // F-37-04: a numeric tier cannot cap the recorded window (DSH has no
    // per-role window cap), so the page says the setting is advisory. The
    // Advisor's "no cap" needs no note - it asks for nothing.
    if (settings.contextWindow !== null) rows.push({ kind: "note", text: CONTEXT_WINDOW_LIMITATION_NOTE })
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
  catalogue: Schema.NullOr(Schema.Array(Schema.String)),
  // Run 35 (R-35-04): what the runtime will actually do. `effectiveSource` says
  // where it came from: the host's block ("host"), the saved document mirrored by
  // the page ("document"), or "none" when the host reported it cannot tell.
  effective: Schema.NullOr(EffectiveSchema),
  effectiveSource: Schema.Literals(["host", "document", "none"])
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
    issue: Schema.optional(Schema.NullOr(Schema.Struct({ field: Schema.String, message: Schema.String }))),
    // Run 35: the runtime truth the host applied with the save. Absent keeps the
    // block the page already renders.
    effective: Schema.optional(Schema.NullOr(EffectiveSchema))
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
 * Run 35 (R-35-04): a block the runtime reports as not applied is inert - its
 * switch included - instead of offering a control that changes nothing. The line
 * the block opens with carries the reason.
 */
const sectionUnsupported = (effective: Effective | null, path: string): boolean => {
  if (effective === null) return false
  if (path.startsWith("context.toolSubset.")) return !effective.subset.supported
  if (path.startsWith("context.lazySummary.")) return !effective.summary.supported
  return false
}

/**
 * A switch is inert when the section it governs is off or the prune block has
 * no reported window. The view renders aria-disabled and update refuses the
 * toggle, so a click cannot change the draft even without a native disabled
 * attribute.
 */
const switchDisabled = (model: { readonly draft: SettingsDoc; readonly windowTokens: number | null; readonly effective: Effective | null }, path: string): boolean =>
  sectionUnsupported(model.effective, path) ||
  (!isSectionSwitch(path) && (sectionOff(model.draft, path) || (path.startsWith("context.prune.") && model.windowTokens === null)))

/** The block's runtime line: the host's block when it sends one, else the mirror. */
const effectiveFor = (model: { readonly doc: SettingsDoc; readonly effective: Effective | null; readonly effectiveSource: "host" | "document" | "none" }): Effective | null =>
  model.effectiveSource === "document" ? deriveEffective(model.doc.context) : model.effective

/** Paths Roles only shows: the L1 policy-owned rows and the planned Advisor block. */
/**
 * L1, L2 and the Advisor run on every request (spec 13): their on/off is not a
 * field the page may write, and none of them renders a switch. Everything else
 * on those blocks — model, fallbacks and floor — is user configurable
 * (Owner, 2026-12-03, superseding the read-only half of DEC-25-13).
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
  // `effective` is the host's runtime-truth block (Run 35 R-35-04). Omitted means
  // the host does not send it yet, so the page mirrors the document's rules;
  // explicit null means the host answered that it cannot tell.
  props: Schema.Struct({
    doc: SettingsDocSchema,
    page: SettingsPageSchema,
    windowTokens: Schema.optional(Schema.NullOr(Schema.Number)),
    effective: Schema.optional(Schema.NullOr(EffectiveSchema))
  }),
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
    catalogue: props.doc.catalogue ?? null,
    // Run 35 (R-35-04): the host's block wins; an absent block is mirrored from
    // the served document below; an explicit null is "the host cannot tell".
    effective: props.effective ?? null,
    effectiveSource: props.effective === undefined ? ("document" as const) : props.effective === null ? ("none" as const) : ("host" as const)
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
      // R-37-03/DEC-37-05: the context-window tier is a token count on the role,
      // so the select's string value is stored as a number - except the Advisor's
      // "no cap" sentinel, which stores null.
      const nextValue = path.endsWith(".contextWindow") ? (value === NO_CAP_VALUE ? null : Number(value)) : value
      return applyEdit($, path, nextValue).evolve({ openSelect: null })
    },
    ChangedNumber: ($, { path, value }) => readOnlyPath(path) ? $.model : applyEdit($, path, value),
    ActionPressed: ($, { path }) => {
      if (readOnlyPath(path)) return $.model
      // Run 35: a block the runtime reports as not applied opens no editor.
      if (sectionUnsupported($.model.effective, path)) return $.model
      if (path === "context.toolSubset.tools") return openSubsetEditor($)
      if (/^roles\.[a-z0-9]+\.fallbacks$/.test(path)) {
        const role = path.split(".")[1] as RoleId
        const chain = $.model.draft.roles as unknown as Record<string, { readonly fallbacks: readonly string[] }>
        const current = chain[role]?.fallbacks ?? []
        return applyEdit($, path, [...current, ""])
      }
      return $.model
    },
    OpenSubsetEditor: ($) => sectionUnsupported($.model.effective, "context.toolSubset.tools") ? $.model : openSubsetEditor($),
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
    SaveSucceeded: ($, { doc, issue, effective }) => $.evolve({
      doc,
      draft: doc,
      docRev: doc.rev,
      // Run 35: the save answers with the runtime truth it applied. A host that
      // sends no block leaves the page's source as it was (the mirror follows the
      // saved document by itself).
      ...(effective === undefined || effective === null ? {} : { effective, effectiveSource: "host" as const }),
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
    // Run 35 (R-35-04): the controls read the draft, the runtime line reads the
    // truth - the host's block, or the mirror of the *saved* document while the
    // route sends none. An unsaved edit never rewrites what the runtime does.
    const effective = model.page === "context" ? effectiveFor(model) : null
    const rows = model.page === "context" ? contextRows(model.draft.context, effective) : rolesRows(model.draft.roles, model.catalogue)
    const noWindow = model.windowTokens === null
    // The section switch itself stays live; everything it governs turns disabled.
    const disabledFor = (row: SettingsRow): boolean => {
      if (row.kind === "switch") return switchDisabled(model, row.path)
      if (row.kind === "eyebrow" || row.kind === "note" || row.kind === "value" || row.kind === "effective") return false
      const path = row.path
      return sectionUnsupported(effective, path) || sectionOff(model.draft, path) || (path.startsWith("context.prune.") && noWindow)
    }
    const issueIndex = model.field === null ? -1 : rows.findIndex((row) => "path" in row && row.path === model.field)
    // Run 34 P5 (F-34-15): every row is a class. The element carries only its
    // state (data-inert / data-open / data-empty / data-selected) and the sheet
    // owns the look, so the recipes sheet's hover and focus rules are not masked
    // by an inline declaration.
    const labelled = (label: string, sub: string | undefined) =>
      h.div.class("router-settings-row-label-block").children(
        h.div.class("router-settings-row-label").children(label),
        ...(sub === undefined ? [] : [h.div.class("router-settings-row-sub").children(sub)])
      )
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
        return h.div.class("router-settings-note").children(row.text)
      }
      // Run 35: the block's runtime line. It is not a control, so it carries no
      // data-control; data-effective names which block it belongs to.
      if (row.kind === "effective") {
        return h.div.class("router-settings-effective")
          .attr("data-effective", row.path)
          .attr("data-tone", row.tone)
          .children(row.text)
      }
      if (row.kind === "value") {
        return h.div.class("router-settings-row").children(
          labelled(row.label, row.sub),
          h.div.class("router-settings-value").children(row.value)
        )
      }
      if (row.kind === "chips") {
        return h.div.class("router-settings-chips").attr("data-inert", String(disabled)).children(
          ...row.values.map((tool) =>
            h.span.class("router-settings-chip").attr("data-tool", tool).children(tool)
          )
        )
      }
      if (row.kind === "switch") {
        // Kit Switch: role=switch + aria-checked, the board's track and knob
        // (line-panel track, line-field border, surface knob; ink track when
        // on; surface track and disabled knob when inert).
        const inert = disabled || row.editable === false
        return h.div.class("router-settings-row").attr("data-inert", String(inert)).children(
          labelled(row.label, undefined),
          Switch(h, {
            props: { checked: row.value, disabled: inert },
            onToggle: ({ checked }) => SettingsMessage.Toggled({ path: row.path, value: checked }),
            view: (parts) =>
              parts.root(h.button
                .class("router-switch")
                .attr("aria-label", row.label)
                .attr("data-control", row.path)
                .attr("data-inert", String(inert))
                .attr("aria-invalid", rowInvalid ? "true" : undefined)
                .attr("aria-describedby", rowInvalid ? errorId : undefined)
              ).children(
                parts.thumb(h.span.class("router-switch-thumb"))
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
          label: option === "" ? (row.placeholder ?? "choose") : (row.labels?.[option] ?? option)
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
          view: (select) => h.div.class("router-settings-row").attr("data-inert", String(inert)).children(
            h.div.class("router-settings-row-label-block").children(
              select.label(h.div.class("router-settings-row-label")).children(row.label),
              ...(row.sub === undefined ? [] : [h.div.class("router-settings-row-sub").children(row.sub)])
            ),
            h.div.class("router-select-anchor").children(
              select.trigger(h.button
                .class("router-select-trigger")
                .attr("data-control", row.path)
                .attr("data-inert", String(inert))
                .attr("data-open", String(open))
                .attr("data-empty", String(row.value === ""))
                .attr("aria-invalid", invalid ? "true" : undefined)
                .attr("aria-describedby", invalid ? errorId : undefined)
              ).children(
                select.value(h.span.class("router-select-value")),
                select.icon(h.span.class("router-select-icon")).children(chevron(h))
              ),
              // A manual popover in the top layer: reset the UA's popover box
              // and style the popup, not the positioner (kit Select docs).
              select.positioner(h.div.class("router-select-positioner")).children(
                select.popup(h.div.class("router-settings-popup").attr("data-select-popup", row.path)).children(
                  ...items.map((item) =>
                    select.item({
                      element: h.div
                        .class("router-interactive router-settings-option")
                        .attr("data-control", row.path + ":" + item.value)
                        .attr("data-option", item.value)
                        .attr("data-selected", String(item.value === row.value)),
                      value: item.value
                    }).children(
                      select.itemText(h.div.class("router-settings-option-text")).children(item.label),
                      select.itemIndicator({
                        element: h.span.class("router-settings-option-check"),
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
                h.div.class("router-settings-row").attr("data-inert", String(disabled)).children(
                  field.label(h.label.class("router-settings-row-label")).children(row.label),
                  numberField.root(h.div.class("router-number")).children(
                    numberField.group(h.div.class("router-number-group")).children(
                      numberField.input(
                        field.control(h.input)
                          .class("router-number-input")
                          .attr("role", "spinbutton")
                          .attr("aria-valuenow", String(row.value))
                          .attr("data-control", row.path)
                          .attr("data-inert", String(disabled))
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
          view: (slider) => h.div.class("router-settings-row").attr("data-inert", String(inert)).children(
            labelled(row.label, row.sub),
            slider.root(h.div.class("router-slider")).children(
              slider.control(h.div.class("router-slider-control").attr("data-inert", String(inert))).children(
                slider.track(h.div.class("router-slider-track")).children(
                  slider.indicator(h.div.class("router-slider-indicator").attr("data-inert", String(inert))),
                  slider.thumb({
                    element: h.div.class("router-slider-thumb").attr("data-inert", String(inert)),
                    input: h.input
                      .attr("aria-label", row.label + " " + role)
                      .attr("data-control", row.path)
                      .attr("data-floor", role)
                      .attr("aria-invalid", rowInvalid ? "true" : undefined)
                      .attr("aria-describedby", rowInvalid ? errorId : undefined)
                  })
                )
              ),
              h.span.class("router-slider-value").attr("data-inert", String(inert)).children(String(row.value) + " tps")
            )
          )
        })
      }
      const role = row.path.split(".")[1] ?? ""
      const ariaLabel = row.path.startsWith("roles.") ? row.label + " " + role : row.label
      const opensEditor = row.path === "context.toolSubset.tools"
      const inert = disabled || row.editable === false
      return Button(h, {
        props: { disabled: inert },
        onPress: opensEditor ? SettingsMessage.OpenSubsetEditor() : SettingsMessage.ActionPressed({ path: row.path })
      })
        .class(row.path.endsWith(".fallbacks") ? "router-settings-action router-settings-action-end" : "router-settings-action")
        .attr("aria-label", ariaLabel)
        .attr("data-control", row.path)
        .attr("data-inert", String(inert))
        .attr("aria-invalid", rowInvalid ? "true" : undefined)
        .attr("aria-describedby", rowInvalid ? errorId : undefined)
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
          currentBlock().children.push(h.div.class("router-settings-note").attr("role", "note").children("window unknown — prune stays disabled until the host reports the model window"))
        }
        return
      }
      const block = currentBlock()
      block.children.push(render(row, disabled))
      if (row.kind === "action" && row.path === "context.toolSubset.tools" && model.editor !== null) {
        block.children.push(h.div.class("router-subset-editor").attr("data-subset-editor", "").children(
          ...KNOWN_TOOLS.map((tool) =>
            Checkbox(h, {
              key: "subset-" + tool,
              props: { checked: model.editor !== null && model.editor.draft.includes(tool) },
              onEmit: { Toggled: ({ checked }) => SettingsMessage.ToggledTool({ tool, checked }) },
              view: (box) =>
                h.label.class("router-subset-tool").children(
                  box.root(h.button.class("router-subset-check").attr("data-control", "").attr("aria-label", tool)).children(
                    box.indicator(h.span.class("router-subset-check-box"))
                  ),
                  h.span.children(tool)
                )
            })
          ),
          h.div.class("router-subset-actions").children(
            Button(h, { onPress: SettingsMessage.ApplySubset() })
              .class("router-subset-button").attr("data-control", "subset-apply").attr("data-primary", "true")
              .children("Apply"),
            Button(h, { onPress: SettingsMessage.CancelSubset() })
              .class("router-subset-button").attr("data-control", "subset-cancel")
              .children("Cancel")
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
        block.children.push(h.div.attr("id", errorId).attr("data-field", model.field ?? "").attr("data-error-layout", "row").class("router-field-error").children(model.message))
      }
    })
    const canSave = model.dirty && model.status !== "saving"
    // DEC-34-03: the footer is an action cluster only. No saved/rev/unsaved hint
    // line — the Save control's own aria-disabled state carries it.
    const footerActions = [
      Button(h, { onPress: SettingsMessage.ResetDraft() })
        .class("router-footer-button").attr("data-control", "settings-reset").children("Reset"),
      // F-34-17 repair: kit Button. The native disabled attribute the page set
      // while saving is now the kit disabled prop; the aria-disabled the footer
      // carries for the unclickable-but-not-saving case (a clean draft) is not
      // kit-owned while the button is enabled, so it still chains through.
      Button(h, {
        props: { disabled: model.status === "saving" },
        onPress: SettingsMessage.RequestedSave()
      })
        .class("router-footer-button").attr("data-control", "settings-save").attr("data-primary", "true")
        .attr("aria-label", "Save changes").attr("aria-disabled", canSave ? "false" : "true")
        .children(model.status === "saving" ? "Saving…" : "Save changes")
    ]
    return PageFrame(h, {
      // Both settings tabs mount inside the one frame (F-34-09): the same 1180
      // column, gutter, gap, ground and font as the other five.
      props: { variant: "railless", footer: "actions" },
      slots: {
        content: [
          h.div.class("router-settings")
            .attr("data-settings-page", model.page)
            .attr("data-dirty", String(model.dirty))
            .attr("data-status", model.status)
            .attr("data-rev", String(model.docRev))
            .children(
              ...blocks.map((entry) => h.div.class("router-settings-block").attr("data-settings-block", "").children(
                ...(entry.label === null ? [] : [h.div.class("router-settings-label").children(entry.label)]),
                h.div.class("router-settings-panel router-panel").attr("data-surface", "raised").children(...entry.children)
              )),
              ...(model.message === null
                ? []
                : [
                    h.div.class("router-field-error").attr("data-error-layout", "alert").attr("role", "alert")
                      .children(model.field === null ? model.message : model.field + " — " + model.message)
                  ])
            )
        ],
        footer: footerActions
      }
    })
  }
})
// The settings stylesheet is injected once per document (F-34-10).
if (typeof document !== "undefined" && document.head !== null) {
  injectRouterSheet(document, "settings", SettingsCss)
}
