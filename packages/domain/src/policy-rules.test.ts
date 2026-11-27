import assert from "node:assert/strict"
import { test } from "node:test"
import { floorAllowsLocal, headroomCeiling, shouldEscalate } from "./policy-rules.ts"

test("floor: 50 tps passes, below the floor escalates", () => {
  assert.equal(floorAllowsLocal({ floorTps: 50, observedTps: 50 }), true)
  assert.equal(floorAllowsLocal({ floorTps: 50, observedTps: 49 }), false)
  assert.equal(shouldEscalate({ floorTps: 50, observedTps: 33 }), true)
})

test("headroom: longer contexts lower the ceiling", () => {
  assert.equal(headroomCeiling(8_000), 3)
  assert.equal(headroomCeiling(32_000), 3)
  assert.equal(headroomCeiling(64_000), 2)
  assert.equal(headroomCeiling(200_000), 1)
})
