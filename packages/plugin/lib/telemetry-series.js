// @dsh-local-router/plugin — telemetry series (run 40, DEC-40-02).
//
// Pure functions over ledger rows and request observations. The host reads the
// files; this module only counts. Every series is a fresh per-request
// observation, never an engine lifetime average (DEC-39-04), and a series that
// cannot be computed is returned as unavailable WITH a reason rather than as
// zeros or empty axes.
//
// Row shapes (read from the committed files, not assumed):
//   ledger.jsonl            { at, latencyMs, gate, decision, role, model, ... }
//   request-observations.jsonl { observedAt, promptTokens, completionTokens, generationTps, model }

/** The approved ranges. 7d is the default (DEC-39-08 A3). */
export const TELEMETRY_RANGES = Object.freeze(["24h", "7d", "all"])
export const DEFAULT_RANGE = "7d"

const DAY_MS = 86_400_000
export const RANGE_MS = Object.freeze({ "24h": DAY_MS, "7d": 7 * DAY_MS, all: null })

// `all` is an explicit null span, so the lookup must not use ?? (which would
// treat null as missing and silently fall back to 7d, dropping older rows).
const spanOf = (range) =>
  Object.prototype.hasOwnProperty.call(RANGE_MS, range) ? RANGE_MS[range] : RANGE_MS[DEFAULT_RANGE]

/** The speed floor, from the policy's floor gate. */
export const FLOOR_TPS = 30

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)
const finite = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null)
const numeric = (value) => {
  const n = finite(value) ?? (typeof value === "string" && value.trim() !== "" ? finite(Number(value)) : null)
  return n
}
const msOf = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.length > 0) {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? null : parsed
  }
  return null
}

const quantile = (sorted, q) => {
  if (sorted.length === 0) return null
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
  return sorted[index]
}

const round = (value, digits = 1) => (value === null ? null : Number(value.toFixed(digits)))

/** Ledger rows inside the range, oldest first. */
export const rowsInRange = (rows, { range = DEFAULT_RANGE, now = Date.now() } = {}) => {
  const list = Array.isArray(rows) ? rows.filter(isRecord) : []
  const span = spanOf(range)
  const kept = span === null ? list : list.filter((row) => {
    const at = msOf(row.at)
    return at !== null && at >= now - span
  })
  return kept.slice().sort((a, b) => (msOf(a.at) ?? 0) - (msOf(b.at) ?? 0))
}

/** Observations inside the range, oldest first. */
export const observationsInRange = (observations, { range = DEFAULT_RANGE, now = Date.now() } = {}) => {
  const list = Array.isArray(observations) ? observations.filter(isRecord) : []
  const span = spanOf(range)
  const kept = span === null ? list : list.filter((row) => {
    const at = msOf(row.observedAt)
    return at !== null && at >= now - span
  })
  return kept.slice().sort((a, b) => (msOf(a.observedAt) ?? 0) - (msOf(b.observedAt) ?? 0))
}

/** Decode speed bands of 20 tps, from each request's own generationTps. */
export const speedBands = (observations, { binSize = 20, maxBins = 12 } = {}) => {
  const speeds = observations.map((row) => numeric(row.generationTps)).filter((value) => value !== null && value > 0)
  if (speeds.length === 0) {
    return { available: false, reason: "no request carried a decode speed in this window", n: 0, bands: [] }
  }
  const bands = Array.from({ length: maxBins }, (_, i) => ({
    band: `${i * binSize}-${(i + 1) * binSize}`,
    from: i * binSize,
    count: 0
  }))
  let over = 0
  for (const speed of speeds) {
    const index = Math.floor(speed / binSize)
    if (index >= maxBins) over += 1
    else bands[index].count += 1
  }
  const sorted = speeds.slice().sort((a, b) => a - b)
  return {
    available: true,
    n: speeds.length,
    bands,
    over,
    median: round(quantile(sorted, 0.5)),
    p90: round(quantile(sorted, 0.9)),
    max: round(sorted[sorted.length - 1]),
    floor: FLOOR_TPS,
    belowFloor: speeds.filter((speed) => speed < FLOOR_TPS).length
  }
}

const PROMPT_BANDS = [
  { band: "<=16k", from: 0, to: 16_384 },
  { band: "<=32k", from: 16_384, to: 32_768 },
  { band: "<=48k", from: 32_768, to: 49_152 },
  { band: "<=64k", from: 49_152, to: 65_536 },
  { band: "<=80k", from: 65_536, to: 81_920 },
  { band: "<=128k", from: 81_920, to: 131_072 }
]

/** Prompt-token bands, from each request's promptTokens. */
export const promptBands = (observations) => {
  const tokens = observations.map((row) => numeric(row.promptTokens)).filter((value) => value !== null && value > 0)
  if (tokens.length === 0) {
    return { available: false, reason: "no request reported its prompt size in this window", n: 0, bands: [] }
  }
  const bands = PROMPT_BANDS.map((entry) => ({ ...entry, count: 0 }))
  let over = 0
  for (const value of tokens) {
    const band = bands.find((entry) => value > entry.from && value <= entry.to)
    if (band === undefined) over += 1
    else band.count += 1
  }
  const sorted = tokens.slice().sort((a, b) => a - b)
  return {
    available: true,
    n: tokens.length,
    bands: bands.map(({ band, count }) => ({ band, count })),
    over,
    median: Math.round(quantile(sorted, 0.5)),
    p90: Math.round(quantile(sorted, 0.9)),
    max: sorted[sorted.length - 1],
    window: 131_072
  }
}

/** Gate attribution: which gate ended each decision. */
export const gateCounts = (ledgerRows) => {
  const counts = new Map()
  for (const row of ledgerRows) {
    if (typeof row.gate !== "string" || row.gate.length === 0) continue
    counts.set(row.gate, (counts.get(row.gate) ?? 0) + 1)
  }
  if (counts.size === 0) {
    return { available: false, reason: "no decision in this window recorded its gate", total: 0, gates: [] }
  }
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0)
  const gates = [...counts.entries()]
    .map(([gate, count]) => ({ gate, count }))
    .sort((a, b) => b.count - a.count)
  return { available: true, total, gates }
}

/** The router's own decision cost, in ms. */
export const decisionLatency = (ledgerRows) => {
  const values = ledgerRows.map((row) => numeric(row.latencyMs)).filter((value) => value !== null && value >= 0)
  if (values.length === 0) {
    return { available: false, reason: "no decision recorded its latency in this window", n: 0 }
  }
  const sorted = values.slice().sort((a, b) => a - b)
  return {
    available: true,
    n: sorted.length,
    p50: Math.round(quantile(sorted, 0.5)),
    p90: Math.round(quantile(sorted, 0.9)),
    p99: Math.round(quantile(sorted, 0.99)),
    max: Math.round(sorted[sorted.length - 1])
  }
}

/**
 * Decisions per hour over the window, oldest hour first. Hours with no
 * decisions are kept with count 0 and a `quiet` flag so a reader can see the
 * shape of the day; a chart may omit them but must not present them as traffic.
 */
export const trafficPerHour = (ledgerRows, { range = DEFAULT_RANGE, now = Date.now() } = {}) => {
  const span = spanOf(range)
  const hours = span === null ? 24 : Math.max(1, Math.round(span / 3_600_000))
  if (ledgerRows.length === 0) {
    return { available: false, reason: "no decision in this window", hours: [], busiest: null }
  }
  const buckets = new Array(hours).fill(0)
  const end = new Date(now)
  end.setMinutes(0, 0, 0)
  const endMs = end.getTime()
  for (const row of ledgerRows) {
    const at = msOf(row.at)
    if (at === null) continue
    const index = hours - 1 - Math.floor((endMs - at) / 3_600_000)
    if (index >= 0 && index < hours) buckets[index] += 1
  }
  const series = buckets.map((count, index) => ({
    hour: new Date(endMs - (hours - 1 - index) * 3_600_000).toISOString().slice(0, 13) + ":00",
    count,
    quiet: count === 0
  }))
  const busiest = series.reduce((best, entry) => (entry.count > (best?.count ?? -1) ? entry : best), null)
  return { available: true, hours: series, busiest, quiet: series.filter((entry) => entry.quiet).length }
}

/**
 * The scatter: prompt size against decode speed, one point per request that
 * reported both. Sampled to at most `limit` points by even stride so the shape
 * survives and the card stays legible (DEC-39-08 A7).
 */
export const speedVsContext = (observations, { limit = 48 } = {}) => {
  const pairs = observations
    .map((row) => ({ promptTokens: numeric(row.promptTokens), tps: numeric(row.generationTps), model: row.model ?? null }))
    .filter((point) => point.promptTokens !== null && point.promptTokens > 0 && point.tps !== null && point.tps > 0)
  if (pairs.length === 0) {
    return { available: false, reason: "no request reported both a prompt size and a decode speed", n: 0, points: [] }
  }
  const stride = Math.max(1, Math.ceil(pairs.length / limit))
  const points = pairs.filter((_, index) => index % stride === 0).slice(0, limit)
  return {
    available: true,
    n: pairs.length,
    plotted: points.length,
    points,
    floor: FLOOR_TPS,
    xMax: 131_072
  }
}

/** The four approved KPIs. */
export const kpis = (ledgerRows, observations, { remoteShare } = {}) => {
  const speed = speedBands(observations)
  const latency = decisionLatency(ledgerRows)
  const remote = typeof remoteShare === "number"
    ? remoteShare
    : ledgerRows.length === 0
      ? null
      : round((ledgerRows.filter((row) => row.decision === "remote").length / ledgerRows.length) * 100, 0)
  return {
    medianDecodeTps: speed.available ? speed.median : null,
    p90DecodeTps: speed.available ? speed.p90 : null,
    remoteShare: remote,
    medianDecisionMs: latency.available ? latency.p50 : null,
    p99DecisionMs: latency.available ? latency.p99 : null,
    observations: observations.length,
    decisions: ledgerRows.length,
    unavailable: [
      ...(speed.available ? [] : ["medianDecodeTps", "p90DecodeTps"]),
      ...(latency.available ? [] : ["medianDecisionMs", "p99DecisionMs"]),
      ...(remote === null ? ["remoteShare"] : [])
    ]
  }
}

/**
 * Assemble the whole payload. `sources` says whether the host could read each
 * file at all; a missing file is unavailable with a reason, never empty data.
 */
export const buildTelemetrySeries = ({ ledger = [], observations = [], range = DEFAULT_RANGE, now = Date.now(), sources = {} } = {}) => {
  const ledgerRows = rowsInRange(ledger, { range, now })
  const obsRows = observationsInRange(observations, { range, now })
  return {
    range: TELEMETRY_RANGES.includes(range) ? range : DEFAULT_RANGE,
    windowStart: RANGE_MS[range] === null || RANGE_MS[range] === undefined ? null : new Date(now - RANGE_MS[range]).toISOString(),
    fetchedAt: new Date(now).toISOString(),
    sources: {
      ledger: sources.ledger ?? { available: true, reason: null },
      observations: sources.observations ?? { available: true, reason: null }
    },
    kpis: kpis(ledgerRows, obsRows),
    speed: speedBands(obsRows),
    prompt: promptBands(obsRows),
    gates: gateCounts(ledgerRows),
    latency: decisionLatency(ledgerRows),
    traffic: trafficPerHour(ledgerRows, { range, now }),
    scatter: speedVsContext(obsRows)
  }
}
