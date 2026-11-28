import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import { Overview, OverviewMessage, sentence } from "./Overview.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"

test("story: five statements and one editable scope chip", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    assert.match(sentence(s.model.policy), /Subagents can use local and remote models\./)
    s.send(OverviewMessage.CommittedScope({ scope: "remoteOnly" }))
    assert.match(sentence(s.model.policy), /Subagents can use remote models only\./)
    assert.equal(s.model.policy.rev, 2)
  })))
})
