import assert from "node:assert/strict"
import { test } from "node:test"
import { DEFAULT_MAX_FIRST_REQUEST_TOKENS, findChildFirstRequest, judgeSpawn } from "./spawn-first-request.mjs"

const req = (messageCount, promptTokens) => ({ messageCount, promptTokens })

test("the child's first request is the first 3-message request after the parent has worked", () => {
  const child = findChildFirstRequest([req(2, 195), req(3, 7212), req(5, 7296), req(3, 7423), req(5, 7525)])
  assert.deepEqual(child, { index: 3, promptTokens: 7423, messageCount: 3 })
})

test("the parent's own first request is not mistaken for the child", () => {
  const child = findChildFirstRequest([req(2, 195), req(3, 7212), req(5, 7296)])
  assert.equal(child, null)
})

test("a log without a spawned child yields null and a failing verdict", () => {
  const child = findChildFirstRequest([req(3, 7212), req(4, 7300)])
  assert.equal(child, null)
  assert.equal(judgeSpawn(child).ok, false)
})

test("a child whose first request exceeds the bound fails with a reason", () => {
  const child = { index: 2, promptTokens: 34000, messageCount: 3 }
  const verdict = judgeSpawn(child)
  assert.equal(verdict.ok, false)
  assert.match(verdict.reason, /34000/)
  assert.match(verdict.reason, new RegExp(String(DEFAULT_MAX_FIRST_REQUEST_TOKENS)))
})

test("a within-bound child passes", () => {
  const verdict = judgeSpawn({ index: 3, promptTokens: 7423, messageCount: 3 })
  assert.equal(verdict.ok, true)
})

test("the bound can be tightened by the caller", () => {
  assert.equal(judgeSpawn({ index: 3, promptTokens: 7423, messageCount: 3 }, 7000).ok, false)
})
