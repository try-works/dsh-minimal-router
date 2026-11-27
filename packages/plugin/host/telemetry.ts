import { Effect, Schema } from "effect"
import { PressureLevelSchema } from "../../domain/src/routing.ts"

/**
 * oMLX admin telemetry client.
 *
 * Reads four oMLX 0.8.3 admin endpoints and normalizes them into one snapshot:
 *
 *   GET /admin/api/stats        serving totals and averages
 *   GET /admin/api/activity     live requests, memory pressure and live decode rates
 *   GET /admin/api/models       residency, default model and visibility flags
 *   GET /admin/api/device-info  chip, memory and GPU facts
 *
 * Transport is injectable (`request`), so fixtures can exercise the client with
 * no network. Every failure is a typed `TelemetryError`; a partial snapshot is
 * never returned, so the host cannot make a routing decision from bad data.
 */

export const telemetryErrorKinds = [
  "http",
  "network",
  "timeout",
  "parse",
  "validation"
] as const
export type TelemetryErrorKind = (typeof telemetryErrorKinds)[number]

export interface TelemetryErrorArgs {
  readonly kind: TelemetryErrorKind
  readonly endpoint: string
  readonly status: number | null
  readonly attempts: number
  readonly message: string
  readonly causeValue: unknown
}

/** Typed failure for every non-successful telemetry read. */
export class TelemetryError extends Error {
  readonly _tag: "TelemetryError" = "TelemetryError"
  readonly kind: TelemetryErrorKind
  readonly endpoint: string
  readonly status: number | null
  readonly attempts: number
  readonly retryable: boolean

  constructor(args: TelemetryErrorArgs) {
    super(args.message)
    this.name = "TelemetryError"
    this.kind = args.kind
    this.endpoint = args.endpoint
    this.status = args.status
    this.attempts = args.attempts
    this.retryable =
      args.kind === "network" ||
      args.kind === "timeout" ||
      (args.kind === "http" &&
        args.status !== null &&
        (args.status === 408 || args.status === 429 || args.status >= 500))
    if (args.causeValue !== null) this.cause = args.causeValue
  }
}

export interface TelemetryRequestInit {
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
}

/** The transport only returns status and text; parsing stays in this module. */
export interface TelemetryHttpResponse {
  readonly status: number
  readonly text: string
}

/**
 * Injectable transport. The default uses global `fetch`; tests return fixture
 * text for each endpoint without touching the network.
 */
export type TelemetryRequest = (
  url: string,
  init: TelemetryRequestInit
) => Promise<TelemetryHttpResponse>

export interface TelemetryClientOptions {
  readonly baseUrl: string
  readonly apiKey?: string
  readonly timeoutMs?: number
  readonly retries?: number
  readonly request?: TelemetryRequest
  readonly now?: () => Date
}

export const TelemetryStatsSchema = Schema.Struct({
  avgGenerationTps: Schema.Number,
  avgPrefillTps: Schema.Number,
  totalRequests: Schema.Number,
  totalCachedTokens: Schema.Number,
  cacheEfficiency: Schema.Number,
  uptimeSeconds: Schema.Number
})

export const TelemetryActivitySchema = Schema.Struct({
  activeRequests: Schema.Number,
  waitingRequests: Schema.Number,
  memoryUsedBytes: Schema.Number,
  memoryMaxBytes: Schema.Number
})

export const TelemetryDeviceSchema = Schema.Struct({
  chipName: Schema.String,
  memoryGb: Schema.Number,
  gpuCores: Schema.Number
})

export const TelemetryModelSchema = Schema.Struct({
  id: Schema.String,
  preferred: Schema.Boolean,
  pinned: Schema.Boolean,
  contextLength: Schema.NullOr(Schema.Number),
  sizeBytes: Schema.NullOr(Schema.Number),
  tps: Schema.NullOr(Schema.Number)
})

export const TelemetrySnapshotSchema = Schema.Struct({
  fetchedAt: Schema.String,
  source: Schema.String,
  observedTps: Schema.NullOr(Schema.Number),
  observedTpsSource: Schema.NullOr(Schema.Literals(["live", "historical"])),
  headroomRatio: Schema.Number,
  pressureLevel: PressureLevelSchema,
  residentModels: Schema.Array(Schema.String),
  models: Schema.Array(TelemetryModelSchema),
  preferredModel: Schema.NullOr(Schema.String),
  stats: TelemetryStatsSchema,
  activity: TelemetryActivitySchema,
  device: TelemetryDeviceSchema
})

export type TelemetrySnapshot = typeof TelemetrySnapshotSchema.Type

/** Decode and validate an already-built snapshot; throws a typed error. */
export const decodeTelemetrySnapshot = (input: unknown): TelemetrySnapshot => {
  try {
    return Schema.decodeUnknownSync(TelemetrySnapshotSchema)(input)
  } catch (cause) {
    throw new TelemetryError({
      kind: "validation",
      endpoint: "snapshot",
      status: null,
      attempts: 1,
      message: "telemetry snapshot failed validation",
      causeValue: cause
    })
  }
}

const StatsPayloadSchema = Schema.Struct({
  avg_generation_tps: Schema.Number,
  avg_prefill_tps: Schema.Number,
  total_requests: Schema.Number,
  total_cached_tokens: Schema.Number,
  cache_efficiency: Schema.Number,
  uptime_seconds: Schema.Number
})

const GeneratingPayloadSchema = Schema.Struct({
  tokens_per_second: Schema.Number
})

const ActivityModelPayloadSchema = Schema.Struct({
  id: Schema.String,
  active_requests: Schema.Number,
  waiting_requests: Schema.Number,
  is_loading: Schema.optional(Schema.Boolean),
  generating: Schema.optional(Schema.Array(GeneratingPayloadSchema))
})

const MemoryPressurePayloadSchema = Schema.Struct({
  pressure_level: PressureLevelSchema,
  current_bytes: Schema.Number,
  soft_bytes: Schema.Number,
  hard_bytes: Schema.Number
})

const ActiveModelsPayloadSchema = Schema.Struct({
  models: Schema.Array(ActivityModelPayloadSchema),
  model_memory_used: Schema.Number,
  model_memory_max: Schema.Number,
  memory_pressure: MemoryPressurePayloadSchema,
  total_active_requests: Schema.Number,
  total_waiting_requests: Schema.Number
})

const ActivityPayloadSchema = Schema.Struct({
  active_models: ActiveModelsPayloadSchema
})

const ModelPayloadSchema = Schema.Struct({
  id: Schema.String,
  loaded: Schema.Boolean,
  is_loading: Schema.Boolean,
  is_default: Schema.optional(Schema.Boolean),
  is_hidden: Schema.optional(Schema.Boolean),
  is_helper: Schema.optional(Schema.Boolean),
  pinned: Schema.optional(Schema.Boolean),
  source_type: Schema.optional(Schema.String),
  estimated_size: Schema.optional(Schema.Number),
  actual_size: Schema.optional(Schema.Number),
  model_context_length: Schema.optional(Schema.Number)
})

const ModelsPayloadSchema = Schema.Struct({
  models: Schema.Array(ModelPayloadSchema)
})

const DevicePayloadSchema = Schema.Struct({
  chip_name: Schema.String,
  memory_gb: Schema.Number,
  gpu_cores: Schema.Number
})

type StatsPayload = typeof StatsPayloadSchema.Type
type ActivityPayload = typeof ActivityPayloadSchema.Type
type ModelsPayload = typeof ModelsPayloadSchema.Type
type DevicePayload = typeof DevicePayloadSchema.Type

interface SnapshotSources {
  readonly stats: StatsPayload
  readonly activity: ActivityPayload
  readonly models: ModelsPayload
  readonly device: DevicePayload
}

interface SnapshotMeta {
  readonly source: string
  readonly fetchedAt: string
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

const buildSnapshot = (sources: SnapshotSources, meta: SnapshotMeta): TelemetrySnapshot => {
  const { stats, activity, models, device } = sources
  const active = activity.active_models

  // Residency excludes hidden helpers, draft helpers and builtin virtual
  // models; none of them is a valid routing target.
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

  // Prefer a live decode rate: it reflects what the local model is doing now.
  // The session average is only a fallback, and a fresh server has neither.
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

  // oMLX reports process used/ceiling bytes when the memory enforcer is on.
  // Without a ceiling the ratio stays permissive and the pressure level is the
  // signal that keeps routing honest.
  const memoryUsedBytes = active.model_memory_used
  const memoryMaxBytes = active.model_memory_max
  const headroomRatio =
    memoryMaxBytes > 0 && Number.isFinite(memoryMaxBytes)
      ? clamp01((memoryMaxBytes - memoryUsedBytes) / memoryMaxBytes)
      : 1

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

  return decodeTelemetrySnapshot({
    fetchedAt: meta.fetchedAt,
    source: meta.source,
    observedTps,
    observedTpsSource,
    headroomRatio,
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
  })
}

const DEFAULT_TIMEOUT_MS = 1500
const DEFAULT_RETRIES = 1
const MAX_RETRIES = 5

const fetchRequest: TelemetryRequest = async (url, init) => {
  const response = await fetch(url, {
    method: "GET",
    headers: { ...init.headers },
    signal: init.signal
  })
  return { status: response.status, text: await response.text() }
}

class RequestTimeoutFailure extends Error {}
class RequestHttpFailure extends Error {
  readonly status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}
class RequestParseFailure extends Error {
  constructor(cause: unknown) {
    super("response was not valid JSON")
    this.cause = cause
  }
}

const toTelemetryError = (
  cause: unknown,
  endpoint: string,
  attempts: number
): TelemetryError => {
  if (cause instanceof TelemetryError) return cause
  if (cause instanceof RequestTimeoutFailure) {
    return new TelemetryError({
      kind: "timeout",
      endpoint,
      status: null,
      attempts,
      message: `oMLX ${endpoint} timed out`,
      causeValue: cause
    })
  }
  if (cause instanceof RequestHttpFailure) {
    return new TelemetryError({
      kind: "http",
      endpoint,
      status: cause.status,
      attempts,
      message: `oMLX ${endpoint} returned HTTP ${cause.status}`,
      causeValue: cause
    })
  }
  if (cause instanceof RequestParseFailure) {
    return new TelemetryError({
      kind: "parse",
      endpoint,
      status: null,
      attempts,
      message: `oMLX ${endpoint} response was not valid JSON`,
      causeValue: cause
    })
  }
  const detail = cause instanceof Error ? cause.message : String(cause)
  return new TelemetryError({
    kind: "network",
    endpoint,
    status: null,
    attempts,
    message: `oMLX ${endpoint} request failed: ${detail}`,
    causeValue: cause
  })
}

interface Settings {
  readonly source: string
  readonly headers: Readonly<Record<string, string>>
  readonly timeoutMs: number
  readonly maxAttempts: number
  readonly request: TelemetryRequest
  readonly now: () => Date
}

const normalizeInteger = (
  value: number | undefined,
  fallback: number,
  min: number,
  max: number
): number =>
  value !== undefined && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.trunc(value)))
    : fallback

const normalizeOptions = (options: TelemetryClientOptions): Settings => {
  const headers: Record<string, string> = { Accept: "application/json" }
  if (options.apiKey !== undefined && options.apiKey.trim().length > 0) {
    headers.Authorization = `Bearer ${options.apiKey}`
  }
  return {
    source: options.baseUrl.replace(/\/+$/u, ""),
    headers,
    timeoutMs: normalizeInteger(options.timeoutMs, DEFAULT_TIMEOUT_MS, 1, 60_000),
    maxAttempts: normalizeInteger(options.retries, DEFAULT_RETRIES, 0, MAX_RETRIES) + 1,
    request: options.request ?? fetchRequest,
    now: options.now ?? (() => new Date())
  }
}

const performRequest = async (
  settings: Settings,
  url: string,
  interrupted: AbortSignal
): Promise<unknown> => {
  const controller = new AbortController()
  const abort = (): void => controller.abort()
  if (interrupted.aborted) abort()
  else interrupted.addEventListener("abort", abort, { once: true })

  let timer: ReturnType<typeof setTimeout> | null = null
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new RequestTimeoutFailure(`timed out after ${settings.timeoutMs}ms`))
    }, settings.timeoutMs)
  })

  try {
    const response = await Promise.race([
      settings.request(url, { headers: settings.headers, signal: controller.signal }),
      deadline
    ])
    if (response.status < 200 || response.status >= 300) {
      throw new RequestHttpFailure(response.status)
    }
    try {
      return JSON.parse(response.text) as unknown
    } catch (cause) {
      throw new RequestParseFailure(cause)
    }
  } finally {
    if (timer !== null) clearTimeout(timer)
    interrupted.removeEventListener("abort", abort)
  }
}

const requestJson = (
  settings: Settings,
  url: string,
  attempt: number
): Effect.Effect<unknown, TelemetryError> =>
  Effect.tryPromise({
    try: (signal) => performRequest(settings, url, signal),
    catch: (cause) => toTelemetryError(cause, url, attempt)
  }).pipe(
    Effect.withSpan("omlx.telemetry.http", {
      attributes: { "url.full": url, "http.request.attempt": attempt }
    })
  )

interface JsonResult {
  readonly body: unknown
  readonly attempts: number
}

const readJson = (settings: Settings, url: string): Effect.Effect<JsonResult, TelemetryError> => {
  const attemptAt = (attempt: number): Effect.Effect<JsonResult, TelemetryError> =>
    requestJson(settings, url, attempt).pipe(
      Effect.map((body) => ({ body, attempts: attempt })),
      Effect.catch((error) =>
        error.retryable && attempt < settings.maxAttempts
          ? attemptAt(attempt + 1)
          : Effect.fail(error)
      )
    )
  return attemptAt(1)
}

const decodePayload = <S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  url: string,
  body: unknown,
  attempts: number
): Effect.Effect<S["Type"], TelemetryError> =>
  Effect.try({
    try: () => Schema.decodeUnknownSync(schema)(body),
    catch: (cause) =>
      new TelemetryError({
        kind: "validation",
        endpoint: url,
        status: null,
        attempts,
        message: `oMLX ${url} payload failed validation`,
        causeValue: cause
      })
  })

const readDecoded = <S extends Schema.ConstraintDecoder<unknown>>(
  settings: Settings,
  path: string,
  schema: S
): Effect.Effect<S["Type"], TelemetryError> => {
  const url = settings.source + path
  return readJson(settings, url).pipe(
    Effect.flatMap((result) => decodePayload(schema, url, result.body, result.attempts))
  )
}

/**
 * Read all four endpoints and normalize them. The effect fails as a whole when
 * any endpoint fails after its bounded retries, so no partial snapshot escapes.
 */
export const readTelemetry = (
  options: TelemetryClientOptions
): Effect.Effect<TelemetrySnapshot, TelemetryError> => {
  const settings = normalizeOptions(options)
  return Effect.gen(function*() {
    const stats = yield* readDecoded(settings, "/admin/api/stats", StatsPayloadSchema)
    const activity = yield* readDecoded(settings, "/admin/api/activity", ActivityPayloadSchema)
    const models = yield* readDecoded(settings, "/admin/api/models", ModelsPayloadSchema)
    const device = yield* readDecoded(settings, "/admin/api/device-info", DevicePayloadSchema)

    return yield* Effect.try({
      try: () =>
        buildSnapshot(
          { stats, activity, models, device },
          { source: settings.source, fetchedAt: settings.now().toISOString() }
        ),
      catch: (cause) =>
        cause instanceof TelemetryError
          ? cause
          : toTelemetryError(cause, settings.source + "/snapshot", 1)
    })
  }).pipe(
    Effect.withSpan("omlx.telemetry.read", {
      attributes: { "omlx.telemetry.source": settings.source }
    })
  )
}

export interface TelemetryClient {
  readonly read: Effect.Effect<TelemetrySnapshot, TelemetryError>
}

export const createTelemetryClient = (options: TelemetryClientOptions): TelemetryClient => ({
  read: readTelemetry(options)
})
