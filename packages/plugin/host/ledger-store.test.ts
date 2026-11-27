import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import type { LedgerRow } from "../../domain/src/ledger.ts"
import { createLedgerStore } from "./ledger-store.ts"

const row = (id: string): LedgerRow => ({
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

test("ledger store: append and list newest first", async () => {
  const result = await Effect.runPromise(Effect.gen(function*() {
    const store = yield* createLedgerStore
    yield* store.record(row("a"))
    yield* store.record(row("b"))
    return yield* store.list
  }))
  assert.deepEqual(result.map((r) => r.id), ["b", "a"])
})
