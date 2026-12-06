import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const testDataDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "router-evidence-"))
import { test } from "node:test"
import { apply } from "./index.js"
import {
  AUTH_HEADER,
  EVIDENCE_ROUTES,
  GATE_DESCRIPTIONS,
  ROUTE_AUTH_LIMITATION,
  createEvidenceAdapter,
  createRouterRoutes
} from "./evidence.js"
import {
  decodeEvidence,
  decodeHealth,
  decodeModelsPayload,
  decodeRoutingPayload,
  decodeActivityPayload,
  decodeEnginePayload
} from "../../domain/src/evidence.ts"
import { defaultSettings } from "./settings-store.js"

const NOW = () => new Date("2026-11-27T09:00:05.000Z")
const READ_AT = Date.parse("2026-11-27T09:00:00.000Z")

const policy = () => ({
  floorTps: 50,
  mainModel: { provider: "deepseek-official", model: "local-a", label: "local-a" },
  advisoryModel: "gpt-6.1-sol",
  rev: 1
})

const snapshot = () => ({
  fetchedAt: "2026-11-27T09:00:00.000Z",
  source: "http://127.0.0.1:8000",
  observedTps: 64.5,
  observedTpsSource: "live",
  headroomRatio: 0.6,
  pressureLevel: "ok",
  residentModels: ["local-a", "local-b"],
  preferredModel: "local-a",
  stats: {
    avgGenerationTps: 42.5,
    avgPrefillTps: 120.5,
    totalRequests: 10,
    totalCachedTokens: 200,
    cacheEfficiency: 20,
    uptimeSeconds: 3600
  },
  activity: { activeRequests: 1, waitingRequests: 0, memoryUsedBytes: 40, memoryMaxBytes: 100 },
  device: { chipName: "Apple M3 Ultra", memoryGb: 512, gpuCores: 80 }
})

const row = (id, overrides = {}) => ({
  id,
  requestId: "req-" + id,
  omlxRequestId: null,
  agentId: "session-1",
  decision: "local",
  model: "local-a",
  reason: "local model is fast enough",
  contextTokens: 0,
  floorTps: 50,
  latencyMs: 12,
  at: "2026-11-27T09:00:01.000Z",
  gate: "floor",
  policyRev: 1,
  turn: 1,
  step: 1,
  applied: true,
  surface: "agent/status",
  ...overrides
})

const runtime = (rows = [], state = policy()) => ({
  get: () => state,
  list: () => ({ rows })
})

const cache = (options = {}) => {
  let snapshotValue = options.snapshot === undefined ? snapshot() : options.snapshot
  let errorValue = options.error ?? null
  const readAtValue = options.readAt === undefined ? READ_AT : options.readAt
  return {
    snapshot: () => snapshotValue,
    readAt: () => readAtValue,
    error: () => errorValue,
    setSnapshot: (value) => {
      snapshotValue = value
    },
    setError: (value) => {
      errorValue = value
    }
  }
}

const engineInfo = (overrides = {}) => ({
  kind: "omlx",
  label: "oMLX",
  version: "0.8.3",
  endpoint: "127.0.0.1:8000/admin/api",
  authKind: "bearer",
  keyPresent: true,
  keyHint: "••••••••••",
  source: "config",
  ...overrides
})

const adapter = (options = {}) => {
  const backend = { kind: "omlx", baseUrl: "http://127.0.0.1:8000", ...options.backend }
  return createEvidenceAdapter({
    runtime: options.runtime ?? runtime(options.rows ?? [row("a")]),
    backend,
    cache: options.cache === undefined ? cache(options) : options.cache,
    now: options.now ?? NOW,
    cacheMaxAgeMs: options.cacheMaxAgeMs ?? 10_000,
    buildId: options.buildId,
    engine: engineInfo(options.engine),
    probe: options.probe,
    getModelCapabilities: options.getModelCapabilities,
    // Run 34 (DEC-34-13): the Overview reads the settings document from the
    // same projection it already loads, so the Roles page and the Overview can
    // never disagree about the four role seats.
    getSettings: options.getSettings,
    getRemoteModels: options.getRemoteModels ?? (() => [{ provider: "deepseek-official", model: "deepseek-v4-pro", role: "main", label: "deepseek-v4-pro" }])
  })
}

const fakeRes = () => ({
  statusCode: undefined,
  headers: undefined,
  body: undefined,
  ended: false,
  writeHead(status, headers) {
    this.statusCode = status
    this.headers = { ...headers }
  },
  end(body) {
    this.body = body ?? ""
    this.ended = true
  }
})

const invoke = async (route, request) => {
  const res = fakeRes()
  await route.handler(request, res)
  return res
}

test("evidence routes: exact read-only paths and the auth limitation are declared", () => {
  assert.deepEqual(EVIDENCE_ROUTES, {
    health: "/api/router/health",
    models: "/api/router/models",
    routing: "/api/router/routing",
    activity: "/api/router/activity",
    engine: "/api/router/engine",
    overview: "/api/router/overview",
    telemetry: "/api/router/telemetry",
    settings: "/api/router/settings"
  })
  assert.equal(AUTH_HEADER, "x-router-auth")
  assert.match(ROUTE_AUTH_LIMITATION, /registers no authentication/)
  const routes = createRouterRoutes(adapter())
  assert.deepEqual(
    routes.map((route) => [route.kind, route.path]),
    [
      ["exact", "/api/router/health"],
      ["exact", "/api/router/models"],
      ["exact", "/api/router/routing"],
      ["exact", "/api/router/activity"],
      ["exact", "/api/router/engine"],
      ["exact", "/api/router/overview"],
      ["exact", "/api/router/settings"]
    ]
  )
})

test("evidence adapter: one model decodes and no backend endpoint crosses the boundary", () => {
  const model = adapter().evidence()
  const decoded = decodeEvidence(model)
  assert.equal(decoded.policy.rev, 1)
  assert.equal(decoded.ledger.rows.length, 1)
  assert.equal(decoded.telemetry.snapshot.source, undefined)
  assert.equal(decoded.telemetry.snapshot.preferredModel, "local-a")
  assert.equal(decoded.staleAt, "2026-11-27T09:00:10.000Z")
  assert.equal(decoded.telemetry.readAt, "2026-11-27T09:00:00.000Z")
  assert.equal(JSON.stringify(decoded).includes("127.0.0.1"), false)
  assert.equal(JSON.stringify(decoded).includes("/admin/api"), false)
})

test("evidence adapter: models, routing and activity payloads decode as one contract", () => {
  const host = adapter({ rows: [row("b", { decision: "remote", gate: "floor" }), row("a")] })

  const models = decodeModelsPayload(host.models())
  assert.equal(models.kind, "models")
  assert.equal(models.backend.kind, "omlx")
  assert.equal(models.view.status, "ready")
  assert.equal(models.view.selectedModel, "local-a")
  assert.deepEqual(
    models.view.residents.map((resident) => [resident.id, resident.preferred, resident.selected]),
    [
      ["local-a", true, true],
      ["local-b", false, false]
    ]
  )
  assert.equal(models.view.kpis.observedTps, 64.5)
  // S2 contract fields
  assert.deepEqual(models.view.pool, { models: 2, residents: 2, remote: 1 })
  assert.equal(models.view.selected, "local-a")
  assert.equal(models.view.pressure, "ok")
  assert.equal(models.view.staleAt, models.evidence.staleAt)
  assert.deepEqual(
    models.view.models.map((entry) => [entry.id, entry.local, entry.selected]),
    [
      ["local-a", true, true],
      ["local-b", true, false],
      ["deepseek-v4-pro", false, false]
    ]
  )

  const routing = decodeRoutingPayload(host.routing())
  assert.equal(routing.kind, "routing")
  assert.deepEqual(routing.view.gates, ["residency", "headroom", "floor", "fallback"])
  assert.equal(routing.view.current.id, "b")
  assert.equal(routing.view.current.decision, "remote")
  assert.equal(routing.view.policyRev, 1)
  assert.deepEqual(routing.view.counts, { local: 1, remote: 1, total: 2 })
  // S3 contract fields
  assert.deepEqual(
    routing.view.order.map((entry) => [entry.n, entry.name, entry.source]),
    [
      [1, "residency", "adapter"],
      [2, "headroom", "adapter"],
      [3, "floor", "derived"],
      [4, "fallback", "router"]
    ]
  )
  assert.deepEqual(
    routing.view.escapes.map((entry) => entry.gate),
    ["residency", "headroom", "floor", "fallback"]
  )
  assert.equal(routing.view.order[3].description, "the next model in this role's chain")
  assert.equal(routing.view.limits.floorTps, 50)
  assert.equal(routing.view.policy.mainModel, "local-a")
  assert.equal("subagentScope" in routing.view.policy, false)
  assert.equal("mainScope" in routing.view.policy, false)
  assert.deepEqual(routing.view.pinned, [])

  const activity = decodeActivityPayload(host.activity())
  assert.equal(activity.kind, "activity")
  assert.equal(activity.view.nextCursor, null)
  // S4 contract fields
  assert.equal(activity.view.rows.length, 2)
  assert.deepEqual(activity.view.joined, { total: 2, linked: 0, missing: 2 })
  assert.deepEqual(activity.view.kpis, {
    total: 2,
    local: 1,
    remote: 1,
    applied: 2,
    lastAt: "2026-11-27T09:00:01.000Z"
  })
})

// Run 36 F-36-V2: the current decision the Routing page renders carries the
// binding ceiling the row was judged against; a legacy row reads null.
test("evidence adapter: the current decision view carries the concurrency ceiling, null when absent", () => {
  const atCeiling = adapter({ rows: [row("ceiling", { gate: "headroom", activeLocalSessions: 5, concurrencyCeiling: 5 })] })
  assert.equal(atCeiling.routing().view.current.concurrencyCeiling, 5)
  const unbounded = adapter({ rows: [row("unbounded")] })
  assert.equal(unbounded.routing().view.current.concurrencyCeiling, null, "a row without a ceiling reads null")
})

// Run 26: the evidence contract is the {provider, model, label} struct; only the
// routing view keeps the display string. A host that regresses to the pre-Run-23
// string still looks fine to the view but fails the client's schema decode, so
// pin both representations here.
test("host evidence: policy.mainModel is the {provider, model, label} struct in evidence", () => {
  const body = adapter({ rows: [] }).routing()
  const routing = decodeRoutingPayload(body)
  assert.deepEqual(routing.evidence.policy.mainModel, {
    provider: "deepseek-official",
    model: "local-a",
    label: "local-a"
  })
  assert.equal(routing.view.policy.mainModel, "local-a")
})

test("evidence adapter: health decodes and reports telemetry state", () => {
  const health = decodeHealth(adapter({ rows: [row("a")] }).health())
  assert.equal(health.ok, true)
  assert.equal(health.name, "router")
  assert.equal(health.backend.kind, "omlx")
  assert.equal(health.policyRev, 1)
  assert.equal(health.ledgerRows, 1)
  assert.equal(health.telemetry, "ok")
  assert.equal(health.staleAt, "2026-11-27T09:00:10.000Z")
})

test("health includes buildId when the adapter is given one and omits it otherwise", () => {
  const withId = decodeHealth(adapter({ buildId: "abc123" }).health())
  assert.equal(withId.buildId, "abc123")
  const withoutId = decodeHealth(adapter().health())
  assert.equal(withoutId.buildId, undefined)
})

test("evidence adapter: a stale snapshot keeps data and moves staleAt into the past", () => {
  const host = adapter({
    readAt: Date.parse("2026-11-27T08:59:00.000Z"),
    rows: []
  })
  const models = decodeModelsPayload(host.models())
  assert.equal(models.view.status, "stale")
  assert.equal(models.evidence.telemetry.snapshot === null, false)
  assert.equal(host.telemetryState(), "stale")
  assert.equal(host.health().telemetry, "stale")
})

test("evidence adapter: an empty cache yields the empty state, not an error", () => {
  const host = adapter({ snapshot: null, readAt: 0, rows: [] })
  const models = decodeModelsPayload(host.models())
  assert.equal(models.evidence.telemetry.snapshot, null)
  assert.equal(models.evidence.telemetry.error, null)
  assert.equal(models.view.status, "empty")
  assert.equal(models.view.kpis, null)
  assert.equal(host.health().telemetry, "empty")
  assert.equal(decodeRoutingPayload(host.routing()).view.current, null)
})

test("evidence adapter: a telemetry failure decodes and redacts the backend endpoint", () => {
  const failure = Object.assign(new Error("oMLX http://127.0.0.1:8000/admin/api/stats timed out after 1500ms"), {
    kind: "timeout",
    status: null,
    retryable: true
  })
  const host = adapter({ snapshot: null, error: failure, readAt: 0, rows: [] })
  const payload = host.models()
  const decoded = decodeModelsPayload(payload)
  assert.equal(decoded.evidence.telemetry.error.kind, "timeout")
  assert.equal(decoded.evidence.telemetry.error.retryable, true)
  assert.equal(decoded.evidence.telemetry.error.status, null)
  assert.equal(decoded.view.status, "error")
  assert.equal(host.health().telemetry, "error")
  assert.equal(JSON.stringify(payload).includes("127.0.0.1"), false)
  assert.equal(JSON.stringify(payload).includes("http://"), false)
})

test("evidence adapter: a malformed cached snapshot becomes a validation error", () => {
  const host = adapter({ snapshot: { fetchedAt: "x" }, readAt: READ_AT })
  const decoded = decodeModelsPayload(host.models())
  assert.equal(decoded.evidence.telemetry.snapshot, null)
  assert.equal(decoded.evidence.telemetry.error.kind, "validation")
})

test("evidence adapter: it never reads the backend itself", () => {
  let reads = 0
  const backend = {
    kind: "omlx",
    read: async () => {
      reads += 1
      return snapshot()
    }
  }
  const host = adapter({ backend })
  host.evidence()
  host.health()
  host.models()
  host.routing()
  host.activity()
  assert.equal(reads, 0)
})

test("evidence adapter: the engine payload decodes and exposes no API key", () => {
    const host = adapter({ rows: [row("a")] })
    const decoded = decodeEnginePayload(host.engine())
    assert.equal(decoded.kind, "engine")
    assert.equal(decoded.adapter.kind, "omlx")
    assert.equal(decoded.adapter.version, "0.8.3")
    assert.deepEqual(
      decoded.adapter.adapters.map((entry) => [entry.id, entry.current, entry.enabled]),
      [
        ["omlx", true, true],
        ["mtplx", false, false],
        ["mlx-serve", false, false]
      ]
    )
    assert.equal(decoded.connection.endpoint, "127.0.0.1:8000/admin/api")
    assert.equal(decoded.connection.authKind, "bearer")
    assert.equal(decoded.connection.keyPresent, true)
    assert.equal(decoded.connection.keyHint, "••••••••••")
    assert.equal(decoded.health.status, "healthy")
    assert.equal(decoded.health.httpStatus, 200)
    assert.deepEqual(
      decoded.models.map((model) => [model.id, model.default, model.loaded]),
      [
        ["local-a", true, true],
        ["local-b", false, true]
      ]
    )
    assert.deepEqual(decoded.discovery, { discovered: 2, resident: 2 })
    assert.equal(decoded.config.writable, true)
    assert.equal(JSON.stringify(decoded).includes("sk-"), false)
  })

test("evidence adapter: engine health reports an unreachable adapter", () => {
  const failure = Object.assign(new Error("oMLX http://127.0.0.1:8000/admin/api/models timed out"), {
    kind: "timeout",
    status: null,
    retryable: true
  })
  const decoded = decodeEnginePayload(
    adapter({ snapshot: null, error: failure, readAt: 0, rows: [] }).engine()
  )
  assert.equal(decoded.health.status, "unreachable")
  assert.equal(decoded.health.message.includes("127.0.0.1"), false)
  assert.deepEqual(decoded.models, [])
  assert.deepEqual(decoded.discovery, { discovered: 0, resident: 0 })
})

test("evidence routes: the engine route probes only with ?probe=1", async () => {
  let probes = 0
  const routes = createRouterRoutes(
    adapter({
      probe: async () => {
        probes += 1
      }
    })
  )
  const engine = routes.find((route) => route.path === EVIDENCE_ROUTES.engine)
  const idle = await invoke(engine, { method: "GET", headers: {}, url: "/api/router/engine" })
  assert.equal(idle.statusCode, 200)
  assert.equal(probes, 0)
  decodeEnginePayload(JSON.parse(idle.body))

  const probed = await invoke(engine, {
    method: "GET",
    headers: {},
    url: "/api/router/engine?probe=1"
  })
  assert.equal(probed.statusCode, 200)
  assert.equal(probes, 1)
  decodeEnginePayload(JSON.parse(probed.body))
})

test("evidence adapter: an invalid policy falls back to the initial policy", () => {
  const host = adapter({ runtime: runtime([], { subagentScope: "localOnly" }) })
  const decoded = decodeEvidence(host.evidence())
  assert.equal(decoded.policy.floorTps, 50)
  assert.equal(decoded.policy.rev, 1)
  assert.equal("subagentScope" in decoded.policy, false)
  assert.equal("mainScope" in decoded.policy, false)
})

test("evidence adapter: the gate descriptions are the four gates and Fallback names the role chain", () => {
  assert.deepEqual(Object.keys(GATE_DESCRIPTIONS).sort(), ["fallback", "floor", "headroom", "residency"])
  assert.equal(GATE_DESCRIPTIONS.fallback, "the next model in this role's chain")
  for (const description of Object.values(GATE_DESCRIPTIONS)) {
    assert.equal(/scope/i.test(description), false)
  }
})

test("evidence adapter: a legacy gate:'scope' row still renders and decodes", () => {
  const host = adapter({ rows: [row("legacy", { gate: "scope" })] })
  const routing = decodeRoutingPayload(host.routing())
  assert.equal(routing.view.current.gate, "scope", "the old row keeps its recorded gate")
  assert.deepEqual(routing.view.gates, ["residency", "headroom", "floor", "fallback"], "the order stays the current four")
})

test("evidence routes: GET answers JSON with no-store and unauthenticated label", async () => {
  const routes = createRouterRoutes(adapter())
  for (const route of routes) {
    const res = await invoke(route, { method: "GET", headers: {} })
    assert.equal(res.statusCode, 200)
    assert.equal(res.headers["content-type"], "application/json; charset=utf-8")
    assert.equal(res.headers["cache-control"], "no-store")
    assert.equal(res.headers[AUTH_HEADER], "unauthenticated")
    assert.equal(res.ended, true)
    if (route.path === EVIDENCE_ROUTES.health) decodeHealth(JSON.parse(res.body))
    if (route.path === EVIDENCE_ROUTES.models) decodeModelsPayload(JSON.parse(res.body))
    if (route.path === EVIDENCE_ROUTES.routing) decodeRoutingPayload(JSON.parse(res.body))
    if (route.path === EVIDENCE_ROUTES.activity) decodeActivityPayload(JSON.parse(res.body))
    if (route.path === EVIDENCE_ROUTES.engine) decodeEnginePayload(JSON.parse(res.body))
  }
})

test("evidence routes: HEAD keeps headers and sends no body", async () => {
  const route = createRouterRoutes(adapter()).find((candidate) => candidate.path === EVIDENCE_ROUTES.models)
  const res = await invoke(route, { method: "HEAD", headers: {} })
  assert.equal(res.statusCode, 200)
  assert.equal(res.body, "")
  assert.equal(Number(res.headers["content-length"]) > 0, true)
})

test("evidence routes: non-GET/HEAD is 405 with Allow, before authentication", async () => {
  let authorized = 0
  const routes = createRouterRoutes(adapter(), {
    authorize: () => {
      authorized += 1
      return 401
    },
    authLabel: () => "connection"
  })
  const res = await invoke(routes[0], { method: "POST", headers: {} })
  assert.equal(res.statusCode, 405)
  assert.equal(res.headers.allow, "GET, HEAD")
  assert.equal(authorized, 0)
})

test("evidence routes: Connection rejection is enforced with its status", async () => {
  const routes = createRouterRoutes(adapter(), {
    authorize: () => 401,
    authLabel: () => "connection"
  })
  const unauthorized = await invoke(routes[1], { method: "GET", headers: {} })
  assert.equal(unauthorized.statusCode, 401)
  assert.equal(unauthorized.body, "unauthorized")
  assert.equal(unauthorized.headers[AUTH_HEADER], "connection")

  const forbidden = createRouterRoutes(adapter(), {
    authorize: () => 403,
    authLabel: () => "connection"
  })
  const res = await invoke(forbidden[1], { method: "GET", headers: {} })
  assert.equal(res.statusCode, 403)
  assert.equal(res.body, "forbidden")
})

test("evidence routes: a throwing authorize fails closed", async () => {
  const routes = createRouterRoutes(adapter(), {
    authorize: () => {
      throw new Error("boom")
    }
  })
  assert.equal((await invoke(routes[0], { method: "GET", headers: {} })).statusCode, 403)
})

test("evidence routes: a throwing payload builder answers 500 JSON", async () => {
  const broken = {
    health: () => {
      throw new Error("boom")
    },
    models: () => {
      throw new Error("boom")
    },
    routing: () => {
      throw new Error("boom")
    },
    activity: () => {
      throw new Error("boom")
    },
    engine: () => {
      throw new Error("boom")
    }
  }
  const routes = createRouterRoutes(broken)
  const res = await invoke(routes[0], { method: "GET", headers: {} })
  assert.equal(res.statusCode, 500)
  assert.deepEqual(JSON.parse(res.body), {
    ok: false,
    error: { kind: "internal", message: "evidence unavailable" }
  })
})

const toolContext = (agents = new Map(), services = new Map()) => {
  const tools = []
  const injected = []
  const warnings = []
  const ctx = {
    tools: {
      register: (definition) => {
        tools.push(definition)
      }
    },
    agents: { get: (sessionId) => agents.get(sessionId) },
    get: (name) => services.get(name),
    on: () => {},
    effect: () => {},
    logger: { warn: (message) => warnings.push(message) },
    inject: (deps, callback) => {
      injected.push({ deps, callback })
      return { then: () => undefined, dispose: () => undefined }
    }
  }
  return { ctx, tools, injected, warnings, agents }
}

const webContext = (routes, connection) => {
  const labels = []
  const webCtx = {
    webServer: {
      register: (route) => {
        routes.push(route)
        return () => {
          const index = routes.indexOf(route)
          if (index >= 0) routes.splice(index, 1)
        }
      }
    },
    effect: (callback, label) => {
      labels.push(label)
      return callback()
    },
    get: (name) => (name === "connection" ? connection : undefined)
  }
  return { webCtx, labels }
}

test("host plugin: injects webServer and mounts the nine exact routes", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(),
    telemetry: async () => snapshot(),
    telemetrySnapshot: snapshot(),
    poll: false,
    now: NOW
  })

  assert.equal(ROUTE_AUTH_LIMITATION.length > 0, true)
  assert.equal(injected.length, 1)
  assert.deepEqual(injected[0].deps, ["webServer"])

  const routes = []
  const labels = []
  const connection = {
    requestRejection: (request) => (request.headers["x-test-reject"] === "401" ? 401 : undefined)
  }
  const { webCtx } = webContext(routes, connection)
  webCtx.effect = (callback, label) => {
    labels.push(label)
    return callback()
  }
  injected[0].callback(webCtx)

  assert.deepEqual(
    routes.map((route) => [route.kind, route.path]),
    [
      ["exact", "/api/router/health"],
      ["exact", "/api/router/models"],
      ["exact", "/api/router/routing"],
      ["exact", "/api/router/activity"],
      ["exact", "/api/router/engine"],
      ["exact", "/api/router/overview"],
      ["exact", "/api/router/settings"],
      ["exact", "/api/router/session-routing"],
      ["exact", "/api/router/policy"],
      ["exact", "/api/router/settings/pages"],
      ["exact", "/api/router/engine-provider"]
    ]
  )
  assert.deepEqual(labels, [
    "router: /api/router/health",
    "router: /api/router/models",
    "router: /api/router/routing",
    "router: /api/router/activity",
    "router: /api/router/engine",
    "router: /api/router/overview",
    "router: /api/router/settings",
    // F-37-51: the sessions refresh effect sits between the route registrations.
    "router.sessions()",
    "router: /api/router/session-routing",
    "router: /api/router/policy",
    "router: /api/router/settings/pages",
    "router: /api/router/engine-provider"
  ])

  const models = routes.find((route) => route.path === EVIDENCE_ROUTES.models)
  const ok = await invoke(models, { method: "GET", headers: {} })
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.headers[AUTH_HEADER], "connection")
  decodeModelsPayload(JSON.parse(ok.body))

  const rejected = await invoke(models, { method: "GET", headers: { "x-test-reject": "401" } })
  assert.equal(rejected.statusCode, 401)
  assert.equal(rejected.body, "unauthorized")
})

test("host plugin: GET /api/router/overview returns the S1 projection with an ETag", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/overview")

  const res = await invoke(route, { method: "GET", headers: {} })
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.floorTps, 50)
  // The policy's mainModel is a {provider, model, label} struct or null — never a
  // bare label string (Run 23). A fresh store round-trips as null.
  assert.equal(body.policy.mainModel, null)
  assert.equal(body.headroom.used, snapshot().activity.activeRequests)
  assert.equal(typeof body.headroom.atFloor, "number")
  // P2: the engine status Meter's data rides the same projection.
  assert.equal(body.engineTps, 64.5)
  assert.equal(body.engineTpsSource, "live")
  assert.equal(body.headroomRatio, 0.6)
  assert.ok(Array.isArray(body.recent))
  assert.match(res.headers.etag, /^".+"$/)

  const cached = await invoke(route, { method: "GET", headers: { "if-none-match": res.headers.etag } })
  assert.equal(cached.statusCode, 304)
})

test("host plugin: overview emits the mainModel struct after a policy write", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const policyRoute = routes.find((candidate) => candidate.path === "/api/router/policy")
  const overviewRoute = routes.find((candidate) => candidate.path === "/api/router/overview")

  const before = JSON.parse((await invoke(policyRoute, { method: "GET", headers: {} })).body).policy
  const ref = { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }
  const wrote = await invoke(policyRoute, {
    method: "POST",
    headers: {},
    body: { expectedRev: before.rev, patch: { mainModel: ref } }
  })
  assert.equal(wrote.statusCode, 200)

  const res = await invoke(overviewRoute, { method: "GET", headers: {} })
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.deepEqual(body.policy.mainModel, ref)
})

test("evidence adapter: the overview carries the settings document and the engine", () => {
  const settings = { ...defaultSettings(), rev: 4 }
  const host = adapter({ getSettings: () => settings })
  const view = host.overview()
  assert.equal(view.settings.rev, 4, "the Overview reads the document, not a second copy")
  assert.equal(view.settings.roles.l1.model, "deepseek-flash")
  assert.equal(view.engine.kind, "omlx")
  assert.equal(view.engine.label, "oMLX")
  assert.equal(view.engine.endpoint, "http://127.0.0.1:8000")
  assert.equal(adapter().overview().settings, null, "a host without a settings source says so")
})

test("overview route: a settings write invalidates the cached projection", async () => {
  let settings = { ...defaultSettings(), rev: 1 }
  const host = adapter({ getSettings: () => settings })
  const routes = createRouterRoutes(host)
  const route = routes.find((candidate) => candidate.path === "/api/router/overview")
  const first = await invoke(route, { method: "GET", headers: {} })
  assert.equal(JSON.parse(first.body).settings.rev, 1)
  settings = {
    ...settings,
    rev: 2,
    roles: { ...settings.roles, l1: { ...settings.roles.l1, model: "deepseek-v4-pro" } }
  }
  const second = await invoke(route, { method: "GET", headers: {} })
  assert.equal(second.statusCode, 200)
  assert.equal(
    JSON.parse(second.body).settings.roles.l1.model,
    "deepseek-v4-pro",
    "the 10s projection cache follows the settings rev, so a save is visible on the next read"
  )
  assert.notEqual(second.headers.etag, first.headers.etag)
})

test("host plugin: GET /api/router/settings returns the S5 defaults", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/settings")

  const res = await invoke(route, { method: "GET", headers: {} })
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.endpoint, "http://127.0.0.1:8000")
  assert.ok(typeof body.ledgerDir === "string" && body.ledgerDir.length > 0)
  assert.equal(body.pollSeconds, 2)
  assert.equal(body.advisory, false)
  assert.equal(body.version, 1)
})

test("host plugin: PUT /api/router/settings applies with If-Match and rejects a stale version", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/settings")

  const ok = await invoke(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { pollSeconds: 5, advisory: true }
  })
  assert.equal(ok.statusCode, 200)
  const updated = JSON.parse(ok.body)
  assert.equal(updated.pollSeconds, 5)
  assert.equal(updated.advisory, true)
  assert.equal(updated.version, 2)

  const stale = await invoke(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { pollSeconds: 3 }
  })
  assert.equal(stale.statusCode, 409)
  const current = JSON.parse(stale.body)
  assert.equal(current.version, 2)
  assert.equal(current.pollSeconds, 5)

  const bad = await invoke(route, {
    method: "PUT",
    headers: { "if-match": "2" },
    body: { endpoint: "not-a-url" }
  })
  assert.equal(bad.statusCode, 400)
})

test("host plugin: GET /api/router/policy returns the current policy", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/policy")

  const res = await invoke(route, { method: "GET", headers: {} })
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.policy.floorTps, 50)
  assert.equal(body.policy.rev, 1)
})

test("host plugin: POST /api/router/policy updates floor and main model", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/policy")
  const before = JSON.parse((await invoke(route, { method: "GET", headers: {} })).body).policy

  const res = await invoke(route, {
    method: "POST",
    headers: {},
    body: { expectedRev: before.rev, patch: { floorTps: 30, mainModel: { provider: "deepseek-official", model: "deepseek-flash", label: "deepseek-flash" } } }
  })
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.policy.floorTps, 30)
  assert.deepEqual(body.policy.mainModel, { provider: "deepseek-official", model: "deepseek-flash", label: "deepseek-flash" })
  assert.equal(body.policy.rev, before.rev + 1)
})

test("host plugin: POST /api/router/policy rejects a stale revision", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/policy")

  const res = await invoke(route, { method: "POST", headers: {}, body: { expectedRev: 999, patch: { floorTps: 20 } } })
  assert.equal(res.statusCode, 409)
  const body = JSON.parse(res.body)
  assert.equal(body.conflict, true)
  assert.equal(body.policy.floorTps, 50)
})

test("host plugin: GET /api/router/session-routing reports off by default", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/session-routing")

  const res = await invoke(route, { method: "GET", headers: {}, url: "/api/router/session-routing?sessionId=sess-1" })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(JSON.parse(res.body), { enabled: false, mainModel: null, currentProvider: null, currentModel: null })
})

test("host plugin: POST /api/router/session-routing enables a session and captures its main model", async () => {
  const agents = new Map()
  agents.set("sess-1", { model: { current: () => ({ provider: "deepseek-official", model: "deepseek-flash" }) } })
  const { ctx, injected } = toolContext(agents)
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/session-routing")

  const res = await invoke(route, { method: "POST", headers: {}, body: { sessionId: "sess-1", enabled: true } })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(JSON.parse(res.body), { sessionId: "sess-1", enabled: true, mainModel: "deepseek-flash" })

  const readBack = await invoke(route, { method: "GET", headers: {}, url: "/api/router/session-routing?sessionId=sess-1" })
  assert.deepEqual(JSON.parse(readBack.body), {
    enabled: true,
    mainModel: "deepseek-flash",
    currentProvider: "deepseek-official",
    currentModel: "deepseek-flash"
  })
})

test("host plugin: POST /api/router/session-routing validates sessionId and enabled", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/session-routing")

  const noSession = await invoke(route, { method: "POST", headers: {}, body: { enabled: true } })
  assert.equal(noSession.statusCode, 400)
  assert.equal(JSON.parse(noSession.body).error.field, "sessionId")

  const badEnabled = await invoke(route, { method: "POST", headers: {}, body: { sessionId: "sess-1", enabled: "yes" } })
  assert.equal(badEnabled.statusCode, 400)
  assert.equal(JSON.parse(badEnabled.body).error.field, "enabled")
})

test("host plugin: POST /api/router/engine updates the connection and never echoes the key", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(),
    telemetry: async () => snapshot(),
    telemetrySnapshot: snapshot(),
    poll: false,
    now: NOW
  })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const engine = routes.find((route) => route.path === EVIDENCE_ROUTES.engine)

  const saved = await invoke(engine, {
    method: "POST",
    headers: {},
    body: { endpoint: "http://127.0.0.1:9000", apiKey: "sk-secret-value" }
  })
  assert.equal(saved.statusCode, 200)
  const decoded = decodeEnginePayload(JSON.parse(saved.body))
  assert.equal(decoded.connection.endpoint, "http://127.0.0.1:9000")
  assert.equal(decoded.connection.keyPresent, true)
  assert.equal(decoded.connection.authKind, "bearer")
  assert.equal(JSON.parse(saved.body).connection.apiKey, undefined)
  assert.equal(saved.body.includes("sk-secret-value"), false)
})

test("host plugin: POST /api/router/engine rejects an invalid endpoint and key type", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(),
    telemetry: async () => snapshot(),
    telemetrySnapshot: snapshot(),
    poll: false,
    now: NOW
  })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const engine = routes.find((route) => route.path === EVIDENCE_ROUTES.engine)

  const badEndpoint = await invoke(engine, {
    method: "POST",
    headers: {},
    body: { endpoint: "not a url", apiKey: "" }
  })
  assert.equal(badEndpoint.statusCode, 400)
  assert.deepEqual(JSON.parse(badEndpoint.body), {
    ok: false,
    error: { field: "endpoint", message: "endpoint must be an http(s) URL" }
  })

  const badKey = await invoke(engine, {
    method: "POST",
    headers: {},
    body: { endpoint: "http://127.0.0.1:9000", apiKey: 42 }
  })
  assert.equal(badKey.statusCode, 400)
  assert.deepEqual(JSON.parse(badKey.body), {
    ok: false,
    error: { field: "apiKey", message: "apiKey must be a string" }
  })
})

test("host plugin: does not throw when the host has no webServer service", () => {
  const { ctx, warnings } = toolContext()
  delete ctx.inject
  apply(ctx, { dataDir: testDataDir(),
    telemetry: async () => snapshot(),
    telemetrySnapshot: snapshot(),
    poll: false,
    now: NOW
  })
  assert.equal(
    warnings.some((warning) => /evidence routes not mounted/.test(warning)),
    true
  )
})
test("host plugin: engine connection persists across apply", async () => {
  const dataDir = testDataDir()
  const open = () => {
    const { ctx, injected } = toolContext()
    apply(ctx, {
      dataDir,
      telemetry: async () => snapshot(),
      telemetrySnapshot: snapshot(),
      poll: false,
      now: NOW
    })
    const routes = []
    injected[0].callback(webContext(routes, undefined).webCtx)
    return routes
  }
  const first = open()
  const saved = await invoke(first.find((route) => route.path === EVIDENCE_ROUTES.engine), {
    method: "POST",
    headers: {},
    body: { endpoint: "http://127.0.0.1:9000", apiKey: "sk-persisted-value" }
  })
  assert.equal(saved.statusCode, 200)

  const second = open()
  const settings = await invoke(second.find((route) => route.path === EVIDENCE_ROUTES.settings), {
    method: "GET",
    headers: {}
  })
  const body = JSON.parse(settings.body)
  assert.equal(body.endpoint, "http://127.0.0.1:9000")
})

test("host plugin: ledger rows persist across apply", async () => {
  const dataDir = testDataDir()
  const open = () => {
    const { ctx, tools, injected } = toolContext()
    apply(ctx, {
      dataDir,
      telemetry: async () => snapshot(),
      telemetrySnapshot: snapshot(),
      poll: false,
      now: NOW
    })
    const routes = []
    injected[0].callback(webContext(routes, undefined).webCtx)
    return { tools, routes }
  }
  const first = open()
  const ledger = first.tools.find((tool) => tool.name === "router_ledger")
  const recorded = await ledger.execute({
    action: "record",
    row: {
      id: "persist-row-1",
      requestId: "session:1",
      omlxRequestId: null,
      agentId: null,
      decision: "remote",
      model: "deepseek-flash",
      reason: "persistence test",
      contextTokens: 0,
      floorTps: 30,
      latencyMs: 1,
      at: "2026-11-28T00:00:00.000Z"
    }
  })
  assert.equal(recorded.row.id, "persist-row-1")

  const second = open()
  const activity = await invoke(second.routes.find((route) => route.path === EVIDENCE_ROUTES.activity), {
    method: "GET",
    headers: {}
  })
  const body = JSON.parse(activity.body)
  assert.equal(body.view.rows.length, 1)
  assert.equal(body.view.rows[0].id, "persist-row-1")
})
test("host plugin: per-session auto-routing persists across apply", async () => {
  const dataDir = testDataDir()
  const open = () => {
    const { ctx, injected } = toolContext()
    apply(ctx, {
      dataDir,
      telemetry: async () => snapshot(),
      telemetrySnapshot: snapshot(),
      poll: false,
      now: NOW
    })
    const routes = []
    injected[0].callback(webContext(routes, undefined).webCtx)
    return routes
  }
  const first = open()
  const enabled = await invoke(first.find((route) => route.path === "/api/router/session-routing"), {
    method: "POST",
    headers: {},
    body: { sessionId: "session-persist-a", enabled: true }
  })
  assert.equal(JSON.parse(enabled.body).enabled, true)

  const second = open()
  const read = await invoke(second.find((route) => route.path === "/api/router/session-routing"), {
    method: "GET",
    headers: {},
    url: "/api/router/session-routing?sessionId=session-persist-a"
  })
  assert.equal(JSON.parse(read.body).enabled, true)
})

test("evidence adapter: engine and health carry the capability report", () => {
  const host = adapter({
    getModelCapabilities: () => ({
      models: {},
      report: {
        fetchedAt: 1,
        sources: { models: true, admin: true },
        advertised: 7,
        excluded: [{ id: "x", reason: "no contextWindow from engine metadata" }]
      }
    })
  })
  const engine = decodeEnginePayload(host.engine())
  assert.equal(engine.capabilities.advertised, 7)
  assert.deepEqual(engine.capabilities.sources, { models: true, admin: true })
  assert.equal(engine.capabilities.excluded.length, 1)
  const health = decodeHealth(host.health())
  assert.equal(health.capabilities.advertised, 7)
  assert.equal(health.capabilities.excluded, 1)
})

// Run 37 (F-37-12): the Activity row carries the joined observation values
// (contextTokens from prompt tokens, omlxRequestId from the engine id), and an
// unattributed row keeps 0 / null instead of a guessed value.
test("evidence adapter: the activity row exposes the joined values and never invents them", () => {
  const joined = row("joined", { omlxRequestId: "chatcmpl-b0df6131", contextTokens: 321 })
  const unattributed = row("unattributed", { omlxRequestId: null, contextTokens: 0 })
  const host = adapter({ rows: [joined, unattributed] })
  const activity = host.activity()
  assert.equal(activity.view.rows[0].omlxRequestId, "chatcmpl-b0df6131")
  assert.equal(activity.view.rows[0].contextTokens, 321)
  assert.equal(activity.view.rows[1].omlxRequestId, null)
  assert.equal(activity.view.rows[1].contextTokens, 0)
  assert.deepEqual(activity.view.joined, { total: 2, linked: 1, missing: 1 })
})

// Run 37 F-37-12: a historical ledger row is joined to its recorded request
// observation at read time, so Prefill and the oMLX join survive a restart.
test("evidence adapter: a historical activity row is joined to its request observation", () => {
  const observations = {
    "session-a:1": { engineRequestId: "chatcmpl-b0df6131", promptTokens: 5718, completionTokens: 42 }
  }
  const row = { id: "row-1", requestId: "session-a:1", role: "l2", decision: "local", gate: "floor", applied: true, at: "2026-11-27T09:00:00.000Z", contextTokens: 0, omlxRequestId: null }
  const adapter = createEvidenceAdapter({
    runtime: runtime([row]),
    backend: { kind: "omlx", baseUrl: "http://127.0.0.1:11238" },
    cache: cache(),
    getObservations: (requestId) => observations[requestId] ?? null
  })
  const view = adapter.activity().view
  const joined = view.rows.find((entry) => entry.requestId === "session-a:1")
  assert.ok(joined, "the row is present")
  assert.equal(joined.contextTokens, 5718, "prompt tokens come from the observation")
  assert.equal(joined.omlxRequestId, "chatcmpl-b0df6131", "the engine id is the join")
})

test("evidence adapter: without an observation the joined fields stay unknown", () => {
  const row = { id: "row-1", requestId: "session-a:1", role: "l2", decision: "local", gate: "floor", applied: true, at: "2026-11-27T09:00:00.000Z", contextTokens: 0, omlxRequestId: null }
  const adapter = createEvidenceAdapter({
    runtime: runtime([row]),
    backend: { kind: "omlx", baseUrl: "http://127.0.0.1:11238" },
    cache: cache(),
    getObservations: () => null
  })
  const joined = adapter.activity().view.rows.find((entry) => entry.requestId === "session-a:1")
  assert.equal(joined.contextTokens, 0, "not captured")
  assert.equal(joined.omlxRequestId, null, "join missing")
})

// Run 37 DEC-37-09/14: the Overview's engine meter must read the FRESH speed the
// floor routes on, not the engine's lifetime average.
test("evidence adapter: the overview engine tps prefers the fresh sample over the engine average", () => {
  const adapter = createEvidenceAdapter({
    runtime: runtime([]),
    backend: { kind: "omlx", baseUrl: "http://127.0.0.1:11238" },
    cache: cache(),
    getSpeed: (modelId) => (modelId === snapshot().preferredModel ? { tps: 240.5, source: "probe" } : null)
  })
  const view = adapter.overview()
  const overview = view.view ?? view
  assert.equal(overview.engineTps, 240.5, "the fresh probe reading wins over the average")
  assert.equal(overview.engineTpsSource, "live")
})

test("evidence adapter: without a fresh sample the overview keeps the engine reading", () => {
  const adapter = createEvidenceAdapter({
    runtime: runtime([]),
    backend: { kind: "omlx", baseUrl: "http://127.0.0.1:11238" },
    cache: cache(),
    getSpeed: () => null
  })
  const view = adapter.overview()
  const overview = view.view ?? view
  assert.equal(overview.engineTps, snapshot().observedTps, "the engine reading is the fallback")
})

// Run 37 F-37-47: oMLX often reports NO default model (is_default false for every
// model), so preferredModel is null. The engine status must still show a fresh
// reading instead of falling back to the lifetime average (live: 23.9 tps shown
// while the probe measured 230+).
test("evidence adapter: the engine tps is fresh even when the engine names no default model", () => {
  const noDefault = { ...snapshot(), preferredModel: null, observedTps: 23.9 }
  const adapter = createEvidenceAdapter({
    runtime: runtime([]),
    backend: { kind: "omlx", baseUrl: "http://127.0.0.1:11238" },
    cache: cache({ snapshot: noDefault }),
    getSpeed: (modelId) => ({ tps: modelId === null ? 231.5 : 231.5, source: "probe" })
  })
  const view = adapter.overview()
  const overview = view.view ?? view
  assert.equal(overview.engineTps, 231.5, "a null preferred model still yields the fresh reading")
  assert.equal(overview.engineTpsSource, "live")
})

// F-37-51: the session-routing route answers without a sessionId by listing the
// recent sessions with their routing state, so a page that is not tied to one
// session can show which sessions route (and toggle them through the same store
// the model picker writes).
test("host plugin: GET /api/router/session-routing lists recent sessions with their state", async () => {
  const { ctx, injected } = toolContext()
  apply(ctx, { dataDir: testDataDir(), telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/session-routing")
  assert.ok(route, "the session-routing route is registered")

  const list = await invoke(route, { method: "GET", headers: {} })
  assert.equal(list.statusCode, 200)
  const body = JSON.parse(list.body)
  assert.ok(Array.isArray(body.sessions), "the list is returned")
  assert.ok(body.sessions.length <= 5, "at most five sessions")

  // The toggle itself is covered by the session-routing POST tests; here the point
  // is that the list answers without a sessionId and carries the same state shape.
  for (const entry of body.sessions) {
    assert.equal(typeof entry.id, "string")
    assert.equal(typeof entry.enabled, "boolean")
  }
})

// F-37-52 (Owner): the session list shows the session TITLE, not its backend id.
// DSH keeps the generated title in its session projection cache beside the
// router's data dir; the header carries none.
test("host plugin: the session list resolves the title from the projection cache", async () => {
  const dataDir = testDataDir()
  const cacheDir = path.join(path.dirname(dataDir), "session_projcache", "sessions")
  fs.mkdirSync(cacheDir, { recursive: true })
  fs.writeFileSync(
    path.join(cacheDir, "session-titled.json"),
    JSON.stringify({ record: { rows: { title: { ver: 1, seq: 3, val: "Stateful Language Model Research" } } } })
  )
  fs.writeFileSync(path.join(cacheDir, "session-untitled.json"), JSON.stringify({ record: { rows: {} } }))
  const sessionQuery = {
    listSessions: async () => [
      { header: { id: "session-titled", createdAt: 1796000000000, updatedAt: 1796000000000 }, live: true },
      { header: { id: "session-untitled", createdAt: 1795900000000, updatedAt: 1795900000000 }, live: false }
    ]
  }
  const { ctx, injected } = toolContext(new Map(), new Map([["sessionQuery", sessionQuery]]))
  apply(ctx, { dataDir, telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/session-routing")
  const body = JSON.parse((await invoke(route, { method: "GET", headers: {} })).body)
  const titled = body.sessions.find((entry) => entry.id === "session-titled")
  assert.equal(titled?.title, "Stateful Language Model Research", "the projection cache title is used")
  assert.equal(titled?.live, true, "liveness still comes from the session record")
  const untitled = body.sessions.find((entry) => entry.id === "session-untitled")
  assert.equal(untitled?.title, null, "a session without a title stays null")
})

// F-37-52: the live projection registry is the preferred title source - it needs
// no cache file layout, so a different storage root cannot break it.
test("host plugin: the session list prefers the live projection title", async () => {
  const dataDir = testDataDir()
  const sessionQuery = {
    listSessions: async () => [
      { header: { id: "session-live", createdAt: 1796000000000, updatedAt: 1796000000000 }, live: true }
    ]
  }
  const services = new Map([
    ["sessionQuery", sessionQuery],
    ["sessions", { get: (id) => (id === "session-live" ? { id } : undefined) }],
    ["sessionProjections", { stateOf: (session, key) => (key === "title" ? "Live Title From Registry" : undefined) }]
  ])
  const { ctx, injected } = toolContext(new Map(), services)
  apply(ctx, { dataDir, telemetry: async () => snapshot(), telemetrySnapshot: snapshot(), poll: false, now: NOW })
  const routes = []
  injected[0].callback(webContext(routes, undefined).webCtx)
  const route = routes.find((candidate) => candidate.path === "/api/router/session-routing")
  const body = JSON.parse((await invoke(route, { method: "GET", headers: {} })).body)
  assert.equal(body.sessions[0]?.title, "Live Title From Registry")
  assert.equal(fs.existsSync(path.join(dataDir, "title-misses.jsonl")), false, "a live hit records no miss")
})
