import { Html } from "@effect/ui/html"
import { Schema } from "effect"
import { injectRouterSheet } from "./tokens.ts"

/**
 * Run 34 P4 (F-34-13): ONE state grammar for empty, loading and error.
 *
 * Approved source: Paper p-1A-0 board 13RU-0 "St · States" (T-039, approved
 * 2026-12-03). The board retires three competing grammars — `.router-state`
 * (20/24 title, 13/18 message, dashed 34px box), `.router-empty` (14px
 * weight 600, the only 600 in the UI, 12.5/16 table-name copy) and
 * `.router-empty-row` (12/16 plain text) — for this one presentational
 * component:
 *
 *  - three tones: neutral (empty), progress (loading), danger (error);
 *  - two densities: page (pad 56) and inline (pad 16, left aligned);
 *  - title T2 20/24 prose 500, message T5 13/18 Inter meta (max 330px);
 *  - optional mono code lines (T6/D3) for a field path or a payload summary;
 *  - a Toolbar action row: role="toolbar", gap 8, control-md 30;
 *  - a loading skeleton at fixed 100 / 72 / 44% widths, 8px tall.
 *
 * The component owns no copy and no message: a caller passes the strings and
 * the action buttons in the `actions` slot, so the shell's evidence states and
 * the pages' inline empty rows render the same anatomy without a second
 * grammar. `data-state-component`, `data-tone` and `data-density` are the
 * test/DevTools hooks.
 */

export const RouterStateToneSchema = Schema.Literals(["neutral", "progress", "danger"])
export type RouterStateTone = typeof RouterStateToneSchema.Type

export const RouterStateDensitySchema = Schema.Literals(["page", "inline"])
export type RouterStateDensity = typeof RouterStateDensitySchema.Type

export const RouterStateSchema = Schema.Struct({
  tone: RouterStateToneSchema,
  density: RouterStateDensitySchema,
  title: Schema.String,
  /** T5 message. Omitted when the existing copy is one sentence, never invented. */
  message: Schema.optional(Schema.String),
  /** The non-retryable explanation line; the message role, one step below. */
  note: Schema.optional(Schema.String),
  /** Optional mono code lines: a field path, or the payload summary. */
  code: Schema.optional(Schema.Array(Schema.String)),
  /** Loading only: the 8px skeleton at 100 / 72 / 44%. */
  loading: Schema.optional(Schema.Boolean)
})

/**
 * The board's anatomy, in tokens. `--radius-chip` (4px) is the closed radius
 * set's nearest step to the board's 2px skeleton corner; the radius set is
 * closed at six roles (P1), so the skeleton reuses a role rather than adding a
 * seventh.
 */
export const RouterStateCss = `
.router-state { display: flex; flex-direction: column; gap: 10px; min-width: 0; box-sizing: border-box; }
/* Two densities change only the padding (13RU-0 §01): the page state fills the
   frame's body; the inline state sits in a table body, left aligned. */
.router-state[data-density="page"] { padding-block: 56px; max-width: 620px; }
.router-state[data-density="inline"] { padding-block: 16px; padding-inline: 10px; max-width: 620px; }
.router-state-marker { display: flex; align-items: center; gap: 8px; }
.router-state-dot { width: 6px; height: 6px; flex-shrink: 0; border-radius: var(--radius-round); background: var(--color-line-panel); }
.router-state[data-tone="neutral"] .router-state-dot { background: var(--color-line-panel); }
.router-state[data-tone="progress"] .router-state-dot { background: var(--color-ink); }
.router-state[data-tone="danger"] .router-state-dot { background: var(--color-danger); }
.router-state-tone { font-family: var(--font-mono); font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
.router-state-title { font-family: var(--font-prose); font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; letter-spacing: var(--tracking-snug); color: var(--color-ink); }
.router-state-message, .router-state-note { font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-meta); margin: 0; max-width: 330px; }
.router-state-code { font-family: var(--font-mono); font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-meta); margin: 0; overflow-wrap: anywhere; }
.router-state-skeleton { display: flex; flex-direction: column; gap: 8px; width: 330px; max-width: 100%; padding-top: 2px; }
.router-state-skeleton-line { height: 8px; flex-shrink: 0; border-radius: var(--radius-chip); background: var(--color-subtle); }
.router-state-skeleton-line[data-width="100"] { width: 100%; }
.router-state-skeleton-line[data-width="72"] { width: 72%; }
.router-state-skeleton-line[data-width="44"] { width: 44%; }
/* The action row is the board's Toolbar: md 30 controls, gap 8. The state
   draws the recipe; the caller owns the message each button sends. */
.router-state-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.router-state-actions .router-button { box-sizing: border-box; height: var(--container-control-md); padding: 0 var(--spacing-3); border: 1px solid var(--color-line-field); border-radius: var(--radius-input); background: var(--color-bg); color: var(--color-ink); font-family: var(--font-ui); font-size: var(--text-label); line-height: var(--leading-label); cursor: pointer; }
.router-state-actions .router-button[data-primary="true"] { background: var(--color-ink); border-color: var(--color-ink); color: var(--color-bg); }
@media (max-width: 760px) {
  .router-state[data-density="page"] { padding-block: 32px; }
}
`

const TONE_LABEL: Record<RouterStateTone, string> = {
  neutral: "neutral",
  progress: "progress",
  danger: "danger"
}

/**
 * The one state component. A caller draws the action row in the `actions`
 * slot; with no actions passed the slot is empty and the row has no height.
 */
export const RouterState = Html.component({
  name: "RouterState",
  props: RouterStateSchema,
  slots: ["actions"],
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const { tone, density, title, message, note, code, loading } = h.props
    const codes = code ?? []
    return h.div
      .class("router-state")
      .attr("data-state-component", "")
      .attr("data-tone", tone)
      .attr("data-density", density)
      .children(
        h.div.class("router-state-marker").children(
          h.span.class("router-state-dot").attr("aria-hidden", "true").children(),
          h.span.class("router-state-tone").children(TONE_LABEL[tone])
        ),
        h.div.class("router-state-title").children(title),
        message === undefined || message === "" ? null : h.p.class("router-state-message").children(message),
        loading === true
          ? h.div.class("router-state-skeleton").attr("data-state-skeleton", "").children(
              h.div.class("router-state-skeleton-line").attr("data-width", "100").children(),
              h.div.class("router-state-skeleton-line").attr("data-width", "72").children(),
              h.div.class("router-state-skeleton-line").attr("data-width", "44").children()
            )
          : null,
        ...codes.map((line) => h.p.class("router-state-code").children(line)),
        note === undefined || note === "" ? null : h.p.class("router-state-note").children(note),
        h.div.class("router-state-actions").attr("role", "toolbar").attr("aria-label", "State actions").children(h.slots.actions)
      )
  }
})

if (typeof document !== "undefined" && document.head !== null) {
  injectRouterSheet(document, "state", RouterStateCss)
}
