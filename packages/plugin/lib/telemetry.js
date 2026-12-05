// Plain-JS oMLX telemetry reader for the DSH profile.
//
// The canonical, Effect-typed client is packages/plugin/host/telemetry.ts
// (18 tests). The DSH host cannot load TypeScript or the workspace's effect
// package, so this file is a faithful transport/schema/normalization port for
// the host process. It reads the same four oMLX 0.8.3 admin endpoints:
//
//   GET /admin/api/stats        serving totals and averages
//   GET /admin/api/activity     live requests, memory pressure and live decode rates
//   GET /admin/api/models       residency, default model and visibility flags
//   GET /admin/api/device-info  chip, memory and GPU facts
//
// Failures are typed TelemetryReadError values with a kind, endpoint, status,
// attempts and retryable flag. A partial snapshot is never returned.

export const DEFAULT_OMLX_BASE_URL = "http://127.0.0.1:8000"

export class TelemetryReadError extends Error {
  constructor(args) {
    super(args.message)
    this.name = "TelemetryReadError"
    this._tag = "TelemetryError"
    this.kind = args.kind
    this.endpoint = args.endpoint
    this.status = args.status ?? null
    this.attempts = args.attempts ?? 1
    this.retryable =
      args.kind === "network" ||
      args.kind === "timeout" ||
      (args.kind === "http" &&
        this.status !== null &&
        (this.status === 408 || this.status === 429 || this.status >= 500))
    if (args.cause !== undefined) this.cause = args.cause
  }
}

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

const hasNumbers = (value, keys) =>
  isRecord(value) && keys.every((key) => typeof value[key] === "number" && Number.isFinite(value[key]))

const hasOptionalBooleans = (value, keys) =>
  isRecord(value) && keys.every((key) => value[key] === undefined || typeof value[key] === "boolean")

const hasOptionalString = (value, key) =>
  isRecord(value) && (value[key] === undefined || typeof value[key] === "string")

const hasOptionalNumbers = (value, keys) =>
  isRecord(value) &&
  keys.every(
    (key) => value[key] === undefined || (typeof value[key] === "number" && Number.isFinite(value[key]))
  )

const validateStats = (body) => {
  if (
    !hasNumbers(body, [
      "avg_generation_tps",
      "avg_prefill_tps",
      "total_requests",
      "total_cached_tokens",
      "cache_efficiency",
      "uptime_seconds"
    ])
  ) {
    throw new Error("stats payload is missing a required numeric field")
  }
  return body
}

const validateActivityModel = (model) => {
  if (
    !isRecord(model) ||
    typeof model.id !== "string" ||
    !hasNumbers(model, ["active_requests", "waiting_requests"]) ||
    !hasOptionalBooleans(model, ["is_loading"]) ||
    (model.generating !== undefined && !Array.isArray(model.generating))
  ) {
    throw new Error("activity model payload is invalid")
  }
  if (
    model.generating !== undefined &&
    !model.generating.every((generating) => hasNumbers(generating, ["tokens_per_second"]))
  ) {
    throw new Error("activity generating payload is invalid")
  }
  return model
}

const validateActivity = (body) => {
  if (!isRecord(body) || !isRecord(body.active_models)) {
    throw new Error("activity payload is missing active_models")
  }
  const active = body.active_models
  if (
    !Array.isArray(active.models) ||
    !hasNumbers(active, [
      "model_memory_used",
      "model_memory_max",
      "total_active_requests",
      "total_waiting_requests"
    ]) ||
    !isRecord(active.memory_pressure) ||
    !["ok", "soft", "hard"].includes(active.memory_pressure.pressure_level) ||
    !hasNumbers(active.memory_pressure, ["current_bytes", "soft_bytes", "hard_bytes"])
  ) {
    throw new Error("activity payload is invalid")
  }
  active.models.forEach(validateActivityModel)
  return body
}

const validateModels = (body) => {
  if (!isRecord(body) || !Array.isArray(body.models)) {
    throw new Error("models payload is missing models")
  }
  for (const model of body.models) {
    if (
      !isRecord(model) ||
      typeof model.id !== "string" ||
      typeof model.loaded !== "boolean" ||
      typeof model.is_loading !== "boolean" ||
      !hasOptionalBooleans(model, ["is_default", "is_hidden", "is_helper", "pinned"]) ||
      !hasOptionalString(model, "source_type") ||
      !hasOptionalNumbers(model, ["estimated_size", "actual_size", "model_context_length"])
    ) {
      throw new Error("models payload entry is invalid")
    }
  }
  return body
}

const validateDevice = (body) => {
  if (!isRecord(body) || typeof body.chip_name !== "string" || !hasNumbers(body, ["memory_gb", "gpu_cores"])) {
    throw new Error("device payload is invalid")
  }
  return body
}

// S1 headroom.engineMax: the engine's scheduler ceiling. Optional — a profile
// without the endpoint keeps engineMax null rather than failing the snapshot.
const validateGlobalSettings = (body) => {
  if (!isRecord(body)) throw new Error("global-settings payload is invalid")
  const scheduler = isRecord(body.scheduler) ? body.scheduler : null
  const raw = scheduler === null ? null : scheduler.max_concurrent_requests
  return { engineMax: Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : null }
}

class AttemptFailure extends Error {
  constructor(kind, message, status, cause) {
    super(message)
    this.name = "AttemptFailure"
    this.kind = kind
    this.status = status ?? null
    this.cause = cause
  }
}

const clamp01 = (value) => Math.min(1, Math.max(0, value))

const buildSnapshot = (source, fetchedAt, stats, activity, models, device, settings) => {
  const active = activity.active_models

  const residents = [
    ...new Set(
      models.models
        .filter(
          (model) =>
            model.loaded &&
            model.is_loading !== true &&
            model.is_hidden !== true &&
            model.is_helper !== true &&
            model.source_type !== "builtin"
        )
        .map((model) => model.id)
    )
  ].sort()

  const preferredModel =
    residents.find((id) =>
      models.models.some((model) => model.id === id && model.is_default === true)
    ) ?? null

  const liveTps = active.models
    .flatMap((model) => model.generating ?? [])
    .map((generating) => generating.tokens_per_second)
    .filter((tps) => Number.isFinite(tps) && tps >= 0)

  const observedTps =
    liveTps.length > 0
      ? Math.max(...liveTps)
      : stats.total_requests > 0
        ? stats.avg_generation_tps
        : null
  const observedTpsSource =
    liveTps.length > 0 ? "live" : observedTps !== null ? "historical" : null

  const memoryUsedBytes = active.model_memory_used
  const memoryMaxBytes = active.model_memory_max
  const headroomRatio =
    memoryMaxBytes > 0 && Number.isFinite(memoryMaxBytes)
      ? clamp01((memoryMaxBytes - memoryUsedBytes) / memoryMaxBytes)
      : 1

  // Per-model evidence the approved Models page needs: resident context window,
  // resident size and the live decode rate when the model is generating. KV
  // cache stays unavailable because the admin API does not expose it.
  const modelDetails = residents.map((id) => {
    const model = models.models.find((entry) => entry.id === id)
    const activeModel = active.models.find((entry) => entry.id === id)
    const modelTps = (activeModel?.generating ?? [])
      .map((generating) => generating.tokens_per_second)
      .filter((tps) => Number.isFinite(tps) && tps >= 0)
    const sizeBytes =
      typeof model?.actual_size === "number" && model.actual_size > 0
        ? model.actual_size
        : typeof model?.estimated_size === "number" && model.estimated_size > 0
          ? model.estimated_size
          : null
    return {
      id,
      preferred: id === preferredModel,
      pinned: model?.pinned === true,
      contextLength:
        typeof model?.model_context_length === "number" && model.model_context_length > 0
          ? model.model_context_length
          : null,
      sizeBytes,
      tps: modelTps.length > 0 ? Math.max(...modelTps) : null
    }
  })

  return {
    fetchedAt,
    source,
    observedTps,
    observedTpsSource,
    headroomRatio,
    engineMax: settings !== null && settings !== undefined && Number.isFinite(settings.engineMax) ? settings.engineMax : null,
    pressureLevel: active.memory_pressure.pressure_level,
    residentModels: residents,
    models: modelDetails,
    preferredModel,
    stats: {
      avgGenerationTps: stats.avg_generation_tps,
      avgPrefillTps: stats.avg_prefill_tps,
      totalRequests: stats.total_requests,
      totalCachedTokens: stats.total_cached_tokens,
      cacheEfficiency: stats.cache_efficiency,
      uptimeSeconds: stats.uptime_seconds
    },
    activity: {
      activeRequests: active.total_active_requests,
      waitingRequests: active.total_waiting_requests,
      memoryUsedBytes,
      memoryMaxBytes,
      // F-37-48: the engine's own soft limit is the memory guard the page shows
      // (memory_pressure.soft_bytes); absent stays null, never invented.
      memorySoftBytes:
        typeof active.memory_pressure?.soft_bytes === "number" && active.memory_pressure.soft_bytes > 0
          ? active.memory_pressure.soft_bytes
          : null
    },
    device: {
      chipName: device.chip_name,
      memoryGb: device.memory_gb,
      gpuCores: device.gpu_cores
    }
  }
}

const fetchRequest = async (url, init) => {
  const response = await fetch(url, {
    method: "GET",
    headers: { ...init.headers },
    signal: init.signal
  })
  return { status: response.status, text: await response.text() }
}

const normalizeInteger = (value, fallback, min, max) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.trunc(value)))
    : fallback

/**
 * Build a telemetry reader. Everything network-facing is injectable so host
 * tests run on fixtures; the default transport uses global fetch.
 */
export const createOmlxTelemetry = (options = {}) => {
  const source = (options.baseUrl ?? DEFAULT_OMLX_BASE_URL).replace(/\/+$/u, "")
  const request = options.request ?? fetchRequest
  const now = options.now ?? (() => new Date())
  const timeoutMs = normalizeInteger(options.timeoutMs, 1500, 1, 60_000)
  const maxAttempts = normalizeInteger(options.retries, 1, 0, 5) + 1
  const headers = { Accept: "application/json" }
  if (typeof options.apiKey === "string" && options.apiKey.trim().length > 0) {
    headers.Authorization = `Bearer ${options.apiKey}`
  }

  const toReadError = (error, endpoint, attempts) => {
    if (error instanceof TelemetryReadError) return error
    if (error instanceof AttemptFailure) {
      return new TelemetryReadError({
        kind: error.kind,
        endpoint,
        status: error.status,
        attempts,
        message: `oMLX ${endpoint} ${error.message}`,
        cause: error
      })
    }
    const detail = error instanceof Error ? error.message : String(error)
    return new TelemetryReadError({
      kind: "network",
      endpoint,
      status: null,
      attempts,
      message: `oMLX ${endpoint} request failed: ${detail}`,
      cause: error
    })
  }

  const perform = async (url, signal) => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    if (signal !== undefined && signal.aborted) abort()
    else if (signal !== undefined) signal.addEventListener("abort", abort, { once: true })

    let timer = null
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(new AttemptFailure("timeout", `timed out after ${timeoutMs}ms`))
      }, timeoutMs)
    })

    try {
      const response = await Promise.race([
        request(url, { headers, signal: controller.signal }),
        deadline
      ])
      if (response.status < 200 || response.status >= 300) {
        throw new AttemptFailure("http", `returned HTTP ${response.status}`, response.status)
      }
      try {
        return JSON.parse(response.text)
      } catch (cause) {
        throw new AttemptFailure("parse", "response was not valid JSON", null, cause)
      }
    } finally {
      if (timer !== null) clearTimeout(timer)
      if (signal !== undefined) signal.removeEventListener("abort", abort)
    }
  }

  const readPath = async (path, validate, signal) => {
    const endpoint = source + path
    let last = null
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const body = await perform(endpoint, signal)
        try {
          return validate(body)
        } catch (cause) {
          throw new TelemetryReadError({
            kind: "validation",
            endpoint,
            status: null,
            attempts: attempt,
            message: `oMLX ${endpoint} payload failed validation: ${cause instanceof Error ? cause.message : String(cause)}`,
            cause
          })
        }
      } catch (error) {
        const typed = toReadError(error, endpoint, attempt)
        if (!typed.retryable || attempt >= maxAttempts) throw typed
        last = typed
      }
    }
    throw last ?? new TelemetryReadError({
      kind: "network",
      endpoint,
      status: null,
      attempts: maxAttempts,
      message: `oMLX ${endpoint} failed`
    })
  }

  return async ({ signal } = {}) => {
    const stats = await readPath("/admin/api/stats", validateStats, signal)
    const activity = await readPath("/admin/api/activity", validateActivity, signal)
    const models = await readPath("/admin/api/models", validateModels, signal)
    const device = await readPath("/admin/api/device-info", validateDevice, signal)
    // Optional: a missing or invalid global-settings endpoint keeps engineMax null.
    let settings = null
    try {
      settings = await readPath("/admin/api/global-settings", validateGlobalSettings, signal)
    } catch {
      settings = null
    }
    return buildSnapshot(source, now().toISOString(), stats, activity, models, device, settings)
  }
}

// ---------------------------------------------------------------------------
// Run 36 (DEC-36-06/07, R-36-07): model speed samples and the probe runner.
//
// A speed sample is one local model's measured generation throughput, with the
// source that produced it and when it was taken. Samples expire; an expired
// sample is unknown and must never be used to skip a model.
//
// A probe is a tiny timed generation against the local engine, bounded by a
// timeout. Probes run only in background sweeps — boot, catalogue change and a
// ten-minute re-probe of a model that is below its floor — never inside a
// request path and never against a remote model. Routing reads sampleFor(),
// which is synchronous and never waits on the network.

// DEC-37-09 (Owner): the probe reading is the router's floor evidence and the
// engine's own average is a lagging, outdated indicator. A probe result therefore
// stays valid much longer (30 min) and the sweep re-probes on a short cycle, so a
// fresh probe reading is essentially always present at decision time.
export const SPEED_SAMPLE_TTL_MS = 30 * 60 * 1000
export const BELOW_FLOOR_REPROBE_MS = 2 * 60 * 1000
export const SPEED_SOURCES = ["measured", "probe", "unknown"]
// DEC-37-13: an 8-token completion is too short to measure decode speed - the
// engine's own usage for the same model reports 189.9 tps over 64 tokens while an
// 8-token probe window can read 9-19 tps, because token startup and scheduling
// dominate a few-token window. The probe therefore asks for a run of tokens and
// prefers the engine's own generation_tokens_per_second.
export const PROBE_MAX_TOKENS = 64
export const PROBE_PROMPT = "Count from 1 to 40, separated by commas, digits only."
export const DEFAULT_PROBE_TIMEOUT_MS = 20_000

const roundTps = (value) => Math.round(value * 10) / 10

const asDate = (value, fallback) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  const resolved = typeof fallback === "function" ? fallback() : fallback
  if (resolved instanceof Date && !Number.isNaN(resolved.getTime())) return resolved
  return new Date()
}

const normalizeSpeedError = (error) => {
  if (error === null || error === undefined) return null
  if (typeof error !== "object") return { kind: "error", message: String(error) }
  const out = {
    kind: typeof error.kind === "string" ? error.kind : "error",
    message: typeof error.message === "string" ? error.message : String(error.message ?? error)
  }
  if (error.status !== undefined) out.status = error.status
  if (error.retryable !== undefined) out.retryable = error.retryable
  return out
}

/**
 * Per-model speed sample store with a TTL. Reads are synchronous and never
 * touch the network, so a routing decision can always consult it.
 */
export const createSpeedSamples = (options = {}) => {
  const now = options.now ?? (() => new Date())
  const ttlMs = normalizeInteger(options.ttlMs, SPEED_SAMPLE_TTL_MS, 1, 24 * 60 * 60 * 1000)
  const belowFloorReprobeMs = normalizeInteger(
    options.belowFloorReprobeMs,
    BELOW_FLOOR_REPROBE_MS,
    1,
    24 * 60 * 60 * 1000
  )
  const samples = new Map()

  const ageOf = (sample, reference = asDate(undefined, now)) =>
    Math.max(0, reference.getTime() - asDate(sample.at, now).getTime())

  const record = (input = {}) => {
    const modelId = input.modelId
    if (typeof modelId !== "string" || modelId.length === 0) {
      throw new TypeError("a speed sample needs a model id")
    }
    if (!SPEED_SOURCES.includes(input.source)) {
      throw new TypeError("a speed sample needs a known source")
    }
    const unknown = input.source === "unknown"
    const tps = unknown ? null : input.tps
    if (!unknown && !(typeof tps === "number" && Number.isFinite(tps) && tps >= 0)) {
      throw new TypeError("a measured speed sample needs a finite tps")
    }
    const sample = {
      modelId,
      tps: unknown ? null : roundTps(tps),
      source: input.source,
      at: asDate(input.at, now).toISOString(),
      error: normalizeSpeedError(input.error)
    }
    if (!unknown && Number.isFinite(input.tokens)) sample.tokens = Math.max(0, Math.trunc(input.tokens))
    if (Number.isFinite(input.elapsedMs)) sample.elapsedMs = Math.max(0, Math.trunc(input.elapsedMs))
    // R-37-02 / DEC-37-06 (Owner): the engine's own speed measure gates the floor
    // at routing time, but the engine average is slow to move, so a model that fell
    // below the floor needs a PROBE to show its recovery. Both are evidence that
    // the model is AT LEAST that fast, so a fresh reading is never lowered or
    // nulled by a weaker or failed one; once it expires the next reading rules.
    const existing = samples.get(modelId)
    const existingAt = existing === undefined ? null : asDate(existing.at, now)
    const existingFresh =
      existing !== undefined &&
      existingAt !== null &&
      ageOf(existing, asDate(sample.at, now)) < ttlMs &&
      typeof existing.tps === "number"
    if (existingFresh && (unknown || existing.tps > sample.tps)) {
      return { ...existing }
    }
    samples.set(modelId, sample)
    return { ...sample }
  }

  const measured = (modelId, tps, at) => record({ modelId, tps, source: "measured", at })
  const unknown = (modelId, error, at) =>
    record({ modelId, tps: null, source: "unknown", error, at })

  /** The stored reading, expired or not. Evidence only; never a gate input. */
  const latest = (modelId) => {
    const sample = samples.get(modelId)
    return sample === undefined ? null : { ...sample }
  }

  /**
   * The gate view of a model's speed. An expired sample is unknown: tps is
   * null, source is "unknown" and expired is true, so it can never skip a
   * model. Null means no sample was ever taken.
   */
  const sampleFor = (modelId, at) => {
    const sample = samples.get(modelId)
    if (sample === undefined) return null
    const ageMs = ageOf(sample, asDate(at, now))
    const expired = ageMs >= ttlMs
    if (expired) return { ...sample, tps: null, source: "unknown", ageMs, expired: true }
    return { ...sample, ageMs, expired: false }
  }

  const floorOf = (floorFor, modelId) => (typeof floorFor === "function" ? floorFor(modelId) : floorFor)

  /**
   * Models whose newest reading is below the floor and at least ten minutes
   * old. Only models that already have a reading are due: a model with no
   * sample belongs to the boot or catalogue-change sweep instead.
   */
  const dueForBelowFloorReprobe = (models, floorFor, at) => {
    const reference = asDate(at, now)
    const due = []
    const seen = new Set()
    for (const entry of Array.isArray(models) ? models : []) {
      const modelId = typeof entry === "string" ? entry : entry?.id
      if (typeof modelId !== "string" || modelId.length === 0 || seen.has(modelId)) continue
      seen.add(modelId)
      const sample = samples.get(modelId)
      if (sample === undefined || sample.tps === null) continue
      const floor = floorOf(floorFor, modelId)
      if (typeof floor !== "number" || !Number.isFinite(floor) || floor < 0) continue
      if (sample.tps >= floor) continue
      if (ageOf(sample, reference) < belowFloorReprobeMs) continue
      due.push(modelId)
    }
    return due
  }

  /**
   * Models whose newest reading is at least "staleMs" old, whatever its source
   * (measured, probe or a failed unknown). DEC-37-07: the engine's averaged
   * speed is a lagging indicator, so a probe sample must be renewed before it
   * expires and lets the engine average fill the slot. A model with no reading
   * belongs to the boot or catalogue-change sweep instead.
   */
  const dueForAgedRefresh = (models, staleMs, at) => {
    const reference = asDate(at, now)
    const stale = normalizeInteger(staleMs, ttlMs / 2, 1, 24 * 60 * 60 * 1000)
    const due = []
    const seen = new Set()
    for (const entry of Array.isArray(models) ? models : []) {
      const modelId = typeof entry === "string" ? entry : entry?.id
      if (typeof modelId !== "string" || modelId.length === 0 || seen.has(modelId)) continue
      seen.add(modelId)
      const sample = samples.get(modelId)
      if (sample === undefined) continue
      if (ageOf(sample, reference) < stale) continue
      due.push(modelId)
    }
    return due
  }

  const snapshot = (at) => {
    const out = {}
    for (const modelId of [...samples.keys()].sort()) {
      const view = sampleFor(modelId, at)
      if (view !== null) out[modelId] = view
    }
    return out
  }

  return {
    record,
    measured,
    unknown,
    latest,
    sampleFor,
    dueForBelowFloorReprobe,
    dueForAgedRefresh,
    snapshot,
    ttlMs,
    belowFloorReprobeMs
  }
}

/** OpenAI chat base for an engine endpoint (tolerates a trailing /v1 or /admin). */
const probeBaseUrl = (baseUrl) => {
  const raw = typeof baseUrl === "string" && baseUrl.length > 0 ? baseUrl : DEFAULT_OMLX_BASE_URL
  const trimmed = raw.replace(/\/+$/u, "").replace(/\/admin(\/api)?$/u, "")
  return /\/v1$/u.test(trimmed) ? trimmed : trimmed + "/v1"
}

const probeFetch = async (url, init) => {
  const response = await fetch(url, {
    method: init.method,
    headers: { ...init.headers },
    body: init.body,
    signal: init.signal
  })
  if (response.body !== null && response.body !== undefined) {
    return { status: response.status, stream: response.body }
  }
  return { status: response.status, text: await response.text() }
}

const estimateTokens = (text) => {
  const trimmed = typeof text === "string" ? text.trim() : ""
  return trimmed.length === 0 ? 1 : Math.max(1, Math.round(trimmed.length / 4))
}

const completionOf = (body) => {
  const choice = Array.isArray(body?.choices) ? body.choices[0] : undefined
  if (typeof choice?.message?.content === "string") return choice.message.content
  if (typeof choice?.text === "string") return choice.text
  return null
}

const isAsyncIterable = (value) =>
  value !== null && value !== undefined && typeof value[Symbol.asyncIterator] === "function"

const deltaHasTokens = (delta) => {
  if (!isRecord(delta)) return false
  if (typeof delta.content === "string" && delta.content.length > 0) return true
  if (typeof delta.reasoning_content === "string" && delta.reasoning_content.length > 0) return true
  return Array.isArray(delta.tool_calls) && delta.tool_calls.length > 0
}

/**
 * Read a chat-completions SSE body and record the wall-clock timestamps of the
 * first generated delta and the finish marker. Streaming lets the probe measure
 * decode-only throughput: request setup and prefill happen before the first
 * delta and must not be charged to generation speed. A server that ignored
 * stream:true and sent a non-SSE body accumulates its text here so the caller
 * can fall back to JSON parsing.
 */
const readSseStream = async (stream, now, speedOf = null) => {
  const state = { text: "", content: "", firstDeltaAt: null, finishAt: null, usageTokens: null }
  const decoder = new TextDecoder()
  let buffer = ""
  const consumeLine = (line, atMs) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith("data:")) return
    const data = trimmed.slice("data:".length).trim()
    if (data === "[DONE]") {
      if (state.finishAt === null) state.finishAt = atMs
      return
    }
    let payload
    try {
      payload = JSON.parse(data)
    } catch {
      return
    }
    if (!isRecord(payload)) return
    const choice = Array.isArray(payload.choices) ? payload.choices[0] : undefined
    const delta = choice?.delta
    if (isRecord(delta) && typeof delta.content === "string" && delta.content.length > 0) {
      state.content += delta.content
    }
    // The decode window starts at the first delta of ANY kind: a reasoning model
    // streams delta.reasoning_content (and possibly delta.tool_calls) before any
    // content, and usage.completion_tokens counts those generated tokens too.
    if (deltaHasTokens(delta) && state.firstDeltaAt === null) state.firstDeltaAt = atMs
    const finish = choice?.finish_reason
    if (typeof finish === "string" && finish.length > 0 && state.finishAt === null) {
      state.finishAt = atMs
    }
    const usageTokens = payload?.usage?.completion_tokens
    if (typeof usageTokens === "number" && Number.isFinite(usageTokens) && usageTokens > 0) {
      state.usageTokens = Math.trunc(usageTokens)
    }
    // The engine reports the decode-only speed of this very request; prefer it over
    // our own delta window, which is sensitive to a short completion.
    const reportedTps =
      typeof speedOf === "function"
        ? speedOf(payload, payload?.usage)?.generationTps
        : Number.isFinite(Number(payload?.usage?.generation_tokens_per_second))
          ? Number(payload.usage.generation_tokens_per_second)
          : null
    if (typeof reportedTps === "number" && Number.isFinite(reportedTps) && reportedTps > 0) {
      state.reportedTps = reportedTps
    }
  }
  for await (const chunk of stream) {
    const atMs = now().getTime()
    const piece = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true })
    state.text += piece
    buffer += piece
    let index
    while ((index = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, index).replace(/\r$/u, "")
      buffer = buffer.slice(index + 1)
      consumeLine(line, atMs)
    }
  }
  const tail = decoder.decode()
  state.text += tail
  buffer += tail
  if (buffer.trim().length > 0) consumeLine(buffer, now().getTime())
  if (state.firstDeltaAt !== null && state.finishAt === null) state.finishAt = now().getTime()
  return state
}

/**
 * Tiny timed generation against one local model. The probe is bounded by a
 * timeout and returns the sample or a typed error; it never throws.
 */
export const createModelProbe = (options = {}) => {
  // Run 39 (DEC-39-04): the engine's own timing field is read through the active
  // source (oMLX: usage.generation_tokens_per_second, mlx-serve:
  // timings.predicted_per_second), so the probe never names a wire shape.
  const speedOf =
    typeof options.speedOf === "function"
      ? options.speedOf
      : (body, usage) => ({
          generationTps:
            Number.isFinite(Number(usage?.generation_tokens_per_second)) ? Number(usage.generation_tokens_per_second) : null
        })
  const base = probeBaseUrl(options.baseUrl)
  const request = options.request ?? probeFetch
  const now = options.now ?? (() => new Date())
  const timeoutMs = normalizeInteger(options.timeoutMs, DEFAULT_PROBE_TIMEOUT_MS, 1, 120_000)
  const maxTokens = normalizeInteger(options.maxTokens, PROBE_MAX_TOKENS, 1, 128)
  const prompt =
    typeof options.prompt === "string" && options.prompt.length > 0 ? options.prompt : PROBE_PROMPT
  const headers = { Accept: "application/json", "Content-Type": "application/json" }
  if (typeof options.apiKey === "string" && options.apiKey.trim().length > 0) {
    headers.Authorization = `Bearer ${options.apiKey}`
  }

  const probeModel = async (modelId, callOptions = {}) => {
    if (typeof modelId !== "string" || modelId.length === 0) {
      return { ok: false, error: { kind: "invalid", message: "a probe needs a model id" } }
    }
    const url = base + "/chat/completions"
    const body = JSON.stringify({
      model: modelId,
      messages: [{ role: "user", content: prompt }],
      max_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0
    })
    const controller = new AbortController()
    const abort = () => controller.abort()
    const outer = callOptions.signal
    if (outer !== undefined) {
      if (outer.aborted) abort()
      else outer.addEventListener("abort", abort, { once: true })
    }
    let timer = null
    const startedAt = now().getTime()
    const makeSample = (tokens, elapsedMs) => ({
      ok: true,
      sample: {
        modelId,
        tps: roundTps(tokens / (elapsedMs / 1000)),
        source: "probe",
        at: now().toISOString(),
        error: null,
        tokens,
        elapsedMs
      }
    })
    try {
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort()
          reject(new AttemptFailure("timeout", `probe timed out after ${timeoutMs}ms`))
        }, timeoutMs)
      })
      const pending = Promise.resolve().then(() =>
        request(url, { method: "POST", headers, body, signal: controller.signal })
      )
      // After a timeout the aborted request may still reject; never leave it unhandled.
      pending.catch(() => {})
      const response = await Promise.race([pending, deadline])
      if (response === null || typeof response.status !== "number" || response.status < 200 || response.status >= 300) {
        throw new AttemptFailure("http", `probe returned HTTP ${response?.status}`, response?.status ?? null)
      }
      // A streaming body lets decode time be measured token-by-token. A buffered
      // or non-SSE body falls back to the total-time measurement below.
      const stream = response?.stream ?? response?.body
      let sse = null
      let text = null
      if (isAsyncIterable(stream)) {
        const reading = readSseStream(stream, now, speedOf)
        reading.catch(() => {})
        sse = await Promise.race([reading, deadline])
        text = sse.text
      } else if (typeof response?.text === "string") {
        text = response.text
      } else if (response !== null && typeof response?.text === "function") {
        text = await Promise.race([Promise.resolve(response.text()), deadline])
      }
      if (sse !== null && typeof sse.reportedTps === "number" && Number.isFinite(sse.reportedTps) && sse.reportedTps > 0) {
        // DEC-37-13: the engine's own per-request decode speed wins.
        const tokens = sse.usageTokens !== null ? sse.usageTokens : estimateTokens(sse.content)
        return makeSample(tokens, Math.max(1, Math.round((tokens / sse.reportedTps) * 1000)))
      }
      if (sse !== null && sse.firstDeltaAt !== null && sse.finishAt !== null) {
        // completion_tokens comes from the stream's usage when the engine sends it;
        // otherwise the accumulated content is estimated as before.
        const tokens = sse.usageTokens !== null ? sse.usageTokens : estimateTokens(sse.content)
        if (sse.finishAt > sse.firstDeltaAt) {
          // Decode-only: request setup and prefill are excluded from the throughput.
          return makeSample(tokens, Math.max(1, sse.finishAt - sse.firstDeltaAt))
        }
        // A whole completion delivered in one chunk has no observable decode
        // window; fall back to total wall time rather than failing the probe.
        return makeSample(tokens, Math.max(1, now().getTime() - startedAt))
      }
      // Fallback: a server that ignored stream:true (or a non-SSE body) is timed
      // over total wall time, exactly as before streaming probes existed.
      if (text === null) throw new AttemptFailure("invalid", "probe response had no body", null)
      let payload
      try {
        payload = JSON.parse(text)
      } catch (cause) {
        throw new AttemptFailure("parse", "probe response was not valid JSON", null, cause)
      }
      const content = completionOf(payload)
      if (content === null) throw new AttemptFailure("invalid", "probe response had no completion", null)
      const usageTokens = payload?.usage?.completion_tokens
      const tokens =
        typeof usageTokens === "number" && Number.isFinite(usageTokens) && usageTokens > 0
          ? Math.trunc(usageTokens)
          : estimateTokens(content)
      const elapsedMs = Math.max(1, now().getTime() - startedAt)
      return makeSample(tokens, elapsedMs)
    } catch (error) {
      const kind = error instanceof AttemptFailure ? error.kind : "network"
      const out = { kind, message: error instanceof Error ? error.message : String(error) }
      if (error instanceof AttemptFailure && error.status !== null) out.status = error.status
      return { ok: false, error: out }
    } finally {
      if (timer !== null) clearTimeout(timer)
      if (outer !== undefined) outer.removeEventListener("abort", abort)
    }
  }

  return { probeModel, baseUrl: base, timeoutMs, maxTokens }
}

/**
 * The sweep host surface: a sample store plus the probe. A sweep probes every
 * local model without a sample (boot and catalogue change); a rebuild sweeps
 * only the models that are below floor and ten minutes old. Routing only ever
 * calls sampleFor().
 */
export const createSpeedProber = (options = {}) => {
  // Run 39 (DEC-39-01/39-04): the active engine source owns the speed read. oMLX
  // reports usage.generation_tokens_per_second; mlx-serve reports
  // timings.predicted_per_second. The prober asks the source, never a wire field.
  const speedOf =
    typeof options.speedOf === "function"
      ? options.speedOf
      : (body, usage) => ({
          generationTps:
            Number.isFinite(Number(usage?.generation_tokens_per_second)) ? Number(usage.generation_tokens_per_second) : null
        })
  const samples =
    options.samples !== undefined && typeof options.samples?.sampleFor === "function"
      ? options.samples
      : createSpeedSamples({
          now: options.now,
          ttlMs: options.ttlMs,
          belowFloorReprobeMs: options.belowFloorReprobeMs
        })
  const providedProbe =
    options.probe !== undefined && typeof options.probe === "object" && options.probe !== null
      ? options.probe
      : {}
  const probeFn =
    typeof options.probe === "function"
      ? options.probe
      : typeof providedProbe.probeModel === "function"
        ? (modelId) => providedProbe.probeModel(modelId)
        : createModelProbe(
            typeof options.probe === "object" && options.probe !== null
              ? options.probe
              : {
                  // F-37-02 (decisive): a caller passes the live engine endpoint
                  // and key as top-level options; the default probe must honour
                  // them instead of falling back to the 8000 default with no auth.
                  baseUrl: options.baseUrl,
                  apiKey: options.apiKey,
                  // Run 39: forward the active source's speed read to the probe.
                  speedOf: options.speedOf,
                  now: options.now,
                  timeoutMs: options.timeoutMs,
                  maxTokens: options.maxTokens,
                  prompt: options.prompt
                }
          ).probeModel
  const isLocalModel = typeof options.isLocalModel === "function" ? options.isLocalModel : null
  const inFlight = new Set()

  const listOf = (models) => {
    if (Array.isArray(models)) return models
    if (models !== null && typeof models === "object" && typeof models[Symbol.iterator] === "function") {
      return [...models]
    }
    return []
  }

  const normalizeTargets = (models) => {
    const targets = []
    for (const entry of listOf(models)) {
      if (typeof entry === "string") {
        if (entry.length > 0) targets.push({ id: entry, local: undefined })
        continue
      }
      if (entry === null || typeof entry !== "object") continue
      if (typeof entry.id !== "string" || entry.id.length === 0) continue
      targets.push({ id: entry.id, local: entry.local })
    }
    return targets
  }

  const isLocal = (target) => {
    if (target.local === false) return false
    if (isLocalModel === null) return true
    return isLocalModel(target.id) === true
  }

  const probeOne = async (modelId) => {
    inFlight.add(modelId)
    try {
      let result
      try {
        result = await probeFn(modelId)
      } catch (error) {
        result = {
          ok: false,
          error: { kind: "network", message: error instanceof Error ? error.message : String(error) }
        }
      }
      if (result !== null && typeof result === "object" && result.ok === true && result.sample !== undefined) {
        samples.record({
          modelId,
          tps: result.sample.tps,
          source: "probe",
          at: result.sample.at,
          error: null,
          tokens: result.sample.tokens,
          elapsedMs: result.sample.elapsedMs
        })
        return { modelId, ok: true, tps: result.sample.tps, error: null }
      }
      const error = result?.error ?? { kind: "unknown", message: "a probe returned no sample" }
      samples.unknown(modelId, error)
      return { modelId, ok: false, tps: null, error }
    } finally {
      inFlight.delete(modelId)
    }
  }

  const runSweep = async (targets, { requireMissing = false } = {}) => {
    const probed = []
    const skipped = []
    const results = []
    for (const target of targets) {
      if (!isLocal(target)) {
        skipped.push({ modelId: target.id, reason: "remote" })
        continue
      }
      if (inFlight.has(target.id)) {
        skipped.push({ modelId: target.id, reason: "in flight" })
        continue
      }
      // A boot/catalogue sweep only fills gaps - but an engine-average
      // "measured" reading is NOT a probe measurement (DEC-37-07: it lags and
      // recovers slowly). Treat only a probe/unknown sample as the gap being
      // filled, so the engine's lagging average can never suppress the probe.
      const latest = samples.latest(target.id)
      if (requireMissing && latest !== null && latest.source !== "measured") {
        skipped.push({ modelId: target.id, reason: "has a probe sample" })
        continue
      }
      probed.push(target.id)
      results.push(await probeOne(target.id))
    }
    return { probed, skipped, results }
  }

  const sweep = (models) => runSweep(normalizeTargets(models), { requireMissing: true })

  const reprobeBelowFloor = (models, floorFor, at) => {
    const targets = normalizeTargets(models)
    const due = new Set(samples.dueForBelowFloorReprobe(targets.map((target) => target.id), floorFor, at))
    return runSweep(targets.filter((target) => due.has(target.id)))
  }

  /**
   * Re-probe every model whose current sample is at least "staleMs" old,
   * whatever its source. DEC-37-07: this keeps a fresh decode reading ahead of
   * the sample TTL so the engine's lagging average never fills an expired slot
   * as "measured" and pushes routing back to remote. Unlike the catalogue
   * sweep, an existing (but stale) sample is refreshed, not skipped.
   */
  const refreshAged = (models, staleMs, at) => {
    const targets = normalizeTargets(models)
    const due = new Set(samples.dueForAgedRefresh(targets.map((target) => target.id), staleMs, at))
    return runSweep(targets.filter((target) => due.has(target.id)))
  }

  return {
    samples,
    sampleFor: (modelId, at) => samples.sampleFor(modelId, at),
    latest: (modelId) => samples.latest(modelId),
    dueForBelowFloorReprobe: (models, floorFor, at) => samples.dueForBelowFloorReprobe(models, floorFor, at),
    sweep,
    reprobeBelowFloor,
    refreshAged
  }
}
