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
    s.send(OverviewMessage.ClickedScope())
    assert.equal(s.model.open, true)
    assert.equal(s.model.draft, "localAndRemote")
  })))
})

test("story: draft does not write until Save", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy })
    s.send(OverviewMessage.ClickedScope())
    s.send(OverviewMessage.ChangedScope({ scope: "localOnly" }))
    assert.equal(s.model.draft, "localOnly")
    assert.match(sentence(s.model.policy), /Subagents can use local and remote models\./)
    s.send(OverviewMessage.ClickedSave())
    assert.equal(s.model.open, false)
    assert.match(sentence(s.model.policy), /Subagents can use local models only\./)
  })))
})

test("story: dismiss discards the draft and keeps the committed policy", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy })
    s.send(OverviewMessage.ClickedScope())
    s.send(OverviewMessage.ChangedScope({ scope: "remoteOnly" }))
    assert.equal(s.model.draft, "remoteOnly")
    s.send(OverviewMessage.Dismissed())
    assert.equal(s.model.open, false)
    assert.equal(s.model.draft, "localAndRemote")
    assert.match(sentence(s.model.policy), /Subagents can use local and remote models\./)
  })))
})
