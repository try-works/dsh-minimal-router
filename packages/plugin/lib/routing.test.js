import assert from "node:assert/strict"
import { test } from "node:test"
import { createRouterRuntime, createToolDefinitions, initialPolicy } from "./host.js"
import { buildDecisionRow, createRoutingController, decide, isPolicy, MIN_HEADROOM_RATIO, policyForRole, policyForScope, roleOf } from "./routing.js"

const mainModel = { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }
const policy = (overrides = {}) => ({ ...initialPolicy(), mainModel, ...overrides })

const telemetry = (overrides = {}) => ({
  observedTps: 60,
  headroomRatio: 0.5,
  pressureLevel: "ok",
  residentModels: ["local-a"],
  preferredModel: "local-a",
  ...overrides
})

const fixedNow = () => new Date("2026-11-27T09:00:00.000Z")

const create = (options = {}) => {
  const runtime = options.runtime ?? createRouterRuntime(options.policy ?? policy())
  let policyReads = 0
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
    readPolicy:
      options.readPolicy ??
      (() => {
        policyReads += 1
        return runtime.get()
      }),
    readTelemetry,
    fallbackPolicy: options.fallbackPolicy ?? policy(),
    now: options.now ?? fixedNow,
    newId: options.newId ?? (() => "row-1"),
    logger: options.logger
  })
  return {
    runtime,
    controller,
    counts: () => ({ policyReads, telemetryReads })
  }
}

test("routing host: decide mirrors the typed gate order", () => {
  assert.deepEqual(
    (() => {
      const d = decide(policy({ subagentScope: "remoteOnly" }), telemetry())
      return [d.target, d.gate, d.model]
    })(),
    ["remote", "scope", mainModel.model]
  )
  assert.equal(decide(policy(), telemetry()).gate, "floor")
  assert.equal(decide(policy(), telemetry({ residentModels: [] })).gate, "residency")
  assert.equal(decide(policy(), telemetry({ headroomRatio: MIN_HEADROOM_RATIO - 0.001 })).gate, "headroom")
  assert.equal(decide(policy(), telemetry({ pressureLevel: "soft" })).gate, "headroom")
  assert.equal(decide(policy(), telemetry({ observedTps: 49.9 })).gate, "floor")
  assert.equal(decide(policy(), telemetry({ observedTps: null })).gate, "floor")
  assert.equal(decide(policy(), null).gate, "fallback")
  assert.equal(decide(policy(), telemetry({ residentModels: ["local-b", "local-a"], preferredModel: "local-b" })).model, "local-b")
})


test("routing host: remoteOnly answers at the scope gate without reading telemetry", async () => {
  const { runtime, controller, counts } = create({
    policy: policy({ subagentScope: "remoteOnly" })
  })
  const result = await controller.route({ requestId: "scope-only" })

  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.gate, "scope")
  assert.equal(counts().telemetryReads, 0)
  assert.equal(runtime.list().rows.length, 1)
  assert.equal(runtime.list().rows[0].gate, "scope")
})

test("routing host: localOnly telemetry fallback keeps the policy-conflict suffix", async () => {
  const { controller } = create({
    policy: policy({ subagentScope: "localOnly" }),
    readTelemetry: async () => {
      throw new Error("offline")
    }
  })
  const result = await controller.route({ requestId: "local-only-fallback" })

  assert.equal(result.decision.target, "remote")
  assert.match(result.decision.reason, /localOnly scope has no local option/)
})

test("routing host: healthy telemetry selects local and writes one ledger row", async () => {
  const { runtime, controller } = create()
  const result = await controller.route({
    requestId: "session-1:2:3",
    agentId: "agent-1",
    turn: 2,
    step: 3,
    contextTokens: 1234,
    surface: "pre-step",
    applied: false,
    limitation: "selection is fixed before pre-step"
  })

  assert.equal(result.ok, true)
  assert.equal(result.decision.target, "local")
  assert.equal(result.decision.model, "local-a")
  assert.equal(result.decision.gate, "floor")
  assert.equal(result.decision.policyRev, 1)
  assert.equal(result.ledgerError, null)

  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  const row = rows[0]
  assert.deepEqual(
    {
      requestId: row.requestId,
      agentId: row.agentId,
      decision: row.decision,
      model: row.model,
      gate: row.gate,
      policyRev: row.policyRev,
      turn: row.turn,
      step: row.step,
      applied: row.applied,
      surface: row.surface,
      limitation: row.limitation,
      at: row.at,
      latencyMs: row.latencyMs,
      contextTokens: row.contextTokens,
      floorTps: row.floorTps,
      omlxRequestId: row.omlxRequestId
    },
    {
      requestId: "session-1:2:3",
      agentId: "agent-1",
      decision: "local",
      model: "local-a",
      gate: "floor",
      policyRev: 1,
      turn: 2,
      step: 3,
      applied: false,
      surface: "pre-step",
      limitation: "selection is fixed before pre-step",
      at: "2026-11-27T09:00:00.000Z",
      latencyMs: 0,
      contextTokens: 1234,
      floorTps: 50,
      omlxRequestId: null
    }
  )
  assert.match(row.reason, /meets floor/)
})

test("routing host: telemetry failure falls back remote with an explicit reason and row", async () => {
  const { runtime, controller } = create({
    readTelemetry: async () => {
      const error = new Error("connect ECONNREFUSED")
      error.kind = "network"
      throw error
    }
  })
  const result = await controller.route({ requestId: "fallback-1", agentId: "agent-1", turn: 1, step: 1 })

  assert.equal(result.ok, true)
  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.gate, "fallback")
  assert.equal(result.decision.model, mainModel.model)
  assert.match(result.decision.reason, /telemetry unavailable \(network: connect ECONNREFUSED\)/)
  assert.match(result.decision.reason, /falling back to remote/)
  assert.equal(result.telemetryError.kind, "network")
  assert.equal(result.telemetry, null)

  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].decision, "remote")
  assert.equal(rows[0].reason, result.decision.reason)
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
  const result = await controller.route({ requestId: "policy-fallback", agentId: "agent-1", turn: 1, step: 1 })

  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.gate, "fallback")
  assert.equal(result.decision.model, "remote-fallback")
  assert.equal(result.decision.policyRev, 7)
  assert.match(result.decision.reason, /policy read failed \(policy store offline\)/)
  assert.match(result.decision.reason, /Remote Fallback/)
  assert.equal(result.policyError.message, "policy store offline")
  assert.equal(telemetryReads, 0, "telemetry must not be read without a policy")

  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].model, "remote-fallback")
  assert.equal(rows[0].policyRev, 7)
})

test("routing host: invalid telemetry is a typed failure and a remote fallback", async () => {
  const { runtime, controller } = create({
    readTelemetry: async () => ({ observedTps: 99 })
  })
  const result = await controller.route({ requestId: "bad-telemetry" })

  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.gate, "fallback")
  assert.match(result.decision.reason, /telemetry unavailable/)
  assert.equal(result.telemetryError.message, "invalid telemetry snapshot")
  assert.equal(runtime.list().rows.length, 1)
})

test("routing host: ledger rejection keeps the decision and exposes ledgerError", async () => {
  const runtime = {
    record: () => ({ invalid: true, field: "id", value: "" }),
    get: () => policy()
  }
  const warnings = []
  const { controller } = create({
    runtime,
    logger: { warn: (message) => warnings.push(message) }
  })
  const result = await controller.route({ requestId: "ledger-failure" })

  assert.equal(result.ok, true)
  assert.equal(result.decision.target, "local")
  assert.equal(result.row, null)
  assert.equal(result.ledgerError.code, "LEDGER_WRITE_FAILED")
  assert.equal(result.ledgerError.field, "id")
  assert.equal(warnings.length, 1)
})

test("routing host: a throwing ledger keeps the decision and exposes ledgerError", async () => {
  const runtime = {
    record: () => {
      throw new Error("disk full")
    },
    get: () => policy()
  }
  const { controller } = create({ runtime })
  const result = await controller.route({ requestId: "ledger-throw" })

  assert.equal(result.ok, true)
  assert.equal(result.decision.target, "local")
  assert.equal(result.row, null)
  assert.equal(result.ledgerError.code, "LEDGER_WRITE_FAILED")
  assert.match(result.ledgerError.message, /disk full/)
})

test("routing host: every decision writes exactly one row", async () => {
  const { runtime, controller } = create()
  await controller.route({ requestId: "one" })
  await controller.route({ requestId: "two" })
  const rows = runtime.list().rows
  assert.deepEqual(rows.map((row) => row.requestId), ["two", "one"])
})
// Run 25 profile-write plan, T1/T2: per-role floors as a derived policy view.
// Roles never enter the policy object, so isPolicy's fall-back-everything trap
// stays closed and decide()'s floor gate is untouched.

const rolesChain = (overrides = {}) => ({
  l1: { model: "deepseek-flash", fallbacks: [], enabled: true, floorTps: 35 },
  l2: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 45 },
  l3: { model: "flash-next", fallbacks: [], enabled: true, floorTps: 40 },
  advisor: { model: "deepseek-v4-pro", fallbacks: [], enabled: false, floorTps: 30, parent: "l1" },
  ...overrides
})

const agentAt = (depth) => ({ session: { header: depth === undefined ? {} : { delegationDepth: depth } } })

test("role floors: the role comes from delegationDepth and the advisor is not a depth", () => {
  assert.equal(roleOf(agentAt(0)), "l1")
  assert.equal(roleOf(agentAt(1)), "l2")
  assert.equal(roleOf(agentAt(2)), "l3")
  assert.equal(roleOf(agentAt(undefined)), "l1")
  // The advisor is a spawn role, not a depth: a depth-1 agent stays L2.
  assert.equal(roleOf({ session: { header: { delegationDepth: 1, agentPreset: "advisor" } } }), "l2")
})

test("role floors: a role floor replaces the global floor at the floor gate", () => {
  const base = policy({ floorTps: 50 })
  const view = policyForRole(base, rolesChain(), "l2")
  assert.equal(view.floorTps, 45)
  assert.equal(view.role, "l2")
  const local = decide(view, telemetry({ observedTps: 46 }))
  assert.deepEqual([local.target, local.gate, local.floorTps, local.role], ["local", "floor", 45, "l2"])
  assert.match(local.reason, /45\.0 tps/)
  const below = decide(view, telemetry({ observedTps: 40 }))
  assert.deepEqual([below.target, below.gate, below.floorTps], ["remote", "floor", 45])
})

test("role floors: no role chain keeps the single global floor verbatim", () => {
  const base = policy({ floorTps: 50 })
  assert.equal(policyForRole(base, undefined, "l1"), base)
  assert.equal(policyForRole(base, null, "l2"), base)
  assert.equal(policyForRole(base, {}, "l3"), base)
  assert.equal(policyForRole(base, rolesChain(), "l1"), base, "L1 has no floor writer of its own")
  assert.equal(isPolicy(policyForRole(base, undefined, "l1")), true)
})

// DEC-25-11: the main session (depth 0) keeps the global policy.floorTps as its
// only writer. roles.l1.floorTps is not a routing input (the Roles page renders
// it read-only), so a differing or disabled L1 floor changes nothing.
test("role floors: depth 0 uses policy.floorTps, never roles.l1.floorTps", () => {
  const base = policy({ floorTps: 50 })
  const enabled = policyForRole(base, rolesChain({ l1: { model: "deepseek-flash", fallbacks: [], enabled: true, floorTps: 10 } }), "l1")
  assert.equal(enabled, base, "the L1 view is the policy verbatim")
  assert.equal(enabled.floorTps, 50)
  assert.deepEqual(
    [decide(enabled, telemetry({ observedTps: 40 })).target, decide(enabled, telemetry({ observedTps: 40 })).floorTps],
    ["remote", 50],
    "40 tps is below the global 50, not above a 10 floor"
  )
  const disabled = policyForRole(base, rolesChain({ l1: { model: "deepseek-flash", fallbacks: [], enabled: false, floorTps: 10 } }), "l1")
  assert.equal(disabled, base, "a disabled L1 changes nothing either")
  assert.equal(decide(disabled, telemetry({ observedTps: 55 })).floorTps, 50)
})

test("role floors: a missing, disabled or out-of-range role keeps the global floor", () => {
  const base = policy({ floorTps: 50 })
  assert.equal(policyForRole(base, rolesChain(), "advisor"), base, "the advisor is disabled by default")
  assert.equal(policyForRole(base, rolesChain(), "nope"), base)
  assert.equal(policyForRole(base, { l3: { enabled: true, floorTps: 200 } }, "l3"), base)
  assert.equal(policyForRole(base, { l3: { enabled: true, floorTps: -1 } }, "l3"), base)
})

test("role floors: isPolicy accepts a role-scoped view, so no decision falls back to everything", () => {
  const view = policyForRole(policy({ floorTps: 50 }), rolesChain(), "l3")
  assert.equal(isPolicy(view), true)
  assert.equal(isPolicy(policyForScope(view, "main")), true)
  assert.equal(view.floorTps, 40)
})

test("role floors: the decision and the ledger row carry the role", () => {
  const view = policyForRole(policy({ floorTps: 50 }), rolesChain(), "l2")
  const decision = decide(view, telemetry({ observedTps: 46 }))
  const row = buildDecisionRow({
    id: "row-role",
    requestId: "req-role",
    decision,
    contextTokens: 0,
    latencyMs: 1,
    at: "2026-11-27T09:00:00.000Z",
    surface: "router_route",
    applied: false
  })
  assert.equal(row.role, "l2")
  assert.equal(row.floorTps, 45)
  const runtime = createRouterRuntime(initialPolicy())
  assert.equal(runtime.record(row).row.role, "l2")
  const invalid = runtime.record({ ...row, role: 7 })
  assert.deepEqual([invalid.invalid, invalid.field], [true, "role"])
  const definitions = createToolDefinitions(runtime)
  assert.deepEqual(definitions.router_ledger.parameters.properties.row.properties.role.enum, ["l1", "l2", "l3"])
})
