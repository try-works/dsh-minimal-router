import type { Evidence } from "../../domain/src/evidence.ts"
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
import type { LedgerRow } from "../../domain/src/ledger.ts"

/**
 * Decoded fixtures for the approved evidence pages. Every fixture goes through
 * the shared domain schema, so a design/demo number cannot drift from a shape
 * the host route can actually produce.
 */

// Run 36 (DEC-36-01/09): the policy is scopeless — a role picks a model, and
// the four gates decide which one serves the step.
const policy = {
  floorTps: 50,
  mainModel: { provider: "deepseek-official", model: "deepseek-v4-pro", label: "deepseek-v4-pro" },
  advisoryModel: null,
  rev: 7
}

const telemetry = () => ({
  fetchedAt: "2026-11-27T14:32:05.000Z",
  observedTps: 54,
  observedTpsSource: "live" as const,
  headroomRatio: 0.28,
  pressureLevel: "ok" as const,
  residentModels: ["Llama 3.3 70B", "Qwen3.6 Plus", "Qwen3.7 Max"],
  models: [
    { id: "Llama 3.3 70B", preferred: true, pinned: false, contextLength: 262144, sizeBytes: 38.6 * 1024 ** 3, tps: 54 },
    { id: "Qwen3.6 Plus", preferred: false, pinned: false, contextLength: 131072, sizeBytes: 22.4 * 1024 ** 3, tps: 48 },
    { id: "Qwen3.7 Max", preferred: false, pinned: true, contextLength: 131072, sizeBytes: 31.0 * 1024 ** 3, tps: 41 }
  ],
  preferredModel: "Llama 3.3 70B",
  stats: {
    avgGenerationTps: 51.5,
    avgPrefillTps: 120.5,
    totalRequests: 128,
    totalCachedTokens: 259_560,
    cacheEfficiency: 63,
    uptimeSeconds: 3600
  },
  activity: {
    activeRequests: 3,
    waitingRequests: 0,
    memoryUsedBytes: 92 * 1024 ** 3,
    memoryMaxBytes: 128 * 1024 ** 3
  },
  device: { chipName: "Apple M3 Ultra", memoryGb: 512, gpuCores: 80 }
})

// Run 36: rows carry the role they governed and the integration reason the
// host could not apply a decision (DEC-36-03/08/12). The scope column is gone
// from new rows; one row below keeps the removed gate 'scope' so the legacy
// load path (DEC-36-05) stays decoded and rendered by name.
const row = (overrides: Partial<LedgerRow> = {}): LedgerRow => ({
  id: "4f89:07",
  requestId: "Refactor auth tests",
  omlxRequestId: null,
  agentId: "session-1",
  decision: "local",
  model: "Llama 3.3 70B",
  reason: "local model is fast enough",
  contextTokens: 1200,
  floorTps: 50,
  latencyMs: 1200,
  at: "2026-11-27T14:32:00.000Z",
  gate: "floor",
  policyRev: 7,
  role: "l1",
  turn: 1,
  step: 1,
  applied: true,
  surface: "agent/status",
  ...overrides
})

const rows = (): ReadonlyArray<LedgerRow> => [
  row({ skips: [{ model: "local-a", reason: "below floor (12 of 30 tps)" }] }),
  row({ id: "4f88:c1", requestId: "Summarise incident 2481", decision: "remote", model: "DeepSeek 4.1 Flash", gate: "scope", role: "l2", at: "2026-11-27T14:31:00.000Z" }),
  row({ id: "4f88:9a", requestId: "Generate release notes", decision: "remote", model: "DeepSeek 4.1 Flash", gate: "headroom", role: "l3", at: "2026-11-27T14:30:00.000Z" }),
  row({ id: "4f87:5e", requestId: "Pricing comparison draft", decision: "local", model: "Qwen3.6 Plus", gate: "floor", policyRev: 6, at: "2026-11-27T14:29:00.000Z" }),
  row({ id: "4f85:30", requestId: "Search index backfill", decision: "local", model: "Llama 3.3 70B", gate: "headroom", policyRev: 6, role: "unknown", at: "2026-11-27T14:26:00.000Z", applied: false, notAppliedReason: "agent not ready" })
]

const evidence = (ledgerRows: ReadonlyArray<LedgerRow>): Evidence => ({
  fetchedAt: "2026-11-27T14:32:05.000Z",
  staleAt: "2026-11-27T14:32:15.000Z",
  policy,
  ledger: { rows: [...ledgerRows] },
  telemetry: { snapshot: telemetry(), error: null, readAt: "2026-11-27T14:32:05.000Z" }
})

export const fixtureModelsPayload = (): ModelsPayload =>
  decodeModelsPayload({
    kind: "models",
    backend: { kind: "omlx" },
    evidence: evidence(rows()),
    view: {
      status: "ready",
      selectedModel: "Llama 3.3 70B",
      preferredModel: "Llama 3.3 70B",
      residents: [
        { id: "Llama 3.3 70B", preferred: true, selected: true, roles: ["l2"] },
        { id: "Qwen3.6 Plus", preferred: false, selected: false, roles: ["l3"] },
        { id: "Qwen3.7 Max", preferred: false, selected: false, roles: ["l2", "l3"] }
      ],
      remoteModels: [
        { provider: "deepseek-official", model: "deepseek-v4-pro", role: "main", roles: ["advisor"] },
        { provider: "deepseek-official", model: "deepseek-flash", role: "advisory", roles: ["l1"] }
      ],
      kpis: {
        observedTps: 54,
        observedTpsSource: "live",
        headroomRatio: 0.28,
        pressureLevel: "ok",
        activeRequests: 3,
        waitingRequests: 0,
        totalRequests: 128,
        cacheEfficiency: 63,
        uptimeSeconds: 3600,
        memoryUsedBytes: 92 * 1024 ** 3,
        memoryMaxBytes: 128 * 1024 ** 3
      }
    }
  })

export const fixtureRoutingPayload = (): RoutingPayload =>
  decodeRoutingPayload({
    kind: "routing",
    backend: { kind: "omlx" },
    evidence: evidence(rows()),
    view: {
      gates: ["residency", "headroom", "floor", "fallback"],
      policyRev: 7,
      current: {
        id: "4f89:07",
        requestId: "Refactor auth tests",
        decision: "local",
        gate: "floor",
        model: "Llama 3.3 70B",
        reason: "local model is fast enough",
        at: "2026-11-27T14:32:00.000Z",
        applied: true,
        role: "l1",
        skips: [{ model: "local-a", reason: "below floor (12 of 30 tps)" }],
        tpsSource: "measured"
      },
      counts: { local: 3, remote: 2, total: 5 }
    }
  })

export const fixtureActivityPayload = (): ActivityPayload =>
  decodeActivityPayload({
    kind: "activity",
    backend: { kind: "omlx" },
    evidence: evidence(rows()),
    view: {
      kpis: { total: 5, local: 3, remote: 2, applied: 4, lastAt: "2026-11-27T14:32:00.000Z" }
    }
  })

export const fixtureEnginePayload = (): EnginePayload =>
  decodeEnginePayload({
    kind: "engine",
    backend: { kind: "omlx" },
    adapter: {
      kind: "omlx",
      label: "oMLX",
      version: "0.8.3",
      adapters: [
        { id: "omlx", label: "oMLX", current: true, enabled: true },
        { id: "mtplx", label: "mtplx", current: false, enabled: false },
        { id: "mlx-serve", label: "mlx-serve", current: false, enabled: false }
      ]
    },
    connection: {
      endpoint: "127.0.0.1:8000/admin/api",
      authKind: "bearer",
      keyPresent: true,
      keyHint: "••••••••••",
      source: "config"
    },
    health: {
      status: "healthy",
      httpStatus: 200,
      latencyMs: null,
      checkedAt: "2026-11-27T14:32:05.000Z",
      message: null
    },
    models: [
      { id: "llama-3.3-70b", default: true, loaded: true },
      { id: "qwen3.6-plus", default: false, loaded: true },
      { id: "qwen3.7-max", default: false, loaded: true }
    ],
    discovery: { discovered: 3, resident: 3 },
    config: {
      writable: false,
      note: "Adapter configuration is owned by the DSH profile; Run 05 exposes it read-only."
    },
    evidence: evidence(rows())
  })

export const fixtureEmptyModelsPayload = (): ModelsPayload =>
  decodeModelsPayload({
    kind: "models",
    backend: { kind: "omlx" },
    evidence: {
      fetchedAt: "2026-11-27T14:32:05.000Z",
      staleAt: null,
      policy,
      ledger: { rows: [] },
      telemetry: { snapshot: null, error: null, readAt: null }
    },
    view: {
      status: "empty",
      selectedModel: "Llama 3.3 70B",
      preferredModel: null,
      residents: [],
      remoteModels: [{ provider: "deepseek-official", model: "deepseek-v4-pro", role: "main", roles: ["advisor"] }],
      kpis: null
    }
  })

export const fixtureActivityPayloadWithoutRows = (): ActivityPayload =>
  decodeActivityPayload({
    kind: "activity",
    backend: { kind: "omlx" },
    evidence: {
      fetchedAt: "2026-11-27T14:32:05.000Z",
      staleAt: null,
      policy,
      ledger: { rows: [] },
      telemetry: { snapshot: null, error: null, readAt: null }
    },
    view: { kpis: { total: 0, local: 0, remote: 0, applied: 0, lastAt: null } }
  })

export const fixtureEngineUnreachablePayload = (): EnginePayload =>
  decodeEnginePayload({
    ...fixtureEnginePayload(),
    health: {
      status: "unreachable",
      httpStatus: null,
      latencyMs: null,
      checkedAt: null,
      message: "telemetry read failed (timeout)"
    },
    models: [],
    discovery: { discovered: 0, resident: 0 }
  })
