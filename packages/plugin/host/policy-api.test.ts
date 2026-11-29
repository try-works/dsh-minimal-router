import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { fixturePolicy } from "../../domain/src/policy.ts"
import { createPolicyApi, PolicyConflict, PolicyInvalid } from "./policy-api.ts"

test("policy api: read initial policy", async () => {
  const api = await Effect.runPromise(createPolicyApi(fixturePolicy))
  assert.deepEqual(await Effect.runPromise(api.get), fixturePolicy)
})

test("policy api: write with expected rev increments rev", async () => {
  const api = await Effect.runPromise(createPolicyApi(fixturePolicy))
  const next = await Effect.runPromise(api.write({ floorTps: 60 }, 1))
  assert.equal(next.floorTps, 60)
  assert.equal(next.rev, 2)
  assert.equal((await Effect.runPromise(api.get)).floorTps, 60)
})

test("policy api: no-op write keeps rev", async () => {
  const api = await Effect.runPromise(createPolicyApi(fixturePolicy))
  const next = await Effect.runPromise(api.write({ floorTps: 50 }, 1))
  assert.equal(next.rev, 1)
  assert.equal((await Effect.runPromise(api.get)).rev, 1)
})

test("policy api: stale rev conflicts and returns current", async () => {
  const api = await Effect.runPromise(createPolicyApi(fixturePolicy))
  await Effect.runPromise(api.write({ floorTps: 60 }, 1))
  const error = await Effect.runPromise(Effect.flip(api.write({ floorTps: 70 }, 1)))
  assert.ok(error instanceof PolicyConflict)
  assert.equal(error.current.floorTps, 60)
  assert.equal(error.current.rev, 2)
})

test("policy api: invalid floor is rejected without changing rev", async () => {
  const api = await Effect.runPromise(createPolicyApi(fixturePolicy))
  for (const floorTps of [-1, 101, 50.5, NaN]) {
    const error = await Effect.runPromise(Effect.flip(api.write({ floorTps }, 1)))
    assert.ok(error instanceof PolicyInvalid)
  }
  const current = await Effect.runPromise(api.get)
  assert.equal(current.floorTps, 50)
  assert.equal(current.rev, 1)
})

test("policy api: invalid scope/model fields are rejected without changing rev", async () => {
  const api = await Effect.runPromise(createPolicyApi(fixturePolicy))
  const invalid = [
    { subagentScope: "bogus" },
    { mainScope: "nope" },
    { advisoryModel: 42 },
    { mainModel: "deepseek-flash" },
    { mainModel: { provider: "deepseek-official", model: "deepseek-flash" } },
    { mainModel: { provider: "deepseek-official", model: "deepseek-flash", label: "" } },
    { mainModel: { provider: "", model: "", label: "" } }
  ] as unknown as Array<Record<string, unknown>>
  for (const patch of invalid) {
    const error = await Effect.runPromise(Effect.flip(api.write(patch as never, 1)))
    assert.ok(error instanceof PolicyInvalid)
  }
  const current = await Effect.runPromise(api.get)
  assert.equal(current.rev, 1)
  assert.equal(current.subagentScope, "localAndRemote")
  assert.equal(current.advisoryModel, "GPT 6.1 Sol")
})

test("policy api: unknown fields are rejected, not silently dropped", async () => {
  const api = await Effect.runPromise(createPolicyApi(fixturePolicy))
  const error = await Effect.runPromise(Effect.flip(api.write({ floorTPs: 90 } as never, 1)))
  assert.ok(error instanceof PolicyInvalid)
  assert.equal((await Effect.runPromise(api.get)).rev, 1)
})
