import assert from "node:assert/strict"
import { test } from "node:test"
import {
  BELOW_FLOOR_REPROBE_MS,
  createOmlxTelemetry,
  DEFAULT_OMLX_BASE_URL,
  PROBE_MAX_TOKENS,
  PROBE_PROMPT,
  SPEED_SAMPLE_TTL_MS,
  TelemetryReadError
} from "./telemetry.js"
import * as telemetryProbe from "./telemetry.js"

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
    memoryMaxBytes: 100 * GB,
    // F-37-48: the engine's soft limit is the guard the Models page shows.
    memorySoftBytes: snapshot.activity.memorySoftBytes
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

// --- Run 36 (DEC-36-06/07, R-36-07): speed samples and the probe runner. ---
// These tests were written before the implementation (red first). The probe
// module is reached through the namespace so a missing export fails the new
// tests rather than the whole file at import time.

const TTL_MS = SPEED_SAMPLE_TTL_MS
const REPROBE_MS = BELOW_FLOOR_REPROBE_MS
const SPEED_START = "2026-12-04T10:00:00.000Z"

const speedClock = (startIso = SPEED_START) => {
  let ms = new Date(startIso).getTime()
  return {
    now: () => new Date(ms),
    advance: (deltaMs) => {
      ms += deltaMs
    },
    iso: () => new Date(ms).toISOString()
  }
}

const probeFixture = (options = {}) => {
  const calls = []
  const request = async (url, init) => {
    calls.push({ url, init })
    if (options.fail === "network") throw new Error("connect ECONNREFUSED")
    if (options.fail === "hang") return new Promise(() => {})
    if (options.clock !== undefined && options.completedMs !== undefined) {
      options.clock.advance(options.completedMs)
    }
    return {
      status: options.status ?? 200,
      text:
        options.raw !== undefined
          ? options.raw
          : JSON.stringify({
              choices: [{ message: { content: options.text ?? "pong" } }],
              usage: { completion_tokens: options.tokens ?? 9 }
            })
    }
  }
  return { request, calls }
}

test("speed samples: a sample carries tps, source and a timestamp", () => {
  const clock = speedClock()
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })

  assert.equal(telemetryProbe.SPEED_SAMPLE_TTL_MS, TTL_MS)
  assert.equal(telemetryProbe.BELOW_FLOOR_REPROBE_MS, REPROBE_MS)
  assert.deepEqual(telemetryProbe.SPEED_SOURCES, ["measured", "probe", "unknown"])

  const probed = samples.record({ modelId: "local-a", tps: 64.5, source: "probe", at: clock.now() })
  assert.equal(probed.at, SPEED_START)
  assert.equal(probed.tps, 64.5)
  assert.equal(probed.source, "probe")
  assert.equal(probed.error, null)

  const measured = samples.record({ modelId: "local-b", tps: 51.2, source: "measured", at: clock.now() })
  assert.equal(measured.source, "measured")

  const unknown = samples.record({
    modelId: "local-c",
    tps: null,
    source: "unknown",
    error: { kind: "timeout", message: "probe timed out after 20000ms" },
    at: clock.now()
  })
  assert.equal(unknown.tps, null)
  assert.equal(unknown.error.kind, "timeout")

  const view = samples.sampleFor("local-a")
  assert.equal(view.modelId, "local-a")
  assert.equal(view.tps, 64.5)
  assert.equal(view.source, "probe")
  assert.equal(view.ageMs, 0)
  assert.equal(view.expired, false)
  assert.equal(samples.latest("local-a").tps, 64.5)
  assert.equal(samples.sampleFor("local-missing"), null)
  assert.equal(samples.latest("local-missing"), null)
})

// R-37-02: the engine's historical average (source "measured") is polluted by
// prefill and short requests; it must not overwrite a fresh direct probe.
test("speed samples: an engine average never overwrites a fresh probe sample", () => {
  const clock = speedClock()
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })

  samples.record({ modelId: "local-a", tps: 127.5, source: "probe", at: clock.now() })
  const afterMeasured = samples.record({ modelId: "local-a", tps: 13.9, source: "measured", at: clock.now() })
  assert.equal(afterMeasured.tps, 127.5, "the probe wins over the engine average")
  assert.equal(afterMeasured.source, "probe")
  assert.equal(samples.sampleFor("local-a").tps, 127.5)

  // An expired probe no longer blocks the engine average from filling in.
  clock.advance(TTL_MS + 1000)
  const afterExpiry = samples.record({ modelId: "local-a", tps: 13.9, source: "measured", at: clock.now() })
  assert.equal(afterExpiry.tps, 13.9, "once the probe expires the engine average is used")
  assert.equal(afterExpiry.source, "measured")
})

// DEC-37-06 (Owner): the engine's own measure gates the floor; a probe is the
// recovery signal for a below-floor model. Both are evidence the model is at
// least that fast, so a fresh reading is never lowered by a weaker one.
test("speed samples: a fresh reading is never lowered by a weaker or failed one", () => {
  const clock = speedClock()
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })

  samples.record({ modelId: "local-a", tps: 60, source: "measured", at: clock.now() })
  const lowered = samples.record({ modelId: "local-a", tps: 12, source: "probe", at: clock.now() })
  assert.equal(lowered.tps, 60, "a probe does not lower the engine's fresh reading")
  assert.equal(lowered.source, "measured")

  samples.record({ modelId: "local-b", tps: 13.9, source: "measured", at: clock.now() })
  const recovered = samples.record({ modelId: "local-b", tps: 127, source: "probe", at: clock.now() })
  assert.equal(recovered.tps, 127, "a probe shows recovery above a stale engine average")
  assert.equal(recovered.source, "probe")

  const failed = samples.record({ modelId: "local-b", tps: null, source: "unknown", error: { kind: "timeout", message: "x" }, at: clock.now() })
  assert.equal(failed.tps, 127, "a failed probe does not null a fresh good reading")
})

// DEC-37-07: the engine's lagging average must never suppress the boot probe -
// a sweep fills the probe gap even when a "measured" sample already exists.
test("speed prober: a boot sweep probes over an engine-only sample", async () => {
  const clock = speedClock()
  const probed = []
  const prober = telemetryProbe.createSpeedProber({
    now: clock.now,
    probe: async (modelId) => { probed.push(modelId); return { ok: true, sample: { tps: 120, at: clock.now() } } }
  })
  prober.samples.measured("local-a", 13.9, clock.now())
  await prober.sweep(["local-a"])
  assert.deepEqual(probed, ["local-a"], "an engine-only sample does not skip the probe")
  assert.equal(prober.sampleFor("local-a").tps, 120, "the probe replaces the lagging average")
})

// F-37-02 (decisive): the prober is created with baseUrl/apiKey but the default
// probe path dropped them and fell back to DEFAULT_OMLX_BASE_URL (port 8000, no
// auth), so the host's sweep probed a dead port and oMLX total_requests never
// moved. The default probe must honour the configured endpoint and key.
test("speed prober: the default probe targets the configured baseUrl with the api key", async () => {
  const calls = []
  const headers = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    calls.push(String(url))
    headers.push(init?.headers ?? {})
    return {
      status: 200,
      body: undefined,
      text: async () => JSON.stringify({ choices: [{ message: { content: "pong" } }], usage: { completion_tokens: 1 } })
    }
  }
  try {
    const prober = telemetryProbe.createSpeedProber({ baseUrl: "http://127.0.0.1:11238", apiKey: "sk-redacted" })
    const result = await prober.sweep(["local-a"])
    assert.deepEqual(result.probed, ["local-a"], "the boot sweep probes the local model")
    assert.equal(calls.length, 1)
    assert.equal(calls[0], "http://127.0.0.1:11238/v1/chat/completions", "the probe targets the configured endpoint, not the 8000 default")
    assert.equal(headers[0].Authorization, "Bearer sk-redacted", "the probe carries the configured api key")
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("speed samples: an expired sample is unknown and cannot skip a model", () => {
  const clock = speedClock()
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  samples.record({ modelId: "local-a", tps: 64.5, source: "measured", at: clock.now() })

  clock.advance(TTL_MS - 1)
  const fresh = samples.sampleFor("local-a")
  assert.equal(fresh.tps, 64.5)
  assert.equal(fresh.source, "measured")
  assert.equal(fresh.expired, false)

  clock.advance(1)
  const expired = samples.sampleFor("local-a")
  assert.equal(expired.expired, true)
  assert.equal(expired.tps, null, "an expired sample cannot be used to skip a model")
  assert.equal(expired.source, "unknown")
  // The raw reading stays available as evidence; only the gate view expires.
  assert.equal(samples.latest("local-a").tps, 64.5)
})

test("speed samples: only a below-floor model is due for a re-probe", () => {
  const clock = speedClock()
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  samples.record({ modelId: "local-below", tps: 30, source: "measured", at: clock.now() })
  samples.record({ modelId: "local-ok", tps: 70, source: "measured", at: clock.now() })
  samples.record({
    modelId: "local-unknown",
    tps: null,
    source: "unknown",
    error: { kind: "network", message: "engine offline" },
    at: clock.now()
  })

  const models = ["local-below", "local-ok", "local-unknown"]
  clock.advance(REPROBE_MS - 1)
  assert.deepEqual(samples.dueForBelowFloorReprobe(models, 50), [])

  clock.advance(1)
  assert.deepEqual(samples.dueForBelowFloorReprobe(models, 50), ["local-below"])
  // A per-model floor is accepted, so a role floor can be passed through.
  assert.deepEqual(samples.dueForBelowFloorReprobe(["local-ok"], () => 80), ["local-ok"])
})

test("speed probe: a tiny timed generation records measured tps with source probe", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, tokens: 9, completedMs: 500, text: "pong" })
  const probe = telemetryProbe.createModelProbe({
    baseUrl: BASE,
    request: fixture.request,
    now: clock.now
  })

  const result = await probe.probeModel("local-a")

  assert.equal(result.ok, true)
  assert.equal(result.sample.modelId, "local-a")
  assert.equal(result.sample.source, "probe")
  assert.equal(result.sample.tps, 18, "9 tokens over 0.5s is 18 tps")
  assert.equal(result.sample.tokens, 9)
  assert.equal(result.sample.at, "2026-12-04T10:00:00.500Z")
  assert.equal(result.sample.error, null)

  assert.equal(fixture.calls.length, 1)
  const call = fixture.calls[0]
  assert.equal(call.url, BASE + "/v1/chat/completions")
  assert.equal(call.init.method, "POST")
  assert.equal(call.init.headers["Content-Type"], "application/json")
  const payload = JSON.parse(call.init.body)
  assert.equal(payload.model, "local-a")
  assert.equal(payload.max_tokens, telemetryProbe.PROBE_MAX_TOKENS)
  // DEC-37-13: a few-token completion is too short to measure decode speed, so the
  // probe asks for a run of tokens (still a small, bounded generation).
  assert.ok(payload.max_tokens >= 32 && payload.max_tokens <= 128, "a probe is a small bounded generation")
  assert.equal(payload.stream, true, "a probe streams by default so decode time can be measured")
  assert.equal(payload.stream_options.include_usage, true)
  assert.equal(payload.messages.length, 1)
  assert.equal(typeof payload.messages[0].content, "string")
})

test("speed probe: the chat base tolerates a trailing /v1 or /admin and sends the api key", async () => {
  const fixture = probeFixture({ tokens: 4, completedMs: 1000 })
  const probe = telemetryProbe.createModelProbe({
    baseUrl: BASE + "/admin/api",
    apiKey: "sk-test",
    request: fixture.request
  })
  await probe.probeModel("local-a")
  assert.equal(fixture.calls[0].url, BASE + "/v1/chat/completions")
  assert.equal(fixture.calls[0].init.headers.Authorization, "Bearer sk-test")

  const v1Fixture = probeFixture({ tokens: 4, completedMs: 1000 })
  const v1Probe = telemetryProbe.createModelProbe({
    baseUrl: BASE + "/v1/",
    request: v1Fixture.request
  })
  await v1Probe.probeModel("local-a")
  assert.equal(v1Fixture.calls[0].url, BASE + "/v1/chat/completions")
})

test("speed probe: a probe is bounded and reports a typed timeout", async () => {
  const fixture = probeFixture({ fail: "hang" })
  const probe = telemetryProbe.createModelProbe({
    baseUrl: BASE,
    request: fixture.request,
    timeoutMs: 10
  })

  const startedAt = Date.now()
  const result = await probe.probeModel("local-a")
  assert.equal(result.ok, false)
  assert.equal(result.error.kind, "timeout")
  assert.ok(Date.now() - startedAt < 1000)
})

test("speed probe: an HTTP failure or an unreadable body is a typed error", async () => {
  const httpFixture = probeFixture({ status: 503, raw: "engine overloaded" })
  const httpProbe = telemetryProbe.createModelProbe({
    baseUrl: BASE,
    request: httpFixture.request
  })
  const httpResult = await httpProbe.probeModel("local-a")
  assert.equal(httpResult.ok, false)
  assert.equal(httpResult.error.kind, "http")
  assert.equal(httpResult.error.status, 503)

  const parseFixture = probeFixture({ raw: "not-json" })
  const parseProbe = telemetryProbe.createModelProbe({
    baseUrl: BASE,
    request: parseFixture.request
  })
  const parseResult = await parseProbe.probeModel("local-a")
  assert.equal(parseResult.ok, false)
  assert.equal(parseResult.error.kind, "parse")

  const networkFixture = probeFixture({ fail: "network" })
  const networkProbe = telemetryProbe.createModelProbe({
    baseUrl: BASE,
    request: networkFixture.request
  })
  const networkResult = await networkProbe.probeModel("local-a")
  assert.equal(networkResult.ok, false)
  assert.equal(networkResult.error.kind, "network")
})

// --- Run 37 (F-37-02): the probe measures decode-only throughput. ---

test("speed probe: streaming measures decode time and ignores prefill delay", async () => {
  const clock = speedClock()
  // A fake SSE stream: 0.5s of prefill/connect overhead before the first token,
  // then 9 tokens decode in a 40ms window. Decode-only math reads 225 tps while
  // total-time math would read 9 / 0.54s = 16.7 tps.
  const stream = (async function* () {
    clock.advance(500)
    yield 'data: {"choices":[{"index":0,"delta":{"content":"p"},"finish_reason":null}]}\n\n'
    clock.advance(20)
    yield 'data: {"choices":[{"index":0,"delta":{"content":"ong"},"finish_reason":null}]}\n\n'
    clock.advance(20)
    yield 'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"completion_tokens":9}}\n\n'
    yield "data: [DONE]\n\n"
  })()
  const calls = []
  const request = async (url, init) => {
    calls.push({ url, init })
    return { status: 200, stream }
  }
  const probe = telemetryProbe.createModelProbe({ baseUrl: BASE, request, now: clock.now })

  const result = await probe.probeModel("local-a")

  assert.equal(result.ok, true)
  assert.equal(result.sample.source, "probe")
  assert.equal(result.sample.tps, 225, "9 tokens over a 40ms decode window is 225 tps")
  assert.ok(result.sample.tps > 9 / (540 / 1000), "decode time is used, not total wall time")
  assert.equal(result.sample.tokens, 9)
  assert.equal(result.sample.elapsedMs, 40, "elapsedMs is the decode window, not total time")
  assert.equal(result.sample.at, "2026-12-04T10:00:00.540Z")

  assert.equal(calls.length, 1)
  const payload = JSON.parse(calls[0].init.body)
  assert.equal(payload.stream, true)
  assert.equal(payload.stream_options.include_usage, true)
  assert.equal(payload.max_tokens, telemetryProbe.PROBE_MAX_TOKENS)
})

test("speed probe: the decode window starts at the first reasoning delta", async () => {
  const clock = speedClock()
  // A reasoning model streams delta.reasoning_content before any delta.content,
  // and usage.completion_tokens counts those reasoning tokens. The window must
  // start at the reasoning delta so the floor reflects the full generation.
  const stream = (async function* () {
    clock.advance(100)
    yield 'data: {"choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}\n\n'
    clock.advance(200)
    yield 'data: {"choices":[{"index":0,"delta":{"reasoning_content":"The"},"finish_reason":null}]}\n\n'
    clock.advance(30)
    yield 'data: {"choices":[{"index":0,"delta":{"content":"pong"},"finish_reason":null}]}\n\n'
    clock.advance(30)
    yield 'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"completion_tokens":30}}\n\n'
    yield "data: [DONE]\n\n"
  })()
  const request = async () => ({ status: 200, stream })
  const probe = telemetryProbe.createModelProbe({ baseUrl: BASE, request, now: clock.now })

  const result = await probe.probeModel("local-a")

  assert.equal(result.ok, true)
  // Reasoning starts at 300ms and finish lands at 360ms: a 60ms window over 30
  // tokens reads 500 tps. Starting at the content delta (330ms) would read 1000.
  assert.equal(result.sample.elapsedMs, 60, "window covers reasoning, not just content")
  assert.equal(result.sample.tps, 500)
  assert.ok(result.sample.tps < 30 / (30 / 1000), "tps reflects the full generation, not content-only")
  assert.equal(result.sample.tokens, 30)
  assert.equal(result.sample.at, "2026-12-04T10:00:00.360Z")
})

test("speed probe: a streamed non-SSE body falls back to total-time measurement", async () => {
  const clock = speedClock()
  // A server that ignored stream:true and sent a plain JSON body over the stream.
  const stream = (async function* () {
    clock.advance(500)
    yield JSON.stringify({ choices: [{ message: { content: "pong" } }], usage: { completion_tokens: 9 } })
  })()
  const request = async () => ({ status: 200, stream })
  const probe = telemetryProbe.createModelProbe({ baseUrl: BASE, request, now: clock.now })

  const result = await probe.probeModel("local-a")

  assert.equal(result.ok, true)
  assert.equal(result.sample.tps, 18, "non-SSE falls back to total time: 9 tokens over 0.5s")
  assert.equal(result.sample.tokens, 9)
  assert.equal(result.sample.elapsedMs, 500)
  assert.equal(result.sample.source, "probe")
})

test("speed prober: a timed-out probe records an unknown sample with a timeout error", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, fail: "hang" })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now, timeoutMs: 10 }
  })

  const result = await speeds.sweep(["local-a"])
  assert.deepEqual(result.probed, ["local-a"], "a timeout never stops the sweep")
  const failed = speeds.sampleFor("local-a")
  assert.equal(failed.tps, null)
  assert.equal(failed.source, "unknown")
  assert.equal(failed.error.kind, "timeout")
})

test("speed prober: a catalogue sweep probes every local model without a sample, never a remote one", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, tokens: 9, completedMs: 500 })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  // DEC-37-07: a PROBE sample fills the gap; an engine-only "measured" one does not.
  samples.record({ modelId: "local-b", tps: 70, source: "probe", at: clock.now() })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now },
    isLocalModel: (id) => id.startsWith("local-")
  })

  const boot = await speeds.sweep(["local-a", "local-b", "remote-x"])
  assert.deepEqual(boot.probed, ["local-a"])
  assert.equal(fixture.calls.length, 1)
  assert.equal(speeds.sampleFor("local-a").source, "probe")
  assert.equal(speeds.sampleFor("local-a").tps, 18)
  assert.equal(speeds.sampleFor("local-b").source, "probe")
  assert.equal(boot.skipped.find((entry) => entry.modelId === "remote-x").reason, "remote")
  assert.equal(boot.skipped.find((entry) => entry.modelId === "local-b").reason, "has a probe sample")

  // A catalogue change sweeps only the model that has no sample yet.
  const changed = await speeds.sweep(["local-a", "local-c"])
  assert.deepEqual(changed.probed, ["local-c"])
  assert.equal(fixture.calls.length, 2)
})

test("speed prober: a failed probe records an unknown sample with the error and the sweep continues", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, fail: "network" })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now }
  })

  const result = await speeds.sweep(["local-a", "local-b"])
  assert.deepEqual(result.probed, ["local-a", "local-b"], "one failed probe never stops the sweep")
  assert.equal(fixture.calls.length, 2)
  const failed = speeds.sampleFor("local-a")
  assert.equal(failed.tps, null)
  assert.equal(failed.source, "unknown")
  assert.equal(failed.error.kind, "network")
  assert.equal(speeds.sampleFor("local-b").source, "unknown")
})

test("speed prober: reading a sample never probes and a model that already has one is not probed again", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  // A probe sample is the gap being filled (DEC-37-07); a measured-only model is probed.
  samples.record({ modelId: "local-a", tps: 60, source: "probe", at: clock.now() })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now }
  })

  assert.equal(speeds.sampleFor("local-a").tps, 60)
  assert.equal(speeds.latest("local-a").source, "probe")
  assert.equal(speeds.sampleFor("local-missing"), null)
  assert.equal(fixture.calls.length, 0, "a decision read never waits on a probe")

  await speeds.sweep(["local-a"])
  assert.equal(fixture.calls.length, 0)
})

test("speed prober: a below-floor model is re-probed after one interval, and an expired sample is refreshed", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, tokens: 60, completedMs: 600 })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  samples.record({ modelId: "local-a", tps: 30, source: "measured", at: clock.now() })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now }
  })

  clock.advance(REPROBE_MS / 2)
  const early = await speeds.reprobeBelowFloor(["local-a"], 50)
  assert.deepEqual(early.probed, [])
  assert.equal(fixture.calls.length, 0)

  clock.advance(REPROBE_MS / 2)
  const due = await speeds.reprobeBelowFloor(["local-a"], 50)
  assert.deepEqual(due.probed, ["local-a"])
  assert.equal(fixture.calls.length, 1)
  const refreshed = speeds.sampleFor("local-a")
  assert.equal(refreshed.tps, 100, "60 tokens over 0.6s is 100 tps")
  assert.equal(refreshed.source, "probe")

  // The recovered model is preferred again, and an expired above-floor sample
  // is unknown rather than silently re-probed.
  clock.advance(TTL_MS + 60 * 1000)
  const expired = speeds.sampleFor("local-a")
  assert.equal(expired.expired, true)
  assert.equal(expired.tps, null)
  assert.equal(expired.source, "unknown")
  const after = await speeds.reprobeBelowFloor(["local-a"], 50)
  assert.deepEqual(after.probed, [])
  assert.equal(fixture.calls.length, 1)
})

// --- Run 37 (DEC-37-07): refresh probe samples before the TTL expires. ---
// The engine's averaged speed is a lagging indicator. If a probe sample is left
// to age out at SPEED_SAMPLE_TTL_MS, the engine average then fills the slot as
// "measured" (below floor) and routing falls back to remote until the ten-minute
// below-floor re-probe recovers it - a sawtooth. refreshAged re-probes any
// sample older than a staleness (here half the TTL) so a fresh decode reading
// exists before the sample can expire.

test("speed prober: refreshAged re-probes a sample older than staleMs and records a new probe sample", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, tokens: 60, completedMs: 600 })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  // The engine's lagging average is the slot-filler this fix removes.
  samples.record({ modelId: "local-a", tps: 13.9, source: "measured", at: clock.now() })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now }
  })

  const staleMs = TTL_MS / 2
  clock.advance(staleMs)
  const result = await speeds.refreshAged(["local-a"], staleMs)

  assert.deepEqual(result.probed, ["local-a"], "a stale reading is refreshed")
  assert.equal(fixture.calls.length, 1)
  const refreshed = speeds.sampleFor("local-a")
  assert.equal(refreshed.source, "probe", "the refresh writes a decode reading, not the engine average")
  assert.equal(refreshed.tps, 100, "60 tokens over 0.6s is 100 tps")
  assert.equal(refreshed.expired, false)
})

test("speed prober: refreshAged leaves a fresh sample alone", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, tokens: 60, completedMs: 600 })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  samples.record({ modelId: "local-a", tps: 13.9, source: "measured", at: clock.now() })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now }
  })

  const staleMs = TTL_MS / 2
  clock.advance(staleMs - 1)
  const result = await speeds.refreshAged(["local-a"], staleMs)

  assert.deepEqual(result.probed, [])
  assert.equal(fixture.calls.length, 0, "a fresh sample is never re-probed")
  assert.equal(speeds.sampleFor("local-a").tps, 13.9)
})

test("speed prober: an expired probe sample is replaced by refresh, not left for the engine average", async () => {
  const clock = speedClock()
  const fixture = probeFixture({ clock, tokens: 60, completedMs: 600 })
  const samples = telemetryProbe.createSpeedSamples({ now: clock.now })
  samples.record({ modelId: "local-a", tps: 127, source: "probe", at: clock.now() })
  const speeds = telemetryProbe.createSpeedProber({
    samples,
    probe: { baseUrl: BASE, request: fixture.request, now: clock.now }
  })

  // The sample ages past the TTL and expires: the gate view reads unknown, and
  // the engine's lagging average would normally fill the slot next.
  clock.advance(TTL_MS + 1000)
  assert.equal(speeds.sampleFor("local-a").expired, true)
  assert.equal(speeds.sampleFor("local-a").tps, null)

  // refreshAged re-probes the expired reading and records a fresh probe sample,
  // so the engine average is never left to fill the gap.
  const result = await speeds.refreshAged(["local-a"], TTL_MS / 2)
  assert.deepEqual(result.probed, ["local-a"])
  const refreshed = speeds.sampleFor("local-a")
  assert.equal(refreshed.source, "probe")
  assert.equal(refreshed.tps, 100)
  assert.equal(refreshed.expired, false)
})

test("speed prober: probing is refused outside the local catalogue", async () => {
  const fixture = probeFixture({ clock: speedClock() })
  const speeds = telemetryProbe.createSpeedProber({
    samples: telemetryProbe.createSpeedSamples({ now: speedClock().now }),
    probe: { baseUrl: BASE, request: fixture.request },
    isLocalModel: (id) => id.startsWith("local-")
  })

  const result = await speeds.sweep(["remote-a", "remote-b"])
  assert.deepEqual(result.probed, [])
  assert.deepEqual(
    result.skipped.map((entry) => entry.reason),
    ["remote", "remote"]
  )
  assert.equal(fixture.calls.length, 0)

  const explicit = await speeds.sweep([{ id: "local-a", local: false }])
  assert.deepEqual(explicit.probed, [])
  assert.equal(fixture.calls.length, 0)
})
