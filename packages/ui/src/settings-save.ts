import { Effect, Schema } from "effect"
import { ContextSettingsSchema, type ContextSettings } from "../../domain/src/context-settings.ts"
import { RoleChainSchema, type RoleChain } from "../../domain/src/roles.ts"

/**
 * Run 34 (DEC-34-13): the ONE settings write both pages use.
 *
 * Owner, 2026-12-03: "roles page and overview page needs to be changing the same
 * settings". The Roles page and the Overview's role sentences therefore build
 * the same request from the same document: one URL, one If-Match rev, one body
 * (the whole document, exactly as the host's closed writer accepts it). The
 * helper lives here so the two pages cannot drift: a change to the body or the
 * conflict handling is a change to both.
 */

export const SettingsDocSchema = Schema.Struct({
  context: ContextSettingsSchema,
  roles: RoleChainSchema,
  rev: Schema.Number,
  // The model ids the host will accept; absent/null means the catalogue is stale.
  catalogue: Schema.optional(Schema.NullOr(Schema.Array(Schema.String)))
})
export type SettingsDoc = typeof SettingsDocSchema.Type

export const SettingsUrl = "/api/router/settings/pages"

/** Path value of the document, used by both pages' row/chip lookups. */
export const pathValue = (doc: SettingsDoc, path: string): unknown => {
  let cursor: unknown = doc
  for (const segment of path.split(".")) {
    if (cursor === null || cursor === undefined) return undefined
    cursor = (cursor as Record<string, unknown>)[segment]
  }
  return cursor
}

/** A dotted-path edit that preserves the document's key order and copies. */
export const setPath = (doc: SettingsDoc, path: string, value: unknown): SettingsDoc => {
  const segments = path.split(".")
  const copy = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>
  let cursor = copy
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i] as string
    if (cursor[segment] === undefined || cursor[segment] === null) cursor[segment] = {}
    cursor = cursor[segment] as Record<string, unknown>
  }
  cursor[segments[segments.length - 1] as string] = value
  return copy as unknown as SettingsDoc
}

/**
 * The value a role chip writes. The Assistants chip is a two-value pick
 * (enabled/disabled) over roles.l3.enabled; every other role chip writes a
 * model id. The Roles page's switch maps to the same boolean.
 */
export const roleSettingValue = (path: string, value: string): unknown =>
  path === "roles.l3.enabled" ? value === "enabled" : value

/** The document after a role chip's change, with the chip's value converted. */
export const withRoleSetting = (doc: SettingsDoc, path: string, value: string): SettingsDoc =>
  setPath(doc, path, roleSettingValue(path, value))

/**
 * The one request body: the rev the page loaded plus both document fragments.
 * The host reads If-Match as authoritative and tolerates (does not trust) the
 * duplicate expectedRev, which is why both travel.
 */
export const settingsSaveBody = (
  expectedRev: number,
  context: ContextSettings,
  roles: RoleChain
): { expectedRev: number; context: ContextSettings; roles: RoleChain } => ({ expectedRev, context, roles })

export const settingsSaveRequest = (
  expectedRev: number,
  context: ContextSettings,
  roles: RoleChain
): { readonly url: string; readonly init: RequestInit } => ({
  url: SettingsUrl,
  init: {
    method: "PUT",
    credentials: "same-origin",
    headers: { "content-type": "application/json", accept: "application/json", "if-match": String(expectedRev) },
    body: JSON.stringify(settingsSaveBody(expectedRev, context, roles))
  }
})

/**
 * The Overview's request for one role chip change. The Roles page reaches the
 * same request by applying the same setPath edit to its draft and passing the
 * draft's rev/context/roles to settingsSaveRequest, so the two payloads are
 * byte-identical for the same change (the convergence test).
 */
export const roleSettingsSaveRequest = (doc: SettingsDoc, path: string, value: string) => {
  const next = withRoleSetting(doc, path, value)
  return settingsSaveRequest(doc.rev, next.context, next.roles)
}

export type SettingsIssue = { readonly field: string; readonly message: string }

export type SettingsSaveOutcome =
  | { readonly kind: "saved"; readonly doc: SettingsDoc; readonly issue: SettingsIssue | null }
  | { readonly kind: "conflict"; readonly status: 409; readonly current: SettingsDoc; readonly field: string; readonly message: string }
  | { readonly kind: "failed"; readonly status: number; readonly current: SettingsDoc; readonly field: string; readonly message: string }

const decodeDoc = (value: unknown): SettingsDoc | null => {
  try {
    return Schema.decodeUnknownSync(SettingsDocSchema)(value)
  } catch {
    return null
  }
}

/**
 * Map a response to the one outcome shape both pages adopt. A 409 hands back
 * the current document (the caller adopts it and keeps the user's attempt);
 * every other failure names its field and keeps the last known document so the
 * next If-Match is the server's rev, never the page's stale one.
 */
export const settingsSaveOutcome = (
  status: number,
  ok: boolean,
  body: unknown,
  fallback: { readonly context: ContextSettings; readonly roles: RoleChain; readonly rev: number }
): SettingsSaveOutcome => {
  const record = body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null
  const error =
    record !== null && record.error !== null && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : null
  // The write landed; an issue is a follow-up application (subagent.maxDepth)
  // failing, so the document is still saved and the page still marks the row.
  if (ok && record !== null && typeof record.rev === "number") {
    // The host's document also carries the host-derived catalogue (the model
    // ids a chip may offer); keep it, or a second pick would see a stale list.
    const saved = decodeDoc({
      ...record,
      context: record.context ?? fallback.context,
      roles: record.roles ?? fallback.roles,
      rev: record.rev
    })
    if (saved !== null) {
      const issue = record.issue !== null && typeof record.issue === "object" ? (record.issue as Record<string, unknown>) : null
      return {
        kind: "saved",
        doc: saved,
        issue: issue === null
          ? null
          : {
              field: typeof issue.field === "string" ? issue.field : "roles.l3.enabled",
              message: typeof issue.message === "string" ? issue.message : "the save applied with an issue"
            }
      }
    }
  }
  // A transport failure (status 0, no body) names the network, exactly as the
  // Roles page always has; every other failure names the field the host marked.
  const field = typeof error?.field === "string" ? error.field : status === 0 ? "network" : "rev"
  const message =
    typeof error?.message === "string"
      ? error.message
      : status === 0
        ? "Could not reach the host"
        : "Save failed"
  const carried =
    status === 409
      ? decodeDoc(record?.current) ?? (record !== null && typeof record.rev === "number" ? decodeDoc(record) : null)
      : record !== null && typeof record.rev === "number"
        ? decodeDoc(record)
        : null
  const current = carried ?? { context: fallback.context, roles: fallback.roles, rev: fallback.rev }
  return status === 409
    ? { kind: "conflict", status: 409, current, field, message }
    : { kind: "failed", status, current, field, message }
}

/**
 * Run the one settings write. The body is a Command's effect, so pages keep a
 * thin Command that only wraps the outcome in their own message type.
 */
export const putSettings = (
  expectedRev: number,
  context: ContextSettings,
  roles: RoleChain
): Effect.Effect<SettingsSaveOutcome> =>
  Effect.gen(function*() {
    const request = settingsSaveRequest(expectedRev, context, roles)
    const response = yield* Effect.tryPromise({
      try: () => globalThis.fetch(request.url, request.init),
      catch: () => null
    }).pipe(Effect.orElseSucceed(() => null))
    if (response === null) {
      return settingsSaveOutcome(0, false, null, { context, roles, rev: expectedRev })
    }
    const body = yield* Effect.tryPromise({ try: () => response.json(), catch: () => null }).pipe(
      Effect.orElseSucceed(() => null)
    )
    return settingsSaveOutcome(response.status, response.ok, body, { context, roles, rev: expectedRev })
  })
