import {
  decodeActivityPayload,
  decodeEnginePayload,
  decodeModelsPayload,
  decodeRoutingPayload,
  type ActivityPayload,
  type EnginePayload,
  type ModelsPayload,
  type RoutingPayload
} from "../../domain/src/evidence.ts"

/**
 * Same-origin evidence fetch/decode for the approved five-tab Router page.
 * The React shell owns this boundary; Authentication is the DSH browser
 * session cookie the host already issued. "Test connection" is the same route
 * with ?probe=1, so the UI never reaches a backend directly.
 */

export type EvidenceTab = "models" | "routing" | "activity" | "engine"
export type EvidencePagePayload = ModelsPayload | RoutingPayload | ActivityPayload | EnginePayload

export type EvidenceFetchResult =
  | { readonly ok: true; readonly status: number; readonly payload: EvidencePagePayload }
  | { readonly ok: false; readonly status: number | null; readonly message: string }

export const evidencePath = (tab: EvidenceTab, probe = false): string =>
  `/api/router/${tab}${probe ? "?probe=1" : ""}`

export const decodeEvidencePayload = (tab: EvidenceTab, value: unknown): EvidencePagePayload => {
  switch (tab) {
    case "models":
      return decodeModelsPayload(value)
    case "routing":
      return decodeRoutingPayload(value)
    case "activity":
      return decodeActivityPayload(value)
    case "engine":
      return decodeEnginePayload(value)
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
    // A policy always names at least a remote main model. The catalog must
    // render those remote rows even when no local resident was discovered, so
    // Models never becomes a bare EMPTY while a policy remote model exists.
    const hasRemotePolicy =
      evidence.policy.mainModel.length > 0 || evidence.policy.advisoryModel !== null
    if (payload.view.residents.length === 0 && evidence.telemetry.snapshot === null) {
      return hasRemotePolicy ? "partial" : "empty"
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
    return { ok: false, status: null, message: "No fetch implementation is available." }
  }
  try {
    const response = await request(evidencePath(tab, options.probe === true), {
      method: "GET",
      headers: { accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      ...(options.signal === undefined ? {} : { signal: options.signal })
    })
    if (!response.ok) {
      return { ok: false, status: response.status, message: evidenceStatusMessage(response.status) }
    }
    let body: unknown
    try {
      body = await response.json()
    } catch {
      return { ok: false, status: response.status, message: "Evidence response was not JSON." }
    }
    let payload: EvidencePagePayload
    try {
      payload = decodeEvidencePayload(tab, body)
    } catch {
      return {
        ok: false,
        status: response.status,
        message: "Evidence payload did not match the shared schema."
      }
    }
    return { ok: true, status: response.status, payload }
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    return { ok: false, status: null, message: "Cannot reach the router host." }
  }
}
