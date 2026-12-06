import assert from "node:assert/strict"
import { test } from "node:test"
import {
  DEFAULT_RANGE,
  FLOOR_TPS,
  buildTelemetrySeries,
  decisionLatency,
  gateCounts,
  kpis,
  observationsInRange,
  promptBands,
  rowsInRange,
  speedBands,
  speedVsContext,
  trafficPerHour
} from "./telemetry-series.js"

// Run 40 · R-40-01: every series is a fresh per-request observation over the
// chosen window. A series that cannot be computed is unavailable WITH a reason,
// never zeros and never empty axes.

const DAY = 86_400_000
const NOW = Date.parse("2026-12-06T08:00:00.000Z")
const at = (daysAgo, hour = 12) => new Date(NOW - daysAgo * DAY + (hour - 12) * 3_600_000).toISOString()
const obs = (daysAgo, promptTokens, generationTps, hour = 12) => ({
  observedAt: at(daysAgo, hour),
  promptTokens,
  generationTps,
  model: "Qwen4-35B-A3B-oQ4e-mtp"
})
const row = (daysAgo, { gate = "scope", decision = "remote", latencyMs = 400, hour = 12 } = {}) => ({
  at: at(daysAgo, hour),
  gate,
  decision,
  latencyMs
})

test("telemetry series: the default range is 7d and a row outside it is excluded", () => {
  assert.equal(DEFAULT_RANGE, "7d")
  const ledger = [row(0), row(3), row(30)]
  const kept = rowsInRange(ledger, { range: "7d", now: NOW })
  assert.equal(kept.length, 2, "the 30-day-old row falls outside 7d")
  assert.equal(rowsInRange(ledger, { range: "all", now: NOW }).length, 3, "all keeps everything")
  assert.equal(rowsInRange(ledger, { range: "24h", now: NOW }).length, 1, "24h keeps today only")
})

test("telemetry series: speed bands count each request's own tps and mark the floor", () => {
  const observations = [obs(0, 40_000, 12), obs(0, 40_000, 34), obs(0, 40_000, 74), obs(0, 40_000, 252)]
  const result = speedBands(observations)
  assert.equal(result.available, true)
  assert.equal(result.n, 4)
  assert.equal(result.bands[0].count, 1, "12 tps lands in 0-20")
  assert.equal(result.bands[1].count, 1, "34 tps lands in 20-40")
  assert.equal(result.bands[2].count, 0, "nothing landed in 40-60")
  assert.equal(result.bands[3].count, 1, "74 tps lands in 60-80")
  assert.equal(result.bands[12], undefined, "12 bins of 20 tps cover 0-240")
  assert.equal(result.over, 1, "252 tps is above the last bin and is counted, not dropped")
  assert.equal(result.floor, FLOOR_TPS)
  assert.equal(result.belowFloor, 1, "12 tps is below the 30 tps floor")
})

test("telemetry series: a speed series with no tps is unavailable with a reason", () => {
  const result = speedBands([{ observedAt: at(0), promptTokens: 1000 }])
  assert.equal(result.available, false)
  assert.match(result.reason, /decode speed/u)
  assert.deepEqual(result.bands ?? [], [])
})

test("telemetry series: prompt bands are cumulative buckets and never invent a zero", () => {
  const observations = [obs(0, 12_000, 50), obs(0, 30_000, 50), obs(0, 41_000, 50), obs(0, 76_000, 50)]
  const result = promptBands(observations)
  assert.equal(result.available, true)
  assert.deepEqual(result.bands.map((b) => b.band), ["<=16k", "<=32k", "<=48k", "<=64k", "<=80k", "<=128k"])
  assert.deepEqual(result.bands.map((b) => b.count), [1, 1, 1, 0, 1, 0])
  assert.equal(result.median, 30_000)
  assert.equal(result.max, 76_000)
  assert.equal(promptBands([]).available, false)
})

test("telemetry series: gates are attributed and sorted, and an empty ledger is unavailable", () => {
  const gates = gateCounts([row(0, { gate: "scope" }), row(0, { gate: "scope" }), row(0, { gate: "floor" })])
  assert.equal(gates.available, true)
  assert.deepEqual(gates.gates, [{ gate: "scope", count: 2 }, { gate: "floor", count: 1 }])
  assert.equal(gates.total, 3)
  assert.equal(gateCounts([]).available, false)
})

test("telemetry series: decision latency reports percentiles and the worst case separately", () => {
  const latency = decisionLatency([row(0, { latencyMs: 100 }), row(0, { latencyMs: 200 }), row(0, { latencyMs: 900 }), row(0, { latencyMs: 21_604 })])
  assert.equal(latency.available, true)
  assert.equal(latency.p50, 200)
  assert.equal(latency.p99, 21_604)
  assert.equal(latency.max, 21_604, "the worst case is named, not hidden inside p99")
})

test("telemetry series: traffic per hour keeps quiet hours as zeroes with a flag", () => {
  // NOW is 08:00Z, so today's rows must be earlier than 08:00 or they are in the future
  const result = trafficPerHour([row(0, { hour: 7 }), row(0, { hour: 7 }), row(1, { hour: 8 })], { range: "24h", now: NOW })
  assert.equal(result.available, true)
  assert.equal(result.hours.length, 24)
  const total = result.hours.reduce((sum, entry) => sum + entry.count, 0)
  assert.ok(total >= 2, "today's decisions land in the series")
  assert.ok(result.quiet > 0, "quiet hours are present and flagged, not dropped")
  assert.ok(result.busiest.count >= 1)
})

test("telemetry series: the scatter plots the shape and samples instead of plotting 3000 points", () => {
  const observations = Array.from({ length: 300 }, (_, i) => obs(0, 20_000 + i * 100, 40 + (i % 60)))
  const result = speedVsContext(observations, { limit: 48 })
  assert.equal(result.available, true)
  assert.equal(result.n, 300)
  assert.ok(result.plotted <= 48, "sampled to the limit")
  assert.equal(result.floor, FLOOR_TPS)
  assert.deepEqual(speedVsContext([]), { available: false, reason: "no request reported both a prompt size and a decode speed", n: 0, points: [] })
})

test("telemetry series: the KPIs are the four approved ones and name what is missing", () => {
  const ledger = [row(0, { decision: "remote" }), row(0, { decision: "remote" }), row(0, { decision: "local" })]
  const observations = [obs(0, 40_000, 50), obs(0, 40_000, 70)]
  const result = kpis(ledger, observations)
  assert.equal(result.medianDecodeTps, 50)
  assert.equal(result.p90DecodeTps, 70)
  assert.equal(result.remoteShare, 67)
  assert.equal(result.medianDecisionMs, 400)
  assert.deepEqual(result.unavailable, [])

  const empty = kpis([], [])
  assert.equal(empty.medianDecodeTps, null)
  assert.equal(empty.remoteShare, null)
  assert.deepEqual(empty.unavailable.sort(), ["medianDecisionMs", "medianDecodeTps", "p90DecodeTps", "p99DecisionMs", "remoteShare"])
})

test("telemetry series: a payload over an empty pair of files is honest, not blank", () => {
  const payload = buildTelemetrySeries({ ledger: [], observations: [], range: "7d", now: NOW })
  assert.equal(payload.range, "7d")
  assert.equal(payload.sources.ledger.available, true)
  assert.equal(payload.speed.available, false)
  assert.equal(payload.gates.available, false)
  assert.equal(payload.traffic.available, false)
  assert.ok(payload.kpis.unavailable.length > 0, "the KPIs say which ones are missing")
})

test("telemetry series: an unreadable source carries the host's reason through the payload", () => {
  const payload = buildTelemetrySeries({
    ledger: [],
    observations: [],
    range: "7d",
    now: NOW,
    sources: { observations: { available: false, reason: "request-observations.jsonl is not readable" } }
  })
  assert.equal(payload.sources.observations.available, false)
  assert.match(payload.sources.observations.reason, /not readable/u)
})

test("telemetry series: the whole payload is built from the approved real data", () => {
  const observations = [
    obs(0, 11_909, 192.2), obs(0, 41_000, 62.7), obs(0, 76_040, 33.3), obs(1, 53_467, 14.5), obs(2, 31_756, 219.0)
  ]
  const ledger = [row(0, { gate: "scope", latencyMs: 465 }), row(0, { gate: "floor", latencyMs: 1159 }), row(1, { gate: "fallback", latencyMs: 2270 })]
  const payload = buildTelemetrySeries({ ledger, observations, range: "7d", now: NOW })
  assert.equal(payload.kpis.decisions, 3)
  assert.equal(payload.kpis.observations, 5)
  assert.equal(payload.gates.gates.length, 3)
  assert.equal(payload.speed.available, true)
  assert.equal(payload.prompt.available, true)
  assert.equal(payload.latency.p50, 1159)
  assert.ok(payload.scatter.plotted >= 3)
})
