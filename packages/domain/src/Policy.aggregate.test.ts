import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@alchemy.run/domain/Story"
import {
  FloorChanged,
  FloorOutOfRange,
  Policy,
  PolicyView,
  RouterModel,
  SetFloorTps,
  SetSubagentScope,
  SubagentScopeChanged
} from "./Policy.aggregate.ts"

const story = Story.make(RouterModel, {})
const policyId = Policy.ref("main-policy")

const run = (steps: Parameters<typeof story>) =>
  Effect.runPromise(story(...steps))

test("story: changing the floor commits FloorChanged and updates the view", async () => {
  await run([
    Story.when(policyId, new SetFloorTps({ floorTps: 60 })),
    Story.then(policyId, new FloorChanged({ floorTps: 60 })),
    Story.state(policyId, { floorTps: 60, rev: 2 }),
    Story.view(PolicyView, policyId, { floorTps: 60, rev: 2 })
  ])
})

test("story: invalid floor is rejected without an event", async () => {
  await run([
    Story.when(policyId, new SetFloorTps({ floorTps: 101 })),
    Story.rejected(new FloorOutOfRange({ floorTps: 101 }))
  ])
})

test("story: changing the subagent scope updates the projected sentence fields", async () => {
  await run([
    Story.when(policyId, new SetSubagentScope({ scope: "remoteOnly" })),
    Story.then(policyId, new SubagentScopeChanged({ scope: "remoteOnly" })),
    Story.view(PolicyView, policyId, { subagentScope: "remoteOnly", rev: 2 })
  ])
})
