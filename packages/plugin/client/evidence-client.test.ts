import assert from "node:assert/strict"
import { test } from "node:test"
import {
  classifyEvidence,
  evidencePath,
  evidenceStatusMessage,
  fetchEvidence,
  type EvidenceFetchResult
} from "./evidence-client.ts"
import {
  fixtureActivityPayload,
  fixtureActivityPayloadWithoutRows,
  fixtureEmptyModelsPayload,
  fixtureEnginePayload,
  fixtureModelsPayload,
  fixtureRoutingPayload
} from "../../ui/src/evidence.fixtures.ts"
import {
  decodeActivityPayload,
  decodeEnginePayload,
  decodeModelsPayload
} from "../../domain/src/evidence.ts"

interface Call {
  readonly url: string
  readonly init: RequestInit | undefined
}

const fakeFetch = (calls: Call[], body: unknown, status = 200): typeof fetch =>
  (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init })
    return { ok: status >= 200 && status < 300, status, json: async () => body }
  }) as unknown as typeof fetch

const jsonFailure = (calls: Call[], status = 200): typeof fetch =>
  (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init })
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        throw new SyntaxError("not json")
      }
    }
  }) as unknown as typeof fetch

const ok = (result: EvidenceFetchResult): Extract<EvidenceFetchResult, { ok: true }> => {
  if (!result.ok) throw new Error("expected success: " + result.message)
  return result
}

test("evidence client: requests the exact same-origin route for every tab", async () => {
  const calls: Call[] = []
  const result = await fetchEvidence("models", { fetchImpl: fakeFetch(calls, fixtureModelsPayload()) })
  assert.equal(calls[0]?.url, "/api/router/models")
  assert.equal(calls[0]?.init?.method, "GET")
  assert.deepEqual(calls[0]?.init?.headers, { accept: "application/json" })
  assert.equal(calls[0]?.init?.credentials, "same-origin")
  assert.equal(calls[0]?.init?.cache, "no-store")
  assert.equal(ok(result).payload.kind, "models")
})

test("evidence client: engine probe adds ?probe=1 and decodes the engine payload", async () => {
  const calls: Call[] = []
  const result = await fetchEvidence("engine", {
    probe: true,
    fetchImpl: fakeFetch(calls, fixtureEnginePayload())
  })
  assert.equal(calls[0]?.url, "/api/router/engine?probe=1")
  assert.equal(ok(result).payload.kind, "engine")
  assert.equal(evidencePath("engine"), "/api/router/engine")
  assert.equal(evidencePath("engine", true), "/api/router/engine?probe=1")
})

test("evidence client: every tab decodes through the shared contract", async () => {
  const models = ok(await fetchEvidence("models", { fetchImpl: fakeFetch([], fixtureModelsPayload()) }))
  assert.equal(models.payload.kind, "models")
  const routing = ok(await fetchEvidence("routing", { fetchImpl: fakeFetch([], fixtureRoutingPayload()) }))
  assert.equal(routing.payload.kind, "routing")
  const activity = ok(await fetchEvidence("activity", { fetchImpl: fakeFetch([], fixtureActivityPayload()) }))
  assert.equal(activity.payload.kind, "activity")
})

test("evidence client: state classification covers ready, stale, empty and partial", () => {
  const models = fixtureModelsPayload()
  assert.equal(classifyEvidence("models", models, Date.parse("2026-11-27T14:32:10.000Z")), "ready")
  assert.equal(classifyEvidence("models", models, Date.parse("2026-11-27T14:40:00.000Z")), "stale")
  // Remote policy models keep Models out of bare empty: telemetry is empty but
  // the catalog still renders DeepSeek 4.1 Flash / GPT 6.1 Sol.
  assert.equal(classifyEvidence("models", fixtureEmptyModelsPayload(), Date.parse("2026-11-27T14:32:10.000Z")), "partial")
  const empty = fixtureEmptyModelsPayload()
  const noRemote = decodeModelsPayload({
    ...empty,
    evidence: {
      ...empty.evidence,
      policy: { ...empty.evidence.policy, mainModel: "", advisoryModel: null }
    }
  })
  assert.equal(classifyEvidence("models", noRemote, Date.parse("2026-11-27T14:32:10.000Z")), "empty")

  const activity = fixtureActivityPayload()
  assert.equal(classifyEvidence("activity", activity, Date.parse("2026-11-27T14:32:10.000Z")), "ready")
  const partialRows = activity.evidence.ledger.rows.map((row) => ({ ...row, gate: undefined }))
  const partialActivity = decodeActivityPayload({
    ...activity,
    evidence: { ...activity.evidence, ledger: { rows: partialRows } }
  })
  assert.equal(classifyEvidence("activity", partialActivity, Date.parse("2026-11-27T14:32:10.000Z")), "partial")

  const engine = fixtureEnginePayload()
  assert.equal(classifyEvidence("engine", engine, Date.parse("2026-11-27T14:32:10.000Z")), "ready")
  const noModels = decodeEnginePayload({
    ...engine,
    models: [],
    discovery: { discovered: 0, resident: 0 }
  })
  assert.equal(classifyEvidence("engine", noModels, Date.parse("2026-11-27T14:32:10.000Z")), "partial")
  const unknown = decodeEnginePayload({
    ...noModels,
    health: { status: "unknown", httpStatus: null, latencyMs: null, checkedAt: null, message: null }
  })
  assert.equal(classifyEvidence("engine", unknown, Date.parse("2026-11-27T14:32:10.000Z")), "empty")
  assert.equal(classifyEvidence("activity", fixtureActivityPayloadWithoutRows(), Date.parse("2026-11-27T14:32:10.000Z")), "empty")
})

test("evidence client: HTTP rejection keeps status and user-facing message", async () => {
  for (const [status, expected] of [
    [401, /Unauthorized/],
    [403, /Forbidden/],
    [404, /not mounted/],
    [500, /could not build/]
  ] as const) {
    const result = await fetchEvidence("models", { fetchImpl: fakeFetch([], {}, status) })
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.equal(result.status, status)
      assert.match(result.message, expected)
    }
  }
})

test("evidence client: non-JSON and schema mismatches are decode failures", async () => {
  const nonJson = await fetchEvidence("models", { fetchImpl: jsonFailure([]) })
  assert.equal(nonJson.ok, false)
  if (!nonJson.ok) assert.match(nonJson.message, /not JSON/)
  const mismatch = await fetchEvidence("models", { fetchImpl: fakeFetch([], { kind: "models" }) })
  assert.equal(mismatch.ok, false)
  if (!mismatch.ok) assert.match(mismatch.message, /shared schema/)
})

test("evidence client: network failure and abort are distinct", async () => {
  const network = await fetchEvidence("routing", {
    fetchImpl: (async () => {
      throw new TypeError("fetch failed")
    }) as unknown as typeof fetch
  })
  assert.equal(network.ok, false)
  if (!network.ok) {
    assert.equal(network.status, null)
    assert.match(network.message, /Cannot reach/)
  }
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    fetchEvidence("activity", {
      signal: controller.signal,
      fetchImpl: (async () => {
        throw new DOMException("aborted", "AbortError")
      }) as unknown as typeof fetch
    })
  )
})

test("evidence client: status messages stay stable", () => {
  assert.match(evidenceStatusMessage(405), /GET and HEAD/)
  assert.match(evidenceStatusMessage(418), /HTTP 418/)
})
