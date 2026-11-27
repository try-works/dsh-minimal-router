import assert from "node:assert/strict"
import { test } from "node:test"
import { decodeLedgerRow, type LedgerRow } from "./ledger.ts"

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

test("ledger: decision rows preserve gate, policyRev, turn/step and application status", () => {
  const decisionRow: LedgerRow = {
    ...row,
    gate: "floor",
    scope: "localAndRemote",
    policyRev: 3,
    turn: 2,
    step: 4,
    applied: false,
    surface: "pre-step",
    limitation: "selection is fixed before pre-step",
    deferredTo: "next-step",
    appliedBy: "agent/pre-step",
    provider: "omlx",
    selectedModel: "local-a"
  }
  assert.deepEqual(decodeLedgerRow(decisionRow), decisionRow)
  assert.throws(() => decodeLedgerRow({ ...decisionRow, gate: "speed" }))
  assert.throws(() => decodeLedgerRow({ ...decisionRow, surface: "unknown" }))
  assert.throws(() => decodeLedgerRow({ ...decisionRow, policyRev: "three" }))
})
