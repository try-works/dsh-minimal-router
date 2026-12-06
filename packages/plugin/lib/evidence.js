// @dsh-local-router/plugin — host evidence adapter and read-only routes.
//
// One backend-agnostic Evidence model (packages/domain/src/evidence.ts) is
// assembled from the in-memory policy runtime, the ledger, and the bounded
// telemetry cache the route application already maintains. The adapter never
// calls a backend: the cache is the only telemetry source, so a route request
// cannot trigger an oMLX read, and the oMLX base URL (`source`) is dropped from
// the snapshot before it crosses the host boundary.
//
// Routes are registered on ctx.webServer (see index.js) as exact, read-only
// handlers under /api/router/*. The web server owns no authentication, so the
// handler calls ctx.connection.requestRejection when the Connection service is
// available; without it the routes are unauthenticated (ROUTE_AUTH_LIMITATION).

import { initialPolicy } from "./host.js"
import { DEFAULT_RANGE, TELEMETRY_RANGES, buildTelemetrySeries } from "./telemetry-series.js"
import { GATES, isPolicy } from "./routing.js"

// Run 36 (R-36-01/15, DEC-36-02/15): the scope gate is gone; the order is the
// four gates and Fallback means the next model in THIS role's configured chain.
export const GATE_DESCRIPTIONS = {
  residency: "a resident local model is loaded",
  headroom: "memory and concurrency headroom is available",
  floor: "predicted local tps clears the floor",
  fallback: "the next model in this role's chain"
}
export const GATE_SOURCES = { residency: "adapter", headroom: "adapter", floor: "derived", fallback: "router" }
const isoFromValue = (value) => {
  if (value === null || value === undefined) return null
  if (typeof value === "string") return value
  if (value instanceof Date) return value.toISOString()
  return null
}

const medianContextTokens = (rows) => {
  const tokens = rows
    .slice(0, 100)
    .map((row) => (Number.isFinite(row.contextTokens) ? row.contextTokens : 0))
    .sort((a, b) => a - b)
  return tokens.length === 0 ? 0 : tokens[Math.floor(tokens.length / 2)]
}

/** Port of packages/domain/src/policy-rules.ts headroomCeiling (longer context, fewer slots). */
const headroomCeiling = (contextTokens) => (contextTokens <= 32_000 ? 3 : contextTokens <= 128_000 ? 2 : 1)

const CONTEXT_BUCKETS = [
  { label: "≤8k", min: 0, max: 8_192 },
  { label: "≤32k", min: 8_192, max: 32_768 },
  { label: "≤128k", min: 32_768, max: 131_072 },
  { label: "≤256k", min: 131_072, max: 262_144 },
  { label: ">256k", min: 262_144, max: Number.POSITIVE_INFINITY }
]

/** Exact read-only paths mounted on ctx.webServer. */
export const EVIDENCE_ROUTES = Object.freeze({
  health: "/api/router/health",
  models: "/api/router/models",
  routing: "/api/router/routing",
  activity: "/api/router/activity",
  engine: "/api/router/engine",
  overview: "/api/router/overview",
  telemetry: "/api/router/telemetry",
  settings: "/api/router/settings"
})

/** The approved five-tab surfaces; Engine is the only writable-config-looking one. */
export const EVIDENCE_TABS = Object.freeze(["models", "routing", "activity", "engine"])

/** Response header naming the authentication source actually used per route. */
export const AUTH_HEADER = "x-router-auth"

export const ROUTE_AUTH_LIMITATION =
  "ctx.webServer registers no authentication: the handler applies ctx.connection.requestRejection when Connection is available, otherwise the exact /api/router/* routes are unauthenticated"

export const defaultCacheMaxAgeMs = 10_000

const TELEMETRY_ERROR_KINDS = ["http", "network", "timeout", "parse", "validation"]

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

const finiteNumber = (value, fallback) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback

const numberOrNull = (value) =>
  typeof value === "number" && Number.isFinite(value) ? value : null

const stringOrNull = (value) => (typeof value === "string" ? value : null)

const isoOrNull = (value) => {
  const ms = finiteNumber(value, null)
  return ms === null ? null : new Date(ms).toISOString()
}

const normalizeRemoteModels = (value) => {
  const list = Array.isArray(value) ? value : []
  return list
    .filter((entry) => isRecord(entry) && typeof entry.provider === "string" && typeof entry.model === "string")
    .map((entry) => ({
      provider: entry.provider,
      model: entry.model,
      role: entry.role === "advisory" ? "advisory" : "main",
      ...(typeof entry.label === "string" && entry.label.length > 0 ? { label: entry.label } : {})
    }))
}

/**
 * Build one adapter over the host runtime, backend descriptor and telemetry
 * cache. Everything time- or transport-facing is injectable so tests run on
 * fixtures.
 */
export function createEvidenceAdapter(options = {}) {
  const runtime = options.runtime
  if (runtime === undefined || typeof runtime.get !== "function" || typeof runtime.list !== "function") {
    throw new TypeError("createEvidenceAdapter needs a routing runtime with get() and list()")
  }
  const backend = options.backend ?? { kind: "unknown" }
  if (!isRecord(backend) || typeof backend.kind !== "string") {
    throw new TypeError("createEvidenceAdapter needs a backend with a string kind")
  }
  const cache = options.cache ?? null
  // Run 40: the host injects a reader for the two files the series come from, so
  // the adapter stays transport-free and a test can pass fixtures.
  const telemetrySources = typeof options.getTelemetrySources === "function" ? options.getTelemetrySources : null
  const now = options.now ?? (() => new Date())
  const maxAgeMs = finiteNumber(options.cacheMaxAgeMs, defaultCacheMaxAgeMs)
  const baseUrl = typeof backend.baseUrl === "string" ? backend.baseUrl : null
  const engineInfo = isRecord(options.engine) ? options.engine : {}
  const getConnection = typeof options.getConnection === "function" ? options.getConnection : null
  // Run 34 (DEC-34-13): the Overview's role sentence and the Roles page read ONE
  // settings document. The host injects the document read (already mirrored to
  // policy.mainModel, DEC-25-18) so the two pages cannot disagree.
  const getSettings = typeof options.getSettings === "function" ? options.getSettings : null
  const probe = typeof options.probe === "function" ? options.probe : null
  const getRemoteModels = typeof options.getRemoteModels === "function" ? options.getRemoteModels : null
  const getModelCapabilities =
    typeof options.getModelCapabilities === "function" ? options.getModelCapabilities : null
  // Run 37 F-37-12: a request observation (engine id + prompt tokens) is recorded
  // after the call returns, so a historical ledger row is joined at read time by
  // its requestId. Absent observations simply leave the fields unknown.
  const getObservations = typeof options.getObservations === "function" ? options.getObservations : null
  // Run 37 DEC-37-09/14: the Overview's engine meter must show the FRESH speed the
  // floor routes on, not the engine's lifetime average (which read 23.9 tps while
  // the same model measured 230+ on real requests).
  const getSpeed = typeof options.getSpeed === "function" ? options.getSpeed : null
  // F-37-51: the recent-session rows the Overview's routing card lists (a cached
  // read the host refreshes; the page never blocks on DSH session enumeration).
  const readSessions = typeof options.readSessions === "function" ? options.readSessions : null
  // Run 30 (DEC-30-02): the host's build id is optional — an adapter without one
  // simply omits the field, so a pre-handshake host can never fail decodeHealth.
  const buildId = typeof options.buildId === "string" && options.buildId.length > 0 ? options.buildId : null
  const remoteModels = () =>
    normalizeRemoteModels(getRemoteModels !== null ? getRemoteModels() : options.remoteModels).map((entry) => ({
      ...entry,
      roles: rolesForModel(entry.model)
    }))

  const at = () => {
    const value = now()
    return value instanceof Date ? value : new Date(value)
  }

  const redact = (message) => {
    let text = String(message)
    if (baseUrl !== null && baseUrl.length > 0) text = text.split(baseUrl).join("<backend>")
    return text.replace(/https?:\/\/[^\s"'<>]+/gu, "<backend>")
  }

  const toError = (error) => {
    if (error === null || error === undefined) return null
    const kind = TELEMETRY_ERROR_KINDS.includes(error.kind) ? error.kind : "unknown"
    const message =
      typeof error.message === "string" && error.message.length > 0
        ? redact(error.message)
        : "telemetry read failed (" + kind + ")"
    return {
      kind,
      message,
      status: numberOrNull(error.status),
      retryable: error.retryable === true
    }
  }

  const toSnapshot = (raw) => {
    if (!isRecord(raw) || !isRecord(raw.stats) || !isRecord(raw.activity) || !isRecord(raw.device)) {
      return null
    }
    return {
      fetchedAt: typeof raw.fetchedAt === "string" ? raw.fetchedAt : "",
      observedTps: numberOrNull(raw.observedTps),
      observedTpsSource: raw.observedTpsSource === "live" || raw.observedTpsSource === "historical" ? raw.observedTpsSource : null,
      headroomRatio: finiteNumber(raw.headroomRatio, 0),
      engineMax: numberOrNull(raw.engineMax),
      pressureLevel: raw.pressureLevel === "ok" || raw.pressureLevel === "soft" || raw.pressureLevel === "hard" ? raw.pressureLevel : "ok",
      residentModels: Array.isArray(raw.residentModels) ? raw.residentModels.filter((id) => typeof id === "string") : [],
      models: Array.isArray(raw.models)
        ? raw.models
            .filter((model) => isRecord(model) && typeof model.id === "string")
            .map((model) => ({
              id: model.id,
              preferred: model.preferred === true,
              pinned: model.pinned === true,
              contextLength: numberOrNull(model.contextLength),
              sizeBytes: numberOrNull(model.sizeBytes),
              tps: numberOrNull(model.tps)
            }))
        : [],
      preferredModel: stringOrNull(raw.preferredModel),
      stats: {
        avgGenerationTps: finiteNumber(raw.stats.avgGenerationTps, 0),
        avgPrefillTps: finiteNumber(raw.stats.avgPrefillTps, 0),
        totalRequests: finiteNumber(raw.stats.totalRequests, 0),
        totalCachedTokens: finiteNumber(raw.stats.totalCachedTokens, 0),
        cacheEfficiency: finiteNumber(raw.stats.cacheEfficiency, 0),
        uptimeSeconds: finiteNumber(raw.stats.uptimeSeconds, 0)
      },
      activity: {
        activeRequests: finiteNumber(raw.activity.activeRequests, 0),
        waitingRequests: finiteNumber(raw.activity.waitingRequests, 0),
        memoryUsedBytes: finiteNumber(raw.activity.memoryUsedBytes, 0),
        memoryMaxBytes: finiteNumber(raw.activity.memoryMaxBytes, 0)
      },
      device: {
        chipName: typeof raw.device.chipName === "string" ? raw.device.chipName : "",
        memoryGb: finiteNumber(raw.device.memoryGb, 0),
        gpuCores: finiteNumber(raw.device.gpuCores, 0)
      }
    }
  }

  const readTelemetry = () => {
    const raw = cache !== null && typeof cache.snapshot === "function" ? cache.snapshot() : null
    const error = cache !== null && typeof cache.error === "function" ? toError(cache.error()) : null
    const readAtMs = cache !== null && typeof cache.readAt === "function" ? finiteNumber(cache.readAt(), null) : null
    if (raw === null || raw === undefined) {
      return { snapshot: null, error, readAt: null, staleAt: null }
    }
    const snapshot = toSnapshot(raw)
    if (snapshot === null) {
      return {
        snapshot: null,
        error: {
          kind: "validation",
          message: "telemetry snapshot shape is invalid",
          status: null,
          retryable: false
        },
        readAt: null,
        staleAt: null
      }
    }
    const readAt = isoOrNull(readAtMs)
    const staleAt = isoOrNull(readAtMs === null ? null : readAtMs + maxAgeMs)
    return { snapshot, error, readAt, staleAt }
  }

  const readPolicy = () => {
    const policy = runtime.get()
    return isPolicy(policy) ? policy : initialPolicy()
  }

  const readSettings = () => {
    if (getSettings === null) return null
    try {
      const settings = getSettings()
      return isRecord(settings) ? settings : null
    } catch {
      return null
    }
  }

  /**
   * F-37-48: which roles route to a model. Read from the settings document (the
   * same one the Roles page writes), so the Models page can label a row by the
   * roles it actually serves instead of a hardcoded literal.
   */
  const rolesForModel = (modelId) => {
    if (typeof modelId !== "string" || modelId.length === 0) return []
    const settings = readSettings()
    const roles = settings !== null && isRecord(settings.roles) ? settings.roles : null
    if (roles === null) return []
    const out = []
    for (const role of ["l1", "l2", "l3", "advisor"]) {
      const entry = roles[role]
      if (isRecord(entry) && entry.model === modelId && entry.enabled !== false) out.push(role)
    }
    return out
  }
  /** The settings rev is the cache key the Overview projection follows. */
  const settingsRev = () => {
    const settings = readSettings()
    return settings !== null && Number.isInteger(settings.rev) ? settings.rev : null
  }

  /**
   * The local-engine line ("Local models run on [oMLX] at 127.0.0.1:8000."):
   * the adapter the host actually runs and the endpoint it is configured with.
   * The endpoint is a UI fact here exactly as it already is on the Engine page.
   */
  const engineProjection = () => {
    const connection = getConnection !== null ? getConnection() : null
    const endpoint =
      isRecord(connection) && typeof connection.endpoint === "string" ? connection.endpoint : baseUrl
    return {
      kind: typeof engineInfo.kind === "string" ? engineInfo.kind : backend.kind,
      label: typeof engineInfo.label === "string" ? engineInfo.label : null,
      endpoint: typeof endpoint === "string" ? endpoint : null
    }
  }

  // Run 40 (R-40-01): the Telemetry page payload. Every series is computed from
  // the ledger and the request observations over the requested window; a source
  // the host could not read is reported with its reason instead of as zeros.
  const telemetrySeries = (range = DEFAULT_RANGE) => {
    const requested = TELEMETRY_RANGES.includes(range) ? range : DEFAULT_RANGE
    if (telemetrySources === null) {
      return buildTelemetrySeries({
        ledger: [],
        observations: [],
        range: requested,
        now: at().getTime(),
        sources: {
          ledger: { available: false, reason: "the host did not provide a telemetry reader" },
          observations: { available: false, reason: "the host did not provide a telemetry reader" }
        }
      })
    }
    let read
    try {
      read = telemetrySources()
    } catch (error) {
      read = {
        ledger: [],
        observations: [],
        sources: {
          ledger: { available: false, reason: "could not read the ledger: " + (error?.message ?? "unknown error") },
          observations: { available: false, reason: "could not read the observations: " + (error?.message ?? "unknown error") }
        }
      }
    }
    return buildTelemetrySeries({
      ledger: read?.ledger ?? [],
      observations: read?.observations ?? [],
      sources: read?.sources ?? {},
      range: requested,
      now: at().getTime()
    })
  }

  // The page payload: kind + backend + evidence + the series (the same envelope
  // every other tab answers with, so the client decodes it through one union).
  const telemetry = (range = DEFAULT_RANGE) => {
    const series = telemetrySeries(range)
    return {
      kind: "telemetry",
      backend: { kind: backend.kind, label: backend.kind === "unknown" ? "Local engine adapter" : backend.kind },
      evidence: evidence(),
      view: series
    }
  }

  const evidence = () => {
    const fetchedAt = at().toISOString()
    const telemetry = readTelemetry()
    const listed = runtime.list()
    const rows = isRecord(listed) && Array.isArray(listed.rows) ? listed.rows.slice() : []
    return {
      fetchedAt,
      staleAt: telemetry.staleAt,
      policy: readPolicy(),
      ledger: { rows },
      telemetry: {
        snapshot: telemetry.snapshot,
        error: telemetry.error,
        readAt: telemetry.readAt
      }
    }
  }

  // p-A-0 S1: the first-screen projection. One object the Overview renders as a
  // sentence plus floor, headroom and the recent decision tail.
  const overview = () => {
    const telemetry = readTelemetry()
    const snapshot = telemetry.snapshot
    const policy = readPolicy()
    const listed = runtime.list()
    const rows = isRecord(listed) && Array.isArray(listed.rows) ? listed.rows : []
    const recent = rows.slice(0, 5).map((row) => ({
      id: row.id,
      requestId: row.requestId,
      decision: row.decision,
      gate: row.gate === undefined ? null : row.gate,
      model: row.model,
      provider: row.provider === undefined ? null : row.provider,
      selectedModel: row.selectedModel === undefined ? null : row.selectedModel,
      applied: row.applied === undefined ? null : row.applied,
      at: row.at
    }))
    const tokens = rows
      .slice(0, 100)
      .map((row) => (Number.isFinite(row.contextTokens) ? row.contextTokens : 0))
      .sort((a, b) => a - b)
    const ctxTokens = tokens.length === 0 ? 0 : tokens[Math.floor(tokens.length / 2)]
    const ctxBucket = (CONTEXT_BUCKETS.find((bucket) => ctxTokens <= bucket.max) ?? CONTEXT_BUCKETS[CONTEXT_BUCKETS.length - 1]).label
    const used = snapshot === null ? null : snapshot.activity.activeRequests
    const floorTps = policy.floorTps
    const engineMax = snapshot !== null && Number.isFinite(snapshot.engineMax) ? snapshot.engineMax : null
    // Slots come from the context rule, not from observed throughput.
    const atFloor = headroomCeiling(ctxTokens)
    return {
      policy,
      floorTps,
      headroom: { used, atFloor, engineMax },
      // P2: the Overview's engine status Meter reads the same observed
      // throughput and memory headroom the Models/Routing evidence carries.
      engineTps: (() => {
        const fresh =
          getSpeed !== null && snapshot !== null
            ? getSpeed(typeof snapshot.preferredModel === "string" ? snapshot.preferredModel : null)
            : null
        if (fresh !== null && typeof fresh === "object" && Number.isFinite(fresh.tps)) return fresh.tps
        return snapshot === null ? null : snapshot.observedTps
      })(),
      engineTpsSource: (() => {
        const fresh =
          getSpeed !== null && snapshot !== null
            ? getSpeed(typeof snapshot.preferredModel === "string" ? snapshot.preferredModel : null)
            : null
        if (fresh !== null && typeof fresh === "object" && Number.isFinite(fresh.tps)) return "live"
        if (snapshot === null) return null
        return snapshot.observedTpsSource === "live" ? "live" : "historical"
      })(),
      headroomRatio: snapshot === null ? null : snapshot.headroomRatio,
      ctxBucket,
      recent,
      staleAt: telemetry.staleAt,
      fetchedAt: at().toISOString(),
      // The four role chips read this document (roles.l1/l2/l3/advisor.model and
      // roles.l3.enabled); the local-engine line reads the adapter block below.
      settings: readSettings(),
      engine: engineProjection(),
      // F-37-51: routing is per session - the recent sessions and their state.
      sessions: readSessions !== null ? readSessions() : []
    }
  }

  const isStale = (model) => {
    if (model.staleAt === null) return false
    return Date.parse(model.staleAt) <= Date.parse(model.fetchedAt)
  }

  const telemetryState = (model) => {
    if (model.telemetry.error !== null) return "error"
    if (model.telemetry.snapshot === null) return "empty"
    return isStale(model) ? "stale" : "ok"
  }

  const modelsView = (model) => {
    const snapshot = model.telemetry.snapshot
    const state = telemetryState(model)
    const capabilityData = getModelCapabilities !== null ? getModelCapabilities() : null
    const capabilityModels =
      capabilityData !== null && isRecord(capabilityData.models) ? capabilityData.models : {}
    const withCapabilities = (id, base) => {
      const capability = isRecord(capabilityModels[id]) ? capabilityModels[id] : null
      if (capability === null) return base
      return {
        ...base,
        ...capability.inputModalities === undefined ? {} : { inputModalities: capability.inputModalities },
        ...capability.contextWindow === undefined ? {} : { contextWindow: capability.contextWindow }
      }
    }
    const status =
      state === "error"
        ? "error"
        : state === "empty"
          ? "empty"
          : state === "stale"
            ? "stale"
            : snapshot.pressureLevel !== "ok"
              ? "degraded"
              : "ready"
    const selectedModel = model.policy.mainModel?.model ?? ""
    return {
      status,
      selectedModel,
      preferredModel: snapshot === null ? null : snapshot.preferredModel,
      residents:
        snapshot === null
          ? []
          : snapshot.residentModels.map((id) =>
              withCapabilities(id, {
                id,
                preferred: id === snapshot.preferredModel,
                selected: id === selectedModel,
                roles: rolesForModel(id),
                // F-37-48: the fresh probe/measured reading when the model is idle.
                tps: (() => {
                  const live = snapshot.models.find((model) => model.id === id)?.tps
                  if (Number.isFinite(live)) return live
                  const fresh = getSpeed !== null ? getSpeed(id) : null
                  return fresh !== null && Number.isFinite(fresh.tps) ? fresh.tps : null
                })()
              })
            ),
      remoteModels: remoteModels(),
      // S2 contract fields (kept alongside the legacy view fields).
      pool: {
        models: snapshot === null ? 0 : snapshot.residentModels.length,
        residents: snapshot === null ? 0 : snapshot.residentModels.length,
        remote: remoteModels().length
      },
      models: [
        ...(snapshot === null
          ? []
          : snapshot.residentModels.map((id) =>
              withCapabilities(id, {
                id,
                local: true,
                preferred: id === snapshot.preferredModel,
                selected: id === selectedModel
              })
            )),
        ...remoteModels().map((entry) => ({
          id: entry.model,
          local: false,
          preferred: false,
          selected: entry.model === selectedModel
        }))
      ],
      selected: selectedModel,
      pressure: snapshot === null ? null : snapshot.pressureLevel,
      capabilities: capabilityData !== null && isRecord(capabilityData.report) ? capabilityData.report : null,
      // Same meaning as evidence.staleAt: the freshness deadline, not the read time.
      staleAt: isoFromValue(model.staleAt),
      kpis:
        snapshot === null
          ? null
          : {
              observedTps: snapshot.observedTps,
              observedTpsSource: snapshot.observedTpsSource,
              headroomRatio: snapshot.headroomRatio,
              pressureLevel: snapshot.pressureLevel,
              activeRequests: snapshot.activity.activeRequests,
              waitingRequests: snapshot.activity.waitingRequests,
              totalRequests: snapshot.stats.totalRequests,
              cacheEfficiency: snapshot.stats.cacheEfficiency,
              uptimeSeconds: snapshot.stats.uptimeSeconds,
              memoryUsedBytes: snapshot.activity.memoryUsedBytes,
              memoryMaxBytes: snapshot.activity.memoryMaxBytes,
              // F-37-48: the engine's soft limit (the guard) and its scheduler
              // ceiling, so the header can show real numbers instead of em dashes.
              memorySoftBytes:
                typeof snapshot.activity.memorySoftBytes === "number" ? snapshot.activity.memorySoftBytes : null,
              engineMax: typeof snapshot.engineMax === "number" && Number.isFinite(snapshot.engineMax) ? snapshot.engineMax : null
            }
    }
  }

  const routingView = (model) => {
    const rows = model.ledger.rows
    const newest = rows.length > 0 ? rows[0] : null
    return {
      gates: [...GATES],
      policyRev: model.policy.rev,
      current:
        newest === null
          ? null
          : {
              id: newest.id,
              requestId: newest.requestId,
              decision: newest.decision,
              gate: newest.gate === undefined ? null : newest.gate,
              model: newest.model,
              reason: newest.reason,
              at: newest.at,
              applied: newest.applied === undefined ? null : newest.applied,
              // R-36-08/DEC-36-15: the row IS the decision - role, skips and
              // speed provenance render from it, never from a second guess.
              ...(typeof newest.role === "string" ? { role: newest.role } : {}),
              ...(Array.isArray(newest.skips) ? { skips: newest.skips } : {}),
              ...(typeof newest.notAppliedReason === "string" ? { notAppliedReason: newest.notAppliedReason } : {}),
              ...(typeof newest.tpsSource === "string" ? { tpsSource: newest.tpsSource } : {}),
              // Run 36 F-36-V2: the binding ceiling that judged the row, null
              // when the pool was uncapped or the row predates the field.
              concurrencyCeiling:
                typeof newest.concurrencyCeiling === "number" && Number.isFinite(newest.concurrencyCeiling)
                  ? newest.concurrencyCeiling
                  : null
            },
      counts: {
        local: rows.filter((row) => row.decision === "local").length,
        remote: rows.filter((row) => row.decision === "remote").length,
        total: rows.length
      },
      // S3 contract fields (kept alongside the legacy view fields).
      // R-36-03: the policy is scopeless; a stale document field is never emitted.
      policy: {
        floorTps: model.policy.floorTps,
        mainModel: model.policy.mainModel?.model ?? "",
        rev: model.policy.rev
      },
      order: [...GATES].map((gate, index) => ({
        n: index + 1,
        name: gate,
        description: GATE_DESCRIPTIONS[gate] ?? gate,
        source: GATE_SOURCES[gate] ?? "router"
      })),
      escapes: [...GATES].map((gate) => ({
        gate,
        count: rows.filter((row) => row.gate === gate).length
      })),
      ceiling:
        model.telemetry.snapshot === null
          ? null
          : {
              model: model.telemetry.snapshot.preferredModel,
              observedTps: model.telemetry.snapshot.observedTps,
              active: model.telemetry.snapshot.activity.activeRequests,
              waiting: model.telemetry.snapshot.activity.waitingRequests,
              slots: headroomCeiling(medianContextTokens(rows)),
              contextBucket: (CONTEXT_BUCKETS.find((bucket) => medianContextTokens(rows) <= bucket.max) ??
                CONTEXT_BUCKETS[CONTEXT_BUCKETS.length - 1]).label
            },
      contextBuckets: CONTEXT_BUCKETS.map((bucket) => ({
        label: bucket.label,
        admitted: rows.filter((row) => row.contextTokens > bucket.min && row.contextTokens <= bucket.max).length
      })),
      limits: {
        floorTps: model.policy.floorTps,
        engineMax:
          model.telemetry.snapshot === null || model.telemetry.snapshot.engineMax === undefined
            ? null
            : model.telemetry.snapshot.engineMax,
        memoryMaxBytes:
          model.telemetry.snapshot === null ? null : model.telemetry.snapshot.activity.memoryMaxBytes
      },
      pinned:
        model.telemetry.snapshot === null
          ? []
          : model.telemetry.snapshot.models.filter((entry) => entry.pinned).map((entry) => entry.id)
    }
  }

  // Run 37 (F-37-12): the Activity row's local per-request detail is the joined
  // observation, which index.js attaches to the ledger row once the engine
  // completes the request. contextTokens is the observation's prompt tokens and
  // omlxRequestId is its engine id. Both are surfaced exactly as recorded and
  // never invented: an unattributed row stays 0 / null rather than a guess.
  const observationFor = (row) => {
    if (getObservations === null) return null
    if (typeof row.requestId !== "string" || row.requestId.length === 0) return null
    try {
      const found = getObservations(row.requestId)
      return isRecord(found) ? found : null
    } catch {
      return null
    }
  }
  const activityRow = (row) => {
    const observation = observationFor(row)
    const promptTokens =
      typeof row.contextTokens === "number" && Number.isFinite(row.contextTokens) && row.contextTokens > 0
        ? row.contextTokens
        : observation !== null && typeof observation.promptTokens === "number" && Number.isFinite(observation.promptTokens)
          ? observation.promptTokens
          : 0
    const joined = typeof row.omlxRequestId === "string" && row.omlxRequestId.length > 0 ? row.omlxRequestId : null
    const engineId =
      joined ?? (observation !== null && typeof observation.engineRequestId === "string" && observation.engineRequestId.length > 0
        ? observation.engineRequestId
        : null)
    return { ...row, contextTokens: promptTokens, omlxRequestId: engineId }
  }
  const activityView = (model) => {
    const rows = model.ledger.rows.map(activityRow)
    return {
      // S4 contract: the endpoint returns the full ledger, so there is no next page yet.
      nextCursor: null,
      rows,
      joined: {
        total: rows.length,
        linked: rows.filter((row) => row.omlxRequestId !== null).length,
        missing: rows.filter((row) => row.omlxRequestId === null).length
      },
      kpis: {
        total: rows.length,
        local: rows.filter((row) => row.decision === "local").length,
        remote: rows.filter((row) => row.decision === "remote").length,
        applied: rows.filter((row) => row.applied === true).length,
        lastAt: rows.length > 0 ? rows[0].at : null
      }
    }
  }

  const backendView = () => ({ kind: backend.kind })

  const engineAdapterKind =
    typeof engineInfo.kind === "string" && engineInfo.kind.length > 0 ? engineInfo.kind : backend.kind
  const engineAdapter = () => ({
    kind: engineAdapterKind,
    label: typeof engineInfo.label === "string" ? engineInfo.label : engineAdapterKind,
    version: typeof engineInfo.version === "string" ? engineInfo.version : "unknown",
    adapters: [
      { id: "omlx", label: "oMLX", current: engineAdapterKind === "omlx", enabled: engineAdapterKind === "omlx" },
      { id: "mtplx", label: "mtplx", current: engineAdapterKind === "mtplx", enabled: engineAdapterKind === "mtplx" },
      {
        id: "mlx-serve",
        label: "mlx-serve",
        current: engineAdapterKind === "mlx-serve",
        enabled: engineAdapterKind === "mlx-serve"
      }
    ]
  })

  const engineConnection = () => {
    if (getConnection !== null) {
      const live = getConnection()
      if (isRecord(live)) {
        const keyPresent = live.keyPresent === true
        return {
          endpoint: typeof live.endpoint === "string" ? live.endpoint : "",
          authKind: live.authKind === "none" ? "none" : "bearer",
          keyPresent,
          keyHint: keyPresent ? "••••••••••" : "",
          source: live.source === "config" || live.source === "environment" ? live.source : "default"
        }
      }
    }
    return {
      endpoint: typeof engineInfo.endpoint === "string" ? engineInfo.endpoint : "",
      authKind: engineInfo.authKind === "none" ? "none" : "bearer",
      keyPresent: engineInfo.keyPresent === true,
      keyHint: engineInfo.keyPresent === true ? "••••••••••" : "",
      source:
        engineInfo.source === "config" || engineInfo.source === "environment" ? engineInfo.source : "default"
    }
  }

  const engineHealth = (model) => {
    if (model.telemetry.error !== null) {
      return {
        status: "unreachable",
        httpStatus: model.telemetry.error.status,
        latencyMs: null,
        checkedAt: model.telemetry.readAt,
        message: model.telemetry.error.message
      }
    }
    if (model.telemetry.snapshot !== null) {
      return {
        status: "healthy",
        httpStatus: 200,
        latencyMs: null,
        checkedAt: model.telemetry.readAt ?? model.telemetry.snapshot.fetchedAt,
        message: null
      }
    }
    return { status: "unknown", httpStatus: null, latencyMs: null, checkedAt: null, message: null }
  }

  const engine = () => {
    const model = evidence()
    const snapshot = model.telemetry.snapshot
    const engineCapabilities = getModelCapabilities !== null ? getModelCapabilities() : null
    const models =
      snapshot === null
        ? []
        : snapshot.residentModels.map((id) => ({
            id,
            default: id === snapshot.preferredModel,
            loaded: true
          }))
    return {
      kind: "engine",
      backend: backendView(),
      adapter: engineAdapter(),
      connection: engineConnection(),
      health: engineHealth(model),
      models,
      capabilities:
        engineCapabilities !== null && isRecord(engineCapabilities.report) ? engineCapabilities.report : null,
      discovery: { discovered: models.length, resident: models.length },
      config: {
        writable: true,
        note: "Connection endpoint and API key can be updated; the adapter kind is fixed by the profile."
      },
      evidence: model
    }
  }

  /** Cheap liveness payload; deliberately does not build the full model twice. */
  const health = () => {
    const model = evidence()
    const capabilityData = getModelCapabilities !== null ? getModelCapabilities() : null
    const capabilityReport =
      capabilityData !== null && isRecord(capabilityData.report) ? capabilityData.report : null
    const drift = capabilityReport !== null ? capabilityReport.drift : null
    return {
      ok: true,
      name: "router",
      ...(buildId === null ? {} : { buildId }),
      now: model.fetchedAt,
      backend: backendView(),
      policyRev: model.policy.rev,
      ledgerRows: model.ledger.rows.length,
      telemetry: telemetryState(model),
      staleAt: model.staleAt,
      capabilities:
        capabilityReport === null
          ? null
          : {
              sources: capabilityReport.sources ?? {},
              advertised: capabilityReport.advertised ?? 0,
              excluded: Array.isArray(capabilityReport.excluded) ? capabilityReport.excluded.length : 0,
              drift: drift !== null && drift !== undefined,
              driftKeys:
                drift !== null && drift !== undefined && Array.isArray(drift.missingKeys) ? drift.missingKeys : []
            },
      routing: {
        enabled: typeof runtime.isEnabled === "function" ? runtime.isEnabled() : false
      }
    }
  }

  const models = () => {
    const model = evidence()
    return { kind: "models", backend: backendView(), evidence: model, view: modelsView(model) }
  }

  const routing = () => {
    const model = evidence()
    return { kind: "routing", backend: backendView(), evidence: model, view: routingView(model) }
  }

  const activity = () => {
    const model = evidence()
    return { kind: "activity", backend: backendView(), evidence: model, view: activityView(model) }
  }

  return {
    backend: backendView(),
    evidence,
    health,
    models,
    routing,
    overview,
    activity,
    engine,
    probe,
    // The overview projection's freshness key: a settings write moves the rev,
    // and the handler rebuilds instead of serving the up-to-10s-old body.
    settingsRev,
    telemetryState: () => telemetryState(evidence())
  }
}

// Deterministic strong-ish ETag for a JSON projection (djb2).
const etagOf = (value) => {
  const text = JSON.stringify(value)
  let hash = 5381
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash) ^ text.charCodeAt(index)
  }
  return '"' + (hash >>> 0).toString(16) + '"'
}

const jsonHeaders = (auth, body) => ({
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "content-length": String(Buffer.byteLength(body)),
  [AUTH_HEADER]: auth.label()
})

const writeJson = (res, status, auth, value, head = false) => {
  const body = JSON.stringify(value)
  res.writeHead(status, jsonHeaders(auth, body))
  res.end(head ? undefined : body)
}

const writeText = (res, status, auth, text, extraHeaders = {}) => {
  res.writeHead(status, {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "content-length": String(Buffer.byteLength(text)),
    [AUTH_HEADER]: auth.label(),
    ...extraHeaders
  })
  res.end(text)
}

const wantsProbe = (req) => {
  try {
    return new URL(req.url ?? "/", "http://router.local").searchParams.get("probe") === "1"
  } catch {
    return false
  }
}

// Read a JSON request body from a node:http IncomingMessage. Tests may pass a
// pre-parsed object on req.body instead of simulating the stream.
const readJsonBody = (req, limit = 16_384) => {
  if (req.body !== undefined && typeof req.body === "object" && req.body !== null) {
    return Promise.resolve(req.body)
  }
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on("data", (chunk) => {
      total += chunk.length
      if (total > limit) {
        const error = new Error("request body too large")
        error.code = "PAYLOAD_TOO_LARGE"
        reject(error)
        return
      }
      chunks.push(chunk)
    })
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"))
      } catch (error) {
        reject(error)
      }
    })
    req.on("error", reject)
  })
}

const createHandler = (build, auth) => async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    writeText(res, 405, auth, "", { allow: "GET, HEAD" })
    return
  }
  if (auth.reject !== null) {
    let rejection
    try {
      rejection = auth.reject(req)
    } catch {
      rejection = 403
    }
    if (rejection === 401 || rejection === 403) {
      writeText(res, rejection, auth, rejection === 401 ? "unauthorized" : "forbidden")
      return
    }
  }
  let payload
  try {
    payload = await build(req)
  } catch {
    writeJson(res, 500, auth, {
      ok: false,
      error: { kind: "internal", message: "evidence unavailable" }
    })
    return
  }
  writeJson(res, 200, auth, payload, req.method === "HEAD")
}

/**
 * Compose the ctx.webServer registrations for the evidence routes.
 * `options.authorize` is `(req) => 401 | 403 | undefined`; when it is omitted the
 * routes answer without authentication and the response says so.
 */
export function createRouterRoutes(adapter, options = {}) {
  if (adapter === undefined || typeof adapter.health !== "function") {
    throw new TypeError("createRouterRoutes needs an evidence adapter")
  }
  const reject = typeof options.authorize === "function" ? options.authorize : null
  const label =
    typeof options.authLabel === "function"
      ? options.authLabel
      : () => (reject === null ? "unauthenticated" : "connection")
  const auth = { reject, label }
  const onSave = typeof options.onSave === "function" ? options.onSave : null
  const onToggle = typeof options.onToggle === "function" ? options.onToggle : null
  const onSettingsGet = typeof options.onSettingsGet === "function" ? options.onSettingsGet : null
  const onSettingsSave = typeof options.onSettingsSave === "function" ? options.onSettingsSave : null

  const rejectRequest = (req, res) => {
    if (auth.reject === null) return false
    let rejection
    try {
      rejection = auth.reject(req)
    } catch {
      rejection = 403
    }
    if (rejection === 401 || rejection === 403) {
      writeText(res, rejection, auth, rejection === 401 ? "unauthorized" : "forbidden")
      return true
    }
    return false
  }

  const routingHandler = async (req, res) => {
    if (req.method === "POST") {
      if (rejectRequest(req, res)) return
      if (onToggle === null) {
        writeText(res, 405, auth, "", { allow: "GET, HEAD" })
        return
      }
      let body
      try {
        body = await readJsonBody(req)
      } catch {
        writeJson(res, 400, auth, { ok: false, error: { field: "body", message: "invalid JSON body" } })
        return
      }
      let result
      try {
        result = await onToggle(body)
      } catch {
        writeJson(res, 500, auth, { ok: false, error: { field: "routing", message: "could not update routing" } })
        return
      }
      if (result.ok === true) {
        writeJson(res, 200, auth, result.payload)
      } else {
        writeJson(res, result.status ?? 400, auth, { ok: false, error: result.error ?? { field: "routing", message: "invalid routing toggle" } })
      }
      return
    }
    await createHandler(() => adapter.routing(), auth)(req, res)
  }

  const engineHandler = async (req, res) => {
    if (req.method === "POST") {
      if (auth.reject !== null) {
        let rejection
        try {
          rejection = auth.reject(req)
        } catch {
          rejection = 403
        }
        if (rejection === 401 || rejection === 403) {
          writeText(res, rejection, auth, rejection === 401 ? "unauthorized" : "forbidden")
          return
        }
      }
      if (onSave === null) {
        writeText(res, 405, auth, "", { allow: "GET, HEAD" })
        return
      }
      let body
      try {
        body = await readJsonBody(req)
      } catch {
        writeJson(res, 400, auth, { ok: false, error: { field: "body", message: "invalid JSON body" } })
        return
      }
      let result
      try {
        result = await onSave(body)
      } catch {
        writeJson(res, 500, auth, { ok: false, error: { field: "engine", message: "could not save connection" } })
        return
      }
      if (result.ok === true) {
        writeJson(res, 200, auth, result.payload)
      } else {
        writeJson(res, result.status ?? 400, auth, { ok: false, error: result.error ?? { field: "engine", message: "invalid connection" } })
      }
      return
    }
    await createHandler(
      async (request) => {
        if (wantsProbe(request) && typeof adapter.probe === "function") {
          await adapter.probe()
        }
        return adapter.engine()
      },
      auth
    )(req, res)
  }

  // S5 operational defaults: GET/PUT with If-Match; the policy sentence is never written here.
  const settingsHandler = async (req, res) => {
    if (rejectRequest(req, res)) return
    if (req.method === "GET" || req.method === "HEAD") {
      const view =
        onSettingsGet !== null
          ? onSettingsGet()
          : { endpoint: "", ledgerDir: "", pollSeconds: 2, advisory: false, version: 1 }
      writeJson(res, 200, auth, view, req.method === "HEAD")
      return
    }
    if (req.method !== "PUT") {
      writeText(res, 405, auth, "", { allow: "GET, HEAD, PUT" })
      return
    }
    if (onSettingsSave === null) {
      writeText(res, 405, auth, "", { allow: "GET, HEAD" })
      return
    }
    let body
    try {
      body = await readJsonBody(req)
    } catch {
      writeJson(res, 400, auth, { ok: false, error: { field: "body", message: "invalid JSON body" } })
      return
    }
    const result = await onSettingsSave(body, req.headers?.["if-match"])
    if (result.ok === true) {
      writeJson(res, 200, auth, result.payload)
      return
    }
    if (result.status === 409) {
      writeJson(res, 409, auth, result.payload)
      return
    }
    writeJson(res, result.status ?? 400, auth, {
      ok: false,
      error: result.error ?? { field: "settings", message: "invalid settings" }
    })
  }

  // S1 first-screen projection: ETag + 10s cache, 304 on a matching If-None-Match.
  let overviewCache = null
  const overviewHandler = (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      writeText(res, 405, auth, "", { allow: "GET, HEAD" })
      return
    }
    if (auth.reject !== null) {
      let rejection
      try {
        rejection = auth.reject(req)
      } catch {
        rejection = 403
      }
      if (rejection === 401 || rejection === 403) {
        writeText(res, rejection, auth, rejection === 401 ? "unauthorized" : "forbidden")
        return
      }
    }
    const nowMs = Date.now()
    // The settings rev is the projection's freshness key: a save on either page
    // moves it, so the next read is rebuilt instead of served from the cache.
    const revNow = typeof adapter.settingsRev === "function" ? adapter.settingsRev() : null
    if (overviewCache === null || nowMs - overviewCache.at > 10_000 || overviewCache.settingsRev !== revNow) {
      const body = adapter.overview()
      overviewCache = { at: nowMs, body, etag: etagOf(body), settingsRev: revNow }
    }
    const ifNoneMatch = req?.headers?.["if-none-match"]
    if (typeof ifNoneMatch === "string" && ifNoneMatch === overviewCache.etag) {
      res.writeHead(304, { etag: overviewCache.etag, [AUTH_HEADER]: auth.label() })
      res.end()
      return
    }
    const body = JSON.stringify(overviewCache.body)
    res.writeHead(200, { ...jsonHeaders(auth, body), etag: overviewCache.etag })
    res.end(req.method === "HEAD" ? undefined : body)
  }

  return [
    { kind: "exact", path: EVIDENCE_ROUTES.health, handler: createHandler(() => adapter.health(), auth) },
    { kind: "exact", path: EVIDENCE_ROUTES.models, handler: createHandler(() => adapter.models(), auth) },
    { kind: "exact", path: EVIDENCE_ROUTES.routing, handler: routingHandler },
    { kind: "exact", path: EVIDENCE_ROUTES.activity, handler: createHandler(() => adapter.activity(), auth) },
    { kind: "exact", path: EVIDENCE_ROUTES.engine, handler: engineHandler },
    ...(typeof adapter.telemetry === "function"
      ? [{
          kind: "exact",
          path: EVIDENCE_ROUTES.telemetry,
          handler: createHandler((request) => {
            const url = new URL(request.url ?? "/", "http://localhost")
            return adapter.telemetry(url.searchParams.get("range") ?? undefined)
          }, auth)
        }]
      : []),
    { kind: "exact", path: EVIDENCE_ROUTES.overview, handler: overviewHandler },
    { kind: "exact", path: EVIDENCE_ROUTES.settings, handler: settingsHandler }
  ]
}
