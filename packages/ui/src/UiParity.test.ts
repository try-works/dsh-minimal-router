import assert from "node:assert/strict"
import { test } from "node:test"
import { PageFrameCss } from "./PageFrame.ts"
import { ShellCss } from "../../plugin/client/ShellCss.ts"
import { OverviewCss } from "./Overview.ts"
import { EvidenceContentCss } from "./EvidencePages.ts"
import { SettingsCss } from "./SettingsPages.ts"

/**
 * Run 34 P8 — repair round for the independent visual review
 * (runs/34-ui-audit-kit/review/ui-review.md, build 7b76274b).
 *
 * Every assertion here pins one measured finding against the approved Paper
 * boards: page p-1B-0 "DSH router — pages v2" at 1440 and 390, and page p-1A-0
 * "DSH router — design system v2". Values are quoted from the review's measured
 * Paper values (blockers 1-4, majors 5-15, minors 16-25); a red test here is a
 * finding that would still be open in the live page.
 */

const collapse = (css: string): string => css.replace(/\s+/g, " ")

const ruleBody = (css: string, selector: string): string => {
  const text = collapse(css)
  const at = text.indexOf(selector + " {")
  assert.ok(at >= 0, "the stylesheet declares " + selector)
  const start = at + selector.length + 2
  return text.slice(start, text.indexOf("}", start))
}

const media = (css: string, max: number): string => {
  const marker = "@media (max-width: " + String(max) + "px)"
  const at = css.indexOf(marker)
  assert.ok(at >= 0, "the stylesheet declares a " + String(max) + "px block")
  const rest = css.slice(at + marker.length)
  const next = rest.indexOf("@media")
  return next === -1 ? rest : rest.slice(0, next)
}

/* ── blocker 1 · the page frame is flat at 390, a card at 1440 ───────────── */

test("P8-1 · the page frame is a card at 1440 and flat below 760", () => {
  // Paper 16XY-0/181R-0/16HU-0/16Z0-0/17W9-0/19C4-0/19LC-0: no border, radius 0.
  const narrow = media(PageFrameCss, 760)
  assert.match(narrow, /\.page-frame[^{]*\{[^}]*border: 0/, "the 390 frame has no border")
  assert.match(narrow, /\.page-frame[^{]*\{[^}]*border-radius: 0/, "the 390 frame has no radius")
  // The 1440 card is the panel recipe: the frame sheet itself never repaints it.
  const base = PageFrameCss.slice(0, PageFrameCss.indexOf("@media"))
  assert.ok(!/\.page-frame \{[^}]*border-radius/.test(collapse(base)), "the 1440 frame takes the panel recipe, not a second card")
})

/* ── blocker 2 · the 390 shell composition ───────────────────────────────── */

test("P8-2 · the 390 shell has 12/16 labels in 28px tabs with 2px gaps and pad 12", () => {
  const narrow = collapse(media(ShellCss, 760))
  // Paper 16X7-0: padding-inline 12, gap 2, wrap.
  assert.match(narrow, /ui-tabs-list \{[^}]*padding: var\(--spacing-3\) var\(--spacing-3\) 0/, "the 390 tab list pads 12 and no bottom")
  assert.match(narrow, /ui-tabs-list \{[^}]*gap: 2px/, "the 390 tab gap is 2px")
  // Paper 16X8-0/16X9-0: 28px box, 8px inline padding, 12/16 label.
  assert.match(narrow, /\.router-shell-tab \{[^}]*height: 28px/, "the 390 tab box is 28px")
  assert.match(narrow, /\.router-shell-tab \{[^}]*padding: 0 var\(--spacing-2\)/, "the 390 tab pads 8 horizontally")
  assert.match(narrow, /\.router-shell-tab \{[^}]*font-size: var\(--text-meta\)/, "the 390 tab label is 12px")
  // Paper 16XM-0: a dedicated 44px status row, right aligned, gap 12.
  assert.match(narrow, /\.router-shell-meta \{[^}]*flex: 0 0 100%/, "the status row owns its own line")
  assert.match(narrow, /\.router-shell-meta \{[^}]*height: var\(--container-row\)/, "the status row is 44px")
  assert.match(narrow, /\.router-shell-meta \{[^}]*justify-content: end/, "the status row is right aligned")
})

test("P8-2b · the 390 status row keeps the header at 115px", () => {
  // DEC-34-05 re-measured on the board's composition: 70 + 44 + 1.
  const narrow = media(ShellCss, 760)
  assert.match(narrow, /--shell-header: 115px/, "the measured shell header is still 115")
  assert.match(narrow, /\.router-shell-status \{[^}]*margin-left: 0/, "the status no longer auto-pushes on the tab line")
})

/* ── blocker 3 · Overview rows span the card at 1440 ─────────────────────── */

test("P8-3 · the recent-calls rows have no 840px cap", () => {
  assert.ok(!OverviewCss.includes("840"), "the retired 840px measure cap is gone")
  assert.ok(!ruleBody(OverviewCss, ".router-recent-row").includes("max-width"), "the row spans the card")
  assert.ok(!ruleBody(OverviewCss, ".router-recent-empty").includes("max-width"), "the empty row spans the card")
})

/* ── blocker 4 · the Models hierarchy ────────────────────────────────────── */

test("P8-4 · the Models note body is 13/18 Inter and the Catalogue title is T2", () => {
  // Paper 17RB-0/1820-0 note body Inter 13/18 #333.
  assert.match(ruleBody(EvidenceContentCss, ".router-note"), /font-family: var\(--font-ui\); font-size: var\(--text-label\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-note"), /color: var\(--color-body\)/)
  // Paper 17V2-0/182U-0 Catalogue title Geist 20/24 500: the page renders it as
  // the card-label role, and the detail label becomes the caps role.
  assert.match(ruleBody(EvidenceContentCss, ".router-detail-label"), /font-size: var\(--text-caps\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-detail-label"), /text-transform: uppercase/)
})

test("P8-4b · KPI values are mono and the Models KPI labels are caps mono", () => {
  // Paper 17UE-0/1826-0/16TU-0 value Geist Mono 18/22.
  assert.match(ruleBody(EvidenceContentCss, ".router-kpi-value"), /font-family: var\(--font-mono\)/)
  // Paper 17UD-0/1822-0 Models label 9.5/12 mono caps.
  assert.match(ruleBody(EvidenceContentCss, ".router-kpis-stats .router-kpi-label"), /font-size: var\(--text-caps\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-kpis-stats .router-kpi-label"), /text-transform: uppercase/)
  // Paper 17UF-0 sub Inter 10.5/14 meta.
  assert.match(ruleBody(EvidenceContentCss, ".router-kpi-sub"), /color: var\(--color-meta\)/)
})

/* ── major 5 · Models table header ───────────────────────────────────────── */

test("P8-5 · the Models header is one caps mono role over a rule hairline", () => {
  // Paper 17V5-0: 1px #EAEAEA (line-rule), not ink.
  assert.match(ruleBody(EvidenceContentCss, ".router-thead"), /border-bottom: 1px solid var\(--color-line-rule\)/)
  // Paper 17V7-0: all five cells are 9.5/12 caps mono, 0.06em.
  assert.match(ruleBody(EvidenceContentCss, ".router-thead .router-th"), /font-size: var\(--text-caps\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-thead .router-th"), /text-transform: uppercase/)
  assert.match(ruleBody(EvidenceContentCss, ".router-thead .router-th"), /letter-spacing: var\(--tracking-caps\)/)
})

/* ── major 6 · selected-model detail ─────────────────────────────────────── */

test("P8-6 · the selected-model KV roles are the board's", () => {
  // Paper 17ZX-0 key Inter 13/18 400 #333; 17ZY-0 value Geist Mono 12/16 #111.
  assert.match(ruleBody(EvidenceContentCss, ".router-kv-key"), /font-family: var\(--font-ui\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-kv-key"), /font-size: var\(--text-label\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-kv-key"), /font-weight: 400/)
  assert.match(ruleBody(EvidenceContentCss, ".router-kv-key"), /color: var\(--color-body\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-kv-value"), /font-family: var\(--font-mono\)/)
  // Paper 17ZS-0 title Inter 14/20 500.
  assert.match(ruleBody(EvidenceContentCss, ".router-detail-title"), /font-size: var\(--text-body\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-detail-title"), /line-height: var\(--leading-body\)/)
  // Paper 17UA-0/17V0-0/17ZO-0 cards pad 20 at 1440.
  assert.match(ruleBody(EvidenceContentCss, ".router-detail"), /padding: var\(--spacing-5\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-card[data-card-density=\"models\"]"), /padding: var\(--spacing-5\)/)
})

/* ── major 7 · Activity filter and export chips ──────────────────────────── */

test("P8-7 · the Activity chips are 12/16 Inter controls and csv is 12/16 mono", () => {
  // Paper 16TH-0/16TJ-0: 24px, padding-inline 8, Inter 12/16.
  assert.match(ruleBody(EvidenceContentCss, ".router-filter-chip"), /font-family: var\(--font-ui\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-filter-chip"), /font-size: var\(--text-meta\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-filter-chip"), /padding: 0 var\(--spacing-2\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-filter-chip"), /color: var\(--color-ink\)/)
  // Paper 16ZO-0: csv 24px, padding-inline 8, Geist Mono 12/16.
  assert.match(ruleBody(EvidenceContentCss, ".router-export"), /font-size: var\(--text-meta\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-export"), /padding: 0 var\(--spacing-2\)/)
})

/* ── major 8 · Activity header and cell roles ────────────────────────────── */

test("P8-8 · the Activity header is the one caps role and the cells are 12/16", () => {
  // Paper 16UO-0: header 44px, padding-inline 16, surface.
  assert.match(ruleBody(EvidenceContentCss, ".router-activity-head"), /padding-inline: var\(--spacing-4\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-activity-head"), /background: var\(--color-surface\)/)
  // Paper 16UP-0: every th is 9.5/12 caps mono.
  assert.match(ruleBody(EvidenceContentCss, ".router-activity-head .router-th"), /text-transform: uppercase/)
  // Paper 16UX-0/16V4-0: time and outcome are 12/16 mono.
  assert.match(ruleBody(EvidenceContentCss, ".router-time"), /font-size: var\(--text-meta\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-activity-outcome"), /font-size: var\(--text-meta\)/)
  // Paper 16UZ-0/176S-0: request title Inter 13/18 400.
  assert.match(ruleBody(EvidenceContentCss, ".router-request-title"), /font-weight: 400/)
  // Paper 16V0-0: request sub 12/16 mono at 1440; 176V-0 10.5/14 at 390.
  assert.match(ruleBody(EvidenceContentCss, ".router-request-sub"), /font-size: var\(--text-meta\)/)
  assert.match(collapse(media(EvidenceContentCss, 760)), /\.router-request-sub \{[^}]*font-size: var\(--text-caption\)/)
})

/* ── major 9 · Activity record detail ────────────────────────────────────── */

test("P8-9 · the joined-record rows are 44px with a 92px label", () => {
  // Paper 174I-0: 44px, padding-inline 12, border-top.
  assert.match(ruleBody(EvidenceContentCss, ".router-record-row"), /min-height: var\(--container-row\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-record-row"), /padding-inline: var\(--spacing-3\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-record-row"), /border-top: 1px solid var\(--color-line-rule\)/)
  // Paper 174J-0: label 92px mono 12/16 meta.
  assert.match(ruleBody(EvidenceContentCss, ".router-record-label"), /width: 92px/)
  // Paper 174F-0: the record head is the surface strip with padding 12.
  assert.match(ruleBody(EvidenceContentCss, ".router-record-head"), /padding: var\(--spacing-3\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-record-head"), /background: var\(--color-surface\)/)
  // Paper 16TR-0: the KPI strip pads 16.
  assert.match(ruleBody(EvidenceContentCss, ".router-kpis"), /padding-block: var\(--spacing-4\)/)
})

/* ── major 10 · Routing gate rows ────────────────────────────────────────── */

test("P8-10 · the gate rows are 44px with 13/18 meaning and an 18px applied chip", () => {
  // Paper 163R-0/16M9-0: 44px, padding-inline 16, gap 16.
  assert.match(ruleBody(EvidenceContentCss, ".router-gate"), /height: var\(--container-row\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-gate"), /padding-inline: var\(--spacing-4\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-gate"), /gap: var\(--spacing-4\)/)
  // Paper 163U-0/16MC-0: meaning Inter 13/18.
  assert.match(ruleBody(EvidenceContentCss, ".router-gate-meaning"), /font-size: var\(--text-label\)/)
  // Paper 1629-0: applied 18px, radius 4, padding-inline 6.
  assert.match(ruleBody(EvidenceContentCss, ".router-applied"), /height: 18px/)
  assert.match(ruleBody(EvidenceContentCss, ".router-applied"), /border-radius: var\(--radius-chip\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-applied"), /padding-inline: 6px/)
  // Paper 1628-0/16I8-0: decision sub Inter 13/18.
  assert.match(ruleBody(EvidenceContentCss, ".router-decision-sub"), /font-size: var\(--text-label\)/)
  // Paper 163P-0/16M7-0: the decision-order head is a 44px row. Owner, 2026-12-04:
  // Decision order and Escapes are cards on the board, so the card owns the 16px
  // padding now and the head carries none (no doubled inset).
  assert.match(ruleBody(EvidenceContentCss, ".router-gates-head"), /height: var\(--container-row\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-gates-head"), /padding-inline: 0/)
  assert.match(ruleBody(EvidenceContentCss, ".router-gates"), /border: 1px solid var\(--color-line-panel\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-escapes"), /border: 1px solid var\(--color-line-panel\)/)
  // Paper 164K-0/164L-0: escape label Inter 13/18 #333, count mono 12/16.
  assert.match(ruleBody(EvidenceContentCss, ".router-escape-name"), /font-size: var\(--text-label\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-escape-name"), /color: var\(--color-body\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-escape-count"), /font-size: var\(--text-meta\)/)
})

/* ── major 11 · Engine fields and facts ──────────────────────────────────── */

test("P8-11 · the Connection fields are 44px rows with 30px inputs", () => {
  // Paper 17T7-0/17X7-0: one 44px row, label left, input right.
  assert.match(ruleBody(EvidenceContentCss, ".router-field"), /flex-direction: row/)
  assert.match(ruleBody(EvidenceContentCss, ".router-field"), /min-height: var\(--container-row\)/)
  // Paper 17T8-0: label width 120, Inter 13/18 #333.
  assert.match(ruleBody(EvidenceContentCss, ".router-field-label"), /width: 120px/)
  assert.match(ruleBody(EvidenceContentCss, ".router-field-label"), /color: var\(--color-body\)/)
  // Paper 17T9-0/17X9-0: input 30px.
  assert.match(ruleBody(EvidenceContentCss, ".router-input"), /height: var\(--container-control-md\)/)
})

test("P8-11b · the adapter facts are a 12px pad row with mono values", () => {
  // Paper 17SO-0: padding 12, gap 24 over a rule hairline.
  assert.match(ruleBody(EvidenceContentCss, ".router-engine-facts"), /padding: var\(--spacing-3\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-engine-facts"), /gap: var\(--spacing-6\)/)
  // Paper 17SR-0/17WS-0: value Geist Mono 12/16 #111; 17SQ-0 label #5F5F5F.
  assert.match(ruleBody(EvidenceContentCss, ".router-engine-fact-value"), /font-family: var\(--font-mono\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-engine-fact-value"), /font-size: var\(--text-meta\)/)
  assert.match(ruleBody(EvidenceContentCss, ".router-engine-fact-label"), /color: var\(--color-meta\)/)
  // Paper 17WQ-0: at 390 each fact is a label(78)+value row, min-height 32.
  const narrow = collapse(media(EvidenceContentCss, 760))
  assert.match(narrow, /\.router-engine-fact \{[^}]*flex-direction: row/)
  assert.match(narrow, /\.router-engine-fact-label \{[^}]*width: 78px/)
})

/* ── major 12 · Context settings rows ────────────────────────────────────── */

test("P8-12 · the settings rows are 44px with 13/18 400 labels", () => {
  // Paper 197Z-0/19CD-0: min-height 44.
  assert.match(ruleBody(SettingsCss, ".router-settings-row"), /min-height: var\(--container-row\)/)
  assert.match(ruleBody(SettingsCss, ".router-settings-row"), /gap: var\(--spacing-4\)/)
  // Paper 1981-0/19DE-0: label Inter 13/18 400 #333.
  assert.match(ruleBody(SettingsCss, ".router-settings-row-label"), /font-size: var\(--text-label\)/)
  assert.match(ruleBody(SettingsCss, ".router-settings-row-label"), /font-weight: 400/)
  assert.match(ruleBody(SettingsCss, ".router-settings-row-label"), /color: var\(--color-body\)/)
  // Paper 1985-0/19CJ-0: Edit subset Inter 13/18 500.
  assert.match(ruleBody(SettingsCss, ".router-settings-action"), /font-size: var\(--text-label\)/)
  // Paper 1987-0/19CL-0: chip 24px on the page ground, pad-inline 8.
  assert.match(ruleBody(SettingsCss, ".router-settings-chip"), /height: var\(--container-control-sm\)/)
  assert.match(ruleBody(SettingsCss, ".router-settings-chip"), /padding: 0 var\(--spacing-2\)/)
  assert.match(ruleBody(SettingsCss, ".router-settings-chip"), /background: var\(--color-bg\)/)
  // Paper 198U-0/19D8-0: note Inter 13/18.
  assert.match(ruleBody(SettingsCss, ".router-settings-note"), /font-size: var\(--text-label\)/)
  // Paper 19CC-0/19LK-0: the 390 panel pads 12.
  assert.match(collapse(media(SettingsCss, 760)), /\.router-settings-panel \{[^}]*padding-inline: var\(--spacing-3\)/)
})

test("P8-12b · the Roles sub-line, slider and footer are the board's roles", () => {
  // Paper 19H3-0/19LO-0: sub Inter 12/16.
  assert.match(ruleBody(SettingsCss, ".router-settings-row-sub"), /font-size: var\(--text-meta\)/)
  // Paper 19HM-0/19M6-0: track 180 at 1440 and 150 at 390, radius 2.
  assert.match(ruleBody(SettingsCss, ".router-slider"), /width: 240px/)
  assert.match(ruleBody(SettingsCss, ".router-slider-track"), /border-radius: calc\(var\(--radius-chip\) \/ 2\)/)
  assert.match(collapse(media(SettingsCss, 760)), /\.router-slider \{[^}]*width: 210px/)
  // Paper 19HP-0: value #333.
  assert.match(ruleBody(SettingsCss, ".router-slider-value"), /color: var\(--color-body\)/)
  // Paper 19B7-0: footer buttons 13/16.
  assert.match(ruleBody(SettingsCss, ".router-footer-button"), /line-height: var\(--leading-meta\)/)
})

/* ── major 14 · Overview rows stack at 390 ───────────────────────────────── */

test("P8-14 · the 390 recent row stacks to two lines and the id is 13/18", () => {
  // Paper 175Q-0: column, padding-block 8, gap 2; meta on its own full-width line.
  const narrow = collapse(media(OverviewCss, 760))
  assert.match(narrow, /\.router-recent-row \{[^}]*flex-wrap: wrap/)
  assert.match(narrow, /\.router-recent-meta \{[^}]*flex: 0 0 100%/)
  assert.match(ruleBody(OverviewCss, ".router-recent-id"), /font-size: var\(--text-label\)/)
})

/* ── major 15 · the 1440 shell controls ──────────────────────────────────── */

test("P8-15 · the 1440 tab row aligns with the frame and the controls are plain", () => {
  const base = collapse(ShellCss.slice(0, ShellCss.indexOf("@media")))
  // Owner (2026-12-04): the tab row was flush at the shell edge, so "Overview"
  // touched the sidebar while the card was inset. The row now takes the frame's
  // own box - same max width, same 32px gutter - so the first tab starts exactly
  // where the card starts. Measured: barLeft 280 = frameLeft 280, first tab 312.
  assert.match(base, /ui-tabs-list \{[^}]*padding: var\(--spacing-6\) var\(--container-gutter\) 0/, "the tab row takes the frame's 32px gutter, never a second inset")
  assert.match(base, /ui-tabs-list \{[^}]*max-width: var\(--container-page\)/, "the tab row shares the frame's max width")
  assert.match(base, /ui-tabs-list \{[^}]*margin-inline: auto/, "the tab row centres with the frame on wide windows")
  assert.match(base, /ui-tabs-list \{[^}]*gap: 26px/, "the 1440 tab gap is 26px")
  assert.match(base, /ui-tabs-list \{[^}]*border-bottom: 1px solid var\(--color-line-rule\)/, "the tab rule is the row-rule hairline")
  // Paper 15V3-0/15V5-0: 13/16 is the tab label's leading.
  assert.match(ruleBody(ShellCss, ".router-shell-tab"), /line-height: var\(--leading-meta\)/)
  // Paper 15VK-0: Refresh is plain 13/18 meta text, no control box.
  assert.match(ruleBody(ShellCss, ".router-shell-action"), /border: 0/)
  // Paper 15VL-0: the gear is a 24x24 chip.
  assert.match(ruleBody(ShellCss, ".router-shell-gear"), /width: 24px/)
  assert.match(ruleBody(ShellCss, ".router-shell-gear"), /border-radius: var\(--radius-chip\)/)
})

/* ── minors ──────────────────────────────────────────────────────────────── */

test("P8-16/17/18/20/23 · the measured minors are pinned", () => {
  // 16: the sentence line pitch (1440: 24+5+5 = 34; 390: 24+6+6 = 36).
  assert.match(ruleBody(OverviewCss, ".router-statement"), /padding-top: 5px/)
  assert.match(collapse(media(OverviewCss, 760)), /\.router-statement \{[^}]*padding-bottom: 6px/)
  // 17: the meter value box is 27px.
  assert.match(ruleBody(OverviewCss, ".router-meter-value"), /height: 27px/)
  // 18: the chip value keeps the sentence tracking.
  assert.match(ruleBody(OverviewCss, ".router-chip-value"), /letter-spacing: var\(--tracking-sentence\)/)
  // 20: the segment chip is border-box.
  assert.match(ruleBody(EvidenceContentCss, ".router-segment-chip"), /box-sizing: border-box/)
  // 23: the shell status dot is 5x5.
  assert.match(ruleBody(ShellCss, ".router-shell-dot"), /width: 5px/)
  assert.match(ruleBody(ShellCss, ".router-shell-dot"), /height: 5px/)
})
