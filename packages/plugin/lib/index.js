// @dsh-local-router/plugin — DSH host cordis plugin entry.
//
// Registers the policy API, ledger and router_route tools, and applies routing
// decisions to DSH model selection using only existing DSH APIs:
//
//   agent/status(running)   -> select a turn-level route before turn/start
//   session/event(turn/start)-> resolve ctx.agents.get(session.id), persist turn
//   agent/inbox/claimed      -> select before pre-step reads modelSelection
//   agent/pre-step           -> write one row; deferred fallback for next step
//
// session/event turn/start itself cannot append model/selection: the Session
// append is still publishing, and a selection append would be reentrant. This
// exact limitation is recorded in packages/plugin/lib/route-application.js.
// The client slot bundle (client/index.js) is a separate web module and stays
// intact.

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createRouterRuntime, createToolDefinitions, initialPolicy, resolveMainModel } from "./host.js"
import { createRoutingController } from "./routing.js"
import { createRouteApplication, createRouteMapper, DEFAULT_LOCAL_PROVIDERS } from "./route-application.js"
import { createEngineAdapter } from "./engine-adapter.js"
import { createCapabilitySync } from "./capability-sync.js"
import { createLocalBackend } from "./backend.js"
import { DEFAULT_OMLX_BASE_URL } from "./telemetry.js"
import {
  AUTH_HEADER,
  createEvidenceAdapter,
  createRouterRoutes,
  EVIDENCE_ROUTES,
  ROUTE_AUTH_LIMITATION
} from "./evidence.js"

export { AUTH_HEADER, createEvidenceAdapter, createRouterRoutes, EVIDENCE_ROUTES, ROUTE_AUTH_LIMITATION } from "./evidence.js"

export const name = "router"
export const inject = ["tools", "agents", "llm"]

export function apply(ctx, config = {}) {
  // R-23-01 (DEC-23-01): the policy owns the main model and the plugin cannot
  // know which model a user has access to. A config that still seeds
  // policy.mainModel is therefore DROPPED (the seed is stripped, not validated
  // against discovery) and logged exactly once below, alongside the other stale
  // transport keys. Transport facts only (scopes, floorTps, rev) still seed.
  const policySeed =
    config.policy !== null && typeof config.policy === "object" && !Array.isArray(config.policy)
      ? { ...config.policy, mainModel: undefined }
      : config.policy
  const runtime = createRouterRuntime(policySeed ?? initialPolicy())

  // R-23-01: the config may only carry transport facts. A stale install that
  // still names a provider/model is ignored (the policy owns the main model)
  // and logged exactly once, never honoured.
  const staleModelKeys = ["remoteProvider", "remoteModel", "remoteModels"].filter((key) => config[key] !== undefined)
  if (config.policy !== null && typeof config.policy === "object" && !Array.isArray(config.policy) && config.policy.mainModel !== undefined) {
    staleModelKeys.push("policy.mainModel")
  }
  if (staleModelKeys.length > 0 && typeof ctx.logger?.warn === "function") {
    ctx.logger.warn("router: config names model identity (" + staleModelKeys.join(", ") + "); these keys are ignored because the policy owns the main model")
  }
  // Durable state lives outside the profile so restarts keep credentials and history.
  const dataDir =
    typeof config.dataDir === "string" && config.dataDir.length > 0
      ? config.dataDir
      : process.env.DSH_ROUTER_DATA_DIR ?? path.join(os.homedir(), ".dsh", "storages", "dsh-local-router")
  try {
    fs.mkdirSync(dataDir, { recursive: true })
  } catch {}
  const connectionFile = path.join(dataDir, "connection.json")
  const readPersistedConnection = () => {
    try {
      const parsed = JSON.parse(fs.readFileSync(connectionFile, "utf8"))
      if (parsed !== null && typeof parsed === "object") {
        return {
          endpoint: typeof parsed.endpoint === "string" ? parsed.endpoint : null,
          apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : null
        }
      }
    } catch {}
    return null
  }
  const persistedConnection = readPersistedConnection()
  // Routing defaults OFF and never selects a model until the user enables it.
  if (config.enabled === true) runtime.setEnabled(true)
  const localProvider =
    config.localProvider ?? process.env.DSH_ROUTER_LOCAL_PROVIDER ?? "omlx"
  // The provider a local decision actually selects. The engine adapter owns that
  // transport and its catalog comes from the engine, not from DSH config.
  // A profile that still pins a local provider keeps that route; otherwise the
  // plugin-owned engine provider is the default transport (no config needed).
  const localSelectionProvider =
    config.localSelectionProvider ??
    (config.localProvider === undefined && process.env.DSH_ROUTER_LOCAL_PROVIDER === undefined ? "engine" : localProvider)
  const omlxBaseUrl =
    config.oMLXBaseUrl ??
    process.env.DSH_ROUTER_OMLX_URL ??
    process.env.OMLX_BASE_URL ??
    DEFAULT_OMLX_BASE_URL
  const omlxApiKey =
    config.oMLXApiKey ?? process.env.DSH_ROUTER_OMLX_API_KEY ?? process.env.OMLX_API_KEY
  const backendKind = config.backendKind ?? "omlx"
  const normalizeEndpoint = (value) =>
    String(value)
      .trim()
      .replace(/\/+$/u, "")
      .replace(/\/admin\/api$/u, "")
      .replace(/\/admin$/u, "")
  const envEndpoint =
    config.oMLXBaseUrl ?? process.env.DSH_ROUTER_OMLX_URL ?? process.env.OMLX_BASE_URL
  const envApiKey = config.oMLXApiKey ?? process.env.DSH_ROUTER_OMLX_API_KEY ?? process.env.OMLX_API_KEY
  // The local engine keeps its own credential; use it when nothing more
  // specific (config, env, or a saved connection) provides one, so a fresh
  // install connects without re-entering the key.
  const omlxSettingsKey = () => {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".omlx", "settings.json"), "utf8"))
      const key = parsed?.auth?.api_key
      return typeof key === "string" && key.length > 0 ? key : ""
    } catch {
      return ""
    }
  }
  let connection = {
    endpoint: normalizeEndpoint(
      envEndpoint !== undefined && envEndpoint !== null
        ? envEndpoint
        : persistedConnection !== null && persistedConnection.endpoint !== null
          ? persistedConnection.endpoint
          : omlxBaseUrl
    ),
    apiKey:
      typeof envApiKey === "string" && envApiKey.length > 0
        ? envApiKey
        : persistedConnection !== null && persistedConnection.apiKey !== null && persistedConnection.apiKey.length > 0
          ? persistedConnection.apiKey
          : omlxSettingsKey()
  }
  const persistConnection = () => {
    try {
      fs.writeFileSync(connectionFile, JSON.stringify({ endpoint: connection.endpoint, apiKey: connection.apiKey }), {
        mode: 0o600
      })
      // mode only applies on creation; tighten pre-existing files too.
      try {
        fs.chmodSync(connectionFile, 0o600)
      } catch {}
    } catch {}
  }
  // Per-session auto-routing: sessionId -> { enabled, mainModel }. Routing is
  // OFF for every session until the user enables it in that session. A profile
  // may pre-enable a session list for tests/CI via config.routedSessions.
  const sessionRouting = new Map()
  const sessionRoutingFile = path.join(dataDir, "session-routing.json")
  const persistSessionRouting = () => {
    try {
      const entries = {}
      for (const [id, value] of sessionRouting.entries()) entries[id] = value
      fs.writeFileSync(sessionRoutingFile, JSON.stringify(entries))
    } catch {}
  }
  try {
    const raw = JSON.parse(fs.readFileSync(sessionRoutingFile, "utf8"))
    if (raw !== null && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [id, value] of Object.entries(raw)) {
        if (typeof id !== "string" || value === null || typeof value !== "object") continue
        sessionRouting.set(id, {
          enabled: value.enabled === true,
          mainModel: typeof value.mainModel === "string" ? value.mainModel : null
        })
      }
    }
  } catch {}
  if (Array.isArray(config.routedSessions)) {
    for (const sessionId of config.routedSessions) {
      if (typeof sessionId === "string" && sessionId.length > 0) {
        sessionRouting.set(sessionId, { enabled: true, mainModel: null })
      }
    }
  }
  // A masked hint (••••) is never a real secret; treat it as absent.
  const effectiveApiKey = () =>
    connection.apiKey.length > 0 && !/^•+$/u.test(connection.apiKey) ? connection.apiKey : ""
  const buildLocalRead = () =>
    createLocalBackend({
      kind: backendKind,
      baseUrl: connection.endpoint,
      apiKey: effectiveApiKey(),
      timeoutMs: config.timeoutMs,
      retries: config.retries
    }).read
  const backend =
    config.backend ??
    config.telemetry ??
    { kind: backendKind, read: (...args) => buildLocalRead()(...args) }
  const readTelemetry = typeof backend.read === "function" ? backend.read : backend
  // The router must only pick local models the DSH provider actually exposes.
  // oMLX serves more models than the profile configures; selecting one of those
  // leaves the model switch pending and the turn never runs.
  const catalogModels = new Set()
  // Capability facts per engine model (context window, input modalities) for the
  // Models page. Refreshed with the catalog, not guessed by the UI.
  const engineModelInfo = {}
  // Unknown until the first successful read; "known" with an empty set means the
  // local provider is gone (deleted in DSH), so no local model may be selected.
  let catalogKnown = false
  // Whether DSH itself owns the configured local route (a pinned profile provider).
  let dshLocalPresent = config.localProvider !== undefined || process.env.DSH_ROUTER_LOCAL_PROVIDER !== undefined
  // Engine model load/unload changes the served set; refresh capabilities then.
  const syncCapabilities = createCapabilitySync({
    snapshotOf: () =>
      application !== null && application.cache !== null && typeof application.cache.snapshot === "function"
        ? application.cache.snapshot()
        : null,
    invalidate: () => {
      if (typeof engineAdapter.invalidateCapabilities === "function") engineAdapter.invalidateCapabilities()
    },
    refresh: () => void refreshCatalog()
  })
  const refreshCatalog = async () => {
    const llm = ctx.llm
    if (llm === undefined || llm === null || typeof llm.listModels !== "function") return
    try {
      if (typeof llm.listProviders === "function") {
        const providers = await llm.listProviders()
        dshLocalPresent = Array.isArray(providers) && providers.some((entry) => (entry?.id ?? entry) === localSelectionProvider)
        if (Array.isArray(providers) && !providers.some((entry) => (entry?.id ?? entry) === localSelectionProvider) && !(localSelectionProvider === "engine" && engineRegistered)) {
          catalogModels.clear()
          catalogKnown = true
          return
        }
      }
      const models = await llm.listModels(localSelectionProvider)
      if (!Array.isArray(models)) return
      catalogModels.clear()
      for (const model of models) {
        if (typeof model?.id === "string" && model.id.length > 0) catalogModels.add(model.id)
      }
      catalogKnown = true
      if (localSelectionProvider === "engine" && engineRegistered) {
        try {
          const engineModels = await engineAdapter.listModels("engine")
          if (Array.isArray(engineModels)) {
            for (const key of Object.keys(engineModelInfo)) delete engineModelInfo[key]
            for (const entry of engineModels) {
              if (entry === null || typeof entry !== "object" || typeof entry.id !== "string") continue
              engineModelInfo[entry.id] = {
                ...Number.isFinite(entry.context?.contextWindow)
                  ? { contextWindow: entry.context.contextWindow }
                  : {},
                ...Array.isArray(entry.inputModalities) ? { inputModalities: entry.inputModalities } : {}
              }
            }
          }
        } catch {}
      }
    } catch {
      // A transient provider error keeps the previous catalog state.
    }
  }
  const filteredTelemetry = async (...args) => {
    const snapshot = await readTelemetry(...args)
    if (!catalogKnown || snapshot === null || typeof snapshot !== "object") return snapshot
    const residents = Array.isArray(snapshot.residents)
      ? snapshot.residents.filter((id) => catalogModels.has(id))
      : snapshot.residents
    return { ...snapshot, residents }
  }
  const engineAdapter = createEngineAdapter({
    getConnection: () => connection,
    // Per-model capability overrides for engines that report incomplete metadata.
    modelCapabilities:
      config.modelCapabilities !== null && typeof config.modelCapabilities === "object"
        ? config.modelCapabilities
        : {}
  })
  // Own only the engine route; a pinned profile provider stays DSH-owned.
  let engineRegistered = false
  if (typeof ctx.llm?.registerAdapter === "function") {
    // Register the engine transport under its own id and the legacy local id.
    // Persisted subagent model selections may still name provider "omlx", and
    // without an adapter those turns fail with "no adapter registered".
    try {
      ctx.llm.registerAdapter(["engine", "omlx"], engineAdapter)
      engineRegistered = true
    } catch {
      // A real omlx provider may already exist; keep the engine route alone.
      try {
        ctx.llm.registerAdapter(["engine"], engineAdapter)
        engineRegistered = true
      } catch (error) {
        // A second plugin instance may already own the route; never crash the host.
        if (typeof ctx.logger?.warn === "function") {
          ctx.logger.warn("router: engine provider not registered: " + (error?.message ?? String(error)))
        }
      }
    }
  }
  // Registered before the first catalog read so "engine" is a known provider.
  Promise.resolve().then(() => void refreshCatalog())
  const mapper = createRouteMapper({
    localProvider,
    localSelectionProvider,
    localAvailable: () => dshLocalPresent || (localSelectionProvider === "engine" && engineRegistered),
    localProviders: config.localProviders
  })
  const application = createRouteApplication({
    runtime,
    readPolicy: runtime.get,
    readTelemetry: filteredTelemetry,
    fallbackPolicy: initialPolicy(),
    mapper,
    resolveAgent: (sessionId) => ctx.agents.get(sessionId),
    now: config.now,
    newId: config.newId,
    logger: ctx.logger,
    cacheMaxAgeMs: config.cacheMaxAgeMs,
    isRouted: (sessionId, agent) => {
      if (sessionRouting.get(sessionId)?.enabled === true) return true
      // A subagent inherits its parent session's routing choice.
      const parent = agent?.session?.header?.parentSession
      return typeof parent === "string" && sessionRouting.get(parent)?.enabled === true
    }
  })
  if (config.telemetrySnapshot !== undefined) {
    application.primeTelemetry(config.telemetrySnapshot)
  }

  // Ledger history: JSONL under ledgerDir (defaults to the plugin data dir).
  let ledgerDir =
    typeof config.ledgerDir === "string" && config.ledgerDir.length > 0 ? config.ledgerDir : path.join(dataDir, "ledger")
  let ledgerFile = path.join(ledgerDir, "ledger.jsonl")
  const ensureLedgerDir = () => {
    try {
      fs.mkdirSync(ledgerDir, { recursive: true })
    } catch {}
  }
  const baseRecord = runtime.record
  const appendLedgerRow = (row) => {
    try {
      ensureLedgerDir()
      fs.appendFileSync(ledgerFile, JSON.stringify(row) + "\n")
    } catch {}
  }
  runtime.record = (row) => {
    const result = baseRecord(row)
    if (result !== null && typeof result === "object" && result.row !== undefined) appendLedgerRow(result.row)
    return result
  }
  const loadLedgerRows = () => {
    let text
    try {
      text = fs.readFileSync(ledgerFile, "utf8")
    } catch {
      return
    }
    const loaded = []
    for (const line of text.split("\n")) {
      if (line.trim().length === 0) continue
      try {
        const row = JSON.parse(line)
        if (row !== null && typeof row === "object") loaded.push(row)
      } catch {}
    }
    const existing = new Set(
      (runtime.list().rows ?? []).map((row) => (row !== null && typeof row === "object" ? row.id : undefined))
    )
    for (const row of loaded) {
      if (row !== null && typeof row === "object" && existing.has(row.id)) continue
      const result = baseRecord(row)
      if (result !== null && typeof result === "object" && result.row !== undefined) existing.add(result.row.id)
    }
  }
  loadLedgerRows()
  void application.refreshTelemetry().then(syncCapabilities)

  // S5: pollSeconds is live — the settings endpoint reschedules this timer.
  let pollIntervalMs =
    typeof config.pollIntervalMs === "number" && config.pollIntervalMs > 0 ? config.pollIntervalMs : 2000
  let pollTimer = null
  const schedulePoll = () => {
    if (config.poll === false) return
    pollTimer = setTimeout(() => {
      void application.refreshTelemetry().then(syncCapabilities)
      schedulePoll()
    }, pollIntervalMs)
    pollTimer.unref?.()
  }
  schedulePoll()
  if (typeof ctx.effect === "function") {
    ctx.effect(() => () => {
      if (pollTimer !== null) clearTimeout(pollTimer)
    }, "router.telemetryPoll()")
  }

  const catalogInterval = setInterval(() => void refreshCatalog(), 10000)
  catalogInterval.unref?.()
  if (typeof ctx.effect === "function") {
    ctx.effect(() => () => clearInterval(catalogInterval), "router.catalogPoll()")
  }

  const routing = createRoutingController({
    runtime,
    readTelemetry,
    fallbackPolicy: initialPolicy(),
    now: config.now,
    newId: config.newId,
    logger: ctx.logger
  })
  const definitions = createToolDefinitions(runtime, { routing })

  // Host evidence data path: one backend-agnostic model, four exact read-only
  // routes on ctx.webServer. ctx.inject keeps the plugin loadable on hosts that
  // do not compose a web server (the routes simply never mount there).
  const engineEndpoint = (() => {
    try {
      return new URL(omlxBaseUrl).host + "/admin/api"
    } catch {
      return omlxBaseUrl
    }
  })()
  const configuredEndpoint = config.oMLXBaseUrl !== undefined
  const environmentEndpoint =
    process.env.DSH_ROUTER_OMLX_URL !== undefined || process.env.OMLX_BASE_URL !== undefined
  // Remote models come only from runtime discovery. There is no config fallback:
  // naming a model in config is the Run 23 defect the policy now owns.
  let remoteModels = []
  // Every known local provider: the routed local provider, the profile's local
  // providers, and the built-in local set (omlx/mtplx/mtplx-inkling/lamq). A
  // provider in this set is never a remote model source.
  const localProviderIds = new Set(
    [
      localProvider,
      localSelectionProvider,
      "router",
      ...DEFAULT_LOCAL_PROVIDERS,
      ...(Array.isArray(config.localProviders) ? config.localProviders : [])
    ].filter((p) => typeof p === "string" && p.length > 0)
  )
  const enumerateRemoteModels = async () => {
    try {
      const llm = ctx.llm ?? (typeof ctx.get === "function" ? ctx.get("llm") : undefined)
      if (llm === undefined || typeof llm.listProviders !== "function") {
        ctx.logger?.info?.("[router] llm service unavailable for remote enumeration")
        return
      }
      const providers = await llm.listProviders()
      const discovered = []
      for (const provider of providers) {
        if (provider === null || typeof provider !== "object") continue
        const id = typeof provider.id === "string" ? provider.id : provider
        if (typeof id !== "string" || localProviderIds.has(id)) continue
        let models = []
        try {
          models = await llm.listModels(id)
        } catch {
          continue
        }
        for (const model of models) {
          if (model === null || typeof model !== "object" || typeof model.id !== "string") continue
          discovered.push({
            provider: id,
            model: model.id,
            label: typeof model.name === "string" && model.name.length > 0 ? model.name : model.id,
            role: model.id === (runtime.get().mainModel?.model ?? null) ? "main" : "advisory"
          })
        }
      }
      if (discovered.length > 0) {
        remoteModels = discovered
        ctx.logger?.info?.("[router] remote models enumerated: " + discovered.map((m) => m.provider + "/" + m.model).join(", "))
        // R-23-05: migrate a legacy label-only mainModel against the discovery.
        // An unambiguous match becomes the applicable reference; otherwise the
        // field reports that it needs a choice and no remote route is applied.
        const currentPolicy = runtime.get()
        const legacy = typeof runtime.legacyMainModel === "function" ? runtime.legacyMainModel() : null
        if (legacy !== null) {
          const resolved = resolveMainModel(legacy, discovered)
          if (resolved.ok && resolved.ref !== null) {
            runtime.write({ mainModel: resolved.ref }, currentPolicy.rev)
          } else {
            ctx.logger?.warn?.("[router] policy mainModel needs a choice (" + resolved.reason + "); no remote route will be applied until one is picked")
          }
        }
      }
    } catch {
      // Enumeration is best-effort; discovery is the only remote model source.
    }
  }
  void enumerateRemoteModels()
  if (config.poll !== false) {
    const enumInterval = setInterval(() => void enumerateRemoteModels(), 10_000)
    enumInterval.unref?.()
    if (typeof ctx.effect === "function") {
      ctx.effect(() => () => clearInterval(enumInterval), "router.remoteEnumeration()")
    }
  }
  const evidenceAdapter = createEvidenceAdapter({
    runtime,
    backend: { kind: typeof backend.kind === "string" ? backend.kind : "unknown", baseUrl: omlxBaseUrl },
    cache: application.cache,
    now: config.now,
    cacheMaxAgeMs: config.cacheMaxAgeMs,
    getRemoteModels: () => remoteModels,
    getModelCapabilities: () => ({
      models: engineModelInfo,
      report:
        typeof engineAdapter.capabilitiesReport === "function" ? engineAdapter.capabilitiesReport() : null
    }),
    engine: {
      kind: typeof backend.kind === "string" ? backend.kind : "omlx",
      label: "oMLX",
      version: config.backendVersion ?? "0.8.3"
    },
    getConnection: () => ({
      endpoint: connection.endpoint,
      authKind: effectiveApiKey().length > 0 ? "bearer" : "none",
      keyPresent: effectiveApiKey().length > 0,
      source: "config"
    }),
    probe: () => application.refreshTelemetry().then(syncCapabilities)
  })
  const updateEngineConnection = (body) => {
    const source = body !== null && typeof body === "object" ? body : {}
    const endpoint = source.endpoint
    if (typeof endpoint !== "string" || endpoint.trim().length === 0) {
      return { ok: false, status: 400, error: { field: "endpoint", message: "endpoint is required" } }
    }
    let parsed
    try {
      parsed = new URL(endpoint)
    } catch {
      return { ok: false, status: 400, error: { field: "endpoint", message: "endpoint must be an http(s) URL" } }
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, status: 400, error: { field: "endpoint", message: "endpoint must be an http(s) URL" } }
    }
    // The telemetry adapter appends /admin/api/*, so accept a base URL (or one that
    // already includes /admin/api or /admin) and normalize it to the base URL.
    const base = normalizeEndpoint(endpoint)
    const apiKey = source.apiKey
    if (apiKey !== undefined && typeof apiKey !== "string") {
      return { ok: false, status: 400, error: { field: "apiKey", message: "apiKey must be a string" } }
    }
    const providedKey = typeof apiKey === "string" ? apiKey.trim() : ""
    // The masked hint (••••) is not a real key: keep the stored key when it is
    // unchanged or empty.
    const isMask = /^•+$/u.test(providedKey)
    const nextKey = providedKey.length > 0 && !isMask ? providedKey : connection.apiKey
    connection = { endpoint: base, apiKey: nextKey }
    persistConnection()
    return { ok: true }
  }
  const readConnection = (webCtx) => {
    if (typeof webCtx.get !== "function") return undefined
    try {
      return webCtx.get("connection")
    } catch {
      return undefined
    }
  }
  const mountEvidenceRoutes = (webCtx) => {
    const authorize = (req) => {
      const connection = readConnection(webCtx)
      if (connection === undefined || connection === null || typeof connection.requestRejection !== "function") {
        return undefined
      }
      return connection.requestRejection({ headers: req.headers })
    }
    const authLabel = () => {
      const connection = readConnection(webCtx)
      return connection !== undefined && connection !== null && typeof connection.requestRejection === "function"
        ? "connection"
        : "unauthenticated"
    }
    const onSave = async (body) => {
      const result = updateEngineConnection(body)
      if (result.ok !== true) return result
      await refreshCatalog()
      await application.refreshTelemetry()
      syncCapabilities()
      return { ok: true, payload: evidenceAdapter.engine() }
    }
    // S5 operational defaults (no policy writes; the sentence is Overview's).
    const settingsState = {
      ledgerDir,
      pollSeconds: Math.max(1, Math.round((typeof config.pollIntervalMs === "number" ? config.pollIntervalMs : 2000) / 1000)),
      advisory: config.advisory === true,
      version: 1
    }
    const settingsGet = () => ({
      endpoint: connection.endpoint,
      ledgerDir: settingsState.ledgerDir,
      pollSeconds: settingsState.pollSeconds,
      advisory: settingsState.advisory,
      version: settingsState.version
    })
    const settingsSave = async (body, ifMatch) => {
      const expected = Number.parseInt(String(ifMatch ?? ""), 10)
      if (!Number.isInteger(expected) || expected !== settingsState.version) {
        return { ok: false, status: 409, payload: settingsGet() }
      }
      const patch = body !== null && typeof body === "object" ? body : {}
      if (patch.endpoint !== undefined) {
        if (typeof patch.endpoint !== "string") {
          return { ok: false, status: 400, error: { field: "endpoint", message: "endpoint must be a string" } }
        }
        const result = updateEngineConnection({ endpoint: patch.endpoint })
        if (result.ok !== true) return { ok: false, status: 400, error: result.error }
        await refreshCatalog()
        await application.refreshTelemetry()
        syncCapabilities()
      }
      if (patch.ledgerDir !== undefined) {
        if (typeof patch.ledgerDir !== "string" || patch.ledgerDir.length > 1024) {
          return { ok: false, status: 400, error: { field: "ledgerDir", message: "ledgerDir must be a path string" } }
        }
        settingsState.ledgerDir = patch.ledgerDir
        ledgerDir = patch.ledgerDir
        ledgerFile = path.join(ledgerDir, "ledger.jsonl")
        loadLedgerRows()
      }
      if (patch.pollSeconds !== undefined) {
        const value = Number(patch.pollSeconds)
        if (!Number.isInteger(value) || value < 1 || value > 3600) {
          return { ok: false, status: 400, error: { field: "pollSeconds", message: "pollSeconds must be 1..3600" } }
        }
        settingsState.pollSeconds = value
        pollIntervalMs = value * 1000
        if (pollTimer !== null) clearTimeout(pollTimer)
        schedulePoll()
        void application.refreshTelemetry().then(syncCapabilities)
      }
      if (patch.advisory !== undefined) {
        if (typeof patch.advisory !== "boolean") {
          return { ok: false, status: 400, error: { field: "advisory", message: "advisory must be a boolean" } }
        }
        settingsState.advisory = patch.advisory
      }
      settingsState.version += 1
      return { ok: true, payload: settingsGet() }
    }
    for (const route of createRouterRoutes(evidenceAdapter, { authorize, authLabel, onSave, onSettingsGet: settingsGet, onSettingsSave: settingsSave })) {
      if (typeof webCtx.effect === "function") {
        webCtx.effect(() => webCtx.webServer.register(route), `router: ${route.path}`)
      } else {
        webCtx.webServer.register(route)
      }
    }

    const respondJson = (res, status, value) => {
      const body = JSON.stringify(value)
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "content-length": String(Buffer.byteLength(body)),
        [AUTH_HEADER]: authLabel()
      })
      res.end(body)
    }
    const readSessionJson = (req) => {
      if (req.body !== undefined && typeof req.body === "object" && req.body !== null) {
        return Promise.resolve(req.body)
      }
      return new Promise((resolve, reject) => {
        const chunks = []
        let total = 0
        req.on("data", (chunk) => {
          total += chunk.length
          if (total > 16_384) reject(new Error("request body too large"))
          else chunks.push(chunk)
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
    const sessionRoutingHandler = async (req, res) => {
      if (authorize(req) === 401 || authorize(req) === 403) {
        const rejection = authorize(req)
        res.writeHead(rejection, { "content-type": "text/plain; charset=utf-8", [AUTH_HEADER]: authLabel() })
        res.end(rejection === 401 ? "unauthorized" : "forbidden")
        return
      }
      const url = new URL(req.url ?? "/", "http://router.local")
      if (req.method === "GET") {
        const sessionId = url.searchParams.get("sessionId")
        const entry = typeof sessionId === "string" && sessionId.length > 0 ? sessionRouting.get(sessionId) : undefined
        let currentProvider = null
        let currentModel = null
        try {
          const agent = typeof sessionId === "string" && sessionId.length > 0 ? ctx.agents?.get(sessionId) : undefined
          const current = typeof agent?.model?.current === "function" ? agent.model.current() : null
          if (current !== null && typeof current.model === "string") {
            currentProvider = typeof current.provider === "string" ? current.provider : null
            currentModel = current.model
          }
        } catch {
          currentProvider = null
          currentModel = null
        }
        respondJson(res, 200, {
          enabled: entry?.enabled === true,
          mainModel: entry?.mainModel ?? null,
          currentProvider,
          currentModel
        })
        return
      }
      if (req.method === "POST") {
        let body
        try {
          body = await readSessionJson(req)
        } catch {
          respondJson(res, 400, { ok: false, error: { field: "body", message: "invalid JSON body" } })
          return
        }
        const sessionId = body !== null && typeof body === "object" ? body.sessionId : undefined
        const enabled = body !== null && typeof body === "object" ? body.enabled : undefined
        if (typeof sessionId !== "string" || sessionId.length === 0) {
          respondJson(res, 400, { ok: false, error: { field: "sessionId", message: "sessionId is required" } })
          return
        }
        if (typeof enabled !== "boolean") {
          respondJson(res, 400, { ok: false, error: { field: "enabled", message: "enabled must be a boolean" } })
          return
        }
        let mainModel = null
        if (enabled) {
          try {
            const agent = ctx.agents?.get(sessionId)
            const current = typeof agent?.model?.current === "function" ? agent.model.current() : null
            mainModel = current !== null && typeof current.model === "string" ? current.model : null
          } catch {
            mainModel = null
          }
        }
        sessionRouting.set(sessionId, { enabled, mainModel })
        persistSessionRouting()
        respondJson(res, 200, { sessionId, enabled, mainModel })
        return
      }
      res.writeHead(405, { "content-type": "text/plain; charset=utf-8", allow: "GET, POST", [AUTH_HEADER]: authLabel() })
      res.end()
    }
    const sessionRoutingRoute = { kind: "exact", path: "/api/router/session-routing", handler: sessionRoutingHandler }
    if (typeof webCtx.effect === "function") {
      webCtx.effect(() => webCtx.webServer.register(sessionRoutingRoute), "router: /api/router/session-routing")
    } else {
      webCtx.webServer.register(sessionRoutingRoute)
    }

    const policyHandler = async (req, res) => {
      const rejection = authorize(req)
      if (rejection === 401 || rejection === 403) {
        res.writeHead(rejection, { "content-type": "text/plain; charset=utf-8", [AUTH_HEADER]: authLabel() })
        res.end(rejection === 401 ? "unauthorized" : "forbidden")
        return
      }
      if (req.method === "GET") {
        respondJson(res, 200, { policy: runtime.get() })
        return
      }
      if (req.method === "POST") {
        let body
        try {
          body = await readSessionJson(req)
        } catch {
          respondJson(res, 400, { ok: false, error: { field: "body", message: "invalid JSON body" } })
          return
        }
        const source = body !== null && typeof body === "object" ? body : {}
        if (!Number.isInteger(source.expectedRev)) {
          respondJson(res, 400, { ok: false, error: { field: "expectedRev", message: "expectedRev must be an integer" } })
          return
        }
        const result = runtime.write(source.patch !== null && typeof source.patch === "object" ? source.patch : {}, source.expectedRev)
        if (result.conflict === true) {
          respondJson(res, 409, { ok: false, conflict: true, policy: result.current })
          return
        }
        if (result.invalid === true) {
          respondJson(res, 400, { ok: false, error: { field: result.field ?? "patch", message: "invalid policy value" } })
          return
        }
        respondJson(res, 200, { ok: true, policy: result.policy })
        return
      }
      res.writeHead(405, { "content-type": "text/plain; charset=utf-8", allow: "GET, POST", [AUTH_HEADER]: authLabel() })
      res.end()
    }
    const policyRoute = { kind: "exact", path: "/api/router/policy", handler: policyHandler }
    if (typeof webCtx.effect === "function") {
      webCtx.effect(() => webCtx.webServer.register(policyRoute), "router: /api/router/policy")
    } else {
      webCtx.webServer.register(policyRoute)
    }

    // Runtime probe used by verification: is the engine provider mounted, and
    // which models does its adapter currently see on the engine?
    const engineProviderHandler = async (req, res) => {
      const rejection = authorize(req)
      if (rejection === 401 || rejection === 403) {
        res.writeHead(rejection, { "content-type": "text/plain; charset=utf-8", [AUTH_HEADER]: authLabel() })
        res.end(rejection === 401 ? "unauthorized" : "forbidden")
        return
      }
      if (req.method !== "GET") {
        res.writeHead(405, { "content-type": "text/plain; charset=utf-8", allow: "GET", [AUTH_HEADER]: authLabel() })
        res.end()
        return
      }
      let registered = false
      try {
        const providers = await ctx.llm.listProviders()
        registered = Array.isArray(providers) && providers.some((entry) => (entry?.id ?? entry) === localSelectionProvider)
      } catch {
        registered = false
      }
      let models = []
      try {
        models = await engineAdapter.listModels(localSelectionProvider)
      } catch {
        models = []
      }
      // Exercise DSH's own catalog validation (provider match, non-empty id/name).
      let catalogOk = false
      let runtimeModels = []
      try {
        const catalog = await ctx.llm.listModels(localSelectionProvider)
        catalogOk = Array.isArray(catalog)
        runtimeModels = catalogOk ? catalog.map((model) => model.id) : []
      } catch {
        catalogOk = false
      }
      respondJson(res, 200, {
        provider: localSelectionProvider,
        registered,
        catalogOk,
        models: Array.isArray(models) ? models.map((model) => model.id) : [],
        runtimeModels
      })
    }
    const engineProviderRoute = { kind: "exact", path: "/api/router/engine-provider", handler: engineProviderHandler }
    if (typeof webCtx.effect === "function") {
      webCtx.effect(() => webCtx.webServer.register(engineProviderRoute), "router: /api/router/engine-provider")
    } else {
      webCtx.webServer.register(engineProviderRoute)
    }
  }
  if (typeof ctx.inject === "function") {
    ctx.inject(["webServer"], (webCtx) => mountEvidenceRoutes(webCtx))
  } else if (ctx.webServer !== undefined) {
    mountEvidenceRoutes(ctx)
  } else if (typeof ctx.logger?.warn === "function") {
    ctx.logger.warn("router evidence routes not mounted: ctx.webServer is unavailable")
  }

  ctx.tools.register(definitions.router_policy)
  ctx.tools.register(definitions.router_ledger)
  ctx.tools.register(definitions.router_route)
  ctx.on("agent/status", application.handleStatus)
  ctx.on("session/event", application.handleTurnStart)
  ctx.on("session/disposed", application.handleSessionDisposed)
  ctx.on("agent/inbox/claimed", application.handleClaimed)
  ctx.on("agent/pre-step", application.handlePreStep)
  return application
}
