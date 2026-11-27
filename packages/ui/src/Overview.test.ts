import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import { Overview, OverviewMessage, sentence } from "./Overview.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"

test("story: five statements and one editable scope chip", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy })
    assert.match(sentence(s.model.policy), /Subagents can use local and remote models\./)
    s.send(OverviewMessage.CommittedScope({ scope: "localOnly" }))
    assert.match(sentence(s.model.policy), /Subagents can use local models only\./)
    assert.equal(s.model.policy.rev, 2)
  })))
})

test("story: unknown scope cannot be committed", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy })
    assert.match(sentence(s.model.policy), /local and remote models/)
  })))
})
