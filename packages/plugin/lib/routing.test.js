import assert from "node:assert/strict"
import { test } from "node:test"
import { createRouterRuntime, initialPolicy } from "./host.js"
import {
  createPreStepHandler,
  createRoutingController,
  decide,
  MIN_HEADROOM_RATIO,
  PRE_STEP_LIMITATION
} from "./routing.js"

const policy = (overrides = {}) => ({ ...initialPolicy(), ...overrides })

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
  const runtime = options.runtime ?? createRouterRuntime(options.policy ?? initialPolicy())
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
    fallbackPolicy: options.fallbackPolicy ?? initialPolicy(),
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
    ["remote", "scope", initialPolicy().mainModel]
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
    limitation: PRE_STEP_LIMITATION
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
      limitation: PRE_STEP_LIMITATION,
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
  assert.equal(result.decision.model, initialPolicy().mainModel)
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
    fallbackPolicy: policy({ mainModel: "Remote Fallback", rev: 7 })
  })
  const result = await controller.route({ requestId: "policy-fallback", agentId: "agent-1", turn: 1, step: 1 })

  assert.equal(result.decision.target, "remote")
  assert.equal(result.decision.gate, "fallback")
  assert.equal(result.decision.model, "Remote Fallback")
  assert.equal(result.decision.policyRev, 7)
  assert.match(result.decision.reason, /policy read failed \(policy store offline\)/)
  assert.match(result.decision.reason, /Remote Fallback/)
  assert.equal(result.policyError.message, "policy store offline")
  assert.equal(telemetryReads, 0, "telemetry must not be read without a policy")

  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].model, "Remote Fallback")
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
    get: initialPolicy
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
    get: initialPolicy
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

test("routing host: pre-step records one row and returns the original decision", async () => {
  const { runtime, controller, counts } = create()
  const nextDecision = { kind: "enter", messages: [] }
  let nextCalls = 0
  const handler = createPreStepHandler({ routing: controller })
  const payload = {
    agent: { id: "agent-1", session: { id: "session-1" } },
    messages: [],
    turn: 4,
    step: 2,
    signal: new AbortController().signal,
    modelSelection: { provider: "deepseek-official", model: "deepseek-flash" }
  }

  const returned = await handler(payload, async () => {
    nextCalls += 1
    return nextDecision
  })

  assert.equal(returned, nextDecision)
  assert.equal(nextCalls, 1)
  assert.deepEqual(counts(), { policyReads: 1, telemetryReads: 1 })

  const rows = runtime.list().rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].requestId, "session-1:4:2")
  assert.equal(rows[0].turn, 4)
  assert.equal(rows[0].step, 2)
  assert.equal(rows[0].surface, "pre-step")
  assert.equal(rows[0].applied, false)
  assert.equal(rows[0].limitation, PRE_STEP_LIMITATION)
})

test("routing host: pre-step reject and abort write nothing", async () => {
  const { runtime, controller } = create()
  const handler = createPreStepHandler({ routing: controller })
  const reject = { kind: "reject" }
  const payload = {
    agent: { id: "agent-1", session: { id: "session-1" } },
    turn: 1,
    step: 1,
    signal: new AbortController().signal
  }

  assert.equal(await handler(payload, async () => reject), reject)
  assert.equal(runtime.list().rows.length, 0)

  const abortedController = new AbortController()
  abortedController.abort()
  const enter = { kind: "enter", messages: [] }
  const abortedPayload = { ...payload, signal: abortedController.signal }
  assert.equal(await handler(abortedPayload, async () => enter), enter)
  assert.equal(runtime.list().rows.length, 0)
})

test("routing host: unexpected routing failure does not break the step", async () => {
  const warnings = []
  const handler = createPreStepHandler({
    routing: {
      route: async () => {
        throw new Error("unexpected")
      }
    },
    logger: { warn: (message) => warnings.push(message) }
  })
  const decision = { kind: "enter", messages: [] }
  const returned = await handler(
    {
      agent: { id: "agent-1", session: { id: "session-1" } },
      turn: 1,
      step: 1,
      signal: new AbortController().signal
    },
    async () => decision
  )

  assert.equal(returned, decision)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /unexpected/)
})
