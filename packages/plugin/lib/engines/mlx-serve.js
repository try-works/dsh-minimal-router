/**
 * Run 39: the mlx-serve Engine source.
 *
 * Every read is mapped to a probed endpoint of mlx-serve 26.12.2 (analysis in
 * runs/39-mlx-serve-adapter/run.json):
 *   catalogue  GET  /v1/models   (Ollama-shaped: models[] + data[])
 *   contract   GET  /props       (n_ctx, total_slots, model_alias)
 *   activity   GET  /slots       (per-slot is_processing)
 *   memory     GET  /metrics.json, only when the server was started --metrics
 *   speed      the completion's own timings.predicted_per_second
 *   health     GET  /health
 *
 * mlx-serve has no admin API (/admin, /stats, /api/ps are 404), so memory,
 * pressure, pinning and a waiting queue are declared unavailable with a reason
 * rather than mapped onto an invented number (DEC-39-03).
 */
import { finiteOrNull, trimBase, unavailable } from "./contract.js"

export const MLX_SERVE_KIND = "mlx-serve"

/** The normal form for one catalogue entry. */
export const catalogueEntry = (raw) => {
  const id = typeof raw?.id === "string" && raw.id.length > 0 ? raw.id : typeof raw?.model === "string" ? raw.model : null
  if (id === null) return null
  const aliases = Array.isArray(raw?.aliases) ? raw.aliases.filter((alias) => typeof alias === "string") : []
  const architecture = raw?.architecture !== null && typeof raw?.architecture === "object" ? raw.architecture : {}
  const window = finiteOrNull(architecture.context_length) ?? finiteOrNull(architecture.max_position_embeddings)
  return { id, aliases, contextWindow: window }
}

/** The catalogue from an mlx-serve /v1/models payload, de-duplicated by id. */
export const catalogueOf = (payload) => {
  const entries = []
  const seen = new Set()
  const push = (raw) => {
    const entry = catalogueEntry(raw)
    if (entry === null || seen.has(entry.id)) return
    seen.add(entry.id)
    entries.push(entry)
  }
  for (const raw of Array.isArray(payload?.data) ? payload.data : []) push(raw)
  for (const raw of Array.isArray(payload?.models) ? payload.models : []) push(raw)
  return entries
}

/** The contract from a /props payload: the window actually served and the slot ceiling. */
export const contractOf = (props) => ({
  contextWindow: finiteOrNull(props?.default_generation_settings?.n_ctx) ?? finiteOrNull(props?.n_ctx),
  concurrency: finiteOrNull(props?.total_slots),
  modelAlias: typeof props?.model_alias === "string" && props.model_alias.length > 0 ? props.model_alias : null
})

/** Activity from a /slots payload. mlx-serve exposes no waiting queue. */
export const activityOf = (slots) => {
  const list = Array.isArray(slots) ? slots : []
  const processing = list.filter((slot) => slot?.is_processing === true).length
  const window = list.length > 0 ? finiteOrNull(list[0]?.n_ctx) : null
  return { processing, waiting: null, contextWindow: window }
}

/**
 * Memory and pressure. A 501/404 or a payload without the fields means the
 * engine was not started with --metrics: unavailable, with that reason.
 */
export const memoryOf = (metrics, httpStatus) => {
  if (httpStatus === 501 || httpStatus === 404 || metrics === null || metrics === undefined) {
    return {
      usedBytes: null,
      maxBytes: null,
      pressure: null,
      unavailable: "mlx-serve exposes memory metrics only when started with --metrics"
    }
  }
  const used = finiteOrNull(metrics?.memory_used_bytes) ?? finiteOrNull(metrics?.memory?.used_bytes)
  const max = finiteOrNull(metrics?.memory_total_bytes) ?? finiteOrNull(metrics?.memory?.total_bytes)
  const pressure = typeof metrics?.memory_pressure === "string" ? metrics.memory_pressure : null
  if (used === null && max === null && pressure === null) {
    return {
      usedBytes: null,
      maxBytes: null,
      pressure: null,
      unavailable: "mlx-serve reported no memory fields in metrics"
    }
  }
  return { usedBytes: used, maxBytes: max, pressure, unavailable: null }
}

/**
 * The fresh per-request speed from a completion body. mlx-serve reports
 * timings.predicted_per_second; the wall clock is only a fallback.
 */
export const speedOf = (body, usage) => {
  const u = usage !== null && typeof usage === "object" ? usage : body?.usage ?? {}
  const timings = body?.timings !== null && typeof body?.timings === "object" ? body.timings : {}
  return {
    generationTps: finiteOrNull(timings.predicted_per_second),
    promptTps: finiteOrNull(timings.prompt_per_second),
    completionTokens: finiteOrNull(u.completion_tokens) ?? finiteOrNull(timings.predicted_n),
    promptTokens: finiteOrNull(u.prompt_tokens) ?? finiteOrNull(timings.prompt_n)
  }
}

/** The observation the ledger joins: the engine id and its per-request timings. */
export const observationOf = (body, usage) => {
  const speed = speedOf(body, usage)
  return {
    engineRequestId: typeof body?.id === "string" && body.id.length > 0 ? body.id : null,
    promptTokens: speed.promptTokens,
    completionTokens: speed.completionTokens,
    firstTokenMs: null,
    promptEvalMs: finiteOrNull(body?.timings?.prompt_ms),
    generationMs: finiteOrNull(body?.timings?.predicted_ms),
    generationTps: speed.generationTps,
    promptTps: speed.promptTps
  }
}

/**
 * Build the source. One connection, one source: nothing here reads a second
 * engine or falls back to one (DEC-39-02).
 */
export const createMlxServeSource = ({ getConnection, fetchImpl, now = Date.now } = {}) => {
  const connectionOf = () => {
    const connection = typeof getConnection === "function" ? getConnection() : {}
    return connection !== null && typeof connection === "object" ? connection : {}
  }
  const doFetch = typeof fetchImpl === "function" ? fetchImpl : (...args) => globalThis.fetch(...args)
  const request = async (path, init) => {
    const connection = connectionOf()
    const base = trimBase(connection.endpoint)
    const headers = { accept: "application/json", ...(init?.headers ?? {}) }
    const key = typeof connection.apiKey === "string" ? connection.apiKey : ""
    if (key.length > 0 && !/^•+$/u.test(key)) headers.authorization = "Bearer " + key
    const response = await doFetch(base + path, { ...init, headers })
    let body = null
    try {
      body = await response.json()
    } catch {
      body = null
    }
    return { status: response.status, body }
  }
  return {
    kind: MLX_SERVE_KIND,
    label: "mlx-serve",
    async catalogue() {
      const { status, body } = await request("/v1/models")
      if (status < 200 || status >= 300) throw new Error("mlx-serve catalogue HTTP " + status)
      return catalogueOf(body)
    },
    async contract() {
      const { status, body } = await request("/props")
      if (status < 200 || status >= 300) return { contextWindow: null, concurrency: null, modelAlias: null }
      return contractOf(body)
    },
    async activity() {
      const { status, body } = await request("/slots")
      if (status < 200 || status >= 300) return { processing: null, waiting: null, contextWindow: null }
      return activityOf(body)
    },
    async memory() {
      const { status, body } = await request("/metrics.json")
      return memoryOf(body, status)
    },
    speedOf,
    observationOf,
    async health() {
      const started = now()
      try {
        const { status } = await request("/health")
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

export { unavailable }
