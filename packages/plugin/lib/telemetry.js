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
      memoryMaxBytes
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
