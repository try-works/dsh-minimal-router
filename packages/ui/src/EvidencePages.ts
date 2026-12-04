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
.router-kpis { display: flex; flex-wrap: wrap; gap: 24px; border-top: 1px solid ${ROW_LINE}; border-bottom: 1px solid ${ROW_LINE}; padding-block: 20px; }
/* D2 (board 17RD-0): inside the stats card the card owns the frame, so the
   band drops its own rules and the card's padding. */
.router-card .router-kpis { border-top: 0; border-bottom: 0; padding-block: 0; }
.router-provider-cell { width: 82px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
.router-kpi { display: flex; flex-direction: column; flex: 1 1 0%; min-width: 0; gap: 6px; padding-inline: 0; box-sizing: border-box; }
.router-kpi:first-child { padding-left: 0; }
.router-kpi-label { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-meta); white-space: nowrap; }
.router-kpi-value { font-family: ${SANS}; font-size: var(--text-kpi); line-height: var(--leading-kpi); font-weight: 400; font-variant-numeric: tabular-nums; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-kpi-sub { font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.router-main { min-width: 0; }
.router-rail { min-width: 0; }
.router-table { min-width: 0; display: flex; flex-direction: column; overflow-x: auto; }
.router-thead { display: flex; align-items: center; height: var(--container-row); flex-shrink: 0; padding-left: 10px; border-left: 2px solid transparent; border-bottom: 1px solid ${INK}; }
.router-th { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); text-transform: none; color: ${FAINT}; }
.router-row { display: flex; align-items: center; min-height: var(--container-row); flex-shrink: 0; padding-left: 10px; border-left: 2px solid transparent; border-bottom: 1px solid ${ROW_LINE}; }
.router-row[data-selected="true"] { background: ${PANEL}; border-left-color: ${INK}; }
.router-cell { min-width: 0; }
/* The Models head cell grows with the model column (was an inline flex). */
.router-th-model { flex: 1 1 0%; min-width: 0; }
.router-model-cell { flex: 1 1 160px; min-width: 120px; }
.router-model-button { font: inherit; color: inherit; background: transparent; border: 0; padding: 0; text-align: left; cursor: pointer; display: block; max-width: 100%; transition: color 120ms ease; }
.router-model-name { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); font-weight: 500; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-model-sub { display: block; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-mobile-sub { display: none; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); white-space: normal; overflow-wrap: anywhere; }
.router-state-cell { width: 88px; flex-shrink: 0; font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
.router-role-cell { width: 170px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: ${MUTED}; }
.router-num-cell { width: 66px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
.router-context-cell { width: 74px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
.router-mobile-only { display: none; }
.router-detail { min-width: 0; display: flex; flex-direction: column; gap: 10px; padding: 16px; }
.router-detail-label { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-meta); }
.router-detail-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.router-detail-title { font-family: ${INTER}; font-size: var(--text-detail); line-height: var(--leading-detail); font-weight: 500; color: ${INK}; }
.router-detail-sub { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${MUTED}; }
.router-kv { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; border-top: 1px solid ${ROW_LINE}; padding: 6px 0; min-width: 0; }
.router-kv-key { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); text-transform: none; color: ${FAINT}; }
.router-kv-value { font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${INK}; text-align: right; max-width: 100%; overflow-wrap: anywhere; }
.router-note { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); margin: 0; }
/* Models pressure band: the mono data row above the table (was an inline style). */
.router-pressure { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 10px 0; border-bottom: 1px solid ${HAIRLINE}; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }

/* Routing */
.router-decision { display: flex; flex-direction: column; gap: 10px; padding-bottom: 12px; }
.router-decision-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
.router-decision-left { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.router-decision-title { font-family: var(--font-prose); font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; color: ${INK}; }
.router-decision-sub { font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${MUTED}; }
/* D4 (P6, board 19QD-0): the policy-rev line is a third sentence row under the
   decision subtitle, not a right-hand card-head meta. */
.router-decision-meta { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-meta); }
.router-decision-right { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
.router-applied { background: ${INK}; color: var(--color-bg); font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); padding: 4px 8px; text-transform: uppercase; }
.router-deferred { border: 1px solid ${HAIRLINE}; color: var(--color-danger); font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); padding: 4px 8px; text-transform: uppercase; }
.router-decision-id { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
.router-stepper { display: flex; flex-wrap: wrap; align-items: center; gap: 24px; padding: 8px 0 2px; }
.router-step { display: inline-flex; align-items: center; gap: 6px; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-meta); }
.router-step[data-current="true"] { color: ${INK}; font-weight: 500; }
.router-step-check { font-size: var(--text-caps); color: ${INK}; }
.router-gates { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.router-gates-head { font-family: ${SANS}; font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; letter-spacing: var(--tracking-none); text-transform: none; color: ${INK}; padding: 0 0 6px 10px; }
.router-gate { display: flex; align-items: center; height: 52px; flex-shrink: 0; padding-left: 10px; border-left: 2px solid transparent; border-bottom: 1px solid ${ROW_LINE}; }
.router-gate[data-current="true"] { background: ${PANEL}; border-left-color: ${INK}; }
.router-gate-index { width: 24px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
.router-gate-name { width: 110px; flex-shrink: 0; font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); font-weight: 500; color: ${INK}; }
.router-gate-meaning { flex: 1 1 0%; font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); color: ${MUTED}; }
.router-gate-source { width: 70px; flex-shrink: 0; text-align: right; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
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
.router-escapes { display: flex; flex-direction: column; gap: 2px; padding-top: 12px; border-top: 1px solid ${HAIRLINE}; }
.router-escape { display: flex; align-items: center; gap: 10px; height: 26px; }
.router-escape-name { width: 150px; flex-shrink: 0; font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); color: ${INK}; }
.router-escape-count { width: 30px; flex-shrink: 0; text-align: right; font-family: ${MONO}; font-size: var(--text-caption); line-height: var(--leading-caption); color: ${INK}; }
.router-escape-track { flex: 1 1 0%; height: 2px; background: ${ROW_LINE}; position: relative; }
.router-escape-fill { position: absolute; left: 0; top: 0; bottom: 0; background: ${INK}; }

/* Activity */
.router-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.router-filter-chip { display: inline-flex; align-items: center; min-height: var(--container-control-sm); transition: background 120ms ease, color 120ms ease; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); color: var(--color-body); background: var(--color-bg); border: 1px solid ${HAIRLINE}; border-radius: var(--radius-chip); padding: 4px 10px; cursor: pointer; }
.router-filter-chip[aria-pressed="true"] { background: ${INK}; border-color: ${INK}; color: var(--color-bg); }
.router-filter-meta { margin-left: auto; display: inline-flex; align-items: center; gap: 10px; }
.router-filter-count { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
.router-export { box-sizing: border-box; min-height: var(--container-control-sm); display: inline-flex; align-items: center; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); background: var(--color-bg); border: 1px solid ${CARD}; border-radius: var(--radius-chip); padding: 4px 10px; transition: background 120ms ease, color 120ms ease; }
.router-activity-head { display: flex; align-items: center; height: var(--container-row); flex-shrink: 0; padding-left: 10px; border-left: 2px solid transparent; border-bottom: 1px solid ${INK}; }
.router-activity-row { display: flex; align-items: center; min-height: var(--container-row); flex-shrink: 0; padding-left: 10px; border-left: 2px solid transparent; border-bottom: 1px solid ${ROW_LINE}; }
.router-activity-row[data-selected="true"] { background: ${PANEL}; border-left-color: ${INK}; }
.router-time { width: 52px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${MUTED}; }
.router-request { flex: 1 1 160px; min-width: 96px; display: flex; flex-direction: column; gap: 2px; }
.router-request-title { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); font-weight: 500; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-request-sub { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.router-activity-model { width: 150px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${INK}; }
.router-activity-gate { width: 150px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${MUTED}; }
.router-activity-policy { width: 90px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${MUTED}; }
.router-activity-outcome { width: 90px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${INK}; }
.router-activity-outcome[data-deferred="true"] { color: var(--color-danger); }
.router-activity-decision { width: 80px; flex-shrink: 0; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: ${MUTED}; text-align: right; }
.router-record { display: flex; flex-direction: column; gap: 6px; padding: 12px 16px; }
.router-record-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: ${FAINT}; }
.router-record-body { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); color: var(--color-body); overflow-wrap: anywhere; }
.router-record-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 4px 0; border-top: 1px solid ${HAIRLINE}; }
/* D5 (P6, board 16WM-0…16WY-0): the joined-record labels are sentence-case
   meta text; only the record head keeps the caps grammar. */
.router-record-label { color: var(--color-meta); text-transform: none; letter-spacing: var(--tracking-none); }
.router-pager { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.router-pager-text { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-meta); }
.router-pager-buttons { display: inline-flex; align-items: center; gap: 12px; }
.router-pager-button { min-height: var(--container-control-sm); display: inline-flex; align-items: center; font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); color: var(--color-body); background: transparent; border: 0; cursor: pointer; padding: 0; transition: color 120ms ease; }
.router-pager-button:disabled { color: var(--color-placeholder); cursor: default; }

/* Engine */
.router-card { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
.router-card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.router-card-label { font-family: ${SANS}; font-size: var(--text-title); line-height: var(--leading-title); font-weight: 500; letter-spacing: var(--tracking-none); text-transform: none; color: ${INK}; }
.router-card-meta { font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); letter-spacing: var(--tracking-none); text-transform: none; color: ${MUTED}; }
/* Board sub-labels are caps (CONTEXT BANDS, CURRENT DECISION); card titles are T2. */
.router-caps-label { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-meta); }
/* Board 17SH-0: the adapters are compact pills, not a full-width segmented control. */
.router-segment { display: flex; flex-wrap: wrap; gap: var(--spacing-2); min-width: 0; }
.router-segment-chip { flex: 0 0 auto; display: inline-flex; align-items: center; min-width: 0; white-space: nowrap; font-family: ${MONO}; font-size: var(--text-meta); line-height: var(--leading-meta); height: var(--container-control-sm); padding-inline: 10px; border-radius: var(--radius-chip); border: 1px solid var(--color-line-rule); background: var(--color-surface); color: var(--color-placeholder); }
.router-segment-chip[data-current="true"] { background: ${INK}; border-color: ${INK}; color: var(--color-bg); }
.router-segment-chip[data-future="true"] { color: var(--color-placeholder); }
.router-field { display: flex; flex-direction: column; gap: 6px; }
.router-field-label { font-family: ${INTER}; font-size: var(--text-label); line-height: var(--leading-label); color: ${MUTED}; }
.router-input { height: var(--container-control-lg); box-sizing: border-box; width: 100%; padding: 0 10px; border: 1px solid ${HAIRLINE}; border-radius: var(--radius-input); background: var(--color-bg); font-family: ${MONO}; font-size: var(--text-meta); color: ${INK}; }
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
.router-engine-facts { display: flex; flex-wrap: wrap; gap: var(--spacing-4) var(--spacing-8); border-top: 1px solid var(--color-line-rule); padding-top: var(--spacing-4); margin-top: var(--spacing-3); }
.router-engine-fact { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.router-engine-fact-label { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--color-placeholder); }
.router-engine-fact-value { font-size: var(--text-label); line-height: var(--leading-label); color: var(--color-body); }
.router-engine-grid { display: flex; flex-direction: column; gap: var(--spacing-7); align-items: stretch; width: 100%; }
.router-engine-grid > .router-card { width: 100%; }

/* Shared notices (the state grammar lives in ./StateComponent.ts) */
.router-notice { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; }
.router-notice-tag { font-family: ${MONO}; font-size: var(--text-caps); line-height: var(--leading-caps); letter-spacing: var(--tracking-none); text-transform: none; color: var(--color-meta); border: 1px solid ${HAIRLINE}; border-radius: var(--radius-chip); padding: 4px 4px; flex-shrink: 0; }
.router-notice-title { font-family: ${INTER}; font-size: var(--text-meta); line-height: var(--leading-meta); font-weight: 500; color: ${INK}; }
.router-notice-message { font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
.router-notice-actions { margin-left: auto; display: flex; gap: 8px; flex-shrink: 0; }

@media (max-width: 1180px) {
  /* The split frame gives the table column 8/12 of the page; between 760 and
     1180 the fixed Activity columns (612px) used to exceed it, and the flex
     request column collapsed until its text stacked one glyph per line. */
  .router-activity-model { width: 120px; }
  .router-activity-gate { width: 110px; }
  .router-activity-policy { width: 70px; }
  .router-activity-outcome { width: 80px; }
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
  .router-activity-policy { display: none; }
  .router-request { min-width: 80px; }
}
@media (max-width: 760px) {
  .router-kpis { flex-wrap: wrap; padding-block: 12px; }
  .router-kpi { flex: 1 1 44%; padding-inline: 0; min-width: 44%; margin-bottom: 12px; }
  .router-kpi:nth-child(odd) { padding-right: 12px; }
  .router-provider-cell, .router-role-cell, .router-num-cell, .router-context-cell, .router-state-cell { display: none; }
  .router-row { flex-wrap: wrap; padding: 8px 10px 8px 10px; gap: 2px; }
  .router-mobile-only { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; margin-left: auto; flex-shrink: 0; }
  .router-mobile-state { font-family: ${INTER}; font-size: var(--text-caption); line-height: var(--leading-caption); color: var(--color-body); }
  .router-model-sub { display: none; }
  .router-mobile-sub { display: block; }
  .router-kv-value { max-width: 100%; }
  .router-detail { overflow: visible; }
  .router-decision-title { font-size: var(--text-kpi); line-height: var(--leading-kpi); }
  .router-gate { height: auto; min-height: var(--container-row); padding: 8px 10px; }
  .router-gate-index { width: 18px; }
  .router-gate-name { width: 78px; font-size: var(--text-meta); }
  .router-gate-meaning { font-size: var(--text-caps); line-height: var(--leading-caps); }
  .router-gate-source { width: 52px; font-size: var(--text-caps); }
  .router-filters { gap: 6px; }
  .router-filter-meta { margin-left: 0; width: 100%; justify-content: flex-end; }
  .router-activity-head { display: none; }
  .router-activity-row { flex-wrap: wrap; padding: 8px 10px; gap: 2px; }
  .router-activity-model, .router-activity-gate, .router-activity-policy, .router-activity-decision { display: none; }
  .router-request-sub { white-space: normal; overflow: visible; }
  .router-activity-outcome { margin-left: auto; width: auto; }
  .router-time { width: 44px; align-self: flex-start; padding-top: 2px; }
  .router-record { padding: 10px 12px; }
  .router-engine-grid { flex-direction: column; gap: 12px; }
  .router-engine-columns { flex-direction: column; }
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
  items: ReadonlyArray<{ readonly label: string; readonly value: string; readonly sub: string }>
) =>
  h.div.class("router-kpis").children(
    ...items.map((item) =>
      h.div.class("router-kpi").children(
        h.div.class("router-kpi-label").children(item.label),
        h.div.class("router-kpi-value").children(item.value),
        h.div.class("router-kpi-sub").children(item.sub)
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

const GATE_COPY: Record<string, { readonly name: string; readonly meaning: string; readonly source: string }> = {
  scope: { name: "Scope", meaning: "The role allows local, remote, or both.", source: "policy" },
  residency: { name: "Residency", meaning: "The model is loaded, pinned, or inside its TTL.", source: "adapter" },
  headroom: { name: "Headroom", meaning: "Memory and concurrency are left.", source: "adapter" },
  floor: { name: "Floor", meaning: "Predicted throughput is at or above the floor.", source: "derived" },
  fallback: { name: "Fallback", meaning: "The request goes remote, pins, or queues.", source: "router" }
}

const GATE_ORDER = ["scope", "residency", "headroom", "floor", "fallback"] as const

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
      slots: { content: [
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

export const modelCatalog = (payload: ModelsPayload): ReadonlyArray<CatalogRow> => {
  const { view, evidence } = payload
  const policy = evidence.policy
  const snapshot = evidence.telemetry.snapshot
  const details = new Map((snapshot?.models ?? []).map((model) => [model.id, model]))
  const local: CatalogRow[] = view.residents.map((resident) => {
    const detail = details.get(resident.id) ?? null
    const pinned = detail?.pinned === true
    const tpsValue = detail?.tps ?? null
    const contextLength = detail?.contextLength ?? null
    const sizeBytes = detail?.sizeBytes ?? null
    return {
      id: resident.id,
      state: pinned ? "pinned" : resident.preferred ? "loaded" : "resident",
      role: resident.preferred ? "default · subagent" : pinned ? "subagent · pinned" : "subagent",
      tps: tpsValue === null ? "—" : String(Math.round(tpsValue)),
      kv: "—",
      context: formatContext(contextLength),
      modalities: modalitiesLabel((resident as { inputModalities?: ReadonlyArray<string> | null }).inputModalities),
      contextWindow:
        Number.isFinite((resident as { contextWindow?: number | null }).contextWindow)
          ? ((resident as { contextWindow?: number | null }).contextWindow as number)
          : null,
      memory: sizeBytes === null ? "—" : `${gb(sizeBytes)} GB`,
      local: true,
      preferred: resident.preferred,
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
      state: "remote",
      role: `${entry.role} · remote`,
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
    return PageFrame(h, {
      // No footer: the frame's footer slot is actions-only (DEC-34-03).
      // D2 (P6, approved boards 17RD-0/17VD-0): the Models order is the board's
      // — note banner, bordered stats card, Catalogue panel, full-width Selected
      // model — so the frame takes the single-column variant and the rail is gone.
      props: { variant: "railless" },
      slots: { content: [
      h.div.class("page-body").children(
      h.div.class("router-notice router-panel").attr("data-surface", "flush").children(
        h.p.class("router-note").children(
          "Context and resident size come from the oMLX model list; decode rate is live when the model is generating. KV cache and quantization are not exposed by the admin API."
        )
      ),
      h.div.class("router-card router-panel").attr("data-surface", "raised").children(
      Kpis(h, [
        {
          label: "Pool",
          value: `${localCount} of ${catalog.length}`,
          sub: `${remoteCount} remote`
        },
        {
          label: "Memory",
          value: snapshot === null ? "—" : `${gb(used)} / ${gb(max)}`,
          sub: "GB · guard —"
        },
        {
          label: "Concurrent",
          value: snapshot === null ? "—" : `${active + waiting} of —`,
          sub: `at ${payload.evidence.policy.floorTps} tps`
        },
        { label: "Evicted", value: "—", sub: "not captured" }
      ]),
      h.div.class("router-pressure").children(
          h.span.children("PRESSURE " + (snapshot === null ? "—" : String(snapshot.pressureLevel).toUpperCase())),
          h.span.children("HEADROOM " + (snapshot === null ? "—" : Math.round(snapshot.headroomRatio * 100) + "%")),
          h.span.children("ACTIVE " + active + " · WAITING " + waiting),
          h.span.children("ENGINE MAX " + (snapshot?.engineMax === null || snapshot?.engineMax === undefined ? "—" : snapshot.engineMax))
        )
      ),
      h.div.class("router-card router-panel").attr("data-surface", "raised").children(
        h.div.class("router-detail-label").children("Catalogue"),
        h.div.class("router-table").children(
          h.div.class("router-thead").children(
            h.div.class("router-th router-provider-cell").children("Provider"),
            h.div.class("router-th router-th-model").children("Model"),
            h.div.class("router-th router-role-cell").children("Role"),
            h.div.class("router-th router-state-cell").children("State"),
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
                  h.div.class("router-cell router-provider-cell").children(row.local ? "engine" : "remote"),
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
                        h.div.class("router-mobile-sub").children(
                          row.local
                            ? `${row.role} · ${row.modalities} · ${row.tps === "—" ? "tps —" : `${row.tps} tps`} · KV ${row.kv} · ${row.context}`
                            : `${row.role} · no local metrics`
                        )
                      )
                  ),
                  h.div.class("router-cell router-role-cell").children(row.role),
                  h.div.class("router-cell router-state-cell").children(row.state),
                  h.div.class("router-cell router-context-cell").children(row.context),
                  h.div.class("router-mobile-only").children(
                    h.span.class("router-mobile-state").children(row.state),
                    h.span.class("router-model-sub").children(row.memory)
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
          h.div.children(
            ...([
              ["State", selected?.state ?? "—"],
              ["Role", selected?.role ?? "—"],
              ["Throughput", selected?.tpsValue === null || selected === null ? "—" : `${Math.round(selected.tpsValue)} tps`],
              ["KV cache", "—"],
              ["Ceiling", "—"],
              ["Quantization", "—"],
              ["Context", selected?.contextLength === null || selected === null ? "—" : formatContext(selected.contextLength)],
              ["Context window", selected?.contextWindow === null || selected?.contextWindow === undefined ? "—" : formatContext(selected.contextWindow)],
              ["Modalities", selected?.modalities ?? "—"],
              ["Resident", selected?.sizeBytes === null || selected === null ? "—" : `${gb(selected.sizeBytes)} GB`]
            ] as ReadonlyArray<readonly [string, string]>).map(([key, value]) =>
              h.div.class("router-kv").children(
                h.span.class("router-kv-key").children(key),
                h.span.class("router-kv-value").children(value)
              )
            )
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
    const observed =
      current !== null && snapshot !== null && current.decision === "local" && snapshot.observedTps !== null
        ? `${Math.round(snapshot.observedTps)} tps`
        : snapshot?.observedTps !== null && snapshot !== null
          ? `${Math.round(snapshot.observedTps ?? 0)} tps pool`
          : "—"
    const bands = bandRates(rows)
    // The router already computed the contract buckets/escapes; prefer them.
    const contractBuckets = payload.view.contextBuckets ?? []
    const contractEscapes = payload.view.escapes ?? []
    const ceilingSlots = payload.view.ceiling?.slots ?? null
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
            h.div.class("router-decision-sub").children(
              current === null
                ? "Send a subagent request to create a decision."
                : `${current.decision === "local" ? "Local" : "Remote"} · ${current.model} · ${observed}`
            ),
            h.span.class("router-decision-meta").children(
              current === null ? "—" : `policy r${policy.rev} · ${shortDecision(current.id)}`
            )
          ),
          h.div.class("router-decision-right").children(
            h.span.class(current?.applied === true ? "router-applied" : "router-deferred").children(
              current === null ? "no decision" : current.applied === true ? "APPLIED" : "DEFERRED"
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
            ...(contractBuckets.length > 0
              ? contractBuckets.map((bucket) =>
                  h.div.class("router-panel-row").children(
                    h.span.children(bucket.label),
                    h.span.class("router-panel-value").children(
                      bucket.admitted === 0 ? "—" : `${bucket.admitted} decisions`
                    )
                  )
                )
              : bands.map((band) =>
                  h.div.class("router-panel-row").children(
                    h.span.children(band.label),
                    h.span.class("router-panel-value").children(
                      band.total === 0 ? "—" : `${band.admitted} concurrent`
                    )
                  )
                )),
            h.div.class("router-caps-label").children("Concurrency ceiling"),
            h.div.class("router-ceiling").children(
              h.span.class("router-ceiling-value").children(snapshot === null ? "—" : String(active)),
              h.span.class("router-ceiling-unit").children(snapshot === null ? "active" : "active · limit —")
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
            [
              "Outcome",
              selected.applied === true ? "applied" : "deferred · " + (selected.reason ?? "no reason recorded")
            ],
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
    // one glyph per line (Erik's screenshot at ~929px CSS width). Railless is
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
                            `${row.model} · gate ${row.gate ?? "—"} · r${row.policyRev ?? "—"} · ${shortDecision(row.id)}`
                          )
                        )
                    ),
                    h.div.class("router-activity-model").children(row.model),
                    h.div.class("router-activity-gate").children(row.gate ?? "—"),
                    h.div.class("router-activity-policy").children(`r${row.policyRev ?? "—"}`),
                    h.div.class("router-activity-outcome").attr("data-deferred", String(row.applied !== true)).children(
                      row.applied === true ? "applied" : "deferred"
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
    const capabilitySources = capabilityReport?.sources ?? {}
    const capabilityGap = capabilitySources.models === false || capabilitySources.admin === false
    const capabilityDrift =
      capabilityReport !== null && capabilityReport !== undefined && capabilityReport.drift !== null && capabilityReport.drift !== undefined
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
            h.span.class("router-card-label").children("Adapter")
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
            ...[
              ["kind", `${payload.adapter.label} · admin API`],
              ["endpoint", payload.connection.endpoint],
              ["auth", `${payload.connection.authKind === "bearer" ? "bearer" : "no auth"} · ${payload.connection.source}`],
              ["health", payload.health.httpStatus === null ? "unreachable" : `healthy · ${payload.health.httpStatus} · ${tested}`]
            ].map(([label, value]) =>
              h.div.class("router-engine-fact").children(
                h.div.class("router-engine-fact-label").children(label),
                h.div.class("router-engine-fact-value").children(value)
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
                  field.label(h.label.class("router-field-label")).children("Admin endpoint"),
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
                    entry.default ? "default · loaded" : entry.loaded ? "loaded" : "resident"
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
