import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { CHART_COLOURS, isChartMarkup, renderBandChart } from "./telemetry-charts.ts"

// Run 40 · R-40-02: charts are static SVG through the vendored foldkit-viz, coloured by
// the app tokens, with an accessible summary and table. No client JavaScript.

const bands = [
  { band: "0-20", count: 4 },
  { band: "20-40", count: 78 },
  { band: "40-60", count: 78 },
  { band: "60-80", count: 73 },
  { band: "80-100", count: 13 }
]

test("telemetry charts: a band series renders real SVG with the data in it", () => {
  const html = renderBandChart(bands, { title: "Decode speed", xLabel: "tps", yLabel: "requests" })
  assert.equal(isChartMarkup(html), true, "the markup is a real chart")
  assert.match(html, /<svg[^>]*role="img"/u, "the svg carries an image role")
  assert.match(html, /aria-label="Decode speed/u, "the accessible name comes from the title")
  assert.match(html, /Shows 5 bars/u, "the summary counts the bars")
  assert.match(html, /20-40/u, "a band label survives into the chart")
})

test("telemetry charts: the floor rule is drawn only when a threshold is asked for", () => {
  const without = renderBandChart(bands)
  const withRule = renderBandChart(bands, { threshold: 30 })
  assert.equal(without.includes("plot-rule"), false, "no rule layer by default")
  assert.equal(without.includes(CHART_COLOURS.threshold), false, "no threshold colour by default")
  assert.match(withRule, /plot-rule/u, "the threshold adds a rule layer")
  assert.match(withRule, new RegExp(CHART_COLOURS.threshold, "u"), "the rule uses the danger token colour")
})

test("telemetry charts: colours are the app tokens, not the library defaults", () => {
  const tokens = readFileSync(new URL("./tokens.ts", import.meta.url), "utf8")
  assert.ok(tokens.includes("--color-ink: " + CHART_COLOURS.data), "data colour equals --color-ink")
  assert.ok(tokens.includes("--color-danger: " + CHART_COLOURS.threshold), "threshold colour equals --color-danger")
  assert.ok(tokens.includes("--color-disabled: " + CHART_COLOURS.quiet), "quiet colour equals --color-disabled")
})

test("telemetry charts: an empty series renders nothing rather than empty axes", () => {
  assert.equal(renderBandChart([]), "", "no rows means no chart")
  assert.equal(isChartMarkup(""), false)
})
