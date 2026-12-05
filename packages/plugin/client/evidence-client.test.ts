import assert from "node:assert/strict"
import { test } from "node:test"
import {
  classifyEvidence,
  emptyHint,
  evidencePath,
  evidenceStatusMessage,
  fetchEvidence,
  saveEngineConnection,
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
import { buildMismatchCopy, compareBuildIds } from "./build-id.ts"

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
  // Configured remote models keep Models out of bare empty: telemetry is
  // empty but the catalog still renders the deepseek remote rows.
  assert.equal(classifyEvidence("models", fixtureEmptyModelsPayload(), Date.parse("2026-11-27T14:32:10.000Z")), "partial")
  const empty = fixtureEmptyModelsPayload()
  const noRemote = decodeModelsPayload({
    ...empty,
    view: { ...empty.view, remoteModels: [] }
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

test("evidence client: the routing payload is scopeless and carries the decision's role, skips and source", () => {
  const payload = fixtureRoutingPayload()
  // Run 36 (R-36-03/05): a scopeless payload decodes; the removed scope fields
  // are not smuggled back in by the fixture either.
  assert.equal(Object.hasOwn(payload.evidence.policy, "subagentScope"), false)
  assert.equal(Object.hasOwn(payload.evidence.policy, "mainScope"), false)
  assert.deepEqual([...payload.view.gates], ["residency", "headroom", "floor", "fallback"])
  const current = payload.view.current
  assert.ok(current !== null)
  assert.equal(current.role, "l1")
  assert.equal(current.tpsSource, "measured")
  assert.deepEqual(current.skips, [{ model: "local-a", reason: "below floor (12 of 30 tps)" }])
})

test("evidence client: a legacy gate 'scope' row still decodes into the activity history", () => {
  const rows = fixtureActivityPayload().evidence.ledger.rows
  const legacy = rows.filter((row) => row.gate === "scope")
  assert.equal(legacy.length, 1, "the pre-Run-36 row is kept, not dropped")
  assert.equal(legacy[0]?.role, "l2")
  // And it is not a gate the current engine can write.
  const gates: ReadonlyArray<string> = fixtureRoutingPayload().view.gates
  assert.equal(gates.includes("scope"), false)
})

test("evidence client: a not-applied decision carries the reason the host recorded", () => {
  const rows = fixtureActivityPayload().evidence.ledger.rows
  const refused = rows.find((row) => row.applied === false)
  assert.ok(refused !== undefined)
  assert.equal(refused.notAppliedReason, "agent not ready")
  assert.equal(refused.role, "unknown")
})

// Run 26: a real payload captured from a host process started before Run 23.
// The host emits `evidence.policy.mainModel` as the label string, the current
// schema expects {provider, model, label} | null, and every evidence tab used to
// fail with "Evidence payload did not match the shared schema".
const legacyMainModelPayload = (mainModel: unknown) => {
  const body = fixtureRoutingPayload()
  return {
    ...body,
    evidence: {
      ...body.evidence,
      policy: { ...body.evidence.policy, mainModel }
    },
    // The real pre-Run-23 routing view carried the same label as a string.
    // Run 36: the view policy is scopeless, like every current payload.
    view: {
      ...body.view,
      policy: {
        floorTps: 50,
        mainModel: typeof mainModel === "string" ? mainModel : "deepseek-v4-pro",
        rev: 7
      }
    }
  }
}

test("evidence client: a pre-Run-23 host payload (mainModel label string) is upgraded, not rejected", async () => {
  const result = await fetchEvidence("routing", {
    fetchImpl: fakeFetch([], legacyMainModelPayload("deepseek-v4-pro"))
  })
  const payload = ok(result).payload
  assert.equal(payload.kind, "routing")
  if (payload.kind !== "routing") return
  assert.deepEqual(payload.evidence.policy.mainModel, {
    provider: "",
    model: "deepseek-v4-pro",
    label: "deepseek-v4-pro"
  })
  // The view's display string is the same in both host generations.
  assert.equal(payload.view.policy?.mainModel, "deepseek-v4-pro")
})

test("evidence client: a legacy empty mainModel label reads as no model selected", async () => {
  const payload = ok(
    await fetchEvidence("routing", { fetchImpl: fakeFetch([], legacyMainModelPayload("")) })
  ).payload
  if (payload.kind !== "routing") return
  assert.equal(payload.evidence.policy.mainModel, null)
})

test("evidence client: an unknown mainModel shape is still a decode failure", async () => {
  const result = await fetchEvidence("routing", {
    fetchImpl: fakeFetch([], legacyMainModelPayload(42))
  })
  assert.equal(result.ok, false)
  if (!result.ok) assert.match(result.message, /shared schema/)
})

test("evidence client: a decode failure carries the diverging field and is not retryable", async () => {
  const result = await fetchEvidence("routing", {
    fetchImpl: fakeFetch([], legacyMainModelPayload(42))
  })
  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.equal(result.retryable, false)
    assert.equal(result.field, "evidence.policy.mainModel")
    // Authored copy only: the raw SchemaError wording never leaks into the message.
    assert.doesNotMatch(result.message, /Expected/)
  }
})

test("evidence client: a network failure is retryable and carries no field", async () => {
  const result = await fetchEvidence("routing", {
    fetchImpl: (async () => {
      throw new TypeError("fetch failed")
    }) as unknown as typeof fetch
  })
  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.equal(result.status, null)
    assert.equal(result.retryable, true)
    assert.equal(result.field, undefined)
    assert.match(result.message, /Cannot reach/)
  }
})

test("evidence client: engine save decodes a pre-Run-23 host payload", async () => {
  const engine = fixtureEnginePayload()
  const legacyEngine = {
    ...engine,
    evidence: {
      ...engine.evidence,
      policy: { ...engine.evidence.policy, mainModel: "deepseek-v4-pro" }
    }
  }
  const result = await saveEngineConnection(
    { endpoint: "http://127.0.0.1:9000", apiKey: "" },
    { fetchImpl: fakeFetch([], legacyEngine) }
  )
  assert.equal(ok(result).payload.kind, "engine")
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

test("evidence client: saves the engine connection via POST and decodes the engine view", async () => {
  const calls: Call[] = []
  const result = await saveEngineConnection(
    { endpoint: "http://127.0.0.1:9000", apiKey: "sk-secret" },
    { fetchImpl: fakeFetch(calls, fixtureEnginePayload()) }
  )
  assert.equal(calls[0]?.url, "/api/router/engine")
  assert.equal(calls[0]?.init?.method, "POST")
  assert.deepEqual(calls[0]?.init?.headers, {
    "content-type": "application/json",
    accept: "application/json"
  })
  assert.equal(calls[0]?.init?.body, JSON.stringify({ endpoint: "http://127.0.0.1:9000", apiKey: "sk-secret" }))
  assert.equal(calls[0]?.init?.credentials, "same-origin")
  assert.equal(ok(result).payload.kind, "engine")
})

test("evidence client: engine save error decodes to a user message", async () => {
  const calls: Call[] = []
  const result = await saveEngineConnection(
    { endpoint: "http://127.0.0.1:9000", apiKey: "" },
    {
      fetchImpl: fakeFetch(
        calls,
        { ok: false, error: { field: "endpoint", message: "endpoint must be an http(s) URL" } },
        400
      )
    }
  )
  assert.equal(result.ok, false)
  if (!result.ok) assert.match(result.message, /http\(s\) URL/)
})

test("evidence client: status messages stay stable", () => {
  assert.match(evidenceStatusMessage(405), /GET and HEAD/)
  assert.match(evidenceStatusMessage(418), /HTTP 418/)
})

test("evidence client: the empty hint carries the numeric payload summary", () => {
  const routing = structuredClone(fixtureRoutingPayload()) as any
  routing.evidence.ledger.rows = []
  routing.view.current = null
  assert.equal(emptyHint("routing", routing), "policy r7 · 4 gates · ledger 0 rows")
  const activity = structuredClone(fixtureActivityPayload()) as any
  activity.evidence.ledger.rows = []
  assert.equal(emptyHint("activity", activity), "last 24 h · 0 rows · policy r7")
  assert.equal(emptyHint("models", fixtureModelsPayload()), "")
})

test("compareBuildIds returns match when equal, mismatch when different, and unknown when either id is absent", () => {
  assert.equal(compareBuildIds("abc", "abc"), "match")
  assert.equal(compareBuildIds("abc", "def"), "mismatch")
  assert.equal(compareBuildIds(undefined, "def"), "unknown")
  assert.equal(compareBuildIds("abc", undefined), "unknown")
  assert.equal(compareBuildIds("abc", null), "unknown")
  assert.equal(compareBuildIds(null, null), "unknown")
  assert.equal(compareBuildIds("", "abc"), "unknown")
  assert.equal(compareBuildIds("abc", ""), "unknown")
})

test("buildMismatchCopy names both ids and the direction-agnostic remedy 'reload, then restart DSH'", () => {
  const copy = buildMismatchCopy("host-abc", "client-def")
  assert.match(copy, /host-abc/)
  assert.match(copy, /client-def/)
  assert.match(copy, /Reload the page/)
  assert.match(copy, /restart DSH/)
})

// After a restart the plugin's route table can come up a moment after the page's
// first fetch. A single 404 must not be reported as "not mounted".
test("evidence client: a 404 is retried once before being reported", async () => {
  const payload = fixtureModelsPayload()
  let attempts = 0
  const fetchImpl = (async () => {
    attempts += 1
    return attempts === 1
      ? { ok: false, status: 404, json: async () => ({}) }
      : { ok: true, status: 200, json: async () => payload }
  }) as unknown as typeof fetch
  const result = await fetchEvidence("models", { fetchImpl })
  assert.equal(attempts, 2, "the 404 is retried exactly once")
  assert.equal(result.ok, true, "the retry's payload is used")
})
