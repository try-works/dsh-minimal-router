import assert from "node:assert/strict"
import { test } from "node:test"
import {
  decodeActivityPayload,
  decodeEvidence,
  decodeEvidencePayload,
  decodeHealth,
  decodeModelsPayload,
  decodeRoutingPayload
} from "./evidence.ts"

const policy = {
  subagentScope: "localAndRemote",
  mainScope: "remoteOnly",
  floorTps: 50,
  mainModel: { provider: "deepseek-official", model: "local-a", label: "local-a" },
  advisoryModel: null,
  rev: 3
}

const ledgerRow = {
  id: "row-1",
  requestId: "session-1:1",
  omlxRequestId: null,
  agentId: "session-1",
  decision: "remote",
  model: "deepseek-4.1-flash",
  reason: "no local model is resident",
  contextTokens: 0,
  floorTps: 50,
  latencyMs: 4,
  at: "2026-11-27T09:00:01.000Z",
  gate: "residency",
  scope: "localAndRemote",
  policyRev: 3,
  turn: 1,
  step: 1,
  applied: true,
  surface: "agent/status"
}

const snapshot = {
  fetchedAt: "2026-11-27T09:00:00.000Z",
  observedTps: 64.5,
  observedTpsSource: "live",
  headroomRatio: 0.6,
  pressureLevel: "ok",
  residentModels: ["local-a"],
  models: [
    { id: "local-a", preferred: true, pinned: false, contextLength: 262144, sizeBytes: 38.6 * 1024 ** 3, tps: 54 }
  ],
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
}

const evidence = (overrides: Record<string, unknown> = {}) => ({
  fetchedAt: "2026-11-27T09:00:05.000Z",
  staleAt: "2026-11-27T09:00:10.000Z",
  policy,
  ledger: { rows: [ledgerRow] },
  telemetry: {
    snapshot,
    error: null,
    readAt: "2026-11-27T09:00:00.000Z"
  },
  ...overrides
})

const modelsPayload = () => ({
  kind: "models",
  backend: { kind: "omlx" },
  evidence: evidence(),
  view: {
    status: "ready",
    selectedModel: "local-a",
    preferredModel: "local-a",
    residents: [{ id: "local-a", preferred: true, selected: true }],
    remoteModels: [{ provider: "deepseek-official", model: "deepseek-v4-pro", role: "main" }],
    kpis: {
      observedTps: 64.5,
      observedTpsSource: "live",
      headroomRatio: 0.6,
      pressureLevel: "ok",
      activeRequests: 1,
      waitingRequests: 0,
      totalRequests: 10,
      cacheEfficiency: 20,
      uptimeSeconds: 3600,
      memoryUsedBytes: 40,
      memoryMaxBytes: 100
    }
  }
})

const routingPayload = () => ({
  kind: "routing",
  backend: { kind: "omlx" },
  evidence: evidence(),
  view: {
    gates: ["scope", "residency", "headroom", "floor", "fallback"],
    policyRev: 3,
    current: {
      id: "row-1",
      requestId: "session-1:1",
      decision: "remote",
      gate: "residency",
      model: "deepseek-4.1-flash",
      reason: "no local model is resident",
      at: "2026-11-27T09:00:01.000Z",
      applied: true
    },
    counts: { local: 0, remote: 1, total: 1 }
  }
})

const activityPayload = () => ({
  kind: "activity",
  backend: { kind: "omlx" },
  evidence: evidence(),
  view: { kpis: { total: 1, local: 0, remote: 1, applied: 1, lastAt: "2026-11-27T09:00:01.000Z" } }
})

const healthPayload = () => ({
  ok: true,
  name: "router",
  now: "2026-11-27T09:00:05.000Z",
  backend: { kind: "omlx" },
  policyRev: 3,
  ledgerRows: 1,
  telemetry: "ok",
  staleAt: "2026-11-27T09:00:10.000Z",
  routing: { enabled: false }
})

test("evidence schema: a complete model decodes", () => {
  const decoded = decodeEvidence(evidence())
  assert.deepEqual(decoded.policy, policy)
  assert.equal(decoded.ledger.rows.length, 1)
  assert.equal(decoded.ledger.rows[0].gate, "residency")
  assert.equal(decoded.telemetry.snapshot?.pressureLevel, "ok")
  assert.equal(decoded.staleAt, "2026-11-27T09:00:10.000Z")
  assert.equal(decoded.telemetry.readAt, "2026-11-27T09:00:00.000Z")
})

test("evidence schema: the backend source field is not part of the contract", () => {
  const withSource = evidence()
  const decoded = decodeEvidence({
    ...withSource,
    telemetry: {
      ...withSource.telemetry,
      snapshot: { ...snapshot, source: "http://127.0.0.1:8000" }
    }
  })
  assert.ok(decoded.telemetry.snapshot)
  assert.equal(Object.hasOwn(decoded.telemetry.snapshot, "source"), false)
})

test("evidence schema: readAt and staleAt are nullable", () => {
  const decoded = decodeEvidence(
    evidence({
      staleAt: null,
      telemetry: { snapshot: null, error: null, readAt: null }
    })
  )
  assert.equal(decoded.staleAt, null)
  assert.equal(decoded.telemetry.snapshot, null)
})

test("evidence schema: telemetry errors decode with their kind, status and retryability", () => {
  const decoded = decodeEvidence(
    evidence({
      staleAt: null,
      telemetry: {
        snapshot: null,
        error: { kind: "http", message: "backend read failed", status: 503, retryable: true },
        readAt: null
      }
    })
  )
  assert.equal(decoded.telemetry.error?.kind, "http")
  assert.equal(decoded.telemetry.error?.status, 503)
  assert.equal(decoded.telemetry.error?.retryable, true)
})

test("evidence schema: invalid ledger decisions and telemetry values are rejected", () => {
  assert.throws(() =>
    decodeEvidence(evidence({ ledger: { rows: [{ ...ledgerRow, decision: "maybe" }] } }))
  )
  assert.throws(() =>
    decodeEvidence(
      evidence({
        telemetry: { snapshot: { ...snapshot, pressureLevel: "critical" }, error: null, readAt: null }
      })
    )
  )
  assert.throws(() =>
    decodeEvidence(
      evidence({
        telemetry: {
          snapshot: { ...snapshot, stats: { ...snapshot.stats, totalRequests: "10" } },
          error: null,
          readAt: null
        }
      })
    )
  )
  assert.throws(() => decodeEvidence(evidence({ fetchedAt: 5 })))
  assert.throws(() =>
    decodeEvidence(
      evidence({
        telemetry: {
          snapshot: null,
          error: { kind: "boom", message: "x", status: null, retryable: false },
          readAt: null
        }
      })
    )
  )
})

test("evidence payloads: models, routing and activity decode, and the union discriminates by kind", () => {
  const models = decodeModelsPayload(modelsPayload())
  assert.equal(models.kind, "models")
  assert.equal(models.view.status, "ready")
  assert.deepEqual(models.view.residents, [{ id: "local-a", preferred: true, selected: true }])

  const routing = decodeRoutingPayload(routingPayload())
  assert.equal(routing.kind, "routing")
  assert.equal(routing.view.current?.gate, "residency")
  assert.deepEqual(routing.view.counts, { local: 0, remote: 1, total: 1 })

  const activity = decodeActivityPayload(activityPayload())
  assert.equal(activity.kind, "activity")
  assert.equal(activity.view.kpis.total, 1)

  const union = decodeEvidencePayload(routingPayload())
  assert.equal(union.kind, "routing")
  assert.throws(() => decodeEvidencePayload({ ...routingPayload(), kind: "models" }))
})

test("evidence payloads: invalid view states are rejected", () => {
  assert.throws(() => decodeModelsPayload({ ...modelsPayload(), view: { ...modelsPayload().view, status: "fine" } }))
  assert.throws(() =>
    decodeRoutingPayload({ ...routingPayload(), view: { ...routingPayload().view, gates: ["scope", "bogus"] } })
  )
  assert.throws(() =>
    decodeActivityPayload({ ...activityPayload(), view: { kpis: { ...activityPayload().view.kpis, total: "1" } } })
  )
})

test("evidence health: decodes its compact payload and is not an evidence payload", () => {
  const health = decodeHealth(healthPayload())
  assert.equal(health.ok, true)
  assert.equal(health.telemetry, "ok")
  assert.throws(() => decodeEvidencePayload(healthPayload()))
})

test("HealthSchema accepts a string buildId, omits it when absent, and rejects a non-string buildId", () => {
  assert.equal(decodeHealth({ ...healthPayload(), buildId: "abc123" }).buildId, "abc123")
  assert.equal(decodeHealth(healthPayload()).buildId, undefined)
  assert.throws(() => decodeHealth({ ...healthPayload(), buildId: 42 }))
})
