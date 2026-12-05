import assert from "node:assert/strict"
import { test } from "node:test"
import { snapshotFromSource, createSnapshotReader, checkSnapshot } from "./snapshot.js"
import { createOmlxTelemetry } from "../telemetry.js"
import { createOmlxSource } from "./omlx.js"
import { createMlxServeSource } from "./mlx-serve.js"

// Run 39 slice 3: the host snapshot is built ONLY from the active source's
// contract reads, keeps the telemetry snapshot's key set, and never fabricates
// a number for what a source cannot report (DEC-39-01/03).

const GB = 1024 ** 3

// --- (a) the real telemetry snapshot, for the key-set comparison -----------
// buildSnapshot is private to telemetry.js, so the shape is produced by the
// real builder through its public factory with recorded admin payloads.

const FETCHED_AT = new Date("2026-11-27T09:00:00.000Z")

const telemetryPayloads = {
  stats: {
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
  },
  activity: {
    active_models: {
      models: [{ id: "local-a", active_requests: 1, waiting_requests: 0, is_loading: false, generating: [{ tokens_per_second: 64.5 }] }],
      model_memory_used: 40 * GB,
      model_memory_max: 100 * GB,
      memory_pressure: { enabled: true, current_bytes: 40 * GB, soft_bytes: 85 * GB, hard_bytes: 95 * GB, pressure_level: "ok" },
      total_active_requests: 1,
      total_waiting_requests: 0
    }
  },
  models: {
    models: [
      { id: "local-a", loaded: true, is_loading: false, is_default: true, source_type: "local", actual_size: 38.6 * GB, model_context_length: 262144 },
      { id: "local-b", loaded: true, is_loading: false, is_default: false, source_type: "local", pinned: true, estimated_size: 22.4 * GB, model_context_length: 131072 }
    ]
  },
  device: { chip_name: "Apple M3 Ultra", chip_variant: "", memory_gb: 512, gpu_cores: 80, owner_hash: "owner-hash" },
  globalSettings: { scheduler: { max_concurrent_requests: 8 } }
}

const pathFixture = (url) => {
  const path = String(url)
  if (path.endsWith("/admin/api/stats")) return telemetryPayloads.stats
  if (path.endsWith("/admin/api/activity")) return telemetryPayloads.activity
  if (path.endsWith("/admin/api/models")) return telemetryPayloads.models
  if (path.endsWith("/admin/api/device-info")) return telemetryPayloads.device
  if (path.endsWith("/admin/api/global-settings")) return telemetryPayloads.globalSettings
  throw new Error("unexpected URL " + url)
}

const readTelemetrySnapshot = () =>
  createOmlxTelemetry({
    baseUrl: "http://127.0.0.1:8000",
    request: async (url) => ({ status: 200, text: JSON.stringify(pathFixture(url)) }),
    now: () => FETCHED_AT
  })({})

// A minimal but well-formed source for the shape comparison.
const fullSource = {
  kind: "omlx",
  catalogue: async () => [{ id: "local-a", aliases: [], contextWindow: 262144 }],
  contract: async () => ({ contextWindow: 262144, concurrency: 8, modelAlias: "local-a" }),
  activity: async () => ({ processing: 1, waiting: 0, contextWindow: null }),
  memory: async () => ({ usedBytes: 40 * GB, maxBytes: 100 * GB, pressure: "ok", unavailable: null }),
  speedOf: () => ({ generationTps: null, promptTps: null, completionTokens: null, promptTokens: null }),
  health: async () => ({ status: "healthy", httpStatus: 200, latencyMs: 1 })
}

test("snapshot: the key set matches the telemetry snapshot exactly", async () => {
  const telemetry = await readTelemetrySnapshot()
  const snapshot = await snapshotFromSource(fullSource)

  assert.deepEqual(Object.keys(snapshot), Object.keys(telemetry), "top-level keys are identical")
  assert.deepEqual(Object.keys(snapshot.stats), Object.keys(telemetry.stats), "stats keys are identical")
  assert.deepEqual(Object.keys(snapshot.activity), Object.keys(telemetry.activity), "activity keys are identical")
  assert.deepEqual(Object.keys(snapshot.device), Object.keys(telemetry.device), "device keys are identical")
  assert.equal(snapshot.models.length > 0, true)
  assert.deepEqual(
    Object.keys(snapshot.models[0]),
    Object.keys(telemetry.models[0]),
    "model entry keys are identical"
  )
})

// --- (b) mlx-serve values come through, unknowns are null, never zero ------

const mlxSnapshotFixture = async () => {
  const source = createMlxServeSource({
    getConnection: () => ({ kind: "mlx-serve", endpoint: "http://127.0.0.1:8080", apiKey: "" }),
    fetchImpl: async (url) => {
      const path = String(url).replace("http://127.0.0.1:8080", "")
      const body =
        path === "/v1/models" ? { data: [{ id: "models/qwen2.5-7b.gguf", aliases: [], architecture: { context_length: 32768 } }] }
          : path === "/props" ? { total_slots: 1, model_alias: "models/qwen2.5-7b.gguf", default_generation_settings: { n_ctx: 32768 } }
            : path === "/slots" ? [{ id: 0, n_ctx: 32768, is_processing: true }]
              : null
      return { ok: true, status: path === "/metrics.json" ? 501 : 200, json: async () => body }
    }
  })
  return snapshotFromSource(source, { now: () => FETCHED_AT.getTime() })
}

test("snapshot: mlx-serve values come through and unknowns stay null, never zero", async () => {
  const snapshot = await mlxSnapshotFixture()

  assert.equal(snapshot.source, "mlx-serve")
  assert.equal(snapshot.fetchedAt, FETCHED_AT.toISOString())
  assert.deepEqual(snapshot.residentModels, ["models/qwen2.5-7b.gguf"])
  assert.equal(snapshot.models[0].contextLength, 32768, "the served window comes from the contract read")
  assert.equal(snapshot.models[0].preferred, true)
  assert.equal(snapshot.preferredModel, "models/qwen2.5-7b.gguf")
  assert.equal(snapshot.engineMax, 1, "the slot ceiling comes from /props")
  assert.equal(snapshot.activity.activeRequests, 1)

  // Everything mlx-serve cannot report is null — never 0, never fabricated.
  // The mlx-serve source reports waiting: null (no queue read exists); the
  // snapshot must not coerce that null into a measured 0.
  assert.equal(snapshot.activity.waitingRequests, null, "no waiting queue is unknown, not zero")
  assert.equal(snapshot.activity.memoryUsedBytes, null, "no --metrics is unknown, not zero")
  assert.equal(snapshot.activity.memoryMaxBytes, null, "no --metrics is unknown, not zero")
  assert.equal(snapshot.activity.memorySoftBytes, null)
  assert.equal(snapshot.pressureLevel, null, "no pressure reading is unknown, not ok")
  assert.equal(snapshot.headroomRatio, null, "unknown headroom is null, never 1")
  assert.equal(snapshot.models[0].pinned, null, "no source reports pinning, so it is null, not false")
  assert.equal(snapshot.models[0].sizeBytes, null)
  assert.equal(snapshot.models[0].tps, null)
  assert.deepEqual(snapshot.stats, {
    avgGenerationTps: null,
    avgPrefillTps: null,
    totalRequests: null,
    totalCachedTokens: null,
    cacheEfficiency: null,
    uptimeSeconds: null
  })
  assert.deepEqual(snapshot.device, { chipName: null, memoryGb: null, gpuCores: null })
})

// --- oMLX through the same shape: the values the source CAN report ---------

const omlxSnapshotFixture = async () => {
  const source = createOmlxSource({
    getConnection: () => ({ kind: "omlx", endpoint: "http://127.0.0.1:11238", apiKey: "" }),
    fetchImpl: async (url) => {
      const path = String(url).replace("http://127.0.0.1:11238", "")
      const body =
        path === "/v1/models" ? { data: [{ id: "Qwen4-35B-A3B-oQ4e-mtp" }, { id: "Inkling-2-Mini-oQ8-mtp" }] }
          : path === "/admin/api/models"
            ? {
                models: [
                  { id: "Qwen4-35B-A3B-oQ4e-mtp", model_context_length: 262144, pinned: false, is_default: true },
                  { id: "Inkling-2-Mini-oQ8-mtp", model_context_length: 131072, pinned: true, is_default: false }
                ]
              }
            : path === "/admin/api/global-settings" ? { engineMax: 16 }
              : path === "/admin/api/activity"
                ? {
                    total_active_requests: 2,
                    total_waiting_requests: 1,
                    model_memory_used: 51_200_000_000,
                    model_memory_max: 230_000_000_000,
                    memory_pressure: { pressure_level: "ok", current_bytes: 1, soft_bytes: 2, hard_bytes: 3 }
                  }
                : {}
      return { ok: true, status: 200, json: async () => body }
    }
  })
  return snapshotFromSource(source)
}

test("snapshot: an oMLX source fills the same shape with what it can report", async () => {
  const snapshot = await omlxSnapshotFixture()

  assert.equal(snapshot.source, "omlx")
  assert.deepEqual(snapshot.residentModels, ["Qwen4-35B-A3B-oQ4e-mtp", "Inkling-2-Mini-oQ8-mtp"])
  // oMLX's contract names the default non-pinned model as preferred (a pinned
  // model is a resident, not automatically the default).
  assert.equal(snapshot.preferredModel, "Qwen4-35B-A3B-oQ4e-mtp", "oMLX's default model is its preferred")
  assert.equal(snapshot.models.find((m) => m.id === "Qwen4-35B-A3B-oQ4e-mtp").preferred, true)
  assert.equal(snapshot.models.find((m) => m.id === "Inkling-2-Mini-oQ8-mtp").preferred, false)
  assert.equal(snapshot.models.find((m) => m.id === "Qwen4-35B-A3B-oQ4e-mtp").contextLength, 262144)
  assert.equal(snapshot.engineMax, 16)
  assert.equal(snapshot.activity.activeRequests, 2)
  assert.equal(snapshot.activity.waitingRequests, 1, "oMLX has a waiting queue")
  assert.equal(snapshot.pressureLevel, "ok")
  assert.equal(snapshot.activity.memoryUsedBytes, 51_200_000_000)
  assert.equal(snapshot.activity.memoryMaxBytes, 230_000_000_000)
  assert.ok(Math.abs(snapshot.headroomRatio - (230_000_000_000 - 51_200_000_000) / 230_000_000_000) < 1e-9)
  assert.equal(snapshot.activity.memorySoftBytes, null, "no source read carries the soft limit")
})

// --- (c) failed reads never throw: full shape, nulls ------------------------

const throwingSource = {
  kind: "mlx-serve",
  catalogue: async () => { throw new Error("catalogue down") },
  contract: async () => { throw new Error("props down") },
  activity: async () => { throw new Error("slots down") },
  memory: async () => { throw new Error("metrics down") }
}

test("snapshot: a source whose reads all throw still returns the full shape with nulls", async () => {
  const telemetry = await readTelemetrySnapshot()
  const snapshot = await snapshotFromSource(throwingSource)

  assert.deepEqual(Object.keys(snapshot), Object.keys(telemetry), "the key set survives a total read failure")
  assert.equal(snapshot.source, "mlx-serve")
  assert.equal(typeof snapshot.fetchedAt, "string")
  assert.deepEqual(snapshot.residentModels, [])
  assert.deepEqual(snapshot.models, [])
  assert.equal(snapshot.preferredModel, null)
  assert.equal(snapshot.engineMax, null)
  assert.equal(snapshot.pressureLevel, null)
  assert.equal(snapshot.headroomRatio, null)
  assert.equal(snapshot.observedTps, null)
  assert.equal(snapshot.observedTpsSource, null)
  for (const field of ["activeRequests", "waitingRequests", "memoryUsedBytes", "memoryMaxBytes", "memorySoftBytes"]) {
    assert.equal(snapshot.activity[field], null, field + " is null after a failed read")
  }
  for (const field of Object.keys(snapshot.stats)) assert.equal(snapshot.stats[field], null)
  for (const field of Object.keys(snapshot.device)) assert.equal(snapshot.device[field], null)
})

test("snapshot: missing read members and a null source never throw", async () => {
  const telemetry = await readTelemetrySnapshot()
  const partial = { kind: "mlx-serve", catalogue: async () => [{ id: "only-one" }] }
  const snapshot = await snapshotFromSource(partial)
  assert.deepEqual(Object.keys(snapshot), Object.keys(telemetry), "the key set survives missing reads")
  assert.deepEqual(snapshot.residentModels, ["only-one"])
  assert.equal(snapshot.models[0].contextLength, null, "a catalogue entry without a window stays null")
  assert.equal(snapshot.engineMax, null)

  const broken = await snapshotFromSource(null)
  assert.equal(broken.source, null)
  assert.deepEqual(broken.residentModels, [])
  assert.equal(broken.headroomRatio, null)
})

// --- (d) headroomRatio: null when the ceiling is unknown, real when known ---

test("snapshot: headroomRatio is null when the memory maximum is unknown", async () => {
  const usedOnly = {
    kind: "omlx",
    catalogue: async () => [],
    contract: async () => ({ contextWindow: null, concurrency: null, modelAlias: null }),
    activity: async () => ({ processing: null, waiting: null, contextWindow: null }),
    memory: async () => ({ usedBytes: 40 * GB, maxBytes: null, pressure: null, unavailable: "no ceiling" })
  }
  const snapshot = await snapshotFromSource(usedOnly)
  assert.equal(snapshot.headroomRatio, null, "a used figure with no ceiling must not read as headroom")

  const known = await snapshotFromSource({
    ...usedOnly,
    memory: async () => ({ usedBytes: 40 * GB, maxBytes: 100 * GB, pressure: "ok", unavailable: null })
  })
  assert.equal(known.headroomRatio, 0.6, "both ends known give the real ratio")

  const zeroMax = await snapshotFromSource({
    ...usedOnly,
    memory: async () => ({ usedBytes: 0, maxBytes: 0, pressure: null, unavailable: null })
  })
  assert.equal(zeroMax.headroomRatio, null, "a zero ceiling is not a measurement")
})

// --- observedTps belongs to the speed store, never to a source read --------

test("snapshot: observedTps stays null even when the source can report speed", async () => {
  const fast = {
    ...fullSource,
    speedOf: () => ({ generationTps: 192.15, promptTps: 900.5, completionTokens: 192, promptTokens: 100 })
  }
  const snapshot = await snapshotFromSource(fast)
  assert.equal(snapshot.observedTps, null, "the speed sample store owns speed evidence (DEC-37-09/10)")
  assert.equal(snapshot.observedTpsSource, null)
  assert.equal(snapshot.models[0].tps, null, "per-model tps also belongs to the store")
})

// --- pressureLevel: only ok|soft|hard, else null ----------------------------

test("snapshot: pressureLevel is ok, soft or hard — anything else is null", async () => {
  const base = {
    kind: "omlx",
    catalogue: async () => [],
    contract: async () => ({ contextWindow: null, concurrency: null, modelAlias: null }),
    activity: async () => ({ processing: null, waiting: null, contextWindow: null }),
    memory: async () => ({ usedBytes: null, maxBytes: null, pressure: null, unavailable: null })
  }
  for (const level of ["ok", "soft", "hard"]) {
    const snapshot = await snapshotFromSource({
      ...base,
      memory: async () => ({ usedBytes: null, maxBytes: null, pressure: level, unavailable: null })
    })
    assert.equal(snapshot.pressureLevel, level)
  }
  const weird = await snapshotFromSource({
    ...base,
    memory: async () => ({ usedBytes: null, maxBytes: null, pressure: "catastrophic", unavailable: null })
  })
  assert.equal(weird.pressureLevel, null, "an unrecognised pressure is unknown, not a level")
})

// --- the host reader factory and the shape audit ---------------------------

test("snapshot: createSnapshotReader returns the telemetry reader shape", async () => {
  const read = createSnapshotReader(fullSource, { now: () => FETCHED_AT.getTime() })
  assert.equal(typeof read, "function", "the factory returns a reader")

  const snapshot = await read({ signal: undefined })
  assert.equal(snapshot.source, "omlx")
  assert.equal(snapshot.fetchedAt, FETCHED_AT.toISOString())
  assert.deepEqual(checkSnapshot(snapshot), [], "the reader's snapshot audits clean")

  const again = await read()
  assert.equal(again.fetchedAt, snapshot.fetchedAt, "the reader is repeatable and takes no argument")
})

test("snapshot: checkSnapshot audits both engine kinds clean and names broken keys", async () => {
  const mlx = await mlxSnapshotFixture()
  assert.deepEqual(checkSnapshot(mlx), [], "a complete mlx-serve snapshot audits clean")
  const omlx = await omlxSnapshotFixture()
  assert.deepEqual(checkSnapshot(omlx), [], "a complete oMLX snapshot audits clean")

  const missing = { ...mlx }
  delete missing.fetchedAt
  delete missing.source
  const missingKeys = checkSnapshot(missing)
  assert.ok(missingKeys.some((p) => p.includes("fetchedAt: missing key")), "names a missing key: " + missingKeys.join("; "))
  assert.ok(missingKeys.some((p) => p.includes("source: missing key")))

  const broken = { ...omlx, pressureLevel: "catastrophic", engineMax: "16", models: [{ id: "x" }] }
  const typed = checkSnapshot(broken)
  assert.ok(typed.some((p) => p.includes("pressureLevel")), "names a wrongly typed pressureLevel: " + typed.join("; "))
  assert.ok(typed.some((p) => p.includes("engineMax")), "names a wrongly typed engineMax")
  assert.ok(typed.some((p) => p.includes("models[0].preferred")), "names a wrongly typed model field")

  // observedTps is owned by the speed store: a filled value is a shape drift.
  assert.ok(checkSnapshot({ ...mlx, observedTps: 42 }).some((p) => p.includes("observedTps")))
  assert.ok(checkSnapshot(null).length > 0, "a non-object is never complete")
})
