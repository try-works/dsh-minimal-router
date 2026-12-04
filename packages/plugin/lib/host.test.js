import assert from "node:assert/strict"
import { test } from "node:test"
import { createRouterRuntime, createToolDefinitions, initialPolicy, LOAD_GATES, resolveMainModel } from "./host.js"
import { GATES } from "./routing.js"

const row = (id) => ({
  id,
  requestId: "r-" + id,
  omlxRequestId: null,
  agentId: null,
  decision: "remote",
  model: "deepseek-4.1-flash",
  reason: "escalated",
  contextTokens: 1000,
  floorTps: 50,
  latencyMs: 10,
  at: "2026-11-27T15:00:00Z"
})

test("host policy: get returns initial policy", () => {
  const rt = createRouterRuntime()
  assert.deepEqual(rt.get(), initialPolicy())
})

test("host policy: config policy missing rev seeds rev 1", () => {
  const rt = createRouterRuntime({ floorTps: 10 })
  assert.equal(rt.get().rev, 1)
  assert.equal(rt.get().floorTps, 10)
})

test("host policy: the scopeless initial policy has no scope field", () => {
  const seed = initialPolicy()
  assert.deepEqual(Object.keys(seed).sort(), ["advisoryModel", "floorTps", "mainModel", "rev"])
  assert.equal("subagentScope" in seed, false)
  assert.equal("mainScope" in seed, false)
})

test("host policy: a config seed that still names a scope is stripped", () => {
  const rt = createRouterRuntime({ subagentScope: "localOnly", mainScope: "localAndRemote", floorTps: 10 })
  assert.equal("subagentScope" in rt.get(), false, "the removed scope field never reaches the policy")
  assert.equal("mainScope" in rt.get(), false)
  assert.equal(rt.get().floorTps, 10)
})

test("host policy: write with expected rev increments rev", () => {
  const rt = createRouterRuntime()
  const res = rt.write({ floorTps: 60 }, 1)
  assert.equal(res.policy.floorTps, 60)
  assert.equal(res.policy.rev, 2)
  assert.equal(rt.get().floorTps, 60)
})

test("host policy: no-op write keeps rev", () => {
  const rt = createRouterRuntime()
  const res = rt.write({ floorTps: 50 }, 1)
  assert.equal(res.policy.rev, 1)
  assert.equal(rt.get().rev, 1)
})

test("host policy: stale rev conflicts and returns current", () => {
  const rt = createRouterRuntime()
  rt.write({ floorTps: 60 }, 1)
  const res = rt.write({ floorTps: 70 }, 1)
  assert.equal(res.conflict, true)
  assert.equal(res.current.floorTps, 60)
  assert.equal(res.current.rev, 2)
})

test("host policy: invalid floor rejected without changing rev", () => {
  const rt = createRouterRuntime()
  for (const floorTps of [-1, 101, 50.5, NaN]) {
    const res = rt.write({ floorTps }, 1)
    assert.equal(res.invalid, true)
  }
  assert.equal(rt.get().floorTps, 50)
  assert.equal(rt.get().rev, 1)
})

test("host policy: invalid model fields rejected without changing rev", () => {
  const rt = createRouterRuntime()
  for (const patch of [
    { advisoryModel: 42 },
    { mainModel: "deepseek-flash" },
    { mainModel: { provider: "deepseek-official", model: "deepseek-flash" } },
    { mainModel: { provider: "deepseek-official", model: "deepseek-flash", label: "" } },
    { mainModel: { provider: "", model: "", label: "" } }
  ]) {
    const res = rt.write(patch, 1)
    assert.equal(res.invalid, true, "expected invalid field: " + JSON.stringify(patch))
  }
  assert.equal(rt.get().rev, 1)
  assert.equal(rt.get().advisoryModel, null)
})

test("host policy: a scope write is rejected with a named field", () => {
  const rt = createRouterRuntime()
  for (const [patch, field] of [
    [{ subagentScope: "localOnly" }, "subagentScope"],
    [{ mainScope: "remoteOnly" }, "mainScope"]
  ]) {
    const res = rt.write(patch, 1)
    assert.equal(res.invalid, true, "scope is not a policy field any more: " + JSON.stringify(patch))
    assert.equal(res.field, field)
  }
  assert.equal(rt.get().rev, 1)
})

test("host policy: unknown fields rejected, not silently dropped", () => {
  const rt = createRouterRuntime()
  const res = rt.write({ floorTPs: 90 }, 1)
  assert.equal(res.invalid, true)
  assert.equal(res.field, "floorTPs")
  assert.equal(rt.get().rev, 1)
})

test("host ledger: record and list newest first", () => {
  const rt = createRouterRuntime()
  rt.record(row("a"))
  rt.record(row("b"))
  assert.deepEqual(rt.list().rows.map((r) => r.id), ["b", "a"])
})

test("host ledger: invalid row rejected", () => {
  const rt = createRouterRuntime()
  const res = rt.record({ id: "x" })
  assert.equal(res.invalid, true)
})

test("host ledger: a legacy gate:'scope' row loads while a new write must use the four gates", () => {
  const rt = createRouterRuntime()
  const legacy = { ...row("legacy"), gate: "scope", scope: "localAndRemote" }
  const loaded = rt.record(legacy, { load: true })
  assert.equal(loaded.invalid, undefined, "a row on disk still loads with the removed gate")
  assert.equal(loaded.row.gate, "scope")
  assert.deepEqual(LOAD_GATES, [...GATES, "scope"])
  assert.equal(GATES.includes("scope"), false, "the new enum has no scope gate")

  const rejected = rt.record({ ...row("new"), gate: "scope" })
  assert.equal(rejected.invalid, true, "a new row cannot be written with the removed gate")
  assert.equal(rejected.field, "gate")
  assert.deepEqual(rt.list().rows.map((r) => r.id), ["legacy"])

  const unknownGate = rt.record({ ...row("odd"), gate: "speed" }, { load: true })
  assert.equal(unknownGate.invalid, true, "the load set only adds scope, not any unknown gate")
  assert.equal(unknownGate.field, "gate")
})

test("host tools: definitions register names, execute, and render", async () => {
  const rt = createRouterRuntime()
  const defs = createToolDefinitions(rt)
  assert.equal(defs.router_policy.name, "router_policy")
  assert.equal(defs.router_ledger.name, "router_ledger")
  assert.deepEqual(defs.router_policy.parameters.required, ["action"])
  assert.deepEqual(defs.router_ledger.parameters.required, ["action"])

  const got = await defs.router_policy.execute({ action: "get" })
  assert.deepEqual(got, { policy: initialPolicy() })

  const written = await defs.router_policy.execute({ action: "write", expectedRev: 1, patch: { floorTps: 70 } })
  assert.equal(written.ok, true)
  assert.equal(written.policy.rev, 2)

  const conflict = await defs.router_policy.execute({ action: "write", expectedRev: 1, patch: { floorTps: 80 } })
  assert.equal(conflict.ok, false)
  assert.equal(conflict.conflict, true)
  assert.equal(conflict.current.rev, 2)

  const rec = await defs.router_ledger.execute({ action: "record", row: row("a") })
  assert.equal(rec.ok, true)
  const listed = await defs.router_ledger.execute({ action: "list" })
  assert.deepEqual(listed.rows.map((r) => r.id), ["a"])

  const blocks = defs.router_policy.output.render({}, { policy: initialPolicy() })
  assert.equal(blocks[0].type, "text")
  assert.ok(blocks[0].text.includes("floorTps"))
})

test("host tools: descriptions and schemas name four gates and no scope or deferred", () => {
  const rt = createRouterRuntime()
  const defs = createToolDefinitions(rt)
  const patch = defs.router_policy.parameters.properties.patch.properties
  assert.equal("subagentScope" in patch, false)
  assert.equal("mainScope" in patch, false)
  assert.equal(/subagentScope|mainScope|localOnly|remoteOnly/.test(defs.router_policy.description), false)

  const rowSchema = defs.router_ledger.parameters.properties.row.properties
  assert.deepEqual(rowSchema.gate.enum, GATES)
  assert.equal("scope" in rowSchema, false)
  assert.equal("deferredTo" in rowSchema, false)
  assert.deepEqual(rowSchema.role.enum, ["l1", "l2", "l3", "advisor", "unknown"])
  assert.equal(/scope|deferred/i.test(defs.router_ledger.description), false)
  assert.equal(/deferred/i.test(defs.router_route.description), false)
  assert.match(defs.router_route.description, /residency -> headroom -> floor -> fallback/)
})

test("host ledger: decision fields persist and are validated", async () => {
  const rt = createRouterRuntime()
  const defs = createToolDefinitions(rt)
  const decisionRow = {
    ...row("decision"),
    gate: "floor",
    policyRev: 3,
    turn: 2,
    step: 4,
    applied: false,
    surface: "pre-step",
    limitation: "selection is fixed before pre-step",
    notAppliedReason: "step fixed",
    appliedBy: "agent/pre-step",
    provider: "omlx",
    selectedModel: "local-a",
    role: "unknown",
    tpsSource: "probe",
    observedTps: 61.2
  }

  const rec = await defs.router_ledger.execute({ action: "record", row: decisionRow })
  assert.equal(rec.ok, true)
  const listed = await defs.router_ledger.execute({ action: "list" })
  assert.deepEqual(
    {
      gate: listed.rows[0].gate,
      policyRev: listed.rows[0].policyRev,
      turn: listed.rows[0].turn,
      step: listed.rows[0].step,
      applied: listed.rows[0].applied,
      surface: listed.rows[0].surface,
      limitation: listed.rows[0].limitation,
      notAppliedReason: listed.rows[0].notAppliedReason,
      appliedBy: listed.rows[0].appliedBy,
      provider: listed.rows[0].provider,
      selectedModel: listed.rows[0].selectedModel,
      role: listed.rows[0].role,
      tpsSource: listed.rows[0].tpsSource,
      observedTps: listed.rows[0].observedTps
    },
    {
      gate: "floor",
      policyRev: 3,
      turn: 2,
      step: 4,
      applied: false,
      surface: "pre-step",
      limitation: "selection is fixed before pre-step",
      notAppliedReason: "step fixed",
      appliedBy: "agent/pre-step",
      provider: "omlx",
      selectedModel: "local-a",
      role: "unknown",
      tpsSource: "probe",
      observedTps: 61.2
    }
  )

  for (const invalid of [
    { ...decisionRow, gate: "speed" },
    { ...decisionRow, gate: "scope" },
    { ...decisionRow, role: "wizard" },
    { ...decisionRow, policyRev: 1.5 },
    { ...decisionRow, applied: "no" },
    { ...decisionRow, surface: "unknown" },
    { ...decisionRow, provider: 42 },
    { ...decisionRow, selectedModel: false }
  ]) {
    const rejected = await defs.router_ledger.execute({ action: "record", row: invalid })
    assert.equal(rejected.ok, false)
    assert.equal(rejected.invalid, true)
  }
})

test("host tools: router_route is unavailable without a routing controller", async () => {
  const rt = createRouterRuntime()
  const defs = createToolDefinitions(rt)
  assert.equal(defs.router_route.name, "router_route")
  const result = await defs.router_route.execute({})
  assert.equal(result.ok, false)
  assert.equal(result.code, "ROUTING_UNAVAILABLE")
})

test("host tools: router_route reports decision, row and ledgerError", async () => {
  const rt = createRouterRuntime()
  const requests = []
  const routing = {
    route: async (input) => {
      requests.push(input)
      return {
        ok: true,
        decision: {
          target: "remote",
          model: "DeepSeek 4.1 Flash",
          gate: "fallback",
          reason: "telemetry unavailable; using the remote model",
          policyRev: 1,
          floorTps: 50,
          observedTps: null
        },
        row: { id: "row-1", requestId: input.requestId },
        ledgerError: { code: "LEDGER_WRITE_FAILED", message: "disk full" },
        policyError: null,
        telemetryError: { name: "TelemetryReadError", kind: "network", message: "offline" },
        telemetry: null,
        latencyMs: 2
      }
    }
  }
  const defs = createToolDefinitions(rt, { routing })
  const result = await defs.router_route.execute(
    { turn: 3, step: 5, contextTokens: 42 },
    {
      agent: { id: "agent-1", session: { id: "session-1" } },
      callId: "call-1",
      signal: new AbortController().signal
    }
  )

  assert.equal(result.ok, true)
  assert.equal(result.tool, "router_route")
  assert.equal(result.decision.gate, "fallback")
  assert.equal(result.ledgerError.code, "LEDGER_WRITE_FAILED")
  assert.equal(requests.length, 1)
  assert.deepEqual(
    {
      requestId: requests[0].requestId,
      agentId: requests[0].agentId,
      turn: requests[0].turn,
      step: requests[0].step,
      contextTokens: requests[0].contextTokens,
      surface: requests[0].surface,
      applied: requests[0].applied
    },
    {
      requestId: "tool:call-1",
      agentId: "agent-1",
      turn: 3,
      step: 5,
      contextTokens: 42,
      surface: "router_route",
      applied: false
    }
  )

  const explicit = await defs.router_route.execute({ requestId: "join-1" }, undefined)
  assert.equal(requests[1].requestId, "join-1")
  assert.equal(explicit.ok, true)
})

test("host migration: a valid reference passes through unchanged", () => {
  const ref = { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }
  assert.deepEqual(resolveMainModel(ref, []), { ok: true, ref })
})

test("host migration: a legacy label resolves to a unique discovered match", () => {
  const discovered = [
    { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" },
    { provider: "deepseek-official", model: "deepseek-v4-pro", label: "DeepSeek V4 Pro" }
  ]
  assert.deepEqual(resolveMainModel("DeepSeek 4.1 Flash", discovered), {
    ok: true,
    ref: { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }
  })
  // Also resolves by model id.
  assert.deepEqual(resolveMainModel("deepseek-v4-pro", discovered).ok, true)
})

test("host migration: an ambiguous label reports ambiguous and never guesses", () => {
  const discovered = [
    { provider: "a", model: "m", label: "Shared" },
    { provider: "b", model: "n", label: "Shared" }
  ]
  assert.deepEqual(resolveMainModel("Shared", discovered), { ok: false, reason: "ambiguous", ref: null })
})

test("host migration: an unknown label and a null mainModel report unknown", () => {
  assert.deepEqual(resolveMainModel("Not Real", [{ provider: "a", model: "m", label: "M" }]), { ok: false, reason: "unknown", ref: null })
  assert.deepEqual(resolveMainModel(null, [{ provider: "a", model: "m", label: "M" }]), { ok: false, reason: "unknown", ref: null })
})

// Run 36 F-36-V1 (DEC-36-12): the registered router_route tool must attribute
// the caller's delegation depth; a missing depth is "unknown", never a silent l1.
test("host tools: router_route passes the caller's role and never a silent l1", async () => {
  const rt = createRouterRuntime()
  const roles = []
  const routing = {
    route: async (input) => {
      roles.push(input.role)
      return { ok: true, decision: { role: input.role }, row: { id: "row-role" }, ledgerError: null }
    }
  }
  const defs = createToolDefinitions(rt, { routing })
  const agentAt = (header) => ({ id: "agent-role", session: { id: "session-role", header } })

  const depth2 = await defs.router_route.execute({}, { agent: agentAt({ delegationDepth: 2 }) })
  assert.equal(depth2.decision.role, "l3")

  const noDepth = await defs.router_route.execute({}, { agent: agentAt({}) })
  assert.equal(noDepth.decision.role, "unknown")

  await defs.router_route.execute({}, undefined)
  assert.deepEqual(
    roles,
    ["l3", "unknown", "unknown"],
    "roleOf(exec.agent) is the role source; an unreadable depth is unknown"
  )
})

// Run 36 F-36-V4: the advertised tpsSource enum is enforced on record, while a
// legacy row written before the field existed still loads.
test("host ledger: tpsSource is the measured|probe|unknown enum on record, legacy rows still load", async () => {
  const rt = createRouterRuntime()
  const defs = createToolDefinitions(rt)

  for (const tpsSource of ["live", "bogus", ""]) {
    const rejected = await defs.router_ledger.execute({ action: "record", row: { ...row("tps-" + tpsSource), tpsSource } })
    assert.equal(rejected.ok, false, "tpsSource " + JSON.stringify(tpsSource) + " is not a routing source")
    assert.equal(rejected.invalid, true)
    assert.equal(rejected.field, "tpsSource")
  }

  for (const tpsSource of ["measured", "probe", "unknown"]) {
    const accepted = await defs.router_ledger.execute({ action: "record", row: { ...row("tps-ok-" + tpsSource), tpsSource } })
    assert.equal(accepted.ok, true, tpsSource + " is a routing source")
  }

  const noSource = row("tps-absent")
  assert.equal(rt.load(noSource).row.id, "tps-absent", "a legacy row without tpsSource still loads")
  const recorded = await defs.router_ledger.execute({ action: "record", row: row("tps-absent-record") })
  assert.equal(recorded.ok, true, "a row without tpsSource is still recordable")
})

