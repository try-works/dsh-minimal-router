import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@alchemy.run/domain/Story"
import * as aggregate from "./Policy.aggregate.ts"
import {
  FloorChanged,
  FloorOutOfRange,
  ModelsChanged,
  Policy,
  PolicyView,
  RouterModel,
  SetFloorTps,
  SetModels
} from "./Policy.aggregate.ts"

const story = Story.make(RouterModel, {})
const policyId = Policy.ref("main-policy")

const run = (steps: Parameters<typeof story>) => Effect.runPromise(story(...steps))

test("scope commands and events are gone from the aggregate", () => {
  const removed = [
    "SetSubagentScope",
    "SetMainScope",
    "SubagentScopeChanged",
    "MainScopeChanged",
    "ScopeSchema",
    "MainScopeSchema"
  ]
  for (const name of removed) assert.equal(name in aggregate, false, name + " is removed")
})

test("floor change commits, view folds, rev advances", async () => {
  await run([
    Story.when(policyId, new SetFloorTps({ floorTps: 60 })),
    Story.then(policyId, new FloorChanged({ floorTps: 60 })),
    Story.state(policyId, { floorTps: 60, rev: 2 }),
    Story.view(PolicyView, policyId, { floorTps: 60, rev: 2 })
  ])
})

test("floor boundaries 0 and 100 are accepted", async () => {
  await run([
    Story.when(policyId, new SetFloorTps({ floorTps: 0 })),
    Story.then(policyId, new FloorChanged({ floorTps: 0 })),
    Story.when(policyId, new SetFloorTps({ floorTps: 100 })),
    Story.then(policyId, new FloorChanged({ floorTps: 100 })),
    Story.state(policyId, { floorTps: 100, rev: 3 })
  ])
})

test("floor -1, 101 and NaN are rejected without state change", async () => {
  await run([
    Story.when(policyId, new SetFloorTps({ floorTps: -1 })),
    Story.rejected(new FloorOutOfRange({ floorTps: -1 })),
    Story.when(policyId, new SetFloorTps({ floorTps: 101 })),
    Story.rejected(new FloorOutOfRange({ floorTps: 101 })),
    Story.when(policyId, new SetFloorTps({ floorTps: NaN })),
    Story.rejected(new FloorOutOfRange({ floorTps: NaN })),
    Story.state(policyId, { floorTps: 50, rev: 1 })
  ])
})

test("floor no-op commits nothing and keeps rev", async () => {
  await run([
    Story.when(policyId, new SetFloorTps({ floorTps: 50 })),
    Story.then(policyId),
    Story.state(policyId, { floorTps: 50, rev: 1 }),
    Story.view(PolicyView, policyId, Story.none)
  ])
})

test("models change, advisory null, and no-op", async () => {
  const mainModel = { provider: "deepseek-official", model: "deepseek-v4-1", label: "DeepSeek 4.1" }
  await run([
    Story.when(policyId, new SetModels({ mainModel, advisoryModel: null })),
    Story.then(policyId, new ModelsChanged({ mainModel, advisoryModel: null })),
    Story.view(PolicyView, policyId, { mainModel, advisoryModel: null, rev: 2 }),
    Story.when(policyId, new SetModels({ mainModel, advisoryModel: null })),
    Story.then(policyId),
    Story.state(policyId, { mainModel, advisoryModel: null, rev: 2 })
  ])
})
