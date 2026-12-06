import {
  decodeActivityPayload,
  decodeEnginePayload,
  decodeEngineSaveResponse,
  decodeHealth,
  decodeModelsPayload,
  decodeRoutingPayload,
  decodeTelemetryPayload,
  type ActivityPayload,
  type EnginePayload,
  type Health,
  type ModelsPayload,
  type RoutingPayload,
  type TelemetryPayload
} from "../../domain/src/evidence.ts"

/**
 * Same-origin evidence fetch/decode for the approved five-tab Router page.
 * The React shell owns this boundary; Authentication is the DSH browser
 * session cookie the host already issued. "Test connection" is the same route
 * with ?probe=1, so the UI never reaches a backend directly.
 */

export type EvidenceTab = "models" | "routing" | "activity" | "engine" | "telemetry"
export type EvidencePagePayload = ModelsPayload | RoutingPayload | ActivityPayload | EnginePayload | TelemetryPayload

export type EvidenceFetchResult =
  | { readonly ok: true; readonly status: number; readonly payload: EvidencePagePayload }
  | {
      readonly ok: false
      readonly status: number | null
      readonly message: string
      /** The dotted path of the field that diverged (decode failures only). */
      readonly field?: string
      /** Whether a plain re-read can recover; false for contract mismatches. */
      readonly retryable: boolean
    }

export const evidencePath = (tab: EvidenceTab, probe = false): string =>
  `/api/router/${tab}${probe ? "?probe=1" : ""}`

/**
 * Run 26: the browser reloads this client bundle from disk while the DSH
 * process keeps the host modules it loaded at start, so a rebuilt client can
 * face the previous host generation. Before Run 23 the host sent
 * `evidence.policy.mainModel` as the model label string; the current domain
 * contract is `{ provider, model, label }` or null
 * (packages/domain/src/policy.ts). Failing the whole payload on that one legacy
 * field turns every evidence tab into "Evidence payload did not match the
 * shared schema", which is what the live host did. Upgrade the label at this
 * boundary instead.
 *
 * A legacy label cannot name its provider, so provider stays empty; an empty
 * label means no model was chosen. The host never accepts this shape back, so
 * the upgraded value cannot leak into a write.
 */
export const upgradeLegacyEvidencePayload = (value: unknown): unknown => {
  if (value === null || typeof value !== "object") return value
  const record = value as Record<string, unknown>
  const evidence = record.evidence
  if (evidence === null || typeof evidence !== "object") return value
  const policy = (evidence as Record<string, unknown>).policy
  if (policy === null || typeof policy !== "object") return value
  const mainModel = (policy as Record<string, unknown>).mainModel
  if (typeof mainModel !== "string") return value
  return {
    ...record,
    evidence: {
      ...(evidence as Record<string, unknown>),
      policy: {
        ...(policy as Record<string, unknown>),
        mainModel:
          mainModel.length === 0 ? null : { provider: "", model: mainModel, label: mainModel }
      }
    }
  }
}

/**
 * Decode one evidence body through the shared domain contract.
 *
 * Run 36 (DEC-36-01/05/17) removed the policy's scope fields from that contract:
 * a current host sends no subagentScope/mainScope, and the schema strips them
 * from a body that still carries them, so an older payload decodes rather than
 * failing the tab. A row that recorded the removed 'scope' gate keeps loading
 * (LedgerGateLoadSchema) and the pages render it by name. No migration is
 * needed here: the Routing view is scopeless by construction.
 */
export const decodeEvidencePayload = (tab: EvidenceTab, value: unknown): EvidencePagePayload => {
  const body = upgradeLegacyEvidencePayload(value)
  switch (tab) {
    case "models":
      return decodeModelsPayload(body)
    case "telemetry":
      return decodeTelemetryPayload(body)
    case "routing":
      return decodeRoutingPayload(body)
    case "activity":
      return decodeActivityPayload(body)
    case "engine":
      return decodeEnginePayload(body)
  }
}

/** The settled state of one decoded payload. Transport failures are separate. */
export type EvidenceSurfaceState = "ready" | "empty" | "stale" | "partial"

export const classifyEvidence = (
  tab: EvidenceTab,
  payload: EvidencePagePayload,
  nowMs: number
): EvidenceSurfaceState => {
  const evidence = payload.evidence
  if (tab === "models" && payload.kind === "models") {
    // The remote catalog comes from the configured remote models, not policy
    // display names. Render those rows even when no local resident was
    // discovered, so Models never becomes a bare EMPTY while a remote model is
    // configured.
    const hasRemote = payload.view.remoteModels.length > 0
    if (payload.view.residents.length === 0 && evidence.telemetry.snapshot === null) {
      return hasRemote ? "partial" : "empty"
    }
    if (evidence.telemetry.snapshot === null) return "partial"
  }
  if (tab === "routing" && payload.kind === "routing") {
    if (payload.view.current === null && evidence.ledger.rows.length === 0) return "empty"
    if (evidence.telemetry.snapshot === null) return "partial"
  }
  if (tab === "activity" && payload.kind === "activity") {
    if (evidence.ledger.rows.length === 0) return "empty"
    if (evidence.ledger.rows.some((row) => row.gate === undefined || row.surface === undefined)) return "partial"
  }
  if (tab === "telemetry" && payload.kind === "telemetry") {
    // No ledger rows and no observations in the window: nothing to draw. A missing
    // engine reading is partial, not empty - the series still have data.
    if (payload.view.kpis.decisions === 0 && payload.view.kpis.observations === 0) return "empty"
    if (payload.view.sources.ledger.available === false || payload.view.sources.observations.available === false) return "partial"
  }
  if (tab === "engine" && payload.kind === "engine") {
    if (payload.models.length === 0 && payload.health.status === "unknown") return "empty"
    if (payload.health.status === "healthy" && payload.models.length === 0) return "partial"
  }
  if (evidence.staleAt !== null) {
    const staleAt = Date.parse(evidence.staleAt)
    if (Number.isFinite(staleAt) && staleAt <= nowMs) return "stale"
  }
  return "ready"
}

export const evidenceStatusMessage = (status: number): string => {
  if (status === 401) return "Unauthorized — reload the DSH page to restore the browser session."
  if (status === 403) return "Forbidden by the DSH Host/Origin policy."
  if (status === 404) return "The /api/router evidence route is not mounted on this host."
  if (status === 405) return "The host only accepts GET and HEAD for evidence."
  if (status >= 500) return "The router host could not build this evidence view."
  return `Evidence request failed with HTTP ${status}.`
}

/**
 * Run 29 (DEC-29-08): the dynamic empty-state hint — the numeric payload
 * summary the inline empty blocks used to render. It reports what the payload
 * actually carries, so "nothing routed yet" reads differently from "the ledger
 * is not being read". The static guidance stays in the shell's EMPTY_COPY; this
 * is the mono numbers line the state renders beneath it.
 */
export const emptyHint = (tab: EvidenceTab, payload: EvidencePagePayload): string => {
  const rev = payload.evidence.policy.rev
  if (tab === "routing" && payload.kind === "routing") {
    return `policy r${rev} · ${payload.view.gates.length} gates · ledger ${payload.evidence.ledger.rows.length} rows`
  }
  if (tab === "activity" && payload.kind === "activity") {
    return `last 24 h · ${payload.evidence.ledger.rows.length} rows · policy r${rev}`
  }
  if (tab === "telemetry" && payload.kind === "telemetry") {
    return `${payload.view.range} · ${payload.view.kpis.observations} observations · ${payload.view.kpis.decisions} decisions`
  }
  return ""
}

/**
 * Run 29 (T-034): the authored copy for a decode/contract failure. The raw
 * SchemaError wording ("Expected object | null at ...") never reaches the UI;
 * the diverging field is carried separately so the state can name it in a mono
 * line and offer a reconcile action instead of a Retry.
 */
const DECODE_COPY = "The host answered but its evidence body did not match the shared schema."

/**
 * Walk a thrown SchemaError's issue tree to the first failing path and join it
 * with "." (e.g. "evidence.policy.mainModel"). It follows the verified shape —
 * SchemaError.issue, then Pointer nodes carrying `path` plus a nested `issue`,
 * or Composite/AnyOf nodes carrying `issues` — and never parses error.message.
 */
export const schemaIssuePath = (error: unknown): string | null => {
  if (error === null || typeof error !== "object") return null
  const root = (error as { issue?: unknown }).issue
  const segments: Array<string | number> = []
  let node: unknown = root
  while (node !== null && typeof node === "object") {
    const record = node as Record<string, unknown>
    if (record._tag === "Pointer" && Array.isArray(record.path)) {
      for (const segment of record.path) {
        if (typeof segment === "string" || typeof segment === "number") segments.push(segment)
      }
      node = record.issue
      continue
    }
    if (Array.isArray(record.issues) && record.issues.length > 0) {
      node = record.issues[0]
      continue
    }
    if (record.issue !== null && typeof record.issue === "object") {
      node = record.issue
      continue
    }
    break
  }
  return segments.length === 0 ? null : segments.map(String).join(".")
}

export interface HealthFetchResult {
  readonly ok: true
  readonly status: number
  readonly health: Health
}

export const fetchHealth = async (options: FetchEvidenceOptions = {}): Promise<
  | HealthFetchResult
  | { readonly ok: false; readonly status: number | null; readonly message: string }
> => {
  const request = options.fetchImpl ?? globalThis.fetch
  if (typeof request !== "function") {
    return { ok: false, status: null, message: "No fetch implementation is available." }
  }
  try {
    const response = await request("/api/router/health", {
      method: "GET",
      headers: { accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      ...(options.signal === undefined ? {} : { signal: options.signal })
    })
    if (!response.ok) {
      return { ok: false, status: response.status, message: evidenceStatusMessage(response.status) }
    }
    const body: unknown = await response.json()
    return { ok: true, status: response.status, health: decodeHealth(body) }
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    return { ok: false, status: null, message: "Cannot reach the router host." }
  }
}

export interface ToggleRoutingOptions {
  readonly fetchImpl?: typeof fetch
  readonly signal?: AbortSignal
}

export const toggleRouting = async (
  enabled: boolean,
  options: ToggleRoutingOptions = {}
): Promise<
  | { readonly ok: true; readonly status: number; readonly enabled: boolean }
  | { readonly ok: false; readonly status: number | null; readonly message: string }
> => {
  const request = options.fetchImpl ?? globalThis.fetch
  if (typeof request !== "function") {
    return { ok: false, status: null, message: "No fetch implementation is available." }
  }
  try {
    const response = await request("/api/router/routing", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ enabled }),
      ...(options.signal === undefined ? {} : { signal: options.signal })
    })
    if (!response.ok) {
      return { ok: false, status: response.status, message: evidenceStatusMessage(response.status) }
    }
    const body: unknown = await response.json()
    if (body !== null && typeof body === "object" && "enabled" in body && typeof (body as { enabled: unknown }).enabled === "boolean") {
      return { ok: true, status: response.status, enabled: (body as { enabled: boolean }).enabled }
    }
    return { ok: false, status: response.status, message: "Routing response did not match its schema." }
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    return { ok: false, status: null, message: "Cannot reach the router host." }
  }
}

export interface FetchEvidenceOptions {
  readonly fetchImpl?: typeof fetch
  readonly signal?: AbortSignal
  readonly probe?: boolean
}

export const fetchEvidence = async (
  tab: EvidenceTab,
  options: FetchEvidenceOptions = {}
): Promise<EvidenceFetchResult> => {
  const request = options.fetchImpl ?? globalThis.fetch
  if (typeof request !== "function") {
    return { ok: false, status: null, message: "No fetch implementation is available.", retryable: false }
  }
  const call = () =>
    request(evidencePath(tab, options.probe === true), {
      method: "GET",
      headers: { accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      ...(options.signal === undefined ? {} : { signal: options.signal })
    })
  try {
    let response = await call()
    // A 404 right after a restart means the route table is not up yet: retry once
    // before telling the Owner the route is not mounted.
    if (response.status === 404) {
      await new Promise((resolve) => setTimeout(resolve, 750))
      if (options.signal?.aborted !== true) response = await call()
    }
    if (!response.ok) {
      return { ok: false, status: response.status, message: evidenceStatusMessage(response.status), retryable: true }
    }
    let body: unknown
    try {
      body = await response.json()
    } catch {
      return { ok: false, status: response.status, message: "Evidence response was not JSON.", retryable: false }
    }
    let payload: EvidencePagePayload
    try {
      payload = decodeEvidencePayload(tab, body)
    } catch (error) {
      const field = schemaIssuePath(error)
      return {
        ok: false,
        status: response.status,
        message: DECODE_COPY,
        retryable: false,
        ...(field === null ? {} : { field })
      }
    }
    return { ok: true, status: response.status, payload }
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    return { ok: false, status: null, message: "Cannot reach the router host.", retryable: true }
  }
}

export interface SaveEngineConnectionOptions {
  readonly fetchImpl?: typeof fetch
  readonly signal?: AbortSignal
}

export const saveEngineConnection = async (
  args: { readonly endpoint: string; readonly apiKey: string },
  options: SaveEngineConnectionOptions = {}
): Promise<EvidenceFetchResult> => {
  const request = options.fetchImpl ?? globalThis.fetch
  if (typeof request !== "function") {
    return { ok: false, status: null, message: "No fetch implementation is available.", retryable: false }
  }
  try {
    const response = await request(evidencePath("engine"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(args),
      ...(options.signal === undefined ? {} : { signal: options.signal })
    })
    if (!response.ok) {
      let message = evidenceStatusMessage(response.status)
      try {
        const errorBody = (await response.json()) as unknown
        if (
          errorBody !== null &&
          typeof errorBody === "object" &&
          "error" in errorBody &&
          (errorBody as { error?: { message?: unknown } }).error?.message !== undefined &&
          typeof (errorBody as { error: { message: unknown } }).error.message === "string"
        ) {
          message = (errorBody as { error: { message: string } }).error.message
        }
      } catch {
        // fall back to the status message
      }
      return { ok: false, status: response.status, message, retryable: false }
    }
    let body: unknown
    try {
      body = await response.json()
    } catch {
      return { ok: false, status: response.status, message: "Evidence response was not JSON.", retryable: false }
    }
    const decoded = decodeEngineSaveResponse(upgradeLegacyEvidencePayload(body))
    if ("error" in decoded) {
      return { ok: false, status: response.status, message: decoded.error.message, retryable: false }
    }
    return { ok: true, status: response.status, payload: decoded }
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    return { ok: false, status: null, message: "Cannot reach the router host.", retryable: true }
  }
}
