import assert from "node:assert/strict"
import { test } from "node:test"
import { fixturePolicy, type Policy } from "./policy.ts"
import {
  decide,
  decodeDecision,
  MIN_HEADROOM_RATIO,
  type Decision,
  type RoutingTelemetry
} from "./routing.ts"

const policy = (overrides: Partial<Policy> = {}): Policy => ({ ...fixturePolicy, ...overrides })

const telemetry = (overrides: Partial<RoutingTelemetry> = {}): RoutingTelemetry => ({
  observedTps: 60,
  headroomRatio: 0.5,
  pressureLevel: "ok",
  residentModels: ["local-a"],
  preferredModel: "local-a",
  ...overrides
})

const capture = (run: () => void): unknown => {
  try {
    run()
    return null
  } catch (error) {
    return error
  }
}

test("routing: remoteOnly always selects remote, even with healthy local telemetry", () => {
  const decision = decide(
    policy({ subagentScope: "remoteOnly" }),
    telemetry({
      observedTps: 500,
      headroomRatio: 0.95,
      residentModels: ["local-a"],
      preferredModel: "local-a"
    })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "scope")
  assert.equal(decision.model, fixturePolicy.mainModel?.model)
  assert.equal(decision.scope, "remoteOnly")
  assert.equal(decision.reason, "remoteOnly scope only permits remote models")
  assert.equal(decision.observedTps, null)
})

test("routing: localAndRemote keeps a healthy local model local", () => {
  const decision = decide(policy({ subagentScope: "localAndRemote" }), telemetry())
  assert.equal(decision.target, "local")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.model, "local-a")
  assert.equal(decision.scope, "localAndRemote")
  assert.equal(decision.reason, "local 60.0 tps meets floor 50.0 tps")
})

test("routing: localOnly keeps a healthy local model local", () => {
  const decision = decide(policy({ subagentScope: "localOnly" }), telemetry())
  assert.equal(decision.target, "local")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.model, "local-a")
})

test("routing: no telemetry is the fallback gate and uses the remote model", () => {
  const decision = decide(policy(), null)
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "fallback")
  assert.equal(decision.model, fixturePolicy.mainModel?.model)
  assert.equal(decision.reason, "telemetry unavailable; using the remote model")
  assert.equal(decision.observedTps, null)
  assert.equal(decision.policyRev, fixturePolicy.rev)
  assert.equal(decision.floorTps, fixturePolicy.floorTps)
})

test("routing: localOnly without telemetry falls back remotely and says why", () => {
  const decision = decide(policy({ subagentScope: "localOnly" }), null)
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "fallback")
  assert.match(decision.reason, /telemetry unavailable/)
  assert.match(decision.reason, /localOnly scope has no local option/)
})

test("routing: remoteOnly wins over the no-telemetry fallback", () => {
  const decision = decide(policy({ subagentScope: "remoteOnly" }), null)
  assert.equal(decision.gate, "scope")
})

test("routing: residency gate rejects an empty local pool", () => {
  const decision = decide(
    policy(),
    telemetry({ residentModels: [], preferredModel: null })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "residency")
  assert.equal(decision.reason, "no local model is resident")
  assert.equal(decision.observedTps, 60)
})

test("routing: residency picks the preferred resident model", () => {
  const decision = decide(
    policy(),
    telemetry({
      residentModels: ["local-b", "local-a"],
      preferredModel: "local-b"
    })
  )
  assert.equal(decision.target, "local")
  assert.equal(decision.model, "local-b")
})

test("routing: residency falls back to the first sorted resident model", () => {
  const decision = decide(
    policy(),
    telemetry({
      residentModels: ["local-z", "local-a", "local-a"],
      preferredModel: "local-missing"
    })
  )
  assert.equal(decision.target, "local")
  assert.equal(decision.model, "local-a")
})

test("routing: resident ids are deduplicated and empty ids are ignored", () => {
  const decision = decide(
    policy(),
    telemetry({ residentModels: ["", "local-b", "local-a", "local-b"], preferredModel: null })
  )
  assert.equal(decision.target, "local")
  assert.equal(decision.model, "local-a")
})

test("routing: localOnly with no resident model routes remotely with an explicit reason", () => {
  const decision = decide(
    policy({ subagentScope: "localOnly" }),
    telemetry({ residentModels: [] })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "residency")
  assert.match(decision.reason, /no local model is resident/)
  assert.match(decision.reason, /localOnly scope has no local option/)
})

test("routing: headroom boundary is inclusive at the minimum", () => {
  const decision = decide(
    policy(),
    telemetry({ headroomRatio: MIN_HEADROOM_RATIO, observedTps: 60 })
  )
  assert.equal(decision.target, "local")
  assert.equal(decision.gate, "floor")
})

test("routing: headroom below the minimum routes remote", () => {
  const decision = decide(
    policy(),
    telemetry({ headroomRatio: 0.149, observedTps: 60 })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "headroom")
  assert.equal(decision.reason, "local memory headroom 14.9% is below 15.0%")
})

test("routing: unknown headroom is refused", () => {
  const decision = decide(
    policy(),
    telemetry({ headroomRatio: Number.NaN, observedTps: 60 })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "headroom")
  assert.equal(decision.reason, "local memory headroom is unknown")
})

test("routing: soft memory pressure routes remote even with headroom", () => {
  const decision = decide(
    policy(),
    telemetry({ headroomRatio: 0.9, pressureLevel: "soft", observedTps: 90 })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "headroom")
  assert.equal(decision.reason, "local memory pressure is soft")
})

test("routing: hard memory pressure routes remote even with headroom", () => {
  const decision = decide(
    policy(),
    telemetry({ headroomRatio: 0.9, pressureLevel: "hard", observedTps: 90 })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "headroom")
  assert.equal(decision.reason, "local memory pressure is hard")
})

test("routing: floor boundary is inclusive at the configured floor", () => {
  const decision = decide(policy(), telemetry({ observedTps: 50 }))
  assert.equal(decision.target, "local")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.reason, "local 50.0 tps meets floor 50.0 tps")
})

test("routing: observed tps below the floor routes remote", () => {
  const decision = decide(policy(), telemetry({ observedTps: 49.9 }))
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.reason, "local 49.9 tps is below floor 50.0 tps")
})

test("routing: no local speed sample is not treated as fast enough", () => {
  const decision = decide(policy(), telemetry({ observedTps: null }))
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.reason, "no local speed sample yet")
  assert.equal(decision.observedTps, null)
})

test("routing: zero floor allows a zero speed local decision", () => {
  const decision = decide(
    policy({ floorTps: 0 }),
    telemetry({ observedTps: 0 })
  )
  assert.equal(decision.target, "local")
})

test("routing: a non-finite speed sample is treated as no sample", () => {
  const decision = decide(policy(), telemetry({ observedTps: Number.NaN }))
  assert.equal(decision.target, "remote")
  assert.equal(decision.gate, "floor")
  assert.equal(decision.reason, "no local speed sample yet")
  assert.equal(decision.observedTps, null)
})

test("routing: remote decisions use mainModel and ignore advisoryModel", () => {
  const decision = decide(
    policy({ mainModel: { provider: "deepseek-official", model: "remote-primary", label: "Remote Primary" }, advisoryModel: "remote-advisory" }),
    telemetry({ observedTps: 0 })
  )
  assert.equal(decision.target, "remote")
  assert.equal(decision.model, "remote-primary")
  assert.equal(decision.provider, "deepseek-official")
})

test("routing: gate order is scope -> residency -> headroom -> floor -> fallback", () => {
  const cases: ReadonlyArray<{
    readonly name: string
    readonly policy: Policy
    readonly telemetry: RoutingTelemetry | null
    readonly target: "local" | "remote"
    readonly gate: "scope" | "residency" | "headroom" | "floor" | "fallback"
  }> = [
    {
      name: "scope first",
      policy: policy({ subagentScope: "remoteOnly" }),
      telemetry: telemetry({
        residentModels: [],
        headroomRatio: 0,
        pressureLevel: "hard",
        observedTps: 0
      }),
      target: "remote",
      gate: "scope"
    },
    {
      name: "residency before headroom",
      policy: policy(),
      telemetry: telemetry({
        residentModels: [],
        headroomRatio: 0,
        pressureLevel: "hard",
        observedTps: 0
      }),
      target: "remote",
      gate: "residency"
    },
    {
      name: "headroom before floor",
      policy: policy(),
      telemetry: telemetry({
        headroomRatio: 0.01,
        pressureLevel: "ok",
        observedTps: 0
      }),
      target: "remote",
      gate: "headroom"
    },
    {
      name: "floor before local",
      policy: policy(),
      telemetry: telemetry({ observedTps: 10 }),
      target: "remote",
      gate: "floor"
    },
    {
      name: "fallback last",
      policy: policy(),
      telemetry: null,
      target: "remote",
      gate: "fallback"
    },
    {
      name: "local at the final gate",
      policy: policy(),
      telemetry: telemetry({ observedTps: 60 }),
      target: "local",
      gate: "floor"
    }
  ]

  for (const testCase of cases) {
    const decision = decide(testCase.policy, testCase.telemetry)
    assert.equal(decision.target, testCase.target, testCase.name)
    assert.equal(decision.gate, testCase.gate, testCase.name)
    assert.ok(decision.reason.length > 0, testCase.name + " has a reason")
  }
})

test("routing: every gate has a distinct named reason", () => {
  const scope = decide(policy({ subagentScope: "remoteOnly" }), telemetry())
  const residency = decide(policy(), telemetry({ residentModels: [] }))
  const headroom = decide(policy(), telemetry({ headroomRatio: 0 }))
  const floor = decide(policy(), telemetry({ observedTps: 1 }))
  const fallback = decide(policy(), null)
  const local = decide(policy(), telemetry())

  const reasons = new Map<string, string>([
    ["scope", scope.reason],
    ["residency", residency.reason],
    ["headroom", headroom.reason],
    ["floor", floor.reason],
    ["fallback", fallback.reason]
  ])
  assert.deepEqual([...reasons.keys()].sort(), ["fallback", "floor", "headroom", "residency", "scope"])
  assert.equal(new Set(reasons.values()).size, 5)
  assert.ok(local.reason.length > 0)
})

test("routing: decision schema accepts valid decisions and rejects drift", () => {
  const valid: Decision = decide(policy(), telemetry())
  assert.deepEqual(decodeDecision(valid), valid)

  for (const invalid of [
    { ...valid, target: "cloud" },
    { ...valid, gate: "speed" },
    { ...valid, reason: undefined },
    { ...valid, model: 42 },
    { ...valid, policyRev: "1" }
  ]) {
    const error = capture(() => decodeDecision(invalid))
    assert.ok(error, "expected schema rejection for " + JSON.stringify(invalid))
  }
})

test("routing: decisions propagate policy revision, floor and observed speed", () => {
  const decision = decide(
    policy({ floorTps: 25, rev: 9 }),
    telemetry({ observedTps: 30 })
  )
  assert.equal(decision.target, "local")
  assert.equal(decision.policyRev, 9)
  assert.equal(decision.floorTps, 25)
  assert.equal(decision.observedTps, 30)
})
