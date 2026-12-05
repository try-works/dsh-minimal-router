/**
 * Run 39: the oMLX Engine source.
 *
 * Same contract as mlx-serve (DEC-39-01), so routing and the pages never see an
 * engine's wire shape. Every read is the one the existing adapter/telemetry code
 * already uses:
 *   catalogue  GET /v1/models (+ /admin/api/models for the served context window)
 *   contract   GET /admin/api/global-settings engineMax + the model's window
 *   activity   GET /admin/api/activity (active, waiting, memory, pressure)
 *   memory     the same activity payload
 *   speed      usage.generation_tokens_per_second (DEC-37-10: fresh per request)
 *   health     GET /v1/models
 */
import { engineAdminBaseUrl, engineBaseUrl } from "../engine-adapter.js"
import { finiteOrNull, trimBase } from "./contract.js"

export const OMLX_KIND = "omlx"

/** The normal form for one catalogue entry, from either oMLX catalogue read. */
export const catalogueEntry = (raw, adminModel) => {
  const id = typeof raw?.id === "string" && raw.id.length > 0 ? raw.id : null
  if (id === null) return null
  const window =
    finiteOrNull(adminModel?.model_context_length)
    ?? finiteOrNull(raw?.max_model_len)
    ?? finiteOrNull(raw?.context_length)
  return { id, aliases: [], contextWindow: window }
}

/** The catalogue of an oMLX /v1/models payload, merged with /admin/api/models. */
export const catalogueOf = (models, admin) => {
  const adminModels = Array.isArray(admin?.models) ? admin.models : []
  const byId = new Map()
  for (const model of adminModels) {
    if (typeof model?.id === "string") byId.set(model.id, model)
  }
  const entries = []
  const seen = new Set()
  for (const raw of Array.isArray(models?.data) ? models.data : Array.isArray(models?.models) ? models.models : []) {
    const entry = catalogueEntry(raw, byId.get(raw?.id))
    if (entry === null || seen.has(entry.id)) continue
    seen.add(entry.id)
    entries.push(entry)
  }
  for (const model of adminModels) {
    if (typeof model?.id !== "string" || seen.has(model.id)) continue
    seen.add(model.id)
    entries.push(catalogueEntry(model, model))
  }
  return entries.filter((entry) => entry !== null)
}

/** The contract: the scheduler ceiling and the model's served window. */
export const contractOf = (settings, admin) => {
  const models = Array.isArray(admin?.models) ? admin.models : []
  const preferred = models.find((model) => model?.is_default === true && model?.pinned !== true)
    ?? models.find((model) => model?.pinned === true)
    ?? models[0]
  return {
    contextWindow: finiteOrNull(preferred?.model_context_length),
    concurrency: finiteOrNull(settings?.engineMax),
    modelAlias: typeof preferred?.id === "string" ? preferred.id : null
  }
}

/** Activity from /admin/api/activity. */
export const activityOf = (active) => ({
  processing: finiteOrNull(active?.total_active_requests),
  waiting: finiteOrNull(active?.total_waiting_requests),
  contextWindow: null
})

/** Memory and pressure from the same activity payload. */
export const memoryOf = (active) => {
  const used = finiteOrNull(active?.model_memory_used)
  const max = finiteOrNull(active?.model_memory_max)
  const pressure = typeof active?.memory_pressure?.pressure_level === "string" ? active.memory_pressure.pressure_level : null
  if (used === null && max === null && pressure === null) {
    return { usedBytes: null, maxBytes: null, pressure: null, unavailable: "oMLX reported no memory fields" }
  }
  return { usedBytes: used, maxBytes: max, pressure, unavailable: null }
}

/**
 * Speed from an oMLX completion. oMLX reports the engine's own decode rate in
 * usage; there is no wall-clock guess here (DEC-37-10).
 */
export const speedOf = (body, usage) => {
  const u = usage !== null && typeof usage === "object" ? usage : body?.usage ?? {}
  return {
    generationTps: finiteOrNull(u.generation_tokens_per_second),
    promptTps: finiteOrNull(u.prompt_tokens_per_second),
    completionTokens: finiteOrNull(u.completion_tokens),
    promptTokens: finiteOrNull(u.prompt_tokens)
  }
}

/** The observation the ledger joins (same fields as the mlx-serve source). */
export const observationOf = (body, usage) => {
  const u = usage !== null && typeof usage === "object" ? usage : body?.usage ?? {}
  const secondsToMs = (value) => {
    const number = Number(value)
    return Number.isFinite(number) ? Math.round(number * 1000) : null
  }
  const speed = speedOf(body, u)
  return {
    engineRequestId: typeof body?.id === "string" && body.id.length > 0 ? body.id : null,
    promptTokens: speed.promptTokens,
    completionTokens: speed.completionTokens,
    firstTokenMs: secondsToMs(u.time_to_first_token),
    promptEvalMs: secondsToMs(u.prompt_eval_duration),
    generationMs: secondsToMs(u.generation_duration),
    generationTps: speed.generationTps,
    promptTps: speed.promptTps
  }
}

/** Build the oMLX source against one connection. */
export const createOmlxSource = ({ getConnection, fetchImpl, now = Date.now } = {}) => {
  const connectionOf = () => {
    const connection = typeof getConnection === "function" ? getConnection() : {}
    return connection !== null && typeof connection === "object" ? connection : {}
  }
  const doFetch = typeof fetchImpl === "function" ? fetchImpl : (...args) => globalThis.fetch(...args)
  const request = async (url) => {
    const connection = connectionOf()
    const headers = { accept: "application/json" }
    const key = typeof connection.apiKey === "string" ? connection.apiKey : ""
    if (key.length > 0 && !/^•+$/u.test(key)) headers.authorization = "Bearer " + key
    const response = await doFetch(url, { headers })
    let body = null
    try {
      body = await response.json()
    } catch {
      body = null
    }
    return { status: response.status, body }
  }
  const base = () => trimBase(engineBaseUrl(connectionOf().endpoint))
  const admin = () => engineAdminBaseUrl(connectionOf().endpoint)
  return {
    kind: OMLX_KIND,
    label: "oMLX",
    async catalogue() {
      const models = await request(base() + "/v1/models")
      if (models.status < 200 || models.status >= 300) throw new Error("oMLX catalogue HTTP " + models.status)
      const adminModels = await request(admin() + "/models")
      return catalogueOf(models.body, adminModels.body)
    },
    async contract() {
      const [settings, models] = await Promise.all([request(admin() + "/global-settings"), request(admin() + "/models")])
      if (settings.status < 200 || settings.status >= 300) {
        return { contextWindow: finiteOrNull(contractOf(null, models.body).contextWindow), concurrency: null, modelAlias: contractOf(null, models.body).modelAlias }
      }
      return contractOf(settings.body, models.body)
    },
    async activity() {
      const { status, body } = await request(admin() + "/activity")
      if (status < 200 || status >= 300) return { processing: null, waiting: null, contextWindow: null }
      return activityOf(body)
    },
    async memory() {
      const { status, body } = await request(admin() + "/activity")
      if (status < 200 || status >= 300) {
        return { usedBytes: null, maxBytes: null, pressure: null, unavailable: "oMLX activity endpoint answered HTTP " + status }
      }
      return memoryOf(body)
    },
    speedOf,
    observationOf,
    async health() {
      const started = now()
      try {
        const { status } = await request(base() + "/v1/models")
        return {
          status: status >= 200 && status < 300 ? "healthy" : "unreachable",
          httpStatus: status,
          latencyMs: Math.max(0, now() - started)
        }
      } catch {
        return { status: "unreachable", httpStatus: null, latencyMs: null }
      }
    }
  }
}
