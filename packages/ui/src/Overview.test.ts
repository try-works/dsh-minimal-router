import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import { Overview, OverviewMessage, SavePolicy, sentence } from "./Overview.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"

test("story: the scope write is a Command, not an optimistic mutation", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.CommittedScope({ scope: "remoteOnly" }))
    // The model is unchanged until the Command result comes back.
    assert.equal(s.model.policy.rev, 1)
    assert.match(sentence(s.model.policy), /Subagents can use local and remote models\./)
    s.resolve(
      SavePolicy,
      OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, subagentScope: "remoteOnly", rev: 2 } })
    )
    assert.equal(s.model.policy.rev, 2)
    assert.match(sentence(s.model.policy), /Subagents can use remote models only\./)
  })))
})

test("story: a 409 surfaces a typed save error without advancing rev", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.CommittedScope({ scope: "remoteOnly" }))
    s.resolve(SavePolicy, OverviewMessage.PolicySaveFailed({ key: "subagentScope", status: 409 }))
    assert.equal(s.model.policy.rev, 1)
    assert.equal(s.model.saveError, "Policy changed elsewhere — reopen the editor")
  })))
})

test("story: issuing CommittedScope does not call fetch", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = (() => { calls += 1; throw new Error("fetch must not run in update") }) as typeof fetch
    try {
      s.send(OverviewMessage.CommittedScope({ scope: "remoteOnly" }))
      assert.equal(calls, 0)
      s.resolve(SavePolicy, OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, subagentScope: "remoteOnly", rev: 2 } }))
    } finally {
      globalThis.fetch = original
    }
  })))
})
