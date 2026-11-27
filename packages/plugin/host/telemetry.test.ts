import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect, Result } from "effect"
import { fixturePolicy } from "../../domain/src/policy.ts"
import { decide } from "../../domain/src/routing.ts"
import {
  createTelemetryClient,
  decodeTelemetrySnapshot,
  TelemetryError,
  type TelemetryClientOptions,
  type TelemetryHttpResponse,
  type TelemetryRequest,
  type TelemetryRequestInit
} from "./telemetry.ts"

const BASE = "http://127.0.0.1:8000"
const GB = 1024 ** 3
const FETCHED_AT = new Date("2026-11-27T08:00:00.000Z")

const paths = ["/admin/api/stats", "/admin/api/activity", "/admin/api/models", "/admin/api/device-info"] as const
type Path = (typeof paths)[number]

const pathOf = (url: string): Path => {
  const path = paths.find((candidate) => url.endsWith(candidate))
  if (path === undefined) throw new Error("unexpected telemetry URL: " + url)
  return path
}

const statsPayload = {
  total_tokens_served: 1000,
  total_cached_tokens: 200,
  cache_efficiency: 20,
  total_prompt_tokens: 800,
  total_completion_tokens: 200,
  total_requests: 10,
  avg_prefill_tps: 120.5,
  avg_generation_tps: 42.5,
  uptime_seconds: 3600,
  host: "127.0.0.1",
  port: 8000,
  api_key_set: true,
  engines: [],
  active_models: {},
  runtime_cache: {}
}

const activityPayload = {
  active_models: {
    models: [
      {
        id: "local-a",
        active_requests: 1,
        waiting_requests: 0,
        is_loading: false,
        generating: [
          {
            request_id: "req-1",
            elapsed_seconds: 3.5,
            generated_tokens: 210,
            tokens_per_second: 64.5,
            prompt_tokens: 1000
          }
        ]
      }
    ],
    model_memory_used: 40 * GB,
    model_memory_max: 100 * GB,
    memory_pressure: {
      enabled: true,
      current_bytes: 40 * GB,
      soft_bytes: 85 * GB,
      hard_bytes: 95 * GB,
      current_formatted: "40GB",
      soft_formatted: "85GB",
      hard_formatted: "95GB",
      pressure_level: "ok"
    },
    total_active_requests: 1,
    total_waiting_requests: 0
  }
}

const modelsPayload = {
  models: [
    {
      id: "local-a",
      loaded: true,
      is_loading: false,
      is_default: true,
      is_hidden: false,
      is_helper: false,
      source_type: "local",
      actual_size: 38.6 * GB,
      model_context_length: 262144
    },
    {
      id: "local-b",
      loaded: true,
      is_loading: false,
      is_default: false,
      source_type: "local",
      pinned: true,
      estimated_size: 22.4 * GB,
      model_context_length: 131072
    },
    {
      id: "hidden-model",
      loaded: true,
      is_loading: false,
      is_hidden: true,
      source_type: "local"
    },
    {
      id: "draft-helper",
      loaded: true,
      is_loading: false,
      is_helper: true,
      source_type: "local"
    },
    { id: "loading-model", loaded: false, is_loading: true },
    { id: "unloaded-model", loaded: false, is_loading: false },
    {
      id: "markitdown",
      loaded: true,
      is_loading: false,
      source_type: "builtin"
    }
  ]
}

const devicePayload = {
  chip_name: "Apple M3 Ultra",
  chip_variant: "",
  memory_gb: 512,
  gpu_cores: 80,
  owner_hash: "owner-hash"
}

const jsonResponse = (value: unknown): TelemetryHttpResponse => ({
  status: 200,
  text: JSON.stringify(value)
})

interface FixtureOverrides {
  readonly stats?: unknown
  readonly activity?: unknown
  readonly models?: unknown
  readonly device?: unknown
}

const fixtureRoutes = (
  overrides: FixtureOverrides = {}
): Record<Path, TelemetryHttpResponse> => ({
  "/admin/api/stats": jsonResponse(overrides.stats ?? statsPayload),
  "/admin/api/activity": jsonResponse(overrides.activity ?? activityPayload),
  "/admin/api/models": jsonResponse(overrides.models ?? modelsPayload),
  "/admin/api/device-info": jsonResponse(overrides.device ?? devicePayload)
})

type Responder = (
  url: string,
  init: TelemetryRequestInit
) => TelemetryHttpResponse | Promise<TelemetryHttpResponse>

interface RequestProbe {
  readonly request: TelemetryRequest
  readonly calls: string[]
  readonly headers: Array<Readonly<Record<string, string>>>
}

const makeRequest = (responder?: Responder): RequestProbe => {
  const calls: string[] = []
  const headers: Array<Readonly<Record<string, string>>> = []
  const request: TelemetryRequest = async (url, init) => {
    calls.push(url)
    headers.push(init.headers)
    if (responder !== undefined) return responder(url, init)
    return fixtureRoutes()[pathOf(url)]
  }
  return { request, calls, headers }
}

const makeFixtureRequest = (overrides: FixtureOverrides = {}): RequestProbe => {
  const routes = fixtureRoutes(overrides)
  return makeRequest((url) => routes[pathOf(url)])
}

const runRead = (options: TelemetryClientOptions) =>
  Effect.runPromise(createTelemetryClient(options).read)

const runFailure = (options: TelemetryClientOptions) =>
  Effect.runPromise(Effect.flip(createTelemetryClient(options).read))

const capture = (run: () => void): unknown => {
  try {
    run()
    return null
  } catch (error) {
    return error
  }
}

const expectTelemetryError = (error: unknown): TelemetryError => {
  assert.ok(error instanceof TelemetryError, "expected a TelemetryError")
  return error
}

test("telemetry: valid oMLX fixtures normalize into a typed snapshot", async () => {
  const probe = makeFixtureRequest()
  const snapshot = await runRead({
    baseUrl: BASE + "/",
    request: probe.request,
    now: () => FETCHED_AT
  })

  assert.deepEqual(probe.calls, [
    BASE + "/admin/api/stats",
    BASE + "/admin/api/activity",
    BASE + "/admin/api/models",
    BASE + "/admin/api/device-info"
  ])
  assert.equal(snapshot.fetchedAt, FETCHED_AT.toISOString())
  assert.equal(snapshot.source, BASE)
  assert.equal(snapshot.observedTps, 64.5)
  assert.equal(snapshot.observedTpsSource, "live")
  assert.equal(snapshot.headroomRatio, 0.6)
  assert.equal(snapshot.pressureLevel, "ok")
  assert.deepEqual(snapshot.residentModels, ["local-a", "local-b"])
  assert.equal(snapshot.preferredModel, "local-a")
  assert.deepEqual(snapshot.models, [
    {
      id: "local-a",
      preferred: true,
      pinned: false,
      contextLength: 262144,
      sizeBytes: 38.6 * GB,
      tps: 64.5
    },
    {
      id: "local-b",
      preferred: false,
      pinned: true,
      contextLength: 131072,
      sizeBytes: 22.4 * GB,
      tps: null
    }
  ])
  assert.deepEqual(snapshot.stats, {
    avgGenerationTps: 42.5,
    avgPrefillTps: 120.5,
    totalRequests: 10,
    totalCachedTokens: 200,
    cacheEfficiency: 20,
    uptimeSeconds: 3600
  })
  assert.deepEqual(snapshot.activity, {
    activeRequests: 1,
    waitingRequests: 0,
    memoryUsedBytes: 40 * GB,
    memoryMaxBytes: 100 * GB
  })
  assert.deepEqual(snapshot.device, {
    chipName: "Apple M3 Ultra",
    memoryGb: 512,
    gpuCores: 80
  })
})

test("telemetry: snapshot schema validates roundtrip and rejects drift", async () => {
  const probe = makeFixtureRequest()
  const snapshot = await runRead({ baseUrl: BASE, request: probe.request })
  assert.deepEqual(decodeTelemetrySnapshot(snapshot), snapshot)

  const error = expectTelemetryError(
    capture(() => decodeTelemetrySnapshot({ ...snapshot, pressureLevel: "critical" }))
  )
  assert.equal(error.kind, "validation")
  assert.equal(error.endpoint, "snapshot")

  const badSource = expectTelemetryError(
    capture(() => decodeTelemetrySnapshot({ ...snapshot, observedTpsSource: "guess" }))
  )
  assert.equal(badSource.kind, "validation")
})

test("telemetry: stats payload missing a field is a typed validation error", async () => {
  const { avg_generation_tps: _omitted, ...partialStats } = statsPayload
  const probe = makeFixtureRequest({ stats: partialStats })
  const error = expectTelemetryError(
    await runFailure({ baseUrl: BASE, request: probe.request, retries: 3 })
  )

  assert.equal(error.kind, "validation")
  assert.ok(error.endpoint.endsWith("/admin/api/stats"))
  assert.equal(error.attempts, 1)
  assert.equal(error.retryable, false)
  assert.equal(probe.calls.length, 1)
})

test("telemetry: partial activity payload fails the whole snapshot", async () => {
  const probe = makeFixtureRequest({
    activity: { active_models: { models: [] } }
  })
  const error = expectTelemetryError(
    await runFailure({ baseUrl: BASE, request: probe.request, retries: 2 })
  )

  assert.equal(error.kind, "validation")
  assert.ok(error.endpoint.endsWith("/admin/api/activity"))
  assert.equal(error.attempts, 1)
  assert.equal(probe.calls.length, 2)
})

test("telemetry: non-JSON response is a typed parse error and is not retried", async () => {
  const probe = makeRequest((url) =>
    pathOf(url) === "/admin/api/stats"
      ? { status: 200, text: "<html>not json</html>" }
      : fixtureRoutes()[pathOf(url)]
  )
  const error = expectTelemetryError(
    await runFailure({ baseUrl: BASE, request: probe.request, retries: 3 })
  )

  assert.equal(error.kind, "parse")
  assert.ok(error.endpoint.endsWith("/admin/api/stats"))
  assert.equal(error.attempts, 1)
  assert.equal(error.retryable, false)
  assert.equal(probe.calls.length, 1)
})

test("telemetry: HTTP 503 is retried within the bound and then fails typed", async () => {
  const probe = makeRequest((url) =>
    pathOf(url) === "/admin/api/stats"
      ? { status: 503, text: "" }
      : fixtureRoutes()[pathOf(url)]
  )
  const error = expectTelemetryError(
    await runFailure({ baseUrl: BASE, request: probe.request, retries: 1 })
  )

  assert.equal(error.kind, "http")
  assert.equal(error.status, 503)
  assert.equal(error.attempts, 2)
  assert.equal(error.retryable, true)
  assert.equal(probe.calls.length, 2)
})

test("telemetry: the retry count is capped, not caller-unbounded", async () => {
  const probe = makeRequest((url) =>
    pathOf(url) === "/admin/api/stats"
      ? { status: 503, text: "" }
      : fixtureRoutes()[pathOf(url)]
  )
  const error = expectTelemetryError(
    await runFailure({ baseUrl: BASE, request: probe.request, retries: 100 })
  )

  assert.equal(error.kind, "http")
  assert.equal(error.attempts, 6)
  assert.equal(probe.calls.length, 6)
})

test("telemetry: HTTP 401 is not retried", async () => {
  const probe = makeRequest((url) =>
    pathOf(url) === "/admin/api/stats"
      ? { status: 401, text: "" }
      : fixtureRoutes()[pathOf(url)]
  )
  const error = expectTelemetryError(
    await runFailure({ baseUrl: BASE, request: probe.request, retries: 4 })
  )

  assert.equal(error.kind, "http")
  assert.equal(error.status, 401)
  assert.equal(error.attempts, 1)
  assert.equal(error.retryable, false)
  assert.equal(probe.calls.length, 1)
})

test("telemetry: network failure is retried within the bound and then fails typed", async () => {
  let attempts = 0
  const probe = makeRequest((url) => {
    if (pathOf(url) === "/admin/api/stats") {
      attempts += 1
      throw new Error("connect ECONNREFUSED 127.0.0.1:8000")
    }
    return fixtureRoutes()[pathOf(url)]
  })
  const error = expectTelemetryError(
    await runFailure({ baseUrl: BASE, request: probe.request, retries: 1 })
  )

  assert.equal(error.kind, "network")
  assert.equal(error.attempts, 2)
  assert.equal(error.retryable, true)
  assert.match(error.message, /ECONNREFUSED/)
  assert.equal(attempts, 2)
  assert.equal(probe.calls.length, 2)
})

test("telemetry: timeout is bounded and typed", async () => {
  const probe = makeRequest(() => new Promise<TelemetryHttpResponse>(() => {}))
  const startedAt = Date.now()
  const error = expectTelemetryError(
    await runFailure({
      baseUrl: BASE,
      request: probe.request,
      timeoutMs: 10,
      retries: 0
    })
  )
  const elapsedMs = Date.now() - startedAt

  assert.equal(error.kind, "timeout")
  assert.equal(error.attempts, 1)
  assert.equal(error.retryable, true)
  assert.equal(probe.calls.length, 1)
  assert.ok(elapsedMs < 1000, "timeout must not hang the read, saw " + elapsedMs + "ms")
})

test("telemetry: a retry after a transient failure succeeds", async () => {
  let statsAttempts = 0
  const probe = makeRequest((url) => {
    if (pathOf(url) === "/admin/api/stats") {
      statsAttempts += 1
      return statsAttempts === 1
        ? { status: 503, text: "" }
        : fixtureRoutes()["/admin/api/stats"]
    }
    return fixtureRoutes()[pathOf(url)]
  })
  const snapshot = await runRead({
    baseUrl: BASE,
    request: probe.request,
    retries: 2
  })

  assert.equal(snapshot.stats.totalRequests, 10)
  assert.equal(statsAttempts, 2)
  assert.equal(probe.calls.filter((url) => url.endsWith("/admin/api/stats")).length, 2)
})

test("telemetry: API key adds a bearer header, absence sends none", async () => {
  const keyed = makeFixtureRequest()
  await runRead({ baseUrl: BASE, request: keyed.request, apiKey: "sk-test" })
  for (const header of keyed.headers) {
    assert.equal(header.Authorization, "Bearer sk-test")
  }

  const unkeyed = makeFixtureRequest()
  await runRead({ baseUrl: BASE, request: unkeyed.request })
  for (const header of unkeyed.headers) {
    assert.equal(header.Authorization, undefined)
  }
})

test("telemetry: without live requests observed speed is the historical average", async () => {
  const probe = makeFixtureRequest({
    activity: {
      active_models: {
        ...activityPayload.active_models,
        models: [
          {
            id: "local-a",
            active_requests: 0,
            waiting_requests: 0,
            is_loading: false,
            generating: []
          }
        ],
        total_active_requests: 0
      }
    }
  })
  const snapshot = await runRead({ baseUrl: BASE, request: probe.request })

  assert.equal(snapshot.observedTps, 42.5)
  assert.equal(snapshot.observedTpsSource, "historical")
})

test("telemetry: a fresh server with no requests has no speed sample", async () => {
  const probe = makeFixtureRequest({
    stats: { ...statsPayload, total_requests: 0, avg_generation_tps: 0 },
    activity: {
      active_models: {
        ...activityPayload.active_models,
        models: [],
        total_active_requests: 0
      }
    }
  })
  const snapshot = await runRead({ baseUrl: BASE, request: probe.request })

  assert.equal(snapshot.observedTps, null)
  assert.equal(snapshot.observedTpsSource, null)
})

test("telemetry: headroom ratio clamps to [0, 1] and is permissive without a ceiling", async () => {
  const overCeiling = makeFixtureRequest({
    activity: {
      active_models: {
        ...activityPayload.active_models,
        model_memory_used: 120 * GB,
        model_memory_max: 100 * GB
      }
    }
  })
  const clamped = await runRead({ baseUrl: BASE, request: overCeiling.request })
  assert.equal(clamped.headroomRatio, 0)

  const noCeiling = makeFixtureRequest({
    activity: {
      active_models: {
        ...activityPayload.active_models,
        model_memory_used: 10 * GB,
        model_memory_max: 0
      }
    }
  })
  const permissive = await runRead({ baseUrl: BASE, request: noCeiling.request })
  assert.equal(permissive.headroomRatio, 1)
})

test("telemetry: hidden default models are not resident or preferred", async () => {
  const probe = makeFixtureRequest({
    models: {
      models: [
        { id: "local-a", loaded: true, is_loading: false },
        {
          id: "local-b",
          loaded: true,
          is_loading: false,
          is_default: true,
          is_hidden: true
        }
      ]
    }
  })
  const snapshot = await runRead({ baseUrl: BASE, request: probe.request })

  assert.deepEqual(snapshot.residentModels, ["local-a"])
  assert.equal(snapshot.preferredModel, null)
})

test("telemetry: a snapshot is structurally usable by the routing engine", async () => {
  const probe = makeFixtureRequest()
  const snapshot = await runRead({ baseUrl: BASE, request: probe.request })
  const decision = decide(fixturePolicy, snapshot)

  assert.equal(decision.target, "local")
  assert.equal(decision.model, "local-a")
  assert.equal(decision.gate, "floor")
})

test("telemetry: failed reads yield no snapshot to route on", async () => {
  const probe = makeRequest((url) =>
    pathOf(url) === "/admin/api/stats"
      ? { status: 500, text: "" }
      : fixtureRoutes()[pathOf(url)]
  )
  const outcome = await Effect.runPromise(
    Effect.result(
      createTelemetryClient({
        baseUrl: BASE,
        request: probe.request,
        retries: 0
      }).read
    )
  )

  assert.equal(Result.isFailure(outcome), true)
  if (Result.isFailure(outcome)) {
    assert.ok(outcome.failure instanceof TelemetryError)
    assert.equal(outcome.failure.attempts, 1)
    assert.equal(probe.calls.length, 1)
  }
})
