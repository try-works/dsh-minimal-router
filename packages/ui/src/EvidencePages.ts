import { Html } from "@effect/ui/html"
import { Button, Field, Input, ListNavigation, Meter, Progress } from "@effect/ui-kit"
import { Command } from "@effect/ui"
import { UiSchema } from "@effect/ui"
import { Effect, Redacted, Schema } from "effect"
import {
  ActivityPayloadSchema,
  EnginePayloadSchema,
  ModelsPayloadSchema,
  RoutingPayloadSchema,
  TelemetrySeriesSchema,
  type ActivityPayload,
  type EnginePayload,
  type ModelsPayload,
  type RoutingPayload
} from "../../domain/src/evidence.ts"
import type { LedgerRow } from "../../domain/src/ledger.ts"
import { PageFrame, PageFrameVariantSchema } from "./PageFrame.ts"
import { injectRouterSheet } from "./tokens.ts"
import { RouterState } from "./StateComponent.ts"

/**
 * Approved Run 05 evidence pages (R7e repair 3): Models, Routing, Activity and
 * Engine, plus the shared read-only states.
 *
 * The pages render only fields the host evidence contract actually carries.
 * Approved boards show per-model KV/context/quantization, evictions and decode
 * percentiles the backend does not expose; those render as an explicit dash or
 * "not captured", never as a guessed number. Engine is the only page allowed
 * adapter field names (R-05-05); Models derives its remote catalog from policy,
 * never from the engine configuration.
 */

const MONO = "var(--font-mono)"
const SANS = "var(--font-prose)"
const INTER = "var(--font-ui)"
const INK = "var(--color-ink)"
const MUTED = "var(--color-meta)"
const FAINT = "var(--color-meta)"
const HAIRLINE = "var(--color-line-field)"
const ROW_LINE = "var(--color-line-rule)"
const PANEL = "var(--color-surface)"
const CARD = "var(--color-line-panel)"


export const EvidenceContentCss = `
/* Run 40 F-40-06: the hygiene gate forbids inline styles in a page module, so the
   geometry of a meter, a bar and a scatter dot comes from class steps of 5%. The
   number is always beside it in text, so nothing depends on the pixel. */
.router-meter-fill.w0, .router-telemetry-bar.h1{ width:0%;height:0%; }
.router-meter-fill.w1, .router-telemetry-bar.h1{ width:5%;height:5%; }
.router-meter-fill.w2, .router-telemetry-bar.h2{ width:10%;height:10%; }
.router-meter-fill.w3, .router-telemetry-bar.h3{ width:15%;height:15%; }
.router-meter-fill.w4, .router-telemetry-bar.h4{ width:20%;height:20%; }
.router-meter-fill.w5, .router-telemetry-bar.h5{ width:25%;height:25%; }
.router-meter-fill.w6, .router-telemetry-bar.h6{ width:30%;height:30%; }
.router-meter-fill.w7, .router-telemetry-bar.h7{ width:35%;height:35%; }
.router-meter-fill.w8, .router-telemetry-bar.h8{ width:40%;height:40%; }
.router-meter-fill.w9, .router-telemetry-bar.h9{ width:45%;height:45%; }
.router-meter-fill.w10, .router-telemetry-bar.h10{ width:50%;height:50%; }
.router-meter-fill.w11, .router-telemetry-bar.h11{ width:55%;height:55%; }
.router-meter-fill.w12, .router-telemetry-bar.h12{ width:60%;height:60%; }
.router-meter-fill.w13, .router-telemetry-bar.h13{ width:65%;height:65%; }
.router-meter-fill.w14, .router-telemetry-bar.h14{ width:70%;height:70%; }
.router-meter-fill.w15, .router-telemetry-bar.h15{ width:75%;height:75%; }
.router-meter-fill.w16, .router-telemetry-bar.h16{ width:80%;height:80%; }
.router-meter-fill.w17, .router-telemetry-bar.h17{ width:85%;height:85%; }
.router-meter-fill.w18, .router-telemetry-bar.h18{ width:90%;height:90%; }
.router-meter-fill.w19, .router-telemetry-bar.h19{ width:95%;height:95%; }
.router-meter-fill.w20, .router-telemetry-bar.h20{ width:100%;height:100%; }
.router-scatter-dot.w0{ left:0%; }
.router-scatter-dot.w1{ left:5%; }
.router-scatter-dot.w2{ left:10%; }
.router-scatter-dot.w3{ left:15%; }
.router-scatter-dot.w4{ left:20%; }
.router-scatter-dot.w5{ left:25%; }
.router-scatter-dot.w6{ left:30%; }
.router-scatter-dot.w7{ left:35%; }
.router-scatter-dot.w8{ left:40%; }
.router-scatter-dot.w9{ left:45%; }
.router-scatter-dot.w10{ left:50%; }
.router-scatter-dot.w11{ left:55%; }
.router-scatter-dot.w12{ left:60%; }
.router-scatter-dot.w13{ left:65%; }
.router-scatter-dot.w14{ left:70%; }
.router-scatter-dot.w15{ left:75%; }
.router-scatter-dot.w16{ left:80%; }
.router-scatter-dot.w17{ left:85%; }
.router-scatter-dot.w18{ left:90%; }
.router-scatter-dot.w19{ left:95%; }
.router-scatter-dot.w20{ left:100%; }
.router-scatter-dot.scatter-y-0{ bottom:0%; }
.router-scatter-dot.scatter-y-1{ bottom:5%; }
.router-scatter-dot.scatter-y-2{ bottom:10%; }
.router-scatter-dot.scatter-y-3{ bottom:15%; }
.router-scatter-dot.scatter-y-4{ bottom:20%; }
.router-scatter-dot.scatter-y-5{ bottom:25%; }
.router-scatter-dot.scatter-y-6{ bottom:30%; }
.router-scatter-dot.scatter-y-7{ bottom:35%; }
.router-scatter-dot.scatter-y-8{ bottom:40%; }
.router-scatter-dot.scatter-y-9{ bottom:45%; }
.router-scatter-dot.scatter-y-10{ bottom:50%; }
.router-scatter-dot.scatter-y-11{ bottom:55%; }
.router-scatter-dot.scatter-y-12{ bottom:60%; }
.router-scatter-dot.scatter-y-13{ bottom:65%; }
.router-scatter-dot.scatter-y-14{ bottom:70%; }
.router-scatter-dot.scatter-y-15{ bottom:75%; }
.router-scatter-dot.scatter-y-16{ bottom:80%; }
.router-scatter-dot.scatter-y-17{ bottom:85%; }
.router-scatter-dot.scatter-y-18{ bottom:90%; }
.router-scatter-dot.scatter-y-19{ bottom:95%; }
.router-scatter-dot.scatter-y-20{ bottom:100%; }
.router-meter { display: flex; flex-direction: row; align-items: center; gap: var(--spacing-3); }
.router-meter-label { width: 58px; flex-shrink: 0; text-align: right; font-family: var(--font-mono); font-size: var(--text-caption); color: var(--color-meta); }
.router-meter-track { flex: 1 1 auto; min-width: 0; height: 12px; background: var(--color-subtle); border-radius: var(--radius-chip); }
.router-meter-fill { height: 12px; background: var(--color-ink); border-radius: var(--radius-chip); }
.router-meter[data-danger="true"] .router-meter-fill { background: var(--color-danger); }
.router-meter-value { width: 56px; flex-shrink: 0; text-align: right; font-family: var(--font-mono); font-size: var(--text-caption); color: var(--color-ink); }
.router-telemetry-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--spacing-5); }
.router-telemetry-kpi { display: flex; flex-direction: column; gap: 2px; }
.router-telemetry-kpi-value { font-family: var(--font-mono); font-size: var(--text-title); color: var(--color-ink); }
.router-telemetry-kpi-sub { font-family: var(--font-mono); font-size: var(--text-caps); color: var(--color-meta); }
.router-telemetry-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--spacing-5); }
.router-telemetry-title { font-family: var(--font-sans); font-size: var(--text-body); color: var(--color-ink); }
.router-telemetry-unavailable { display: flex; flex-direction: column; gap: 2px; }
.router-telemetry-reason { font-family: var(--font-mono); font-size: var(--text-caption); color: var(--color-meta); }
.router-telemetry-foot { font-family: var(--font-mono); font-size: var(--text-caps); color: var(--color-meta); }
.router-scatter { position: relative; height: 150px; border-left: 1px solid var(--color-line-rule); border-bottom: 1px solid var(--color-line-rule); }
.router-scatter-dot { position: absolute; width: 5px; height: 5px; border-radius: 50%; background: var(--color-ink); opacity: 0.5; }
.router-scatter-dot[data-below-floor="true"] { background: var(--color-danger); }
.router-telemetry-bars { display: flex; flex-direction: row; align-items: flex-end; gap: var(--spacing-2); border-bottom: 1px solid var(--color-line-rule); }
.router-telemetry-bar-col { display: flex; flex-direction: column; align-items: center; gap: 4px; flex: 1 1 0; min-width: 0; }
.router-telemetry-bar-count { font-family: var(--font-mono); font-size: var(--text-caps); color: var(--color-ink); }
.router-telemetry-bar-track { display: flex; flex-direction: column; justify-content: flex-end; height: 96px; width: 100%; align-items: center; }
.router-telemetry-bar { width: 12px; background: var(--color-ink); border-radius: 2px 2px 0 0; }
.router-telemetry-bar-label { font-family: var(--font-mono); font-size: var(--text-caps); color: var(--color-meta); }

/* P8 (ui-review §8/§25): 16TR-0/16ZQ-0 the KPI strip pads 16 and, at 390, gaps 20. */
.router-kpis { display: flex; flex-wrap: wrap; gap: var(--spacing-6); border-top: 1px solid ${ROW_LINE}; border-bottom: 1px solid ${ROW_LINE}; padding-block: var(--spacing-4); }
/* D2 (board 17RD-0): inside the stats card the card owns the frame, so the
   band drops its own rules and the card's padding. */
.router-card .router-kpis { border-top: 0; border-bottom: 0; padding-block: 0; }
.router-kpi { display: flex; flex-direction: column; flex: 1 1 0%; min-width: 0; gap: 6px; padding-inline: 0; box-sizing: border-box; }
.router-kpi:first-child { padding-left: 0; }
/* P8 (ui-review blocker 4 / finding 25): the KPI VALUE is the mono data role on
   both boards (17UE-0, 1826-0, 16TU-0). The label and sub roles differ per page:
   Models runs the caps mono label + Inter caption (17UD-0/17UF-0), Activity the
   Inter label + mono sub (16TT-0/16TV-0), so Models scopes its variant below. */
.router-kpi-label { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-meta); white-space: nowrap; }
.router-kpi-value { font-family: ${MONO}; font-size: var(--text-kpi); line-height: var(--leading-kpi); font-weight: 400; font-variant-numeric: tabular-nums; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-kpi-sub { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* Run 39: an unavailable value is a name in the muted meta role - never the
   ink data role, never danger; it wraps instead of truncating. */
.router-kpi-value[data-gap="true"], .router-kpi-sub[data-gap="true"] { color: var(--color-meta); white-space: normal; overflow: visible; text-overflow: clip; }
/* Models only: Paper 17UD-0/1822-0 label Geist Mono 9.5/12 caps 0.06em. */
.router-kpis-stats .router-kpi-label { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; }
.router-kpis-stats .router-kpi-sub { font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); }

/* Owner (2026-12-04): the stacked cards in a routing column touched each other.
   The column is a flex stack with the board's 12px card gap, so every card in it
   - Decision order, Escapes, Pinned - is separated. */
.router-main { min-width: 0; display: flex; flex-direction: column; gap: var(--spacing-3); }
.router-rail { min-width: 0; display: flex; flex-direction: column; gap: var(--spacing-3); }
.router-table { min-width: 0; display: flex; flex-direction: column; overflow-x: auto; }
/* P8 (ui-review major 5 / minor 19): 17V5-0 header 44px, padding-inline 12, the
   1px ROW rule (not ink). The selection accent is an inset bar so the padding is
   the board's number instead of border + 10. */
.router-thead { display: flex; align-items: center; gap: var(--spacing-4); height: var(--container-row); box-sizing: border-box; flex-shrink: 0; padding-inline: var(--spacing-3); border-bottom: 1px solid ${ROW_LINE}; }
.router-th { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); text-transform: none; color: ${FAINT}; }
/* P8 (major 5): all five header cells are ONE role — Geist Mono 9.5/12 caps,
   0.06em, meta (17V7-0…17VB-0; 16UP-0 for Activity). The scoped selector beats
   the per-cell column classes that used to win the cascade. */
.router-thead .router-th { font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
/* ui-review second pass R7: every header cell is the one mono caps role, including
   the columns whose body cells are Inter (State). */
.router-thead .router-state-cell, .router-thead .router-th-model { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); }
.router-row { display: flex; align-items: center; gap: var(--spacing-4); min-height: var(--container-row); box-sizing: border-box; flex-shrink: 0; padding-inline: var(--spacing-3); border-bottom: 1px solid ${ROW_LINE}; }
.router-row[data-selected="true"] { background: ${PANEL}; box-shadow: inset 2px 0 0 ${INK}; }
.router-cell { min-width: 0; }
/* The Models head cell grows with the model column (was an inline flex). */
.router-model-cell { flex: 388 1 0; min-width: 0; }
.router-th-model { flex: 388 1 0; min-width: 0; }
.router-model-button { font: inherit; color: inherit; background: transparent; border: 0; padding: 0; text-align: left; cursor: pointer; display: block; max-width: 100%; transition: color 120ms ease; }
.router-model-name { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); font-weight: 400; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* Board 17Q9-0 at 1440: the model cell is one line - role, state and context
   are their own columns; the sub line only exists on the 390 board. */
.router-model-sub { display: none; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-mobile-sub { display: none; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); white-space: normal; overflow-wrap: anywhere; }
/* P8 (§6): 17Z0-0 state Inter 13/18 body ink; 17YZ-0 role caps 9.5; 17Z1-0 context
   mono 12/16 ink. */
/* Run 36 (R-36-04, DEC-36-04): the provider column is replaced by the state
   column, which names the residency and the sample's provenance (R-36-07) in
   the mono meta role. */
.router-state-cell { flex: 160 1 0; min-width: 0; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }
.router-role-cell { flex: 200 1 0; min-width: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: ${MUTED}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-num-cell { width: 66px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
.router-context-cell { flex: 100 1 0; min-width: 0; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${INK}; }
.router-mobile-only { display: none; }
/* P8 (ui-review major 6): 17ZO-0/1842-0 the selected card pads 20 and gaps 16. */
.router-detail { min-width: 0; display: flex; flex-direction: column; gap: var(--spacing-4); padding: var(--spacing-5); }
/* P8 (blocker 4 / finding 6): 1842-0/1844-0 the detail label is the caps mono role. */
.router-detail-label { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
.router-detail-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
/* P8 (finding 6): 17ZS-0 title Inter 14/20 500 (the D2 17px step was not the board). */
.router-detail-title { font-family: ${INTER}; font-size: var(--text-body); line-height: var(--leading-body); font-weight: 500; color: ${INK}; }
.router-detail-sub { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${MUTED}; }
/* P8 (finding 6): 17ZW-0/1848-0 KV row 30px, gap 12 over the row rule. */
.router-kv-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: var(--spacing-8); align-items: start; }
.router-kv-col { display: flex; flex-direction: column; min-width: 0; }
.router-kv { display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-3); flex-wrap: wrap; border-top: 1px solid ${ROW_LINE}; min-height: var(--container-control-md); box-sizing: border-box; padding: 0; min-width: 0; }
/* P8 (finding 6): 17ZX-0 key Inter 13/18 400 body ink; 17ZY-0 value Geist Mono 12/16 ink. */
.router-kv-key { width: 120px; flex-shrink: 0; font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); font-weight: 400; letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-body); }
.router-kv-value { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${INK}; text-align: right; max-width: 100%; overflow-wrap: anywhere; }
/* P8 (blocker 4): 17RB-0/1820-0 the note body is the 13/18 Inter prose role. */
.router-note { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-body); margin: 0; }
/* Models pressure band: the mono data row above the table (was an inline style).
   P8 (finding 19): 17UU-0 is mono 12/16 meta, gap 20, padding-top 14, no rule. */
.router-pressure { display: flex; align-items: center; gap: var(--spacing-5); flex-wrap: wrap; padding: 14px 0 0; border-bottom: 0; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }

/* Routing */
.router-decision { display: flex; flex-direction: column; gap: 10px; padding-bottom: 12px; }
.router-decision-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
.router-decision-left { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.router-decision-title { font-family: var(--font-prose); font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; color: ${INK}; }
/* P8 (major 10): 1628-0/16I8-0 the decision sub is Inter 13/18 meta. */
.router-decision-sub { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); color: ${MUTED}; }
/* Run 36 (R-36-10/F-36-V2): the ceiling a headroom decision recorded is a data
   fragment, so it keeps the mono role inside the Inter decision sentence. */
.router-decision-ceiling { font-family: ${MONO}; font-size: var(--text-meta); font-variant-numeric: tabular-nums; color: var(--color-meta); }
/* D4 (P6, board 19QD-0): the policy-rev line is a third sentence row under the
   decision subtitle, not a right-hand card-head meta. */
.router-decision-meta { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }
/* Run 36 (DEC-36-08): the candidates the role chain passed over, one per line. */
.router-decision-skips { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); overflow-wrap: anywhere; }
.router-decision-right { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
/* P8 (major 10): 1629-0 applied is an 18px chip with the chip corner. */
.router-applied { display: inline-flex; align-items: center; height: 18px; box-sizing: border-box; background: ${INK}; color: var(--color-bg); font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); padding-inline: 6px; border-radius: var(--radius-chip); text-transform: uppercase; }
/* Run 36 (R-36-06): the outcome chip reads "not applied · <reason>" - the
   reason is prose, so this chip is the meta step and never upper-cased. */
.router-not-applied { display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; min-height: 18px; box-sizing: border-box; max-width: 100%; border: 1px solid var(--color-danger); border-radius: var(--radius-chip); color: var(--color-danger); font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-none); padding: 2px 6px; text-align: right; }
.router-decision-id { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
.router-stepper { display: flex; flex-wrap: wrap; align-items: center; gap: 24px; padding: 8px 0 2px; }
.router-step { display: inline-flex; align-items: center; gap: 6px; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-meta); }
.router-step[data-current="true"] { color: ${INK}; font-weight: 500; }
.router-step-check { font-size: var(--text-caps); color: ${INK}; }
/* Owner (2026-12-04): Decision order and Escapes are cards on the board (17V5-0
   and 17YV-0 draw the panel border and radius); they rendered borderless here. */
.router-gates { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; border: 1px solid var(--color-line-panel); border-radius: var(--radius-card); background: var(--color-bg); padding: var(--spacing-4); }
/* P8 (major 10): 163P-0/16M7-0 the decision-order head is a 44px row, pad 16. */
.router-gates-head { display: flex; align-items: center; height: var(--container-row); box-sizing: border-box; font-family: ${SANS}; font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; letter-spacing: var(--tracking-none); text-transform: none; color: ${INK}; padding-inline: 0; }
/* P8 (major 10): 163R-0/16M9-0 the gate row is 44px, pad-inline 16, gap 16, and
   its rule is the row's top edge. The current row keeps the accent as an inset.
   (Was 52px + a 2px-border offset; measured 53 and 61.) */
.router-gate { display: flex; align-items: center; height: var(--container-row); box-sizing: border-box; flex-shrink: 0; padding-inline: var(--spacing-4); gap: var(--spacing-4); border-top: 1px solid ${ROW_LINE}; }
.router-gate[data-current="true"] { background: var(--color-subtle); box-shadow: inset 2px 0 0 ${INK}; }
.router-gate-index { width: 16px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); color: var(--color-meta); }
.router-gate-name { width: 92px; flex-shrink: 0; font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); font-weight: 500; color: ${INK}; }
/* P8 (major 10): 163U-0/16MC-0 the meaning is Inter 13/18 meta, not 10.5. */
.router-gate-meaning { flex: 1 1 0%; font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); color: ${MUTED}; }
.router-gate-source { width: 64px; flex-shrink: 0; text-align: right; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
.router-panel-label { font-family: ${SANS}; font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; letter-spacing: var(--tracking-none); text-transform: none; color: ${INK}; }
.router-panel-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${INK}; padding: 4px 0; }
.router-panel-value { font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: ${MUTED}; }
.router-ceiling { display: flex; align-items: baseline; gap: 6px; }
.router-ceiling-value { font-size: var(--text-kpi); line-height: var(--leading-kpi); color: ${INK}; }
.router-ceiling-unit { font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
/* Kit Meter parts (F-34-17 repair): the ceiling gauge. The root carries the
   margin, the track the 4px ground, the indicator the ink fill at the kit's
   own width. */
.router-ceiling-gauge { margin: 8px 0 4px; }
.router-bar { position: relative; height: 4px; background: ${HAIRLINE}; }
.router-bar-fill { position: absolute; left: 0; top: 0; bottom: 0; background: ${INK}; }
.router-escapes { display: flex; flex-direction: column; gap: 2px; border: 1px solid var(--color-line-panel); border-radius: var(--radius-card); background: var(--color-bg); padding: var(--spacing-4); }
.router-escape { display: flex; align-items: center; gap: 10px; height: 26px; }
/* P8 (major 10): 164K-0 label Inter 13/18 body ink width 92; 164L-0 count mono 12/16. */
.router-escape-name { width: 92px; flex-shrink: 0; font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-body); }
.router-escape-count { min-width: 28px; flex-shrink: 0; text-align: right; white-space: nowrap; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${INK}; }
.router-escape-track { flex: 1 1 0%; height: 2px; background: ${ROW_LINE}; position: relative; }
.router-escape-fill { position: absolute; left: 0; top: 0; bottom: 0; background: ${INK}; }

/* Activity */
.router-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
/* P8 (ui-review major 7): 16TH-0/16TJ-0 the filter chips are 24px Inter 12/16
   controls with 8px inline padding and the 13/18-family ink; they read as
   micro-labels at 9.5px mono. */
.router-filter-chip { display: inline-flex; align-items: center; min-height: var(--container-control-sm); transition: background 120ms ease, color 120ms ease; font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); color: var(--color-ink); background: var(--color-bg); border: 1px solid ${HAIRLINE}; border-radius: var(--radius-chip); padding: 0 var(--spacing-2); cursor: pointer; }
.router-filter-chip[aria-pressed="true"] { background: ${INK}; border-color: ${INK}; color: var(--color-bg); }
.router-filter-meta { margin-left: auto; display: inline-flex; align-items: center; gap: 10px; }
.router-filter-count { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
/* P8 (major 7): 16ZO-0 the csv action is a 24px Geist Mono 12/16 control. */
.router-export { box-sizing: border-box; min-height: var(--container-control-sm); display: inline-flex; align-items: center; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); color: var(--color-meta); background: var(--color-bg); border: 1px solid ${CARD}; border-radius: var(--radius-chip); padding: 0 var(--spacing-2); transition: background 120ms ease, color 120ms ease; }
/* P8 (major 8): 16UO-0 the header is a 44px surface band, pad-inline 16, over
   the rows' own top rules (not an ink underline). */
.router-activity-head { display: flex; align-items: center; height: var(--container-row); box-sizing: border-box; flex-shrink: 0; padding-inline: var(--spacing-4); background: var(--color-surface); }
/* P8 (major 8): 16UP-0 one caps mono header role on Activity too. */
.router-activity-head .router-th { font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
.router-activity-row { display: flex; align-items: center; min-height: var(--container-row); box-sizing: border-box; flex-shrink: 0; padding-inline: var(--spacing-4); border-top: 1px solid ${ROW_LINE}; }
.router-activity-row[data-selected="true"] { background: var(--color-subtle); box-shadow: inset 2px 0 0 ${INK}; }
/* P8 (major 8): 16UX-0/176R-0 time Geist Mono 12/16 (390 width 36). */
.router-time { width: 56px; flex-shrink: 0; white-space: nowrap; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; }
/* F-36-09 (Run 36 repair): the Activity row is a fluid budget, not a fixed
   one. The request column is the page's primary data, so it never drops below
   the harness minimum of 140px, and the five secondary columns may shrink to
   the floors named below when the pane is narrower than their preferred
   widths. The floors put the row's minimum at 728px in the base band and 698px
   in the <=1180 band - both under the harness panes measured at 1181 (834)
   and 1101 (755) - so the table never needs horizontal scroll just above a
   band and the request column always keeps its 140px. At 1440 nothing
   shrinks: the preferred widths are still the board's numbers. */
.router-request { flex: 1 1 160px; min-width: 140px; display: flex; flex-direction: column; gap: 2px; }
/* P8 (major 8): 16UZ-0/176S-0 the request title is Inter 13/18 400. */
.router-request-title { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); font-weight: 400; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-request-sub { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-activity-model { width: 150px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; }
/* F-36-09: the secondary columns compress to these floors instead of forcing
   the row wider than the pane; the model column stays the row's fixed identity. */
.router-activity-gate { width: 150px; min-width: 100px; flex-shrink: 1; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; }
/* R-36-08: the role column (l1|l2|l3|advisor|unknown, em dash when absent). */
.router-activity-role { width: 80px; min-width: 50px; flex-shrink: 1; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; }
.router-activity-policy { width: 90px; min-width: 50px; flex-shrink: 1; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; }
.router-activity-outcome { width: 120px; min-width: 100px; flex-shrink: 1; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; }
.router-activity-outcome[data-outcome="not-applied"] { color: var(--color-danger); }
.router-activity-decision { width: 80px; min-width: 50px; flex-shrink: 1; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; text-align: right; }
/* P8 (major 9): 174E-0/174F-0 the record card has no inner padding; its head is
   the surface strip with padding 12 and its rows own their 12px inset. */
.router-record { display: flex; flex-direction: column; gap: 0; padding: 0; overflow: clip; }
.router-record-head { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: var(--spacing-3); background: var(--color-surface); font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: ${FAINT}; }
.router-record-body { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-body); overflow-wrap: anywhere; }
/* P8 (major 9): 174I-0 the joined-record row is 44px high, pad-inline 12, rule
   on its top edge (measured 25px). */
.router-record-row { display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-3); min-height: var(--container-row); box-sizing: border-box; padding-block: 0; padding-inline: var(--spacing-3); border-top: 1px solid ${ROW_LINE}; }
.router-record-row > span:last-child { flex: 1 1 0%; min-width: 0; text-align: right; }
/* D5 (P6, board 16WM-0…16WY-0): the joined-record labels are sentence-case
   meta text; only the record head keeps the caps grammar.
   P8 (major 9): 174J-0 label width 92, mono 12/16 meta. */
.router-record-label { width: 92px; flex-shrink: 0; color: var(--color-meta); text-transform: none; letter-spacing: var(--tracking-none); }
.router-pager { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.router-pager-text { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
.router-pager-buttons { display: inline-flex; align-items: center; gap: 12px; }
.router-pager-button { min-height: var(--container-control-sm); display: inline-flex; align-items: center; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-body); background: transparent; border: 0; cursor: pointer; padding: 0; transition: color 120ms ease; }
.router-pager-button:disabled { color: var(--color-placeholder); cursor: default; }

/* Engine */
/* P8 (ui-review major 6): 17UA-0/17V0-0 the Models cards pad 20 at 1440 (16 at
   390, see the narrow block); the other pages' cards keep the 16px panel pad. */
.router-card { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
.router-card[data-card-density="models"] { padding: var(--spacing-5); }
.router-card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
/* Owner report (2026-12-05): a long model name beside the title squeezed "Ceiling"
   into "Ceilin g". The title is nowrap and never shrinks; the meta takes the
   remaining width and wraps there. */
.router-card-head .router-card-label { flex: 0 0 auto; white-space: nowrap; }
.router-card-head .router-card-meta { flex: 1 1 auto; min-width: 0; text-align: right; overflow-wrap: anywhere; }
.router-card-label { font-family: ${SANS}; font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; letter-spacing: var(--tracking-none); text-transform: none; color: ${INK}; }
.router-card-meta { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); text-transform: none; color: ${MUTED}; }
/* Board sub-labels are caps (CONTEXT BANDS, CURRENT DECISION); card titles are T2. */
.router-caps-label { white-space: nowrap; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
/* Board 17SH-0: the adapters are compact pills, not a full-width segmented control. */
.router-segment { display: flex; flex-wrap: wrap; gap: var(--spacing-2); min-width: 0; }
.router-segment-chip { flex: 0 0 auto; display: inline-flex; align-items: center; box-sizing: border-box; min-width: 0; white-space: nowrap; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); height: var(--container-control-sm); padding-inline: 10px; border-radius: var(--radius-chip); border: 1px solid var(--color-line-rule); background: var(--color-surface); color: var(--color-placeholder); }
.router-segment-chip[data-current="true"] { background: ${INK}; border-color: ${INK}; color: var(--color-bg); }
.router-segment-chip[data-future="true"] { color: var(--color-placeholder); }
/* P8 (ui-review major 11): 17T7-0/17X7-0 the field is ONE 44px row — label
   left (120 at 1440, 104 at 390), 30px input right — not a stacked 62px column. */
.router-field { display: flex; flex-direction: row; align-items: center; gap: var(--spacing-4); min-height: var(--container-row); min-width: 0; }
/* P8 (major 11): 17T8-0 label 120px Inter 13/18 body ink. */
.router-field-label { width: 120px; flex-shrink: 0; font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-body); }
/* P8 (major 11): 17T9-0/17X9-0 the input is 30px and takes the rest of the row. */
.router-input { height: var(--container-control-md); box-sizing: border-box; flex: 1 1 0%; min-width: 0; padding: 0 10px; border: 1px solid ${HAIRLINE}; border-radius: var(--radius-input); background: var(--color-bg); font-family: ${MONO}; font-size: var(--text-meta); color: ${INK}; }
.router-engine-columns { display: flex; gap: var(--spacing-4); }
.router-engine-columns > .router-field { flex: 1 1 0%; min-width: 0; }
.router-button { font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); padding: 8px 12px; border-radius: var(--radius-input); border: 1px solid ${HAIRLINE}; background: var(--color-bg); color: ${INK}; cursor: pointer; transition: background 120ms ease, color 120ms ease; }
.router-button[data-variant="primary"] { background: ${INK}; border-color: ${INK}; color: var(--color-bg); }
.router-button:disabled, .router-button[aria-disabled="true"] { color: var(--color-placeholder); cursor: not-allowed; background: var(--color-subtle); border-color: ${HAIRLINE}; }
.router-engine-note { margin-left: auto; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
.router-engine-status { display: flex; flex-wrap: wrap; gap: 4px 12px; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }
.router-engine-model { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 8px 0; border-top: 1px solid ${ROW_LINE}; font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${INK}; }
.router-engine-model:first-of-type { border-top: 0; }
.router-engine-model-state { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${MUTED}; }
.router-health { display: flex; gap: 0; flex-wrap: wrap; }
.router-health-item { flex: 1 1 0%; min-width: 0; display: flex; flex-direction: column; gap: 4px; padding-inline: 16px; border-left: 1px solid ${ROW_LINE}; }
.router-health-item:first-child { padding-left: 0; border-left: 0; }
/* P8 (major 11): 17SO-0 the facts row pads 12 and gaps 24 over the row rule; at
   390 (17WQ-0) each fact is a label+value row (see the narrow block). */
.router-engine-facts { display: flex; flex-wrap: wrap; gap: var(--spacing-6); border-top: 1px solid var(--color-line-rule); padding: var(--spacing-3); margin-top: 0; }
.router-engine-fact { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
/* P8 (major 11): 17SQ-0 label Geist Mono 9.5 caps meta; 17SR-0 value Geist Mono
   12/16 ink (was Inter 13/18 body). */
.router-engine-fact-label { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
.router-engine-fact-value { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-ink); }
/* Run 39: a field the engine cannot report names its cause in muted meta -
   unavailable is not an error and never reads as zero (F-34-08 attribute
   selector keeps this rule a distinct key). */
.router-engine-fact-value[data-gap="true"] { color: var(--color-meta); }
/* Run 39: the same muted cause styling for the Catalogue context cell and the
   selected-model facts, so a gap never reads as zero in the data roles. */
.router-context-cell[data-gap="true"], .router-kv-value[data-gap="true"] { color: var(--color-meta); }
.router-engine-grid { display: flex; flex-direction: column; gap: var(--spacing-7); align-items: stretch; width: 100%; }
.router-engine-grid > .router-card { width: 100%; }

/* Shared notices (the state grammar lives in ./StateComponent.ts) */
.router-notice { display: flex; align-items: flex-start; gap: var(--spacing-3); padding: 10px var(--spacing-4); }
.router-notice-tag { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-meta); border: 1px solid ${HAIRLINE}; border-radius: var(--radius-chip); padding: 4px 4px; flex-shrink: 0; }
.router-notice-title { font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); font-weight: 500; color: ${INK}; }
.router-notice-message { font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
.router-notice-actions { margin-left: auto; display: flex; gap: 8px; flex-shrink: 0; }

@media (max-width: 1180px) {
  /* The split frame gives the table column 8/12 of the page; between 760 and
     1180 the fixed Activity columns (612px) used to exceed it, and the flex
     request column collapsed until its text stacked one glyph per line. */
  .router-activity-model { width: 120px; }
  .router-activity-role { width: 70px; }
  .router-activity-gate { width: 110px; }
  .router-activity-policy { width: 70px; }
  .router-activity-outcome { width: 100px; }
  .router-activity-decision { width: 72px; }
}
/* D2 (P6): the Models catalogue is full-width now (board 17RD-0), so the
   provider+model+role+state+context row (574px fixed + 120px model floor) fits
   every ≥760 budget; the split-column hiding budgets retire with it. */
@media (max-width: 1100px) {
  .router-activity-gate { display: none; }
  .router-activity-model { width: 110px; }
}
@media (max-width: 900px) {
  /* F-36-09: the 80px request floor only existed while this table lived in the
     split 8/12 column; with the base 140px floor (above) the request column
     keeps its budget at 761-900 too, and policy is the column that retires. */
  .router-activity-policy { display: none; }
}
@media (max-width: 760px) {
  /* P8 (ui-review §8/§9/§11/§25): the narrow-board values the 390 artboards name. */
  .router-kpis { flex-wrap: wrap; padding-block: var(--spacing-4); gap: var(--spacing-5); }
  .router-kpi { flex: 1 1 44%; padding-inline: 0; min-width: 44%; margin-bottom: 12px; }
  .router-kpi:nth-child(odd) { padding-right: 12px; }
  .router-card[data-card-density="models"] { padding: var(--spacing-4); }
  .router-role-cell, .router-num-cell, .router-context-cell, .router-state-cell { display: none; }
  /* ui-review second pass R2 (board 182X): the catalogue row is 61px with an
     18px second line. Run 36: the line carries the role; the state sits in its
     own slot beside the name. */
  .router-row { flex-wrap: wrap; padding: var(--spacing-3); gap: var(--spacing-2); min-height: 61px; }
  .router-mobile-only { display: flex; flex-direction: row; align-items: baseline; gap: var(--spacing-2); margin-left: auto; flex-shrink: 0; }
  /* ui-reviewb #2: leave room for the state so it sits BESIDE the name, not on a
     third line; the row is two lines (61px) on board 182X. */
  .router-model-cell { flex: 1 1 auto; min-width: 0; max-width: calc(100% - 104px); }
  /* Run 36: the state beside the name is the same mono value as its column. */
  .router-mobile-state { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }
  .router-model-sub { display: none; }
  .router-mobile-sub { display: block; font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }
  .router-kv-value { max-width: 100%; }
  .router-kv-grid { grid-template-columns: 1fr; }
  .router-detail { overflow: visible; padding: var(--spacing-4); }
  .router-decision-title { font-size: var(--text-kpi); line-height: var(--leading-kpi); }
  /* ui-review second pass R4 (boards 16M9/16ME/16MJ/16MO): 348x69, pad 16, gap 10. */
  .router-gate { height: auto; min-height: 69px; padding: var(--spacing-4); gap: 10px; }
  .router-gate-index { width: 18px; }
  .router-gate-name { width: 78px; font-size: var(--text-label); line-height: var(--leading-label); }
  .router-gate-meaning { font-size: var(--text-label); line-height: var(--leading-label); }
  .router-gate-source { width: 52px; font-size: var(--text-caps); }
  .router-filters { gap: 6px; }
  .router-filter-meta { margin-left: 0; width: 100%; justify-content: flex-end; }
  .router-activity-head { display: none; }
  .router-activity-row { flex-wrap: wrap; padding: var(--spacing-3); gap: 2px; }
  .router-activity-model, .router-activity-role, .router-activity-gate, .router-activity-policy, .router-activity-decision { display: none; }
  .router-request-sub { font-size: var(--text-caption); line-height: var(--leading-caption); white-space: normal; overflow: visible; }
  .router-activity-outcome { margin-left: auto; width: auto; }
  .router-time { width: 40px; flex-shrink: 0; align-self: flex-start; padding-top: 2px; white-space: nowrap; }
  .router-record { padding: 0; }
  .router-engine-grid { flex-direction: column; gap: 12px; }
  .router-engine-columns { flex-direction: column; }
  /* P8 (major 11): 17WQ-0 at 390 each fact is a label(78)+value row; 17X7-0 the
     field is still one 44px row, its label 104 wide. */
  .router-field { gap: var(--spacing-3); }
  .router-field-label { width: 104px; }
  .router-engine-facts { flex-direction: column; gap: 0; padding: 0; }
  .router-engine-fact { flex-direction: row; align-items: center; gap: var(--spacing-3); min-height: 32px; box-sizing: border-box; padding: var(--spacing-2); width: 100%; }
  .router-engine-fact-label { width: 78px; flex-shrink: 0; }
  .router-notice { padding: 10px var(--spacing-3); gap: 6px; }
  .router-engine-note { margin-left: 0; width: 100%; }
  .router-health { flex-direction: column; }
  .router-health-item { border-left: 0; padding: 8px 0; border-top: 1px solid ${ROW_LINE}; }
  .router-health-item:first-child { border-top: 0; padding-top: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .router-button, .router-filter-chip, .router-export, .router-model-button, .router-pager-button { transition: none; }
}
`

const Kpis = <Msg>(
  h: Html.H<Msg>,
  items: ReadonlyArray<{ readonly label: string; readonly value: string; readonly sub: string; readonly gap?: boolean }>,
  // P8 (ui-review blocker 4): the Models board's KPI labels are the caps mono
  // role (17UD-0/1822-0) while Activity's are Inter 13/18 (16TT-0), so the stats
  // strip carries its own variant rather than bending the shared role.
  variant?: "stats"
) =>
  h.div.class(variant === "stats" ? "router-kpis router-kpis-stats" : "router-kpis").children(
    ...items.map((item) =>
      h.div.class("router-kpi").children(
        h.div.class("router-kpi-label").children(item.label),
        // Run 39: a gap value (the engine cannot report it) renders in the muted
        // meta role via the data-gap attribute rule, never the ink data role.
        h.div
          .class("router-kpi-value")
          .attr("data-gap", item.gap === true ? "true" : undefined)
          .children(item.value),
        // Run 39: a gap sub (the cause line) wraps instead of truncating.
        h.div
          .class("router-kpi-sub")
          .attr("data-gap", item.gap === true ? "true" : undefined)
          .children(item.sub)
      )
    )
  )

const num = (value: number | null, fallback = "—"): string =>
  value === null || !Number.isFinite(value) ? fallback : String(Math.round(value))

const gb = (bytes: number): string => String(Math.round((bytes / 1024 ** 3) * 10) / 10)

const percent = (value: number, total: number): string =>
  total === 0 ? "—" : `${Math.round((value / total) * 100)}%`

const compact = (value: number): string => {
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(value)
}

const formatContext = (value: number | null): string => {
  if (value === null || !Number.isFinite(value) || value <= 0) return "—"
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(value)
}

const clock = (iso: string | null | undefined): string => {
  if (iso === null || iso === undefined) return "—"
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(11, 16) : "—"
}

const shortDecision = (id: string): string => {
  const compactId = id.replace(/[^A-Za-z0-9]/g, "")
  return compactId.length <= 7 ? compactId : compactId.slice(-7)
}

const median = (values: ReadonlyArray<number>): number => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((left, right) => left - right)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/**
 * Run 36 (R-36-01/04, DEC-36-02/15): the scope gate is gone, so the page draws
 * four gates. A legacy row can still carry the removed gate, and GATE_COPY's
 * fallback renders any gate it does not know by name (DEC-36-05).
 */
const GATE_COPY: Record<string, { readonly name: string; readonly meaning: string; readonly source: string }> = {
  residency: { name: "Residency", meaning: "The model is loaded, pinned, or inside its TTL.", source: "adapter" },
  headroom: { name: "Headroom", meaning: "Memory and concurrency are left.", source: "adapter" },
  floor: { name: "Floor", meaning: "Predicted throughput is at or above the floor.", source: "derived" },
  fallback: { name: "Fallback", meaning: "The request goes to the next model in this role's chain.", source: "router" }
}

const GATE_ORDER = ["residency", "headroom", "floor", "fallback"] as const

/* ------------------------------------------------------------------------ */
/* Run 39 (slice 4): engine-kind naming and unavailable-value copy.         */
/* A field the engine cannot report names its cause instead of reading as    */
/* zero or broken; the cause copy is muted meta, never danger.               */
/* ------------------------------------------------------------------------ */

/** The engine kind as the pages name it. Missing means unknown - never guess. */
export const engineKindLabel = (kind: string | null | undefined): string => {
  if (kind === "omlx") return "oMLX"
  if (kind === "mlx-serve") return "mlx-serve"
  if (kind === null || kind === undefined || kind === "") return "unknown"
  return kind
}

/** The Engine card statement: Engine · <kind>, never guessed when absent. */
export const engineStatement = (kind: string | null | undefined): string => `Engine · ${engineKindLabel(kind)}`

/**
 * The engine kind as the payload states it. The adapter label is the primary
 * source; the backend kind and the current adapter entry are fallbacks so the
 * statement never renders "Engine · unknown" when the payload names the engine.
 */
export const enginePayloadKind = (payload: EnginePayload): string | null => {
  const adapterKind = (payload.adapter as { readonly kind?: unknown }).kind
  if (typeof adapterKind === "string" && adapterKind !== "") return adapterKind
  const backendKind = (payload.backend as { readonly kind?: unknown }).kind
  if (typeof backendKind === "string" && backendKind !== "") return backendKind
  const current = payload.adapter.adapters.find((entry) => entry.current)
  if (current !== undefined && current.id !== "") return current.id
  return null
}

/** Whether the engine reports that the admin API is absent (sources.admin === false). */
export const engineAdminAbsent = (payload: EnginePayload): boolean => {
  const sources = (payload.capabilities as { readonly sources?: { readonly admin?: unknown } } | null | undefined)?.sources
  return sources !== null && sources !== undefined && sources.admin === false
}

/** The same check on a Models payload's unknown capabilities value. */
export const modelsAdminAbsent = (payload: ModelsPayload): boolean => {
  const caps = (payload.view as { readonly capabilities?: unknown }).capabilities
  if (typeof caps !== "object" || caps === null) return false
  const sources = (caps as { readonly sources?: { readonly admin?: unknown } }).sources
  if (typeof sources !== "object" || sources === null) return false
  return (sources as { readonly admin?: unknown }).admin === false
}

/** The kind fact: oMLX has the admin API, mlx-serve speaks the HTTP API only. */
export const engineKindFact = (kind: string | null | undefined, adapterLabel: string): string =>
  engineKindLabel(kind) === "mlx-serve" ? "mlx-serve · HTTP API" : `${adapterLabel} · admin API`

/** Engine-card meta: the admin-API capability line for a gap engine. */
export const engineAdminFactLine = (): string => "admin API: not available on this engine"

/** The Models-page note for a gap engine (lead-reviewed). */
export const MODELS_GAP_NOTE =
  "mlx-serve exposes models, slots and per-request speed; memory pressure and the waiting queue are not part of its API. Start the server with --metrics for memory."

/** The memory KPI gap pair (lead-reviewed). */
export const MODELS_MEMORY_GAP_VALUE = "not reported"
export const MODELS_MEMORY_GAP_SUB = "mlx-serve reports memory only when started with --metrics"

/**
 * F-40-05 (found by visual verification): the gap copy was hard-coded to mlx-serve, so
 * an oMLX engine whose admin API was unreachable also read "not exposed by mlx-serve" -
 * naming a different engine than the one connected. The cause now belongs to the kind:
 * mlx-serve does not expose these by design; oMLX does, so a missing reading there is an
 * unreachable admin API (an evidence problem, not a capability gap).
 */
const isGapEngine = (kind: string | null | undefined): boolean => engineKindLabel(kind) === "mlx-serve"

export const engineGapCopy = (kind: string | null | undefined): {
  readonly memory: string
  readonly pressure: string
  readonly waiting: string
  readonly adminLine: string
} => {
  if (isGapEngine(kind)) {
    return {
      memory: "not exposed by mlx-serve (start it with --metrics)",
      pressure: "not exposed by mlx-serve",
      waiting: "mlx-serve has no queue view",
      adminLine: "admin API: not available on this engine"
    }
  }
  if (engineKindLabel(kind) === "oMLX") {
    return {
      memory: "not reported - the oMLX admin API is unreachable",
      pressure: "not reported - the oMLX admin API is unreachable",
      waiting: "not reported - the oMLX admin API is unreachable",
      adminLine: "admin API: unreachable"
    }
  }
  return {
    memory: "not reported",
    pressure: "not reported",
    waiting: "not reported",
    adminLine: "admin API: not reported"
  }
}

/** The Engine memory fact cause for an mlx-serve engine (lead-reviewed). */
export const ENGINE_MEMORY_GAP = engineGapCopy("mlx-serve").memory
/** The Engine pressure and waiting fact causes for an mlx-serve engine (lead-reviewed). */
export const ENGINE_PRESSURE_GAP = engineGapCopy("mlx-serve").pressure
export const ENGINE_WAITING_GAP = engineGapCopy("mlx-serve").waiting
/** The fallback cause for a snapshot that simply is not there (composed copy). */
export const ENGINE_FACT_NOT_CAPTURED = "not captured"

/** Memory as the Engine fact reads it; null never coerces to 0 (composed). */
export const engineMemoryFact = (used: number | null, max: number | null): string =>
  used === null || max === null
    ? ENGINE_FACT_NOT_CAPTURED
    : `${gb(used)} / ${gb(max)} GB`

/** Pressure as the Engine fact reads it; a null level is not "ok" (composed). */
export const enginePressureFact = (level: string | null): string => level === null ? ENGINE_FACT_NOT_CAPTURED : level

/** Waiting as the Engine fact reads it; a real 0 renders "0" (composed). */
export const engineWaitingFact = (count: number | null): string => count === null ? ENGINE_FACT_NOT_CAPTURED : String(count)

/** A decision as the Routing page reads it (the payload's own current row). */
type CurrentDecisionView = NonNullable<RoutingPayload["view"]["current"]>

/**
 * The fields the decision line reads. `concurrencyCeiling` is optional on
 * purpose: the ledger row carries it (R-36-10, F-36-V2) while an older host's
 * payload does not, and the line simply omits a fact it was not given.
 */
export type DecisionDetailView = {
  readonly model: string
  readonly decision: string
  readonly role?: string | undefined
  readonly tpsSource?: string | undefined
  readonly concurrencyCeiling?: number | null | undefined
}

/**
 * F-36-V3: the router's accepted no-model decision (a chain with no usable
 * candidate) is honest state, not a missing value, so the line names it.
 */
export const NO_MODEL_LABEL = "no usable model"

const gateName = (gate: string | null | undefined): string =>
  gate === null || gate === undefined ? "—" : GATE_COPY[gate]?.name ?? gate

/** A part joins only when it carries text; a blank one never becomes a separator. */
const decisionPart = (value: string | undefined): string | null => {
  if (value === undefined) return null
  const trimmed = value.trim()
  return trimmed.length === 0 ? null : trimmed
}

/**
 * The current decision always names its model first (R-36-06): the old line led
 * with the target, so a row without a model read "Remote · —". Role, the target
 * and the sample's provenance follow only when the row carries them; the number
 * comes from the telemetry snapshot, not from the row.
 *
 * F-36-V3: a decision with no model (model "") used to join its empty slot into
 * " · l1 · remote · 65 tps" - a dangling separator with no subject. The model
 * slot now renders the honest label and every blank part is dropped, so the
 * line never leads, trails or doubles a separator.
 */
export const decisionDetail = (current: DecisionDetailView, observedTps: number | null): string => {
  const parts: ReadonlyArray<string | null> = [
    decisionPart(current.model) ?? NO_MODEL_LABEL,
    decisionPart(current.role),
    decisionPart(current.decision),
    observedTps !== null && Number.isFinite(observedTps) ? `${Math.round(observedTps)} tps` : null,
    decisionPart(current.tpsSource)
  ]
  return parts.filter((part): part is string => part !== null).join(" · ")
}

/**
 * R-36-10 / F-36-V2: the concurrency ceiling the headroom gate measured, when
 * the row recorded one. It renders beside the decision it explains, in mono;
 * a missing or non-finite value is not a ceiling and is not shown.
 */
export const decisionCeiling = (current: DecisionDetailView): string | null =>
  typeof current.concurrencyCeiling === "number" && Number.isFinite(current.concurrencyCeiling)
    ? `ceiling ${current.concurrencyCeiling}`
    : null

/**
 * Every candidate the role chain passed over, with the reason it recorded
 * (DEC-36-08/15). Empty when the router had nothing to skip.
 */
export const decisionSkips = (current: CurrentDecisionView | null): ReadonlyArray<string> =>
  current === null || current.skips === undefined
    ? []
    : current.skips.map((skip) => `skipped: ${skip.model} ${skip.reason}`)

/**
 * The outcome of a decision (R-36-06, DEC-36-03): applied, or not applied with
 * the integration reason the host recorded. A host failure never becomes a
 * routing outcome of its own.
 */
export const outcomeText = (applied: boolean | null | undefined, notAppliedReason: string | undefined): string =>
  applied === true
    ? "applied"
    : `not applied · ${typeof notAppliedReason === "string" && notAppliedReason.length > 0 ? notAppliedReason : "no reason recorded"}`

/* ------------------------------------------------------------------ */
/* Shared states                                                       */
/* ------------------------------------------------------------------ */

// Run 25 (DEC-25-16): the shared status card also serves the Context and Roles
// main-page tabs, so the union carries the settings tab names too.
export const EvidenceTabSchema = Schema.Literals(["models", "routing", "activity", "engine", "overview", "context", "roles"])
export type EvidenceTab = typeof EvidenceTabSchema.Type

const TAB_LABEL: Record<EvidenceTab, string> = {
  models: "Models",
  routing: "Routing",
  activity: "Activity",
  engine: "Engine",
  overview: "Overview",
  context: "Context",
  roles: "Roles"
}

/** Settings tabs read a document, not evidence; the copy says so. */
const isSettingsTab = (tab: EvidenceTab): boolean => tab === "context" || tab === "roles"

export const EvidenceStatusStateSchema = Schema.Literals(["loading", "empty", "error"])

/**
 * Run 29 (F-29-V7): honest copy for a non-retryable decode mismatch. A page
 * reload only re-reads this client bundle, so a host-side schema skew loops;
 * restarting DSH re-reads the host's evidence modules.
 */
const RELOAD_HINT = "Reloading only re-reads this client bundle — if the mismatch persists, restart DSH."

export const EvidenceStatusSchema = Schema.Struct({
  tab: EvidenceTabSchema,
  state: EvidenceStatusStateSchema,
  message: Schema.String,
  field: Schema.optional(Schema.String),
  retryable: Schema.optional(Schema.Boolean),
  hint: Schema.optional(Schema.String),
  variant: Schema.optional(PageFrameVariantSchema)
})

export const EvidenceStatus = Html.component({
  name: "EvidenceStatus",
  props: EvidenceStatusSchema,
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const { tab, state, message, field, retryable, hint, variant } = h.props
    const title = isSettingsTab(tab)
      ? state === "loading"
        ? `Reading ${TAB_LABEL[tab].toLowerCase()} settings`
        : state === "empty"
          ? `No ${TAB_LABEL[tab].toLowerCase()} settings yet`
          : `${TAB_LABEL[tab]} settings are unavailable`
      : state === "loading"
        ? `Reading ${TAB_LABEL[tab].toLowerCase()} evidence`
        : state === "empty"
          ? `No ${TAB_LABEL[tab].toLowerCase()} evidence yet`
          : `${TAB_LABEL[tab]} evidence is unavailable`
    const detail =
      message.length > 0
        ? message
        : state === "loading"
          ? "The page keeps its filters and controls while the host answers."
          : state === "empty"
            ? "Nothing is invented; the empty state says what to do next."
            : "The last read failed. The recovery action is on this card."
    // Run 34 P4 (F-34-13): every state is the one RouterState component — tone
    // picks neutral / progress / danger, density "page" fills the frame body.
    // The frame is unchanged, so the shell chrome never moves when a page
    // swaps into a state.
    const tone = state === "error" ? "danger" : state === "loading" ? "progress" : "neutral"
    const codes = [field, hint].filter((line): line is string => line !== undefined && line !== "")
    const actions: Array<any> =
      state === "error"
        ? [
            Button(h).class("router-button").attr("data-control", "").attr(
              retryable === false ? "data-router-reload" : "data-router-retry",
              ""
            ).children(retryable === false ? "Reload page" : "Retry"),
            tab === "engine"
              ? null
              : Button(h).class("router-button").attr("data-control", "").attr("data-router-open-engine", "").children("Open Engine")
          ].filter((button): button is any => button !== null)
        : state === "empty" && tab === "models"
          ? [
              Button(h).class("router-button").attr("data-control", "").attr("data-router-open-engine", "").children("Open Engine"),
              Button(h).class("router-button").attr("data-control", "").attr("data-router-retry", "").children("Refresh")
            ]
          : []
    // Run 34 P3 (DEC-34-03): a state page has no footer — the frame's footer
    // slot is actions-only, and no read-only page carries a status line.
    return PageFrame(h, {
      props: { variant: variant ?? "railless" },
      // Run 40 (F-40-01, found by the layout gate): a status page is still a page.
      // Without this wrapper the loading/empty/error surface had no .page-body, so
      // it fell outside the page grid the other tabs use and no layout check could
      // verify it. The frame's body is the grid every page shares.
      slots: { content: [
      h.div.class("page-body").children(
      RouterState(h, {
        key: "evidence-state",
        props: {
          tone,
          density: "page",
          title,
          message: detail,
          ...(retryable === false ? { note: RELOAD_HINT } : {}),
          ...(codes.length === 0 ? {} : { code: codes }),
          loading: state === "loading"
        },
        slots: { actions }
      })
      )
      ]
      }
    })
  }
})

export const EvidenceNoticeSchema = Schema.Struct({
  state: Schema.Literals(["stale", "offline", "partial"]),
  title: Schema.String,
  message: Schema.String
})

export const EvidenceNotice = Html.component({
  name: "EvidenceNotice",
  props: EvidenceNoticeSchema,
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const { state, title, message } = h.props
    return h.div.class("router-notice router-panel").attr("data-surface", "flush").attr("data-evidence-notice", state).children(
      h.span.class("router-notice-tag").children(state === "stale" ? "cached" : state),
      h.div.children(
        h.div.class("router-notice-title").children(title),
        h.div.class("router-notice-message").children(message)
      ),
      h.div.class("router-notice-actions").children(
        Button(h).class("router-button").attr("data-router-retry", "").children("Retry"),
        state === "offline"
          ? Button(h).class("router-button").attr("data-router-open-engine", "").children("Open Engine")
          : null
      )
    )
  }
})

/* ------------------------------------------------------------------ */
/* Models (local + remote catalog)                                     */
/* ------------------------------------------------------------------ */

const modalitiesLabel = (inputModalities: ReadonlyArray<string> | null | undefined): string => {
  if (!Array.isArray(inputModalities) || inputModalities.length === 0) return "—"
  const hasImage = inputModalities.includes("image")
  const hasText = inputModalities.includes("text")
  if (hasText && hasImage) return "text + image"
  if (hasImage) return "image"
  return hasText ? "text" : inputModalities.join(" + ")
}

interface CatalogRow {
  readonly id: string
  readonly state: string
  readonly role: string
  readonly tps: string
  readonly kv: string
  readonly context: string
  readonly modalities: string
  readonly contextWindow: number | null
  readonly memory: string
  readonly local: boolean
  readonly preferred: boolean
  readonly selected: boolean
  readonly pinned: boolean
  readonly contextLength: number | null
  readonly sizeBytes: number | null
  readonly tpsValue: number | null
}

/**
 * Run 36 (R-36-04, DEC-36-04/06): the provider column is gone, so the state
 * column carries the residency plus the provenance of the model's speed sample.
 * A model with no sample is being probed; a remote model has no local sample at
 * all and never shows a tps. "measured" is live traffic, "probe" is a stored
 * boot/catalogue measurement.
 */
const modelStateLabel = (
  local: boolean,
  tpsValue: number | null,
  sampleSource: "live" | "historical" | null | undefined
): string => {
  if (!local) return "remote"
  if (tpsValue === null || !Number.isFinite(tpsValue)) return "probing"
  return sampleSource === "live" ? "resident · measured" : "resident · probe"
}


/** F-37-48: a model's role label comes from the settings document, not a literal. */
export const roleLabel = (roles: ReadonlyArray<string> | null | undefined): string => {
  if (!Array.isArray(roles) || roles.length === 0) return "not routed"
  const names: Record<string, string> = { l1: "L1 controller", l2: "L2 workers", l3: "L3 assistants", advisor: "Advisor" }
  const order = ["l1", "l2", "l3", "advisor"]
  const known = order.filter((role) => roles.includes(role)).map((role) => names[role])
  return known.length === 0 ? "not routed" : known.join(" + ")
}

export const modelCatalog = (payload: ModelsPayload): ReadonlyArray<CatalogRow> => {
  const { view, evidence } = payload
  const policy = evidence.policy
  const snapshot = evidence.telemetry.snapshot
  const sampleSource = snapshot?.observedTpsSource ?? null
  const details = new Map((snapshot?.models ?? []).map((model) => [model.id, model]))
  // Run 39: a gap engine cannot report the pin, the context window or the size,
  // so rows name the cause instead of a false "not pinned" or an em dash that
  // could read as zero.
  const adminAbsent = modelsAdminAbsent(payload)
  // F-40-03: the cell says "unknown"; the cause is stated once in the page banner and
  // the KPI sub. Repeating "not reported by mlx-serve" in every row wrapped the cell at
  // 1024px and pushed the row past the 48px layout ceiling.
  const GAP_CONTEXT = "unknown"
  const GAP_MEMORY = "unknown"
  const local: CatalogRow[] = view.residents.map((resident) => {
    const detail = details.get(resident.id) ?? null
    const pinned = adminAbsent ? false : detail?.pinned === true
    // F-37-48: the view carries the fresh probe/measured reading for an idle model;
    // the snapshot's live tps is the fallback when it is generating.
    const viewTps = (resident as { tps?: number | null }).tps
    const tpsValue = Number.isFinite(viewTps) ? (viewTps as number) : (detail?.tps ?? null)
    const contextLength = detail?.contextLength ?? null
    const sizeBytes = detail?.sizeBytes ?? null
    return {
      id: resident.id,
      state: modelStateLabel(true, tpsValue, sampleSource),
      // F-37-48: the roles the settings document routes to this model.
      role: roleLabel((resident as { roles?: ReadonlyArray<string> | null }).roles) + (pinned ? " · pinned" : ""),
      tps: tpsValue === null ? "—" : String(Math.round(tpsValue)),
      kv: "—",
      context: contextLength === null && adminAbsent ? GAP_CONTEXT : formatContext(contextLength),
      modalities: modalitiesLabel((resident as { inputModalities?: ReadonlyArray<string> | null }).inputModalities),
      contextWindow:
        Number.isFinite((resident as { contextWindow?: number | null }).contextWindow)
          ? ((resident as { contextWindow?: number | null }).contextWindow as number)
          : null,
      memory: sizeBytes === null ? (adminAbsent ? GAP_MEMORY : "—") : `${gb(sizeBytes)} GB`,
      local: true,
      preferred: adminAbsent ? false : resident.preferred,
      selected: resident.id === view.selectedModel,
      pinned,
      contextLength,
      sizeBytes,
      tpsValue
    }
  })
  const remote: CatalogRow[] = []
  const seen = new Set(local.map((row) => row.id))
  for (const entry of view.remoteModels) {
    if (seen.has(entry.model)) continue
    remote.push({
      id: entry.model,
      state: modelStateLabel(false, null, sampleSource),
      role: roleLabel((entry as { roles?: ReadonlyArray<string> | null }).roles) + " · remote",
      tps: "—",
      kv: "—",
      context: "—",
      modalities: "—",
      contextWindow: null,
      memory: "—",
      local: false,
      preferred: false,
      selected: entry.model === view.selectedModel,
      pinned: false,
      contextLength: null,
      sizeBytes: null,
      tpsValue: null
    })
  }
  return [...local, ...remote]
}


/** Run 40: the Telemetry page payload (the series are decoded from the host). */
export const TelemetryPageSchema = Schema.Struct({
  kind: Schema.Literals(["telemetry"]),
  backend: Schema.Struct({ kind: Schema.String, label: Schema.optional(Schema.String) }),
  evidence: Schema.Unknown,
  view: TelemetrySeriesSchema
})

export type TelemetryPagePayload = typeof TelemetryPageSchema.Type
export const ModelsPageMessage = UiSchema.TaggedEnum({
  PickedModelRow: { id: Schema.String }
})

export const ModelsPageModel = Schema.Struct({ selected: Schema.NullOr(Schema.String) })

export const ModelsPage = Html.component({
  name: "ModelsPage",
  props: Schema.Struct({ payload: ModelsPayloadSchema }),
  model: ModelsPageModel,
  message: ModelsPageMessage
}).make({
  init: ({ props }) => {
    const catalog = modelCatalog(props.payload)
    const local = catalog.filter((row) => row.local)
    return {
      selected: (local.find((row) => row.preferred) ?? local[0] ?? catalog[0])?.id ?? null
    }
  },
  update: {
    PickedModelRow: ($, { id }) => $.evolve({ selected: id })
  },
  view: (h, model) => {
    const { payload } = h.props
    const catalog = modelCatalog(payload)
    const selected = catalog.find((row) => row.id === model.selected) ?? catalog[0] ?? null
    const snapshot = payload.evidence.telemetry.snapshot
    const kpis = payload.view.kpis
    const remoteCount = catalog.filter((row) => !row.local).length
    const localCount = catalog.length - remoteCount
    const used = snapshot?.activity.memoryUsedBytes ?? 0
    const max = snapshot?.activity.memoryMaxBytes ?? 0
    const active = snapshot?.activity.activeRequests ?? 0
    const waiting = snapshot?.activity.waitingRequests ?? 0
    // Run 39: a gap engine cannot report memory, pressure or the waiting queue;
    // the page names the cause instead of letting "unavailable" read as zero.
    const adminAbsent = modelsAdminAbsent(payload)
    return PageFrame(h, {
      // No footer: the frame's footer slot is actions-only (DEC-34-03).
      // D2 (P6, approved boards 17RD-0/17VD-0): the Models order is the board's
      // — note banner, bordered stats card, Catalogue panel, full-width Selected
      // model — so the frame takes the single-column variant and the rail is gone.
      props: { variant: "railless" },
      slots: { content: [
      h.div.class("page-body").children(
      h.div.class("router-notice router-panel").attr("data-surface", "flush").children(
        h.span.class("router-caps-label").children("NOTE"),
        h.p.class("router-note").children(
          adminAbsent
            ? MODELS_GAP_NOTE
            : "Context and resident size come from the oMLX model list; decode rate is live when the model is generating. KV cache and quantization are not exposed by the admin API."
        )
      ),
      h.div.class("router-card router-panel").attr("data-card-density", "models").attr("data-surface", "raised").children(
      Kpis(h, [
        {
          label: "Pool",
          value: `${localCount} of ${catalog.length}`,
          sub: `${remoteCount} remote`
        },
        {
          label: "Memory",
          // Run 39: a gap engine names the cause; the value wraps in muted meta.
          value: adminAbsent ? MODELS_MEMORY_GAP_VALUE : snapshot === null ? "—" : `${gb(used)} / ${gb(max)}`,
          gap: adminAbsent,
          // F-37-48: the engine's own soft limit is the guard; unknown stays "—".
          sub: adminAbsent
            ? MODELS_MEMORY_GAP_SUB
            : Number.isFinite(payload.view.kpis?.memorySoftBytes)
              ? `GB · guard ${gb(payload.view.kpis?.memorySoftBytes as number)}`
              : "GB · guard —"
        },
        {
          label: "Concurrent",
          // F-37-48: the ceiling the router routes against, when the engine reports it.
          value:
            snapshot === null
              ? "—"
              : Number.isFinite(payload.view.kpis?.engineMax)
                ? `${active + waiting} of ${payload.view.kpis?.engineMax}`
                : `${active + waiting} of —`,
          sub: `at ${payload.evidence.policy.floorTps} tps`
        },
        { label: "Evicted", value: "—", sub: "not captured" }
      ], "stats"),
      h.div.class("router-pressure").children(
          // Run 39: the gap engine names the cause; the strip stays muted meta.
          h.span.children(adminAbsent ? "PRESSURE — not reported by mlx-serve" : "PRESSURE " + (snapshot === null ? "—" : String(snapshot.pressureLevel).toUpperCase())),
          h.span.children(adminAbsent ? "HEADROOM — unknown" : "HEADROOM " + (snapshot === null ? "—" : Math.round(snapshot.headroomRatio * 100) + "%")),
          h.span.children(adminAbsent ? "ACTIVE " + (payload.view.kpis?.activeRequests ?? "—") + " · WAITING not reported" : "ACTIVE " + active + " · WAITING " + waiting),
          h.span.children("ENGINE MAX " + (payload.view.kpis?.engineMax ?? "—"))
        )
      ),
      h.div.class("router-card router-panel").attr("data-card-density", "models").attr("data-surface", "raised").children(
        // P8 (blocker 4): 17V2-0/182U-0 the Catalogue heading is the T2 card title
        // (Geist 20/24 500), not the detail caps label.
        h.div.class("router-card-label").children("Catalogue"),
        h.div.class("router-table").children(
          h.div.class("router-thead").children(
            // Run 36 (R-36-04): the engine/remote provider column is replaced by
            // the state column, which names the residency and the sample source.
            h.div.class("router-th router-state-cell").children("State"),
            h.div.class("router-th router-th-model").children("Model"),
            h.div.class("router-th router-role-cell").children("Role"),
            h.div.class("router-th router-context-cell").children("Context")
          ),
          ...(catalog.length === 0
            ? [RouterState(h, {
                key: "models-empty",
                props: {
                  tone: "neutral",
                  density: "inline",
                  title: "No models reported",
                  message: "Start a model in the backend, then Refresh."
                }
              })]
            : catalog.map((row, index) => {
                const at = catalog.findIndex((entry) => entry.id === selected?.id)
                const move = (event: Html.KeyPayload) => {
                  // Enter keeps the joined selection instead of re-picking the
                  // row that still holds DOM focus (keyboard arrows move the
                  // selection, not the focus ring yet).
                  if (event.key === "Enter" || event.key === " ") {
                    return ModelsPageMessage.PickedModelRow({ id: selected?.id ?? row.id })
                  }
                  if (!ListNavigation.isKey(event)) return undefined
                  const target = ListNavigation.target(event.key, {
                    at: at === -1 ? index : at,
                    last: catalog.length - 1,
                    orientation: "vertical",
                    loop: "none"
                  })
                  const next = target === undefined || target < 0 ? undefined : catalog[target]
                  return next === undefined ? undefined : ModelsPageMessage.PickedModelRow({ id: next.id })
                }
                return h.div.class("router-row").attr("data-selected", String(selected?.id === row.id)).children(
                  h.div.class("router-state-cell").children(row.state),
                  h.div.class("router-cell router-model-cell").children(
                    h.button
                      .class("router-model-button")
                      .attr("type", "button")
                      .attr("data-control", "")
                      .on("keydown", move, { preventDefault: true })
                      .on("click", ModelsPageMessage.PickedModelRow({ id: row.id }))
                      .children(
                        h.div.class("router-model-name").children(row.id),
                        h.div.class("router-model-sub").children(
                          row.local && row.modalities !== "—" ? `${row.role} · ${row.modalities}` : row.role
                        ),
                        // Run 36: the second line carries the role; the state sits
                        // beside the name in its own slot (board 182X's two lines).
                        h.div.class("router-mobile-sub").children(row.role)
                      )
                  ),
                  h.div.class("router-cell router-role-cell").attr("title", row.role).children(row.role),
                  // Run 39: a gap context names its cause in muted meta.
                  h.div
                    .class("router-cell router-context-cell")
                    .attr("data-gap", row.local && adminAbsent ? "true" : undefined)
                    .children(row.context),
                  h.div.class("router-mobile-only").children(
                    h.span.class("router-mobile-state").children(row.state),
                    h.span
                      .class("router-model-sub")
                      .attr("data-gap", row.local && adminAbsent ? "true" : undefined)
                      .children(row.memory)
                  )
                )
              }))
        )
      ),
      h.div.class("router-detail router-panel").attr("data-surface", "flush").children(
          h.div.class("router-detail-label").children("Selected model"),
          h.div.class("router-detail-head").children(
            h.div.class("router-detail-title").children(selected?.id ?? "No model selected"),
            h.div.class("router-detail-sub").children(
              selected === null
                ? "—"
                : `selected · ${selected.preferred ? "default" : selected.local ? "resident" : "remote"}`
            )
          ),
          // Board 17Q9-0: the selected-model facts are a TWO-COLUMN grid, five
          // rows each, not one stacked column.
          h.div.class("router-kv-grid").children(
            ...[0, 1].map((column) => h.div.class("router-kv-col").children(
            ...([
              ["State", selected?.state ?? "—"],
              ["Role", selected?.role ?? "—"],
              ["Throughput", selected?.tpsValue === null || selected === null ? "—" : `${Math.round(selected.tpsValue)} tps`],
              ["KV cache", "—"],
              ["Ceiling", "—"],
              ["Quantization", "—"],
              ["Context", selected?.contextLength === null || selected === null ? (adminAbsent && selected?.local ? "unknown" : "—") : formatContext(selected.contextLength), adminAbsent && selected?.local === true && selected?.contextLength === null],
              ["Context window", selected?.contextWindow === null || selected?.contextWindow === undefined ? (adminAbsent && selected?.local ? "unknown" : "—") : formatContext(selected.contextWindow), adminAbsent && selected?.local === true && (selected?.contextWindow === null || selected?.contextWindow === undefined)],
              ["Modalities", selected?.modalities ?? "—"],
              ["Resident", selected?.sizeBytes === null || selected === null ? (adminAbsent && selected?.local ? "unknown · not exposed by mlx-serve" : "—") : `${gb(selected.sizeBytes)} GB`, adminAbsent && selected?.local === true && selected?.sizeBytes === null]
            ] as ReadonlyArray<readonly [string, string, boolean?]>).slice(column * 5, column * 5 + 5).map(([key, value, gap]) =>
              h.div.class("router-kv").children(
                h.span.class("router-kv-key").children(key),
                h.span
                  .class("router-kv-value")
                  .attr("data-gap", gap === true ? "true" : undefined)
                  .children(value)
              )
            )
            ))
          )
        )
      )
      ]
      }
    })
  }
})

/* ------------------------------------------------------------------ */
/* Routing (single S3 page)                                            */
/* ------------------------------------------------------------------ */

export const bandRates = (rows: ReadonlyArray<LedgerRow>) => {
  const bands = [
    { id: "0-8k", label: "0-8k", min: 0, max: 8000 },
    { id: "8-32k", label: "8-32k", min: 8000, max: 32000 },
    { id: "32k+", label: "32k+", min: 32000, max: Number.POSITIVE_INFINITY }
  ]
  return bands.map((band) => {
    const inBand = rows.filter((row) => row.contextTokens >= band.min && row.contextTokens < band.max)
    const admitted = inBand.filter((row) => row.applied === true).length
    return { id: band.id, label: band.label, admitted, total: inBand.length }
  })
}

export const RoutingPage = Html.component({
  name: "RoutingPage",
  props: Schema.Struct({ payload: RoutingPayloadSchema }),
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const { payload } = h.props
    const rows = payload.evidence.ledger.rows
    const current = payload.view.current
    const policy = payload.evidence.policy
    const snapshot = payload.evidence.telemetry.snapshot
    const counts = GATE_ORDER.map((gate) => ({
      gate,
      count: rows.filter((row) => row.gate === gate).length
    }))
    const maxCount = Math.max(1, ...counts.map((entry) => entry.count))
    const remote = rows.filter((row) => row.decision === "remote").length
    const currentIndex = current?.gate === null || current?.gate === undefined ? -1 : GATE_ORDER.indexOf(current.gate as (typeof GATE_ORDER)[number])
    // The speed the decision was taken against comes from the pool snapshot; a
    // missing or non-finite sample is simply not shown (R-36-06).
    const observedTps =
      snapshot !== null && typeof snapshot.observedTps === "number" && Number.isFinite(snapshot.observedTps)
        ? snapshot.observedTps
        : null
    const skipLines = decisionSkips(current)
    // R-36-10/F-36-V2: the ceiling is a data fact of the decision, not a
    // second routing outcome; it joins the decision line in mono.
    const ceiling = current === null ? null : decisionCeiling(current)
    const bands = bandRates(rows)
    // The router already computed the contract buckets/escapes; prefer them.
    const contractBuckets = payload.view.contextBuckets ?? []
    const contractEscapes = payload.view.escapes ?? []
    const ceilingSlots = payload.view.ceiling?.slots ?? null
    // Owner review (2026-12-05): five rows of "—" read as broken data. When no
    // decision has landed at any context size, say that once instead.
    const bandsEmpty =
      contractBuckets.length > 0
        ? contractBuckets.every((bucket) => bucket.admitted === 0)
        : bands.every((band) => band.total === 0)
    const pinned = snapshot === null ? [] : snapshot.models.filter((model) => model.pinned)
    const escapes: ReadonlyArray<readonly [string, number]> =
      contractEscapes.length === 0
        ? counts.map((entry) => [GATE_COPY[entry.gate]?.name ?? entry.gate, entry.count] as const)
        : contractEscapes.map((entry) => [GATE_COPY[entry.gate]?.name ?? entry.gate, entry.count] as const)
    const active = snapshot?.activity.activeRequests ?? 0
    const waiting = snapshot?.activity.waitingRequests ?? 0
    const used = snapshot?.activity.memoryUsedBytes ?? 0
    const max = snapshot?.activity.memoryMaxBytes ?? 0
    return PageFrame(h, {
      // No footer: the frame's footer slot is actions-only (DEC-34-03).
      props: { variant: "split" },
      slots: { content: [
      h.div.class("router-card router-panel").attr("data-surface", "raised").children(
        h.div.class("router-card-head").children(
          h.span.class("router-caps-label").children("Current decision")
        ),
        h.div.class("router-decision-head").children(
          h.div.class("router-decision-left").children(
            h.div.class("router-decision-title").children(current?.requestId ?? "No current decision"),
            // Run 36 (R-36-06, DEC-36-03): the router always decides, so the line
            // always names the model first. Role, target and the sample source
            // follow when the row carries them.
            h.div.class("router-decision-sub").children(
              current === null
                ? "Send a subagent request to create a decision."
                : decisionDetail(current, observedTps),
              // A recorded ceiling is a data fragment: mono, after the sentence,
              // with its own separator so the base line never dangles (F-36-V3).
              ceiling === null ? null : h.span.class("router-decision-ceiling").children(" · " + ceiling)
            ),
            h.span.class("router-decision-meta").children(
              // The gate renders by name, so a row written before Run 36 still
              // reads its removed gate instead of a blank (DEC-36-05).
              current === null ? "—" : `policy r${policy.rev} · ${gateName(current.gate)} · ${shortDecision(current.id)}`
            ),
            // DEC-36-08: every candidate the role chain passed over is named
            // with the reason it recorded.
            ...(skipLines.length === 0
              ? []
              : [h.div.class("router-decision-skips").children(...skipLines.map((line) => h.div.children(line)))])
          ),
          h.div.class("router-decision-right").children(
            h.span.class(current === null || current.applied === true ? "router-applied" : "router-not-applied").children(
              // R-36-06: non-application is an integration fact with a reason;
              // the decision itself stands.
              current === null ? "no decision" : outcomeText(current.applied, current.notAppliedReason)
            )
          )
        ),
        h.div.class("router-stepper").children(
          ...GATE_ORDER.map((gate, index) =>
            h.span.class("router-step").attr("data-current", String(index === currentIndex)).children(
              h.span.children(`${index + 1} ${GATE_COPY[gate]?.name ?? gate}`),
              h.span.class("router-step-check").children(
                currentIndex === -1 ? "–" : index <= currentIndex ? "✓" : "–"
              )
            )
          )
        )
      ),
      h.div.class("page-body").children(
        h.div.class("router-main").children(
          h.div.class("router-gates").children(
            h.div.class("router-gates-head").children("Decision order"),
            ...GATE_ORDER.map((gate, index) => {
              const copy = GATE_COPY[gate] ?? { name: gate, meaning: "", source: "router" }
              return h.div.class("router-gate").attr("data-current", String(index === currentIndex)).children(
                h.div.class("router-gate-index").children(String(index + 1)),
                h.div.class("router-gate-name").children(copy.name),
                h.div.class("router-gate-meaning").children(
                  // The board's sentence with the live floor value (1649-0: "…at or
                  // above 30 tps" — the number is data, the sentence is copy).
                  gate === "floor" ? `Predicted throughput is at or above ${policy.floorTps} tps.` : copy.meaning
                ),
                h.div.class("router-gate-source").children(copy.source)
              )
            })
          ),
          h.div.class("router-escapes").children(
            h.div.class("router-gates-head").children(`Escapes · ${remote} of ${rows.length} · ${percent(remote, rows.length)}`),
            ...escapes.map(([name, count]) =>
              h.div.class("router-escape").children(
                h.span.class("router-escape-name").children(name),
                h.span.class("router-escape-count").children(count === 0 ? "—" : String(count)),
                Progress(h, {
                  key: "escape-" + name,
                  props: { value: count, max: maxCount, valueText: count + " of " + maxCount + " escapes" },
                  view: (bar) =>
                    bar.root(h.div.class("router-escape-track")).attr("aria-label", name + " escapes").children(
                      bar.indicator(h.div.class("router-escape-fill"))
                    )
                })
              )
            )
          ),
          h.div.class("router-card router-panel").attr("data-surface", "raised").children(
            h.div.class("router-card-head").children(
              h.span.class("router-card-label").children("Pinned"),
              h.span.class("router-card-meta").children(pinned.length === 0 ? "none" : String(pinned.length))
            ),
            ...(pinned.length === 0
              ? [h.div.class("router-note").children("No pinned models")]
              : pinned.map((model) =>
                  h.div.class("router-panel-row").children(
                    h.span.children(model.id),
                    h.span.class("router-panel-value").children("pinned")
                  )
                ))
          )
        ),
        h.div.class("router-rail").children(
          h.div.class("router-card router-panel").attr("data-surface", "raised").children(
            h.div.class("router-card-head").children(
              h.span.class("router-card-label").children("Ceiling"),
              h.span.class("router-card-meta").children(
                snapshot === null
                  ? "—"
                  : ceilingSlots === null
                    ? `${snapshot.preferredModel ?? "pool"} · slots —`
                    : `${snapshot.preferredModel ?? "pool"} · ${ceilingSlots} slots`
              )
            ),
            h.div.class("router-caps-label").children("Context bands"),
            ...(bandsEmpty
              ? [
                  h.div.class("router-empty-line").children(
                    "No decisions at any context size yet — the bands fill as requests run."
                  )
                ]
              : contractBuckets.length > 0
                ? contractBuckets.map((bucket) =>
                    h.div.class("router-panel-row").children(
                      h.span.children(bucket.label),
                      h.span.class("router-panel-value").children(`${bucket.admitted} decisions`)
                    )
                  )
                : bands.map((band) =>
                    h.div.class("router-panel-row").children(
                      h.span.children(band.label),
                      h.span.class("router-panel-value").children(`${band.admitted} concurrent`)
                    )
                  )),
            h.div.class("router-caps-label").children("Concurrency ceiling"),
            h.div.class("router-ceiling").children(
              h.span.class("router-ceiling-value").children(snapshot === null ? "—" : String(active)),
              h.span.class("router-ceiling-unit").children(
                snapshot === null
                  ? "active"
                  : `active · limit ${Number.isFinite(snapshot.engineMax) ? String(snapshot.engineMax) : "—"}`
              )
            ),
            Meter(h, {
              key: "ceiling",
              props: { value: active, max: Math.max(1, active + waiting), valueText: active + " of " + Math.max(1, active + waiting) + " active" },
              view: (ceiling) =>
                ceiling.root(h.div.class("router-ceiling-gauge")).attr("aria-label", "Concurrency ceiling").children(
                  ceiling.track(h.div.class("router-bar")).children(ceiling.indicator(h.div.class("router-bar-fill")))
                )
            }),
            h.div.class("router-note").children(
              `${policy.floorTps} tps floor · memory guard ${gb(max)} GB · ${gb(used)} / ${gb(max)} GB used`
            )
          ),
          h.div.class("router-card router-panel").attr("data-surface", "raised").children(
            h.div.class("router-card-head").children(
              h.span.class("router-card-label").children("Contract limits")
            ),
            h.div.class("router-panel-row").children(
              h.span.children("Concurrent"),
              h.span.class("router-panel-value").children(
                snapshot?.engineMax === null || snapshot?.engineMax === undefined ? "—" : String(snapshot.engineMax)
              )
            ),
            h.div.class("router-panel-row").children(
              h.span.children("Memory guard"),
              h.span.class("router-panel-value").children(gb(max) + " GB")
            ),
            h.div.class("router-panel-row").children(
              h.span.children("Floor"),
              h.span.class("router-panel-value").children(policy.floorTps + " tps")
            )
          )
        )
      ),
      ]
      }
    })
  }
})

/* ------------------------------------------------------------------ */
/* Activity                                                            */
/* ------------------------------------------------------------------ */

export const ActivityPageModel = Schema.Struct({
  window: Schema.Literals(["24h", "all"]),
  decision: Schema.Literals(["all", "local", "remote"]),
  gate: Schema.NullOr(Schema.String),
  page: Schema.Number,
  selectedId: Schema.NullOr(Schema.String)
})

export type ActivityPageState = typeof ActivityPageModel.Type

export const ActivityPageMessage = UiSchema.TaggedEnum({
  PickedActivityWindow: { window: Schema.Literals(["24h", "all"]) },
  PickedActivityDecision: { decision: Schema.Literals(["all", "local", "remote"]) },
  PickedActivityGate: { gate: Schema.NullOr(Schema.String) },
  RequestedActivityPage: { page: Schema.Number },
  PickedActivityRow: { id: Schema.String },
  // Run 34 P4 (13RU-0 §04): the inline "filter matches none" state carries the
  // Clear filter action; it is a real message, not a dead button.
  ClearedActivityFilters: {}
})

export const filterActivityRows = (
  rows: ReadonlyArray<LedgerRow>,
  filters: Pick<ActivityPageState, "window" | "decision" | "gate">,
  fetchedAt: string
): ReadonlyArray<LedgerRow> => {
  const cutoff = Date.parse(fetchedAt) - 24 * 60 * 60 * 1000
  return rows.filter((row) => {
    if (filters.window === "24h") {
      const at = Date.parse(row.at)
      if (Number.isFinite(at) && Number.isFinite(cutoff) && at < cutoff) return false
    }
    if (filters.decision !== "all" && row.decision !== filters.decision) return false
    if (filters.gate !== null && row.gate !== filters.gate) return false
    return true
  })
}

const csvCell = (value: string): string =>
  /[",\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value

const ACTIVITY_CSV_COLUMNS = [
  "at",
  "requestId",
  "decision",
  // R-36-08 (DEC-36-12): the export names the role every row governed.
  "role",
  "gate",
  "model",
  "provider",
  "selectedModel",
  "contextTokens",
  "latencyMs",
  "applied",
  "reason"
] as const

/** S4 export: the CSV is exactly the filtered rows the table shows. */
export const activityCsv = (rows: ReadonlyArray<LedgerRow>): string =>
  [
    ACTIVITY_CSV_COLUMNS.join(","),
    ...rows.map((row) =>
      ACTIVITY_CSV_COLUMNS.map((column) =>
        csvCell(String((row as unknown as Record<string, unknown>)[column] ?? ""))
      ).join(",")
    )
  ].join("\n")

export const activityKpis = (rows: ReadonlyArray<LedgerRow>) => ({
  total: rows.length,
  local: rows.filter((row) => row.decision === "local").length,
  remote: rows.filter((row) => row.decision === "remote").length,
  applied: rows.filter((row) => row.applied === true).length,
  contextTokens: rows.reduce((sum, row) => sum + row.contextTokens, 0),
  medianDecisionMs: median(rows.map((row) => row.latencyMs))
})

export const ACTIVITY_PAGE_SIZE = 5

const nextDecision = (current: ActivityPageState["decision"]): ActivityPageState["decision"] =>
  current === "all" ? "local" : current === "local" ? "remote" : "all"

const nextGate = (current: string | null): string | null => {
  const index = current === null ? 0 : GATE_ORDER.indexOf(current as (typeof GATE_ORDER)[number]) + 1
  return index >= GATE_ORDER.length ? null : GATE_ORDER[index] ?? null
}

const FilterChip = <Msg>(h: Html.H<Msg>, label: string, pressed: boolean, message: Msg) =>
  Button(h, { onPress: message }).class("router-filter-chip").attr("data-control", "").attr("aria-pressed", String(pressed)).children(label)

export const ActivityPage = Html.component({
  name: "ActivityPage",
  props: Schema.Struct({ payload: ActivityPayloadSchema }),
  model: ActivityPageModel,
  message: ActivityPageMessage
}).make({
  init: (): ActivityPageState => ({
    window: "24h",
    decision: "all",
    gate: null,
    page: 1,
    selectedId: null
  }),
  update: {
    PickedActivityWindow: ($, { window }) => $.evolve({ window, page: 1 }),
    PickedActivityDecision: ($, { decision }) => $.evolve({ decision, page: 1 }),
    PickedActivityGate: ($, { gate }) => $.evolve({ gate, page: 1 }),
    RequestedActivityPage: ($, { page }) => $.evolve({ page }),
    PickedActivityRow: ($, { id }) => $.evolve({ selectedId: id }),
    ClearedActivityFilters: ($) => $.evolve({ window: "all", decision: "all", gate: null, page: 1 })
  },
  view: (h, model) => {
    const { payload } = h.props
    const sourceRows = (payload.view.rows as ReadonlyArray<LedgerRow> | undefined) ?? payload.evidence.ledger.rows
    const rows = filterActivityRows(sourceRows, model, payload.evidence.fetchedAt)
    const kpis = activityKpis(rows)
    const pageCount = Math.max(1, Math.ceil(rows.length / ACTIVITY_PAGE_SIZE))
    const page = Math.min(Math.max(1, model.page), pageCount)
    const start = (page - 1) * ACTIVITY_PAGE_SIZE
    const visible = rows.slice(start, start + ACTIVITY_PAGE_SIZE)
    const selected = rows.find((row) => row.id === model.selectedId) ?? visible[0] ?? null
    const joinedRows =
      selected === null
        ? []
        : [
            ["Queue", `${selected.gate ?? "—"} · ${selected.decision}`],
            ["Prefill", selected.contextTokens > 0 ? compact(selected.contextTokens) + " tok" : "not captured"],
            ["Decode", `${Math.round(selected.latencyMs)} ms · ${selected.selectedModel ?? selected.model}`],
            // R-36-06: applied, or not applied with the host's recorded reason.
            ["Outcome", outcomeText(selected.applied, selected.notAppliedReason)],
            [
              "oMLX join",
              selected.omlxRequestId === null || selected.omlxRequestId === undefined
                ? "join missing"
                : selected.omlxRequestId
            ]
          ]
    const gates = GATE_ORDER.filter((gate) => payload.evidence.ledger.rows.some((row) => row.gate === gate))
    const windowLabel = model.window === "24h" ? "last 24 h" : "all time"
    const decisionLabel =
      model.decision === "all" ? "All decisions" : model.decision === "local" ? "Local decisions" : "Remote decisions"
    const gateLabel = model.gate === null ? "All gates" : GATE_COPY[model.gate]?.name ?? model.gate
    // Activity is a six-column table (canonical: full width). Inside the 8/12
    // split column the fixed cells exceeded the column once the DSH sidebar was
    // accounted for, and the flex request cell collapsed until its text stacked
    // one glyph per line (Owner's screenshot at ~929px CSS width). Railless is
    // both the canonical design and the fix; the table no longer squeezes.
    return PageFrame(h, {
      // No footer: the frame's footer slot is actions-only (DEC-34-03).
      props: { variant: "railless" },
      slots: { content: [
      h.div.class("router-filters").children(
        FilterChip(h, model.window === "24h" ? "Last 24 h" : "All time", model.window === "24h", ActivityPageMessage.PickedActivityWindow({ window: model.window === "24h" ? "all" : "24h" })),
        FilterChip(h, decisionLabel, model.decision !== "all", ActivityPageMessage.PickedActivityDecision({ decision: nextDecision(model.decision) })),
        FilterChip(h, gateLabel, model.gate !== null, ActivityPageMessage.PickedActivityGate({ gate: nextGate(model.gate) })),
        h.div.class("router-filter-meta").children(
          h.span.class("router-filter-count").children(`${rows.length} rows`),
          h.el("a")
            .attr("class", "router-export")
            .attr("data-control", "")
            .attr("href", "data:text/csv;charset=utf-8," + encodeURIComponent(activityCsv(rows)))
            .attr("download", "router-activity.csv")
            .children("csv")
        )
      ),
      Kpis(h, [
        { label: "Requests", value: String(kpis.total), sub: windowLabel },
        { label: "Ran locally", value: percent(kpis.local, kpis.total), sub: `${kpis.local} of ${kpis.total}` },
        { label: "Remote", value: percent(kpis.remote, kpis.total), sub: `${kpis.remote} of ${kpis.total}` },
        { label: "Tokens", value: compact(kpis.contextTokens), sub: "context reported" },
        { label: "P50 decode", value: "—", sub: "not captured" },
        { label: "Evictions", value: "—", sub: "not captured" }
      ]),
      h.div.class("page-body").children(
        h.div.class("router-main").children(
          h.div.class("router-table").children(
            h.div.class("router-activity-head").children(
              h.div.class("router-th router-time").children("Time"),
              h.div.class("router-th router-request").children("Request"),
              h.div.class("router-th router-activity-model").children("Model"),
              // R-36-08 (DEC-36-12): every row names the role it governed.
              h.div.class("router-th router-activity-role").children("Role"),
              h.div.class("router-th router-activity-gate").children("Gate"),
              h.div.class("router-th router-activity-policy").children("Policy"),
              h.div.class("router-th router-activity-outcome").children("Outcome"),
              h.div.class("router-th router-activity-decision").children("Decision")
            ),
            ...(visible.length === 0
              ? [RouterState(h, {
                  key: "activity-empty",
                  props: {
                    tone: "neutral",
                    density: "inline",
                    title: payload.evidence.ledger.rows.length === 0
                      ? "No decisions in the ledger yet"
                      : "No rows match these filters"
                  },
                  ...(payload.evidence.ledger.rows.length === 0
                    ? {}
                    : {
                        slots: {
                          actions: [
                            Button(h, { onPress: ActivityPageMessage.ClearedActivityFilters() })
                            .class("router-button")
                            .attr("data-control", "")
                            .children("Clear filter")
                          ]
                        }
                      })
                })]
              : visible.map((row, index) => {
                  const at = visible.findIndex((entry) => entry.id === selected?.id)
                  const move = (event: Html.KeyPayload) => {
                    // Enter keeps the joined record the arrows moved to.
                    if (event.key === "Enter" || event.key === " ") {
                      return ActivityPageMessage.PickedActivityRow({ id: selected?.id ?? row.id })
                    }
                    if (!ListNavigation.isKey(event)) return undefined
                    const target = ListNavigation.target(event.key, {
                      at: at === -1 ? index : at,
                      last: visible.length - 1,
                      orientation: "vertical",
                      loop: "none"
                    })
                    const next = target === undefined || target < 0 ? undefined : visible[target]
                    return next === undefined ? undefined : ActivityPageMessage.PickedActivityRow({ id: next.id })
                  }
                  return h.div.class("router-activity-row").attr("data-selected", String(selected?.id === row.id)).children(
                    h.div.class("router-time").children(clock(row.at)),
                    h.div.class("router-request").children(
                      h.button
                        .class("router-model-button")
                        .attr("type", "button")
                        .attr("data-control", "")
                        .on("keydown", move, { preventDefault: true })
                        .on("click", ActivityPageMessage.PickedActivityRow({ id: row.id }))
                        .children(
                          h.div.class("router-request-title").children(row.requestId),
                          h.div.class("router-request-sub").children(
                            `${row.model} · ${row.role ?? "—"} · gate ${row.gate ?? "—"} · r${row.policyRev ?? "—"} · ${shortDecision(row.id)}`
                          )
                        )
                    ),
                    h.div.class("router-activity-model").children(row.model),
                    // R-36-08 (DEC-36-12): the role is its own column, and the em
                    // dash says the row did not record one (never a guessed L1).
                    h.div.class("router-activity-role").children(row.role ?? "—"),
                    // DEC-36-05: a pre-Run-36 row keeps its gate and reads by name.
                    h.div.class("router-activity-gate").children(row.gate ?? "—"),
                    h.div.class("router-activity-policy").children(`r${row.policyRev ?? "—"}`),
                    // R-36-06: "applied" or "not applied · <reason>", never a
                    // second outcome state.
                    h.div.class("router-activity-outcome").attr("data-outcome", row.applied === true ? "applied" : "not-applied").children(
                      outcomeText(row.applied, row.notAppliedReason)
                    ),
                    h.div.class("router-activity-decision").children(shortDecision(row.id))
                  )
                }))
          ),
          h.nav.class("router-pager").attr("aria-label", "Activity pagination").children(
            h.span.class("router-pager-text").children(`${rows.length} rows · page ${page} of ${pageCount}`),
            h.div.class("router-pager-buttons").children(
              Button(h, {
                props: { disabled: page <= 1 },
                onPress: ActivityPageMessage.RequestedActivityPage({ page: page - 1 })
              })
                .class("router-pager-button")
                .attr("data-control", "")
                .children("← Previous"),
              Button(h, {
                props: { disabled: page >= pageCount },
                onPress: ActivityPageMessage.RequestedActivityPage({ page: page + 1 })
              })
                .class("router-pager-button")
                .attr("data-control", "")
                .children("Next →"),
              h.span
                .class("router-pager-button")
                .attr("aria-current", "page")
                .attr("aria-label", `Page ${page} of ${pageCount}`)
                .children(`page ${page} of ${pageCount}`)
            )
          )
        ),
        h.div.class("router-rail").children(
          h.div.class("router-record router-panel").attr("data-surface", "flush").children(
            h.div.class("router-record-head").children(
              h.span.children(
                selected === null
                  ? "Joined record · no row selected"
                  : `Joined record · ${clock(selected.at)} · ${selected.requestId}`
              ),
              h.span.children("open decision →")
            ),
            h.div.class("router-record-body").children(
              ...(selected === null
                ? ["No recorded decision to join."]
                : joinedRows.map(([label, value]) =>
                    h.div.class("router-record-row").children(
                      h.span.class("router-record-label").children(label),
                      h.span.children(value)
                    )
                  ))
            )
          )
        )
      ),
      ]
      }
    })
  }
})

/* ------------------------------------------------------------------ */
/* Engine (local-only configuration evidence)                          */
/* ------------------------------------------------------------------ */

export const EnginePageModel = Schema.Struct({
  endpointDraft: Schema.String,
  keyDraft: Schema.Redacted(Schema.String),
  pending: Schema.Boolean,
  saveError: Schema.NullOr(Schema.String)
})

export const EnginePageMessage = UiSchema.TaggedEnum({
  UpdatedEndpoint: { endpoint: Schema.String },
  UpdatedKey: { key: Schema.String },
  RequestedSave: {},
  RequestedProbe: {},
  SaveSucceeded: {},
  SaveFailed: { message: Schema.String },
  ProbeSucceeded: { status: Schema.Number, latencyMs: Schema.Number },
  ProbeFailed: { message: Schema.String }
})

/** Fired when a save or probe settles; the shell refetches evidence in response. */
export const ENGINE_REFRESH_EVENT = "router:engine-refresh"

const announceEngineRefresh = () => {
  try {
    const target = globalThis as unknown as {
      dispatchEvent?: (event: unknown) => boolean
      CustomEvent?: new (type: string) => unknown
    }
    if (target.CustomEvent !== undefined) target.dispatchEvent?.(new target.CustomEvent(ENGINE_REFRESH_EVENT))
  } catch {}
}

export const serializeKey = (value: unknown): string => {
  if (value === null || value === undefined) return ""
  if (typeof value === "string") return value
  try {
    const recovered = Redacted.value(value as Parameters<typeof Redacted.value>[0])
    return typeof recovered === "string" ? recovered : String(recovered)
  } catch {
    return String(value)
  }
}

export const EngineSave = Command.make(
  "EngineSave",
  { args: { endpoint: Schema.String, apiKey: Schema.String } },
  ({ endpoint, apiKey }) =>
    Effect.tryPromise(() =>
      (async () => {
        let response: Response
        try {
          response = await fetch("/api/router/engine", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({ endpoint, apiKey })
          })
        } catch {
          return EnginePageMessage.SaveFailed({ message: "Could not reach the router host." })
        }
        if (!response.ok) {
          let message = "Save failed (status " + response.status + ")"
          try {
            const body = (await response.json()) as { error?: { message?: unknown } } | null
            if (body !== null && typeof body === "object" && typeof body.error?.message === "string") {
              message = body.error.message
            }
          } catch {}
          return EnginePageMessage.SaveFailed({ message })
        }
        // The host accepted the new connection; the shell must re-read evidence.
        announceEngineRefresh()
        return EnginePageMessage.SaveSucceeded()
      })()
    ).pipe(
      Effect.orElseSucceed(() => EnginePageMessage.SaveFailed({ message: "Could not reach the router host." }))
    )
)

export const EngineProbe = Command.make(
  "EngineProbe",
  { args: {} },
  () =>
    Effect.tryPromise(() =>
      (async () => {
        let response: Response
        try {
          response = await fetch("/api/router/engine?probe=1", {
            credentials: "same-origin",
            cache: "no-store",
            headers: { accept: "application/json" }
          })
        } catch {
          return EnginePageMessage.ProbeFailed({ message: "Could not reach the router host." })
        }
        type ProbeBody = { health?: { status?: unknown; httpStatus?: unknown; latencyMs?: unknown; message?: unknown } }
        let body: ProbeBody | null = null
        try {
          body = (await response.json()) as ProbeBody
        } catch {}
        const health = body?.health ?? {}
        if (!response.ok || health.status !== "healthy") {
          const message = typeof health.message === "string" ? health.message : "Probe failed (status " + response.status + ")"
          return EnginePageMessage.ProbeFailed({ message })
        }
        announceEngineRefresh()
        return EnginePageMessage.ProbeSucceeded({
          status: typeof health.httpStatus === "number" ? health.httpStatus : response.status,
          latencyMs: typeof health.latencyMs === "number" ? health.latencyMs : 0
        })
      })()
    ).pipe(
      Effect.orElseSucceed(() => EnginePageMessage.ProbeFailed({ message: "Could not reach the router host." }))
    )
)

export const EnginePage = Html.component({
  name: "EnginePage",
  props: Schema.Struct({ payload: EnginePayloadSchema }),
  model: EnginePageModel,
  message: EnginePageMessage
}).make({
  init: ({ props }) => ({
    endpointDraft: props.payload.connection.endpoint,
    keyDraft: Redacted.make(""),
    pending: false,
    saveError: null
  }),
  update: {
    UpdatedEndpoint: ($, { endpoint }) => $.evolve({ endpointDraft: endpoint, saveError: null }),
    UpdatedKey: ($, { key }) => $.evolve({ keyDraft: Redacted.make(key), saveError: null }),
    RequestedSave: ($) =>
      $.model.pending
        ? $.model
        : $.evolve({ pending: true, saveError: null }).run(
            EngineSave.make({
              endpoint: $.model.endpointDraft,
              apiKey: serializeKey($.model.keyDraft)
            })
          ),
    RequestedProbe: ($) =>
      $.model.pending
        ? $.model
        : $.evolve({ pending: true, saveError: null }).run(EngineProbe.make({})),
    SaveSucceeded: ($) => $.evolve({ pending: false, saveError: null }),
    SaveFailed: ($, { message }) => $.evolve({ pending: false, saveError: message }),
    ProbeSucceeded: ($) => $.evolve({ pending: false, saveError: null }),
    ProbeFailed: ($, { message }) => $.evolve({ pending: false, saveError: message })
  },
  view: (h, model) => {
    const { payload } = h.props
    const healthy = payload.health.status === "healthy"
    const tested = payload.health.checkedAt === null ? "not tested" : clock(payload.health.checkedAt)
    const capabilityReport = payload.capabilities ?? null
    // Run 39: the page always names the active engine kind, and a field the
    // engine cannot report shows its cause instead of reading as zero.
    const engineKind = enginePayloadKind(payload)
    const adminAbsent = engineAdminAbsent(payload)
    // F-40-05: the cause follows the connected engine, never a fixed label.
    const gapCopy = engineGapCopy(enginePayloadKind(payload))
    const capabilityDrift =
      capabilityReport !== null && capabilityReport !== undefined && capabilityReport.drift !== null && capabilityReport.drift !== undefined
    const engineMetaLine = adminAbsent
      ? gapCopy.adminLine
      : capabilityDrift
        ? "capability drift: the engine report disagrees with the adapter"
        : null
    // Run 39: the telemetry facts read the evidence snapshot; a gap engine names
    // its cause, and a missing snapshot never coerces to zero or "ok".
    const telemetrySnapshot = payload.evidence.telemetry.snapshot
    const memoryUsed = telemetrySnapshot?.activity.memoryUsedBytes ?? null
    const memoryMax = telemetrySnapshot?.activity.memoryMaxBytes ?? null
    const pressureLevel = telemetrySnapshot?.pressureLevel ?? null
    const waitingCount = telemetrySnapshot?.activity.waitingRequests ?? null
    const memoryFact = adminAbsent ? gapCopy.memory : engineMemoryFact(memoryUsed, memoryMax)
    const pressureFact = adminAbsent ? gapCopy.pressure : enginePressureFact(pressureLevel)
    const waitingFact = adminAbsent ? gapCopy.waiting : engineWaitingFact(waitingCount)
    return PageFrame(h, {
      // D6 (P6, boards 17RD-0/17VD-0): the board puts Test/Save at the page
      // bottom, so they go in the frame's footer action cluster (DEC-34-03 keeps
      // that cluster actions-only — the probe stamp is not a footer item and the
      // adapter health row already carries the last-test data).
      props: { variant: "railless", footer: "actions" },
      slots: {
        footer: [
          Button(h, { onPress: EnginePageMessage.RequestedProbe() })
            .class("router-footer-button").children("Test connection"),
          Button(h, { onPress: EnginePageMessage.RequestedSave() })
            .class("router-footer-button").attr("data-primary", "true")
            .children(model.pending ? "Saving…" : "Save")
        ],
        content: [
      h.div.class("router-engine-grid").children(
        h.div.class("router-card router-panel").attr("data-surface", "raised").children(
          h.div.class("router-card-head").children(
            // Run 39: the card names the active engine kind (never guessed).
            h.span.class("router-card-label").children(engineStatement(engineKind)),
            ...(engineMetaLine === null ? [] : [h.span.class("router-card-meta").children(engineMetaLine)])
          ),
          // Run 17, R-17-03: the adapter row is a labelled group of non-interactive
          // chips. Each chip says "current" or "later" in its own text, so the
          // state is readable without pretending the chip is an operable button.
          h.div.class("router-segment").attr("role", "group").attr("aria-label", "Engine adapter").children(
            ...payload.adapter.adapters.map((entry) =>
              h.span
                .class("router-segment-chip")
                .attr("data-current", String(entry.current))
                .attr("data-future", entry.enabled ? undefined : "true")
                .children(`${entry.label} · ${entry.current ? "current" : "later"}`)
            )
          ),
          // Board 17RD-0: KIND / ENDPOINT / AUTH / HEALTH under a hairline, not prose.
          h.div.class("router-engine-facts").children(
            ...([
              ["kind", engineKindFact(engineKind, payload.adapter.label), false],
              ["endpoint", payload.connection.endpoint, false],
              ["auth", `${payload.connection.authKind === "bearer" ? "bearer" : "no auth"} · ${payload.connection.source}`, false],
              ["health", payload.health.httpStatus === null ? "unreachable" : `healthy · ${payload.health.httpStatus} · ${tested}`, false],
              // Run 39: memory, pressure and waiting name their cause when the
              // engine cannot report them; a real 0 still renders "0".
              ["memory", memoryFact, adminAbsent || memoryUsed === null || memoryMax === null],
              ["pressure", pressureFact, adminAbsent || pressureLevel === null],
              ["waiting", waitingFact, adminAbsent || waitingCount === null]
            ] as ReadonlyArray<readonly [string, string, boolean]>).map(([label, value, gap]) =>
              h.div.class("router-engine-fact").children(
                h.div.class("router-engine-fact-label").children(label),
                h.div
                  .class("router-engine-fact-value")
                  .attr("data-gap", gap ? "true" : undefined)
                  .children(value)
              )
            )
          )
        ),
        h.div.class("router-card router-panel").attr("data-surface", "raised").children(
          h.div.class("router-card-head").children(
            h.span.class("router-card-label").children("Connection"),
            h.span.class("router-card-meta").children(
              `${payload.connection.authKind === "bearer" ? "bearer auth" : "no auth"} · ${payload.connection.source}`
            )
          ),
          h.div.class("router-engine-columns").children(
            Field(h, {
              key: "endpoint",
              props: { filled: model.endpointDraft !== "" },
              view: (field) =>
                field.root(h.div.class("router-field")).children(
                  field.label(h.label.class("router-field-label")).children("Endpoint"),
                  Input(h, {
                    element: field.control(h.input.class("router-input")),
                    props: { value: model.endpointDraft },
                    onUpdate: ({ value }) => EnginePageMessage.UpdatedEndpoint({ endpoint: value })
                  })
                )
            }),
            Field(h, {
              key: "apiKey",
              props: { filled: serializeKey(model.keyDraft) !== "" },
              view: (field) =>
                field.root(h.div.class("router-field")).children(
                  field.label(h.label.class("router-field-label")).children("API key"),
                  Input(h, {
                    element: field.control(h.input.class("router-input")),
                    props: { value: serializeKey(model.keyDraft) },
                    onUpdate: ({ value }) => EnginePageMessage.UpdatedKey({ key: value })
                  })
                    .attr("type", "password")
                    .attr("placeholder", payload.connection.keyPresent ? "•••••••••• (unchanged)" : "paste API key")
                )
            })
          ),
          ...(model.saveError === null
            ? []
            : [
                h.div.class("router-field-error").attr("role", "alert").children(model.saveError)
              ]),
        ),
        h.div.class("router-card router-panel").attr("data-surface", "raised").children(
          h.div.class("router-card-head").children(
            h.span.class("router-card-label").children("Models"),
            h.span.class("router-card-meta").children(`${payload.discovery.resident} resident`)
          ),
          ...(payload.models.length === 0
            ? [h.p.class("router-note").children("No adapter models discovered.")]
            : payload.models.map((entry) =>
                h.div.class("router-engine-model").children(
                  h.span.children(entry.id),
                  h.span.class("router-engine-model-state").children(
                    // Run 39: mlx-serve reports the served state, not admin-API
                    // residency semantics.
                    engineKindLabel(engineKind) === "mlx-serve"
                      ? "served"
                      : entry.default
                        ? "default · loaded"
                        : entry.loaded
                          ? "loaded"
                          : "resident"
                  )
                )
              ))
        )
      ),
      ]
      }
    })
  }
})

export { TAB_LABEL }
export { GATE_ORDER, GATE_COPY }

// The page stylesheet is injected once per document (F-34-10), not rendered as
// a <style> child by each of the five mounted evidence tabs.
if (typeof document !== "undefined" && document.head !== null) {
  injectRouterSheet(document, "evidence", EvidenceContentCss)
}

/* Run 40: the Telemetry page (the eighth tab). */
const telemetryMeter = (h: any, label: string, value: number | string, pct: number, danger = false) =>
    
    h.div.class("router-meter").attr("data-danger", danger ? "true" : undefined).children(
      h.span.class("router-meter-label").children(label),
      h.div.class("router-meter-track").children(
        h.div.class("router-meter-fill").class(step(pct))
      ),
      h.span.class("router-meter-value").children(String(value))
    )

const telemetryCard = (h: any, label: string, titleText: string, children: ReadonlyArray<any>) =>
    
    h.div.class("router-card router-panel").attr("data-surface", "raised").children(
      h.div.class("router-card-label").children(label),
      h.div.class("router-telemetry-title").children(titleText),
      ...children
    )

const telemetryUnavailable = (h: any, reason: string | null | undefined) =>
    
    h.div.class("router-telemetry-unavailable").children(
      h.span.class("router-caps-label").children("not reported"),
      h.span.class("router-telemetry-reason").children(reason ?? "this series could not be computed")
    )

/** Run 40 F-40-06: a 5% class step, so geometry lives in the sheet, not inline. */
const step = (pct: number): string => "w" + Math.max(0, Math.min(20, Math.round(pct / 5)))

/** Run 40: the eighth tab. Props are the decoded telemetry payload. */
export const TelemetryPage = Html.component({
  name: "TelemetryPage",
  props: TelemetryPageSchema,
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const { view } = h.props
    const kpi = (value: string, label: string, sub: string) =>
      h.div.class("router-telemetry-kpi").children(
        h.div.class("router-telemetry-kpi-value").children(value),
        h.div.class("router-kv-key").children(label),
        h.div.class("router-telemetry-kpi-sub").children(sub)
      )
    const maxBand = Math.max(1, ...view.speed.bands.map((band) => band.count))
    const maxPrompt = Math.max(1, ...view.prompt.bands.map((band) => band.count))
    const maxGate = Math.max(1, ...view.gates.gates.map((gate) => gate.count))
    const maxHour = Math.max(1, ...view.traffic.hours.map((hour) => hour.count))
    const shownHours = view.traffic.hours.filter((hour) => hour.count > 0).slice(-10)
    return PageFrame(h, {
      props: { variant: "railless" },
      slots: {
        content: [
          h.div.class("page-body").children(
            h.div.class("router-telemetry-kpis").children(
              kpi(view.kpis.medianDecodeTps === null ? "not reported" : String(view.kpis.medianDecodeTps), "median decode", "tps · per request"),
              kpi(view.kpis.p90DecodeTps === null ? "not reported" : String(view.kpis.p90DecodeTps), "p90 decode", "tps · per request"),
              kpi(view.kpis.remoteShare === null ? "not reported" : view.kpis.remoteShare + "%", "remote", view.kpis.decisions + " decisions"),
              kpi(view.kpis.medianDecisionMs === null ? "not reported" : view.kpis.medianDecisionMs + " ms", "median decision", "p99 " + (view.kpis.p99DecisionMs === null ? "—" : view.kpis.p99DecisionMs + " ms"))
            ),
            h.div.class("router-telemetry-grid").children(
              telemetryCard(h, "Speed · decode tokens per second", "The floor sits inside the common band", view.speed.available
                ? [
                    ...view.speed.bands.map((band) => telemetryMeter(h, band.band, band.count, (band.count / maxBand) * 100, Number(band.band.split("-")[0]) === view.speed.floor)(h)),
                    h.div.class("router-telemetry-foot").children(
                      "median " + (view.speed.median ?? "—") + " · p90 " + (view.speed.p90 ?? "—") + " · " + (view.speed.belowFloor ?? 0) + " below the " + (view.speed.floor ?? 30) + " tps floor"
                    )
                  ]
                : [telemetryUnavailable(h, view.speed.reason)(h)])(h),
              telemetryCard(h, "Speed · against context", "Prompt size does not predict the fail", view.scatter.available
                ? [
                    h.div.class("router-scatter").children(
                      ...view.scatter.points.map((point) =>
                        h.div.class("router-scatter-dot")
                          .class(step((point.promptTokens / (view.scatter.xMax ?? 131072)) * 100)).class("scatter-y-" + step((point.tps / 260) * 100))
                          .attr("data-below-floor", point.tps < (view.scatter.floor ?? 30) ? "true" : undefined)
                      )
                    ),
                    h.div.class("router-telemetry-foot").children(view.scatter.n + " requests · " + view.scatter.plotted + " plotted · floor " + (view.scatter.floor ?? 30) + " tps")
                  ]
                : [telemetryUnavailable(h, view.scatter.reason)(h)])(h),
              telemetryCard(h, "Decisions · gate and cost", "Why it decided, and what that cost", view.gates.available
                ? [
                    ...view.gates.gates.map((gate) => telemetryMeter(h, gate.gate, gate.count, (gate.count / maxGate) * 100)(h)),
                    ...(view.latency.available
                      ? [
                          telemetryMeter(h, "p50", (view.latency.p50 ?? 0) + " ms", ((view.latency.p50 ?? 0) / Math.max(1, view.latency.p99 ?? 1)) * 100)(h),
                          telemetryMeter(h, "p99", (view.latency.p99 ?? 0) + " ms", 100)(h)
                        ]
                      : [telemetryUnavailable(h, view.latency.reason)(h)])
                  ]
                : [telemetryUnavailable(h, view.gates.reason)(h)])(h),
              telemetryCard(h, "Context · prompt tokens per request", "Most requests carry 32–64k tokens", view.prompt.available
                ? [
                    ...view.prompt.bands.map((band) => telemetryMeter(h, band.band, band.count, (band.count / maxPrompt) * 100)(h)),
                    h.div.class("router-telemetry-foot").children("median " + (view.prompt.median ?? "—") + " · max " + (view.prompt.max ?? "—"))
                  ]
                : [telemetryUnavailable(h, view.prompt.reason)(h)])(h),
              telemetryCard(h, "Traffic · decisions per hour", "Traffic is bursty, not a load curve", view.traffic.available
                ? [
                    h.div.class("router-telemetry-bars").children(
                      ...shownHours.map((hour) =>
                        h.div.class("router-telemetry-bar-col").children(
                          h.span.class("router-telemetry-bar-count").children(String(hour.count)),
                          h.div.class("router-telemetry-bar-track").children(
                            h.div.class("router-telemetry-bar").class("h" + Math.max(1, Math.min(20, Math.round((hour.count / maxHour) * 20))))
                          ),
                          h.span.class("router-telemetry-bar-label").children(hour.hour.slice(11, 16))
                        )
                      )
                    ),
                    h.div.class("router-telemetry-foot").children(shownHours.length + " hours with traffic · " + (view.traffic.quiet ?? 0) + " quiet hours omitted, not drawn as zero")
                  ]
                : [telemetryUnavailable(h, view.traffic.reason)(h)])(h)
            ),
            h.div.class("router-telemetry-foot").children(
              "range " + view.range + " · " + view.kpis.observations + " observations · " + view.kpis.decisions + " decisions · every series is per-request, never an engine average"
            )
          )
        ]
      }
    })
  }
})

