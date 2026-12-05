import assert from "node:assert/strict"
import { test } from "node:test"
import { createRouterRuntime } from "./host.js"
import {
  DEFAULT_CONCURRENCY_CEILING,
  GATES,
  LOAD_GATES,
  MIN_HEADROOM_RATIO,
  buildDecisionRow,
  concurrencyCeilingFor,
  createRoutingController,
  decide,
  isPolicy,
  isTelemetry,
  roleOf
} from "./routing.js"

// Run 36 (DEC-36-01/02/14/15, R-36-01/02/08): routing is model-only. The four
// gates are residency -> headroom -> floor -> fallback and the decision walks
// the role's configured chain in order.

const mainModel = { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }
const localMain = { provider: "omlx", model: "local-a", label: "Local A" }
const policy = (overrides = {}) => ({ floorTps: 50, mainModel, advisoryModel: "GPT 6.1 Sol", rev: 1, ...overrides })

const telemetry = (overrides = {}) => ({
  observedTps: 60,
  headroomRatio: 0.5,
  pressureLevel: "ok",
  residentModels: ["local-a"],
  preferredModel: "local-a",
  ...overrides
})

const roleChain = (overrides = {}) => ({
  l1: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 35 },
  l2: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 45 },
  l3: { model: "deepseek-flash", fallbacks: [], enabled: true, floorTps: 40 },
  advisor: { model: "deepseek-v4-pro", fallbacks: [], enabled: true, floorTps: 30, parent: "l1" },
  ...overrides
})

const routes = {
  "local-a": { target: "local", provider: "omlx", model: "local-a", label: "Local A" },
  "local-b": { target: "local", provider: "omlx", model: "local-b", label: "Local B" },
  "deepseek-flash": { target: "remote", provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" },
  "deepseek-v4-pro": { target: "remote", provider: "deepseek-official", model: "deepseek-v4-pro", label: "DeepSeek V4 Pro" }
}

const resolve = (id) => routes[id] ?? null

const fixedNow = () => new Date("2026-11-27T09:00:00.000Z")

const create = (options = {}) => {
  const runtime = options.runtime ?? createRouterRuntime(options.policy ?? policy())
  let telemetryReads = 0
  const readTelemetry =
    options.readTelemetry !== undefined
      ? options.readTelemetry
      : async () => {
          telemetryReads += 1
          return options.telemetry ?? telemetry()
        }
  const controller = createRoutingController({
    runtime,
    readPolicy: options.readPolicy ?? (() => runtime.get()),
    readTelemetry,
    readChain: options.readChain,
    resolveModel: options.resolveModel ?? resolve,
    speedFor: options.speedFor,
    readLoad: options.readLoad,
    fallbackPolicy: options.fallbackPolicy ?? policy(),
    now: options.now ?? fixedNow,
    newId: options.newId ?? (() => "row-1"),
    logger: options.logger
  })
  return { runtime, controller, telemetryReads: () => telemetryReads }
}

test("routing host: GATES has four gates and no scope", () => {
  assert.deepEqual(GATES, ["residency", "headroom", "floor", "fallback"])
  assert.equal(GATES.includes("scope"), false)
  assert.deepEqual(LOAD_GATES, [...GATES, "scope"], "legacy rows with gate scope still load")
})

test("routing host: isPolicy accepts a scopeless policy and ignores leftover scope fields", () => {
  assert.equal(isPolicy(policy()), true, "a scopeless policy is valid")
  assert.equal(isPolicy({ ...policy(), subagentScope: "remoteOnly" }), true, "an old scope field is ignored")
  assert.equal(isPolicy({ ...policy(), mainModel: null }), true)
  assert.equal(isPolicy({ ...policy(), floorTps: "high" }), false)
  assert.equal(isPolicy({ ...policy(), rev: null }), false)
  assert.equal(isPolicy({ ...policy(), mainModel: { provider: "x" } }), false)
  assert.equal(isPolicy(null), false)
})

test("routing host: L1 walks mainModel then roles.l1.fallbacks and a floor skip names tps and floor", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 40 }), {
    role: "l1",
    chain: roleChain(),
    resolve
  })
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.model, "deepseek-flash")
  assert.equal(decision.provider, "deepseek-official")
  assert.equal(decision.role, "l1")
  assert.equal(decision.floorTps, 50, "L1 keeps the policy floor")
  assert.equal(decision.observedTps, 40)
  assert.match(decision.reason, /40\.0 tps/)
  assert.match(decision.reason, /50\.0 tps/)
  assert.match(decision.reason, /deepseek-flash/)
  assert.deepEqual(decision.skips.map((skip) => skip.model), ["local-a"])
  assert.match(decision.skips[0].reason, /below floor/)
  assert.deepEqual(Object.keys(decision.skips[0]).sort(), ["model", "reason"], "the domain LedgerSkipSchema shape")
})

test("routing host: a healthy L1 local candidate is chosen with no skips", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60, observedTpsSource: "probe" }), {
    role: "l1",
    chain: roleChain(),
    resolve
  })
  assert.deepEqual(
    [decision.target, decision.gate, decision.model, decision.provider, decision.role],
    ["local", "floor", "local-a", null, "l1"]
  )
  assert.deepEqual(decision.skips, [])
  assert.equal(decision.tpsSource, "probe")
  assert.match(decision.reason, /local local-a/)
  assert.match(decision.reason, /meets floor/)
})

test("routing host: residency and headroom skips record their gate and move down the chain", () => {
  const residency = decide(policy({ mainModel: localMain }), telemetry({ residentModels: [] }), {
    role: "l1",
    chain: roleChain(),
    resolve
  })
  assert.deepEqual([residency.target, residency.gate, residency.model], ["remote", "residency", "deepseek-flash"])
  assert.deepEqual(residency.skips.map((skip) => skip.model), ["local-a"])
  assert.match(residency.skips[0].reason, /no local model is resident/)

  const headroom = decide(policy({ mainModel: localMain }), telemetry({ headroomRatio: MIN_HEADROOM_RATIO - 0.01 }), {
    role: "l1",
    chain: roleChain(),
    resolve
  })
  assert.deepEqual([headroom.target, headroom.gate], ["remote", "headroom"])
  assert.match(headroom.skips[0].reason, /headroom/)
})

test("routing host: L2 walks its own chain and never borrows the L1 model", () => {
  const decision = decide(policy(), telemetry({ observedTps: 46, residentModels: [] }), {
    role: "l2",
    chain: roleChain({ l2: { model: "local-b", fallbacks: ["deepseek-v4-pro"], enabled: true, floorTps: 45 } }),
    resolve
  })
  assert.equal(decision.role, "l2")
  assert.equal(decision.model, "deepseek-v4-pro")
  assert.equal(decision.provider, "deepseek-official")
  assert.equal(decision.floorTps, 45, "L2 uses its own floor")
  assert.deepEqual(decision.skips.map((skip) => skip.model), ["local-b"])
  assert.match(decision.skips[0].reason, /no local model is resident/)
})

test("routing host: L3 is used only when enabled, otherwise the policy default", () => {
  const enabled = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), {
    role: "l3",
    chain: roleChain(),
    resolve
  })
  assert.deepEqual([enabled.role, enabled.model, enabled.target, enabled.floorTps], ["l3", "deepseek-flash", "remote", 40])

  const disabled = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), {
    role: "l3",
    chain: roleChain({ l3: { model: "deepseek-flash", fallbacks: [], enabled: false, floorTps: 40 } }),
    resolve
  })
  assert.equal(disabled.role, "l3")
  assert.equal(disabled.model, "local-a", "a disabled L3 uses the policy default")
  assert.match(disabled.reason, /roles\.l3 is off/)
  assert.match(disabled.reason, /router default/)
})

test("routing host: the Advisor walks its own chain", () => {
  const decision = decide(policy(), telemetry(), {
    role: "advisor",
    chain: roleChain({ advisor: { model: "deepseek-v4-pro", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 30, parent: "l1" } }),
    resolve
  })
  assert.equal(decision.role, "advisor")
  assert.equal(decision.model, "deepseek-v4-pro")
  assert.equal(decision.provider, "deepseek-official")
  assert.equal(decision.floorTps, 30)
})

test("routing host: an unknown role uses the policy default, never the L1 fallbacks", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), {
    role: "unknown",
    chain: roleChain(),
    resolve
  })
  assert.equal(decision.role, "unknown")
  assert.equal(decision.model, "local-a")
  assert.notEqual(decision.model, "deepseek-flash", "no silent L1 borrow")
  assert.match(decision.reason, /role unknown/)
  assert.match(decision.reason, /router default/)
})

test("routing host: an empty role chain falls back to the policy default and says so", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), {
    role: "l2",
    chain: roleChain({ l2: { model: "", fallbacks: [], enabled: true, floorTps: 45 } }),
    resolve
  })
  assert.equal(decision.role, "l2")
  assert.equal(decision.model, "local-a")
  assert.match(decision.reason, /roles\.l2 has no model/)
  assert.match(decision.reason, /router default/)
})

test("routing host: an exhausted chain is one explicit no usable model decision", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ residentModels: [] }), {
    role: "l2",
    chain: roleChain({ l2: { model: "local-b", fallbacks: [], enabled: true, floorTps: 45 } }),
    resolve
  })
  assert.equal(decision.target, "remote")
  assert.equal(decision.model, null)
  assert.equal(decision.gate, "fallback")
  assert.match(decision.reason, /no usable model/)
  assert.match(decision.reason, /l2/)
  assert.deepEqual(decision.skips.map((skip) => skip.model), ["local-b"])
})

test("routing host: every role floor is the configured floor, L1 keeps the policy floor", () => {
  const l1 = decide(policy({ mainModel: localMain }), telemetry(), { role: "l1", chain: roleChain({ l1: { model: "local-a", fallbacks: [], enabled: true, floorTps: 10 } }), resolve })
  assert.equal(l1.floorTps, 50)
  const l2 = decide(policy(), telemetry(), { role: "l2", chain: roleChain({ l2: { model: "local-a", fallbacks: [], enabled: true, floorTps: 44 } }), resolve })
  assert.equal(l2.floorTps, 44)
  const advisor = decide(policy(), telemetry(), { role: "advisor", chain: roleChain({ advisor: { model: "deepseek-flash", fallbacks: [], enabled: true, floorTps: 22, parent: "l1" } }), resolve })
  assert.equal(advisor.floorTps, 22)
})

test("routing host: the decision records tps and its source (measured | probe | unknown)", () => {
  const measured = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), { role: "l1", chain: roleChain(), resolve })
  assert.equal(measured.tpsSource, "measured", "a finite sample without a source is measured")
  const probe = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60, observedTpsSource: "probe" }), { role: "l1", chain: roleChain(), resolve })
  assert.equal(probe.tpsSource, "probe")
  const unknown = decide(policy({ mainModel: localMain }), null, { role: "l1", chain: roleChain(), resolve })
  assert.equal(unknown.tpsSource, "unknown")
  assert.equal(unknown.observedTps, null)
})

// R-36-07 + DEC-36-06/07: the per-model probe sample is the floor gate's speed
// source. decide() prefers a fresh context.speedFor(id) sample and only falls
// back to telemetry.observedTps when no fresh sample exists.

const probeSample = (tps, overrides = {}) => ({
  modelId: "local-a",
  tps,
  source: "probe",
  at: "2026-11-27T08:59:00.000Z",
  ageMs: 60_000,
  expired: false,
  ...overrides
})

test("routing host: a fresh probe sample gates the floor before telemetry", () => {
  // Telemetry says 60 tps (would serve); the fresh probe says 12 (below floor).
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    speedFor: () => probeSample(12)
  })
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.model, "deepseek-flash")
  assert.equal(decision.observedTps, 12, "the probe's tps is the decision evidence")
  assert.equal(decision.tpsSource, "probe")
  assert.match(decision.reason, /12\.0 tps/)
  assert.deepEqual(decision.skips.map((skip) => skip.model), ["local-a"])
  assert.match(decision.skips[0].reason, /12\.0 tps/)
})

test("routing host: a fresh probe sample above the floor serves locally with source probe", () => {
  // Telemetry says 40 tps (below floor); the fresh probe says 61.2 (healthy).
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 40 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    speedFor: () => probeSample(61.2)
  })
  assert.deepEqual(
    [decision.target, decision.model, decision.gate],
    ["local", "local-a", "floor"]
  )
  assert.equal(decision.observedTps, 61.2)
  assert.equal(decision.tpsSource, "probe")
  assert.match(decision.reason, /61\.2 tps/)
  assert.deepEqual(decision.skips, [])
})

test("routing host: an unknown or expired sample never skips a model; telemetry decides", () => {
  const expired = probeSample(null, { source: "unknown", expired: true, ageMs: 9_999_999 })
  const healthy = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    speedFor: () => expired
  })
  assert.deepEqual(
    [healthy.target, healthy.model, healthy.observedTps, healthy.tpsSource],
    ["local", "local-a", 60, "measured"],
    "an unknown sample is not evidence; telemetry serves the model"
  )

  const slow = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 40 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    speedFor: () => expired
  })
  assert.equal(slow.target, "remote")
  assert.equal(slow.tpsSource, "measured")
  assert.match(slow.skips[0].reason, /40\.0 tps/, "telemetry decided the floor, not the unknown sample")
})

test("routing host: with no speed sample the floor falls back to telemetry and records its source", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 64.5, observedTpsSource: "live" }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    speedFor: () => null
  })
  assert.deepEqual(
    [decision.target, decision.observedTps, decision.tpsSource],
    ["local", 64.5, "measured"]
  )
})

test("routing host: the controller passes speedFor into the decision", async () => {
  const { runtime, controller } = create({
    policy: policy({ mainModel: localMain }),
    telemetry: telemetry({ observedTps: 60 }),
    speedFor: () => probeSample(12)
  })
  const result = await controller.route({ requestId: "speed-probe", role: "l1", chain: roleChain() })
  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.tpsSource, "probe")
  assert.equal(result.decision.observedTps, 12)
  assert.equal(runtime.list().rows[0].tpsSource, "probe")
  assert.match(runtime.list().rows[0].reason, /12\.0 tps/)
})

test("routing host: roleOf returns unknown when delegationDepth is missing", () => {
  const agentAt = (header) => ({ session: { header } })
  assert.equal(roleOf(agentAt({ delegationDepth: 0 })), "l1")
  assert.equal(roleOf(agentAt({ delegationDepth: 1 })), "l2")
  assert.equal(roleOf(agentAt({ delegationDepth: 2 })), "l3")
  assert.equal(roleOf(agentAt({})), "unknown", "a missing depth is unknown, never a silent l1")
  assert.equal(roleOf({}), "unknown")
  assert.equal(roleOf(agentAt({ delegationDepth: 1, agentPreset: "advisor" })), "l2", "the advisor is not a depth")
})

// Run 36 F-36-V1 (DEC-36-12): with no role supplied the controller must not
// invent L1. The decision and the row both record "unknown".
test("routing host: an absent role is unknown on the decision and the row, never a silent l1", async () => {
  const { runtime, controller } = create({ policy: policy({ mainModel: localMain }) })
  const result = await controller.route({ requestId: "no-role" })
  assert.equal(result.decision.role, "unknown", "an absent role is unknown, not l1")
  assert.match(result.decision.reason, /role unknown/)
  assert.equal(runtime.list().rows[0].role, "unknown", "the recorded row keeps unknown")
})

test("routing host: buildDecisionRow writes notAppliedReason and no scope or deferred field", () => {
  const decision = decide(policy(), telemetry(), { role: "l2", chain: roleChain(), resolve })
  const row = buildDecisionRow({
    id: "row-shape",
    requestId: "req-shape",
    decision,
    contextTokens: 0,
    latencyMs: 1,
    at: "2026-11-27T09:00:00.000Z",
    surface: "router_route",
    applied: false,
    notAppliedReason: "agent not ready",
    limitation: "ctx.agents.get(session.id) returned undefined"
  })
  assert.equal(row.scope, undefined)
  assert.equal(row.deferredTo, undefined)
  assert.equal(row.notAppliedReason, "agent not ready")
  assert.equal(row.role, "l2")
  assert.deepEqual(row.skips, [])
  assert.equal(row.tpsSource, "measured")
  assert.equal(row.observedTps, 60)
  assert.doesNotMatch(JSON.stringify(row), /deferred/i)
})

test("routing host: a scopeless policy routes normally instead of falling back to everything", async () => {
  const { runtime, controller } = create({ policy: policy({ mainModel: localMain }), telemetry: telemetry({ observedTps: 60 }) })
  const result = await controller.route({ requestId: "scopeless", agentId: "agent-1", role: "l1", chain: roleChain() })
  assert.equal(result.policyError, null)
  assert.equal(result.decision.target, "local")
  assert.equal(result.decision.model, "local-a")
  const row = runtime.list().rows[0]
  assert.equal(row.gate, "floor")
  assert.equal(row.scope, undefined)
  assert.equal(row.deferredTo, undefined)
})

test("routing host: telemetry failure walks to the next model in the role chain and names it", async () => {
  const { runtime, controller } = create({
    policy: policy({ mainModel: localMain }),
    readTelemetry: async () => {
      const error = new Error("connect ECONNREFUSED")
      error.kind = "network"
      throw error
    }
  })
  const result = await controller.route({ requestId: "fallback-1", agentId: "agent-1", role: "l1", chain: roleChain() })
  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.gate, "fallback")
  assert.equal(result.decision.model, "deepseek-flash")
  assert.match(result.decision.reason, /telemetry unavailable \(network: connect ECONNREFUSED\)/)
  assert.match(result.decision.reason, /deepseek-flash/)
  assert.equal(result.telemetryError.kind, "network")
  const row = runtime.list().rows[0]
  assert.equal(row.reason, result.decision.reason)
  assert.equal(row.gate, "fallback")
})

test("routing host: policy failure falls back to the configured remote model and writes a row", async () => {
  let telemetryReads = 0
  const { runtime, controller } = create({
    readPolicy: () => {
      throw new Error("policy store offline")
    },
    readTelemetry: async () => {
      telemetryReads += 1
      return telemetry()
    },
    fallbackPolicy: policy({ mainModel: { provider: "deepseek-official", model: "remote-fallback", label: "Remote Fallback" }, rev: 7 })
  })
  const result = await controller.route({ requestId: "policy-fallback", agentId: "agent-1", role: "l1", chain: roleChain() })
  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.gate, "fallback")
  assert.equal(result.decision.model, "deepseek-flash")
  assert.equal(result.decision.policyRev, 7)
  assert.match(result.decision.reason, /policy read failed \(policy store offline\)/)
  assert.equal(result.policyError.message, "policy store offline")
  assert.equal(telemetryReads, 0, "telemetry must not be read without a policy")
  const row = runtime.list().rows[0]
  assert.equal(row.model, "deepseek-flash")
  assert.equal(row.policyRev, 7)
})

test("routing host: invalid telemetry is a typed failure and the chain still decides", async () => {
  const { runtime, controller } = create({
    policy: policy({ mainModel: localMain }),
    readTelemetry: async () => ({ observedTps: 99 }),
    readChain: () => roleChain()
  })
  const result = await controller.route({ requestId: "bad-telemetry", role: "l1" })
  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.model, "deepseek-flash")
  assert.equal(result.telemetryError.message, "invalid telemetry snapshot")
  assert.match(result.decision.reason, /telemetry unavailable/)
  assert.equal(runtime.list().rows.length, 1)
})

test("routing host: the controller walks the role's chain from readChain", async () => {
  const { runtime, controller } = create({
    policy: policy(),
    telemetry: telemetry({ observedTps: 40 }),
    readChain: () => roleChain({ l2: { model: "local-a", fallbacks: ["deepseek-v4-pro"], enabled: true, floorTps: 45 } })
  })
  const result = await controller.route({ requestId: "role-chain", role: "l2" })
  assert.equal(result.decision.role, "l2")
  assert.equal(result.decision.model, "deepseek-v4-pro")
  assert.equal(result.decision.gate, "floor")
  assert.equal(runtime.list().rows[0].role, "l2")
})

test("routing host: ledger rejection keeps the decision and exposes ledgerError", async () => {
  const runtime = {
    record: () => ({ invalid: true, field: "id", value: "" }),
    get: () => policy({ mainModel: localMain })
  }
  const warnings = []
  const { controller } = create({ runtime, logger: { warn: (message) => warnings.push(message) } })
  const result = await controller.route({ requestId: "ledger-failure", role: "l1" })
  assert.equal(result.ok, true)
  assert.equal(result.decision.target, "local")
  assert.equal(result.row, null)
  assert.equal(result.ledgerError.code, "LEDGER_WRITE_FAILED")
  assert.equal(result.ledgerError.field, "id")
  assert.equal(warnings.length, 1)
})

test("routing host: every decision writes exactly one row", async () => {
  const { runtime, controller } = create({ policy: policy({ mainModel: localMain }) })
  await controller.route({ requestId: "one", role: "l1" })
  await controller.route({ requestId: "two", role: "l1" })
  assert.deepEqual(runtime.list().rows.map((row) => row.requestId), ["two", "one"])
})

// ---------------------------------------------------------------------------
// R-36-10 (DEC-36-19): concurrency is part of the decision. The decision
// context carries load facts { activeLocalSessions, concurrencyCeiling, poolTps }:
// the headroom gate skips a local candidate at the ceiling, and the floor gate
// compares the pool-contended effective tps (poolTps / sharing sessions), not
// the idle measurement. A running session is never pre-empted; the decision
// falls back to the next model in the role chain.
// ---------------------------------------------------------------------------

const load = (overrides = {}) => ({ activeLocalSessions: 0, concurrencyCeiling: 16, poolTps: null, ...overrides })

test("routing host: five sessions sharing a 40 tps pool are below floor at 8 tps effective", () => {
  const decision = decide(policy({ mainModel: localMain, floorTps: 30 }), telemetry({ observedTps: 40 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    load: load({ activeLocalSessions: 5, poolTps: 40, concurrencyCeiling: 16 })
  })
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.model, "deepseek-flash")
  assert.equal(decision.observedTps, 8, "the row records the effective, not the idle, throughput")
  assert.equal(decision.poolTps, 40)
  assert.equal(decision.activeLocalSessions, 5)
  assert.match(decision.skips[0].reason, /below floor: 8 tps effective \(40 tps pool, 5 sessions\)/)
  assert.match(decision.reason, /below floor: 8 tps effective \(40 tps pool, 5 sessions\)/)

  const row = buildDecisionRow({
    id: "row-load",
    requestId: "req-load",
    decision,
    contextTokens: 0,
    latencyMs: 1,
    at: "2026-11-27T09:00:00.000Z",
    surface: "router_route",
    applied: false
  })
  assert.equal(row.observedTps, 8)
  assert.equal(row.poolTps, 40)
  assert.equal(row.activeLocalSessions, 5)
})

test("routing host: a local candidate at the concurrency ceiling is skipped to the remote fallback", () => {
  const atCeiling = decide(policy({ mainModel: localMain, floorTps: 10 }), telemetry({ observedTps: 60 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    load: load({ activeLocalSessions: 4, concurrencyCeiling: 4, poolTps: 40 })
  })
  assert.equal(atCeiling.target, "remote")
  assert.equal(atCeiling.gate, "headroom", "the ceiling fires the headroom gate before the floor")
  assert.equal(atCeiling.model, "deepseek-flash")
  assert.match(atCeiling.skips[0].reason, /local pool at ceiling \(4 of 4 sessions\)/)
  assert.match(atCeiling.reason, /local pool at ceiling \(4 of 4 sessions\)/)

  const belowCeiling = decide(policy({ mainModel: localMain, floorTps: 10 }), telemetry({ observedTps: 40 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    load: load({ activeLocalSessions: 3, concurrencyCeiling: 4, poolTps: 40 })
  })
  assert.equal(belowCeiling.target, "local", "below the ceiling the shared pool may still serve")
  assert.equal(belowCeiling.gate, "floor")
  assert.equal(belowCeiling.observedTps, 13.3, "40 pool tps / 3 sessions is the floor evidence")
  assert.match(belowCeiling.reason, /13\.3 tps effective \(40 tps pool, 3 sessions\) meets floor/)
})

test("routing host: a single active session is served locally with the measured tps unchanged", () => {
  const decision = decide(policy({ mainModel: localMain, floorTps: 50 }), telemetry({ observedTps: 60 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    load: load({ activeLocalSessions: 1, concurrencyCeiling: 16, poolTps: 40 })
  })
  assert.equal(decision.target, "local")
  assert.equal(decision.observedTps, 60, "one session uses the measurement, not the pool average")
  assert.equal(decision.poolTps, 40)
  assert.equal(decision.activeLocalSessions, 1)
  assert.doesNotMatch(decision.reason, /effective/)
  assert.match(decision.reason, /meets floor/)
})

test("routing host: a missing, zero or invalid ceiling means no ceiling", () => {
  for (const concurrencyCeiling of [0, -3, null, undefined, "16", Number.NaN]) {
    const decision = decide(policy({ mainModel: localMain, floorTps: 50 }), telemetry({ observedTps: 60 }), {
      role: "l1",
      chain: roleChain(),
      resolve,
      load: { activeLocalSessions: 99, concurrencyCeiling, poolTps: 6000 }
    })
    assert.equal(decision.target, "local", "ceiling " + String(concurrencyCeiling) + " must not skip the local candidate")
    assert.equal(decision.gate, "floor")
    assert.doesNotMatch(decision.reason, /at ceiling/)
  }
})

test("routing host: a chain where every candidate is at the ceiling is one no-usable-model decision naming it", () => {
  const decision = decide(policy({ mainModel: localMain, floorTps: 30 }), telemetry({ observedTps: 60 }), {
    role: "l1",
    chain: roleChain({ l1: { model: "local-a", fallbacks: ["local-b"], enabled: true, floorTps: 30 } }),
    resolve,
    load: load({ activeLocalSessions: 2, concurrencyCeiling: 2, poolTps: 40 })
  })
  assert.equal(decision.target, "remote")
  assert.equal(decision.model, null)
  assert.equal(decision.gate, "fallback")
  assert.match(decision.reason, /no usable model/)
  assert.match(decision.reason, /local pool at ceiling \(2 of 2 sessions\)/, "the reason names the ceiling")
  assert.deepEqual(decision.skips.map((skip) => skip.model), ["local-a", "local-b"])
  assert.ok(decision.skips.every((skip) => /at ceiling/.test(skip.reason)))
})

test("routing host: the controller passes readLoad into the decision and the row preserves it", async () => {
  const { runtime, controller } = create({
    policy: policy({ mainModel: localMain, floorTps: 30 }),
    telemetry: telemetry({ observedTps: 40 }),
    readLoad: () => ({ activeLocalSessions: 5, concurrencyCeiling: 16, poolTps: 40 })
  })
  const result = await controller.route({ requestId: "load-facts", agentId: "agent-1", role: "l1", chain: roleChain() })
  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.observedTps, 8)
  assert.equal(result.decision.poolTps, 40)
  assert.equal(result.decision.activeLocalSessions, 5)
  const row = runtime.list().rows[0]
  assert.equal(row.observedTps, 8)
  assert.equal(row.poolTps, 40)
  assert.equal(row.activeLocalSessions, 5)
})

// Run 36 F-36-V2 (R-36-10): the row records the binding ceiling that judged
// the local candidate, and "no ceiling" is null, never the host's 16 default.
test("routing host: the decision and the row record the binding concurrency ceiling", async () => {
  const { runtime, controller } = create({
    policy: policy({ mainModel: localMain, floorTps: 10 }),
    telemetry: telemetry({ observedTps: 60 }),
    readLoad: () => ({ activeLocalSessions: 5, concurrencyCeiling: 5, poolTps: 40 })
  })
  const atCeiling = await controller.route({ requestId: "ceiling-5", role: "l1", chain: roleChain() })
  assert.equal(atCeiling.decision.gate, "headroom")
  assert.equal(atCeiling.decision.concurrencyCeiling, 5, "the decision names the binding ceiling")
  assert.equal(atCeiling.row.concurrencyCeiling, 5, "the row records the ceiling it was judged against")

  const unbounded = create({
    policy: policy({ mainModel: localMain, floorTps: 10 }),
    telemetry: telemetry({ observedTps: 60 }),
    readLoad: () => ({ activeLocalSessions: 0, concurrencyCeiling: undefined, poolTps: null })
  })
  const local = await unbounded.controller.route({ requestId: "ceiling-none", role: "l1", chain: roleChain() })
  assert.equal(local.decision.target, "local")
  assert.equal(local.decision.concurrencyCeiling, null, "no ceiling is null on the decision")
  assert.equal(local.row.concurrencyCeiling, null, "no ceiling is null on the row")
})

test("routing host: the host ceiling is the engine's setting when present, else default 16", () => {
  assert.equal(DEFAULT_CONCURRENCY_CEILING, 16)
  assert.equal(concurrencyCeilingFor(null), 16, "no engine setting means the documented default")
  assert.equal(concurrencyCeilingFor(undefined), 16)
  assert.equal(concurrencyCeilingFor(8), 8, "the engine's scheduler setting wins")
  assert.equal(concurrencyCeilingFor(2.9), 2)
})

// --- DEC-36-24: roles.l1.model is the L1 default; the native picker is a session override ---

test("routing host: L1 uses roles.l1.model as the default, not policy.mainModel", () => {
  const decision = decide(
    policy({ mainModel: { provider: "deepseek-official", model: "deepseek-v4-pro", label: "DeepSeek V4 Pro" } }),
    telemetry({ observedTps: 60 }),
    { role: "l1", chain: roleChain({ l1: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 35 } }), resolve }
  )
  assert.equal(decision.model, "local-a", "roles.l1.model, not policy.mainModel, is the default")
  assert.equal(decision.target, "local")
})

test("routing host: a session override differing from the default leads the L1 chain", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 60 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    sessionMainModel: "deepseek-v4-pro"
  })
  assert.equal(decision.model, "deepseek-v4-pro", "the picked model leads L1")
  assert.equal(decision.target, "remote")
  assert.equal(decision.provider, "deepseek-official")
})

test("routing host: the session override only applies to L1, never subagent roles", () => {
  const l2 = decide(policy(), telemetry({ observedTps: 46, residentModels: [] }), {
    role: "l2",
    chain: roleChain({ l2: { model: "local-b", fallbacks: ["deepseek-v4-pro"], enabled: true, floorTps: 45 } }),
    resolve,
    sessionMainModel: "deepseek-flash"
  })
  assert.equal(l2.role, "l2")
  assert.equal(l2.model, "deepseek-v4-pro", "L2 keeps its own chain, ignoring the picker")

  const advisor = decide(policy(), telemetry(), {
    role: "advisor",
    chain: roleChain({ advisor: { model: "deepseek-v4-pro", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 30, parent: "l1" } }),
    resolve,
    sessionMainModel: "local-a"
  })
  assert.equal(advisor.role, "advisor")
  assert.equal(advisor.model, "deepseek-v4-pro", "Advisor keeps its own chain, ignoring the picker")
})

test("routing host: a session override equal to the default is not a separate candidate", () => {
  const decision = decide(policy({ mainModel: localMain }), telemetry({ observedTps: 40 }), {
    role: "l1",
    chain: roleChain(),
    resolve,
    sessionMainModel: "local-a"
  })
  assert.equal(decision.model, "deepseek-flash", "the override is the default, so the chain walks to the fallback")
  assert.deepEqual(decision.skips.map((skip) => skip.model), ["local-a"], "no duplicate candidate")
})

// DEC-37-14 (Owner): the engine's pool average is not a per-session speed. Live,
// four concurrent requests each decoded at 46.5 tok/s while the engine lifetime
// average read 20.3 tps - so a fresh per-request observation must not be divided
// again by the session count.
test("routing host: a fresh per-request observation is not divided by the session count", () => {
  const resolved = { "local-a": { target: "local", provider: "omlx", label: "Local A" }, "deepseek-flash": { target: "remote", provider: "deepseek-official", label: "Flash" } }
  const resolve = (model) => resolved[model] ?? null
  const decision = decide(policy({ mainModel: localMain, floorTps: 30 }), telemetry({ observedTps: 20.3 }), {
    role: "l1",
    chain: roleChain({ l1: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 30 } }),
    resolve,
    load: load({ activeLocalSessions: 4, concurrencyCeiling: 8, poolTps: 20.3 }),
    speedFor: () => ({ tps: 46.5, source: "probe" })
  })
  assert.equal(decision.target, "local", "46.5 tps per session clears a floor of 30 with four sessions")
  assert.match(decision.reason, /46\.5/, "the fresh reading is quoted, not 20.3 divided by four")
})

test("routing host: without a fresh observation the engine pool is still divided by the sessions", () => {
  const resolved = { "local-a": { target: "local", provider: "omlx", label: "Local A" }, "deepseek-flash": { target: "remote", provider: "deepseek-official", label: "Flash" } }
  const resolve = (model) => resolved[model] ?? null
  const decision = decide(policy({ mainModel: localMain, floorTps: 30 }), telemetry({ observedTps: 20.3 }), {
    role: "l1",
    chain: roleChain({ l1: { model: "local-a", fallbacks: ["deepseek-flash"], enabled: true, floorTps: 30 } }),
    resolve,
    load: load({ activeLocalSessions: 4, concurrencyCeiling: 8, poolTps: 20.3 })
  })
  assert.equal(decision.target, "remote", "20.3 / 4 is below the floor, so the aggregate alone still falls back")
  assert.match(decision.reason, /5\.1 tps effective \(20\.3 tps pool, 4 sessions\)/)
})

// F-37-49: a ledger row must name the session that decided, so a row can be
// attributed without parsing the requestId prefix.
test("routing: a decision row carries the deciding sessionId", () => {
  const row = buildDecisionRow({
    id: "row-1",
    requestId: "session-a:3",
    sessionId: "session-a",
    agentId: "session-a",
    decision: { target: "local", model: "local-a", reason: "r", gate: "floor", role: "l2", applied: true },
    at: "2026-12-05T00:00:00.000Z",
    applied: true,
    surface: "agent/inbox/claimed"
  })
  assert.equal(row.sessionId, "session-a")
  const noSession = buildDecisionRow({
    id: "row-2",
    requestId: "x:1",
    decision: { target: "local", model: "local-a", reason: "r", gate: "floor" },
    at: "2026-12-05T00:00:00.000Z",
    applied: true,
    surface: "agent/inbox/claimed"
  })
  assert.equal(noSession.sessionId, null, "an unknown session stays null, never guessed")
})

// Run 39 (DEC-39-05): an engine that cannot report memory must route. Its
// snapshot carries headroomRatio null and pressureLevel null - honest unknowns.
// They validate, and the headroom gate admits the candidate WITH the reason
// "local memory headroom is unknown" instead of coercing the null to 0 or 1.
test("routing: an engine that reports no memory still validates and admits with the reason", () => {
  const snapshot = {
    observedTps: null,
    headroomRatio: null,
    pressureLevel: null,
    residentModels: ["local-a"],
    preferredModel: null
  }
  assert.equal(isTelemetry(snapshot), true, "unknown headroom and pressure are valid facts")
  // A measured floor speed is present (the probe works on this engine); what is
  // missing is the memory view.
  const decision = decide(policy({ mainModel: localMain }), { ...telemetry({ observedTps: 60, observedTpsSource: "measured" }), headroomRatio: null, pressureLevel: null }, {
    role: "l2",
    chain: roleChain(),
    resolve
  })
  assert.equal(decision.target, "local", "the ceiling and floor gates still apply, so the local candidate is admitted")
  assert.match(String(decision.reason), /headroom unknown/u, "the decision records why memory did not gate")
  assert.equal(decision.gate, "floor", "the floor gate is the one that admitted it")
})

test("routing: genuinely malformed telemetry is still rejected", () => {
  assert.equal(isTelemetry({ headroomRatio: "lots", pressureLevel: "ok", residentModels: [], preferredModel: null }), false)
  assert.equal(isTelemetry({ headroomRatio: 0.5, pressureLevel: "great", residentModels: [], preferredModel: null }), false)
  assert.equal(isTelemetry({ headroomRatio: 0.5, pressureLevel: "ok", residentModels: [1], preferredModel: null }), false)
})

