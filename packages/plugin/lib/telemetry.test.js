import assert from "node:assert/strict"
import { test } from "node:test"
import { createOmlxTelemetry, DEFAULT_OMLX_BASE_URL, TelemetryReadError } from "./telemetry.js"

const BASE = "http://127.0.0.1:8000"
const GB = 1024 ** 3
const FETCHED_AT = new Date("2026-11-27T09:00:00.000Z")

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
        generating: [{ tokens_per_second: 64.5 }]
      }
    ],
    model_memory_used: 40 * GB,
    model_memory_max: 100 * GB,
    memory_pressure: {
      enabled: true,
      current_bytes: 40 * GB,
      soft_bytes: 85 * GB,
      hard_bytes: 95 * GB,
      pressure_level: "ok"
    },
    total_active_requests: 1,
    total_waiting_requests: 0
  }
}

const modelsPayload = {
  models: [
    { id: "local-a", loaded: true, is_loading: false, is_default: true, source_type: "local", actual_size: 38.6 * GB, model_context_length: 262144 },
    { id: "local-b", loaded: true, is_loading: false, is_default: false, source_type: "local", pinned: true, estimated_size: 22.4 * GB, model_context_length: 131072 },
    { id: "hidden-helper", loaded: true, is_loading: false, is_hidden: true },
    { id: "draft-helper", loaded: true, is_loading: false, is_helper: true },
    { id: "loading-model", loaded: false, is_loading: true },
    { id: "markitdown", loaded: true, is_loading: false, source_type: "builtin" }
  ]
}

const devicePayload = {
  chip_name: "Apple M3 Ultra",
  chip_variant: "",
  memory_gb: 512,
  gpu_cores: 80,
  owner_hash: "owner-hash"
}

const paths = [
  "/admin/api/stats",
  "/admin/api/activity",
  "/admin/api/models",
  "/admin/api/device-info",
  "/admin/api/global-settings"
]

const pathOf = (url) => {
  const path = paths.find((candidate) => url.endsWith(candidate))
  if (path === undefined) throw new Error("unexpected URL " + url)
  return path
}

const jsonResponse = (value) => ({ status: 200, text: JSON.stringify(value) })

const fixtureRoutes = (overrides = {}) => ({
  "/admin/api/stats": jsonResponse(overrides.stats ?? statsPayload),
  "/admin/api/activity": jsonResponse(overrides.activity ?? activityPayload),
  "/admin/api/models": jsonResponse(overrides.models ?? modelsPayload),
  "/admin/api/device-info": jsonResponse(overrides.device ?? devicePayload),
  "/admin/api/global-settings": jsonResponse(overrides.globalSettings ?? { scheduler: { max_concurrent_requests: 8 } })
})

const makeRequest = (responder) => {
  const calls = []
  const headers = []
  const request = async (url, init) => {
    calls.push(url)
    headers.push(init.headers)
    if (responder !== undefined) return responder(url, init)
    return fixtureRoutes()[pathOf(url)]
  }
  return { request, calls, headers }
}

const fixtureRequest = (overrides = {}) => {
  const routes = fixtureRoutes(overrides)
  return makeRequest((url) => routes[pathOf(url)])
}

const read = (options) => createOmlxTelemetry(options)({})

test("telemetry host: valid fixtures normalize into the same snapshot shape", async () => {
  const probe = fixtureRequest()
  const snapshot = await read({
    baseUrl: BASE + "/",
    request: probe.request,
    now: () => FETCHED_AT
  })

  assert.deepEqual(probe.calls, [
    BASE + "/admin/api/stats",
    BASE + "/admin/api/activity",
    BASE + "/admin/api/models",
    BASE + "/admin/api/device-info",
    BASE + "/admin/api/global-settings"
  ])
  assert.equal(snapshot.fetchedAt, FETCHED_AT.toISOString())
  assert.equal(snapshot.source, BASE)
  assert.equal(snapshot.observedTps, 64.5)
  assert.equal(snapshot.observedTpsSource, "live")
  assert.equal(snapshot.headroomRatio, 0.6)
  assert.equal(snapshot.engineMax, 8)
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

test("telemetry host: missing stats field is a typed validation error", async () => {
  const { avg_generation_tps: _omitted, ...partialStats } = statsPayload
  const probe = fixtureRequest({ stats: partialStats })
  const readTelemetry = createOmlxTelemetry({
    baseUrl: BASE,
    request: probe.request,
    retries: 3
  })

  await assert.rejects(readTelemetry({}), (error) => {
    assert.ok(error instanceof TelemetryReadError)
    assert.equal(error.kind, "validation")
    assert.ok(error.endpoint.endsWith("/admin/api/stats"))
    assert.equal(error.attempts, 1)
    assert.equal(error.retryable, false)
    return true
  })
  assert.equal(probe.calls.length, 1)
})

test("telemetry host: HTTP 503 is retried within the bound and then fails typed", async () => {
  const probe = makeRequest((url) =>
    pathOf(url) === "/admin/api/stats" ? { status: 503, text: "" } : fixtureRoutes()[pathOf(url)]
  )
  const readTelemetry = createOmlxTelemetry({
    baseUrl: BASE,
    request: probe.request,
    retries: 1
  })

  await assert.rejects(readTelemetry({}), (error) => {
    assert.ok(error instanceof TelemetryReadError)
    assert.equal(error.kind, "http")
    assert.equal(error.status, 503)
    assert.equal(error.attempts, 2)
    assert.equal(error.retryable, true)
    return true
  })
  assert.equal(probe.calls.length, 2)
})

test("telemetry host: timeout is bounded and typed", async () => {
  const probe = makeRequest(() => new Promise(() => {}))
  const readTelemetry = createOmlxTelemetry({
    baseUrl: BASE,
    request: probe.request,
    timeoutMs: 10,
    retries: 0
  })

  const startedAt = Date.now()
  await assert.rejects(readTelemetry({}), (error) => {
    assert.ok(error instanceof TelemetryReadError)
    assert.equal(error.kind, "timeout")
    assert.equal(error.attempts, 1)
    return true
  })
  assert.ok(Date.now() - startedAt < 1000)
  assert.equal(probe.calls.length, 1)
})

test("telemetry host: API key adds a bearer header", async () => {
  const probe = fixtureRequest()
  await read({
    baseUrl: BASE,
    request: probe.request,
    apiKey: "sk-test"
  })
  for (const header of probe.headers) {
    assert.equal(header.Authorization, "Bearer sk-test")
  }
})

test("telemetry host: default base URL and historical speed fallback", async () => {
  const probe = fixtureRequest({
    activity: {
      active_models: {
        ...activityPayload.active_models,
        models: [{ id: "local-a", active_requests: 0, waiting_requests: 0, generating: [] }],
        total_active_requests: 0
      }
    }
  })
  const snapshot = await read({ request: probe.request })

  assert.equal(snapshot.source, DEFAULT_OMLX_BASE_URL)
  assert.equal(snapshot.observedTps, 42.5)
  assert.equal(snapshot.observedTpsSource, "historical")
})
