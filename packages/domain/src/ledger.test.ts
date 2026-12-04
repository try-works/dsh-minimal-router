import assert from "node:assert/strict"
import { test } from "node:test"
import { Schema } from "effect"
import { decodeLedgerRow, LedgerGateSchema, type LedgerRow } from "./ledger.ts"

const row: LedgerRow = {
  id: "l-1",
  requestId: "r-1",
  omlxRequestId: "omlx-1",
  agentId: null,
  decision: "local",
  model: "deepseek-4.1-flash",
  reason: "local tps above floor",
  contextTokens: 12000,
  floorTps: 50,
  latencyMs: 42,
  at: "2026-11-27T15:00:00Z"
}

test("ledger: schema roundtrip preserves join and decision fields", () => {
  assert.deepEqual(decodeLedgerRow(row), row)
  assert.throws(() => decodeLedgerRow({ ...row, decision: "cloud" }))
  assert.throws(() => decodeLedgerRow({ ...row, latencyMs: "slow" }))
})

test("ledger: the gate enum has the four routing gates and no scope gate", () => {
  const decodeGate = Schema.decodeUnknownSync(LedgerGateSchema)
  for (const gate of ["residency", "headroom", "floor", "fallback"] as const) {
    assert.equal(decodeGate(gate), gate)
  }
  assert.throws(() => decodeGate("scope"))
})

test("ledger: decision rows carry role, skips and notAppliedReason", () => {
  const decisionRow: LedgerRow = {
    ...row,
    gate: "floor",
    policyRev: 3,
    role: "l2",
    roleReason: "delegation depth 1 selects the Workers chain",
    skips: [
      { model: "deepseek-flash", reason: "local 12.0 tps is below floor 45.0 tps" },
      { model: "Qwen3.6 Plus", reason: "no local speed sample yet" }
    ],
    notAppliedReason: "agent not ready",
    turn: 2,
    step: 4,
    applied: false,
    surface: "pre-step",
    limitation: "selection is fixed before pre-step",
    appliedBy: "agent/pre-step",
    provider: "omlx",
    selectedModel: "local-a"
  }
  assert.deepEqual(decodeLedgerRow(decisionRow), decisionRow)
  assert.throws(() => decodeLedgerRow({ ...decisionRow, skips: [{ reason: "missing model" }] }))
  assert.throws(() => decodeLedgerRow({ ...decisionRow, role: "l4" }))
  assert.throws(() => decodeLedgerRow({ ...decisionRow, notAppliedReason: 42 }))
})

test("ledger: a legacy row with the removed scope gate and scope field still loads", () => {
  const legacy: LedgerRow = { ...row, gate: "scope", scope: "localOnly", policyRev: 2 }
  assert.deepEqual(decodeLedgerRow(legacy), legacy)
  assert.equal(decodeLedgerRow(legacy).gate, "scope")
})

test("ledger: legacy role values and the unknown role load", () => {
  for (const role of ["l1", "l2", "l3", "advisor", "unknown"] as const) {
    assert.equal(decodeLedgerRow({ ...row, role }).role, role)
  }
})

test("ledger: deferredTo is no longer part of a row and is dropped on load", () => {
  const decoded = decodeLedgerRow({ ...row, gate: "fallback", deferredTo: "next-step" })
  assert.equal(Object.hasOwn(decoded, "deferredTo"), false)
})

test("ledger: invalid gate, surface, revision and skip shapes are rejected", () => {
  assert.throws(() => decodeLedgerRow({ ...row, gate: "speed" }))
  assert.throws(() => decodeLedgerRow({ ...row, surface: "unknown" }))
  assert.throws(() => decodeLedgerRow({ ...row, policyRev: "three" }))
})
