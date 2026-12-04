import assert from "node:assert/strict"
import { test } from "node:test"
import { createInlineSummariser, estimateTokens } from "./summariser.js"

// Run 35 slice C (R-35-03, DEC-35-03 option a): the lazy-summary block is the
// only switch that may cause a model call. It rides the pruner's summarise path
// and is configured per result by the block document.

const block = (overrides = {}) => ({ enabled: true, model: "agent", reserve: 16, perResult: 1, identifiers: "index", ...overrides })
const context = (blockOverrides = {}) => ({ lazySummary: block(blockOverrides) })
const child = (selection) => ({
  session: { id: "child-1", header: { origin: "subagent" } },
  model: { current: () => selection }
})

const collectingLlm = (chunks = [{ type: "text-delta", text: "condensed" }]) => {
  const calls = []
  const llm = {
    stream: (request) => {
      calls.push(request)
      return (async function* () {
        for (const chunk of chunks) yield chunk
      })()
    }
  }
  return { llm, calls }
}

const longBody = (chars = 400) => "x".repeat(chars)

test("inline summariser: estimateTokens is a 4-chars-per-token estimate", () => {
  assert.equal(estimateTokens(""), 0)
  assert.equal(estimateTokens("abcd"), 1)
  assert.equal(estimateTokens("abcde"), 2)
})

test("inline summariser: a disabled block is unavailable and makes no model call", async () => {
  const { llm, calls } = collectingLlm()
  const summariser = createInlineSummariser({ llm, readContext: () => context({ enabled: false }) })
  assert.equal(summariser.available(), false)
  assert.equal(await summariser.summarise(longBody(), { agent: child({ provider: "p", model: "m" }) }), null)
  assert.equal(calls.length, 0)
  assert.equal(summariser.lastResult().status, "skipped")
  assert.equal(summariser.lastResult().reason, "disabled")
})

test("inline summariser: model=agent calls the agent's own current model and records it", async () => {
  const { llm, calls } = collectingLlm()
  const summariser = createInlineSummariser({ llm, readContext: () => context({ model: "agent", reserve: 16 }) })
  const out = await summariser.summarise(longBody(), { agent: child({ provider: "deepseek-official", model: "child-9" }) })
  assert.equal(out, "condensed")
  assert.equal(calls.length, 1)
  assert.equal(calls[0].provider, "deepseek-official")
  assert.equal(calls[0].model, "child-9")
  assert.equal(calls[0].maxTokens, 16, "reserve bounds the summary budget")
  const last = summariser.lastResult()
  assert.equal(last.status, "summarised")
  assert.deepEqual({ provider: last.provider, model: last.model }, { provider: "deepseek-official", model: "child-9" })
  assert.equal(last.blockModel, "agent")
})

test("inline summariser: model=local calls the local route, model=remote the policy main model", async () => {
  const local = collectingLlm()
  const localSummariser = createInlineSummariser({
    llm: local.llm,
    readContext: () => context({ model: "local" }),
    readLocalModel: () => ({ provider: "engine", model: "local-a" })
  })
  assert.equal(await localSummariser.summarise(longBody(), { agent: child({ provider: "p", model: "m" }) }), "condensed")
  assert.deepEqual({ provider: local.calls[0].provider, model: local.calls[0].model }, { provider: "engine", model: "local-a" })

  const remote = collectingLlm()
  const remoteSummariser = createInlineSummariser({
    llm: remote.llm,
    readContext: () => context({ model: "remote" }),
    readMainModel: () => ({ provider: "deepseek-official", model: "remote-z" })
  })
  assert.equal(await remoteSummariser.summarise(longBody(), { agent: child({ provider: "p", model: "m" }) }), "condensed")
  assert.deepEqual({ provider: remote.calls[0].provider, model: remote.calls[0].model }, { provider: "deepseek-official", model: "remote-z" })
})

test("inline summariser: a result under the reserve token floor is not sent to a model", async () => {
  const { llm, calls } = collectingLlm()
  const summariser = createInlineSummariser({ llm, readContext: () => context({ reserve: 100 }) })
  assert.equal(await summariser.summarise("x".repeat(40), { agent: child({ provider: "p", model: "m" }) }), null)
  assert.equal(calls.length, 0)
  assert.equal(summariser.lastResult().reason, "below-reserve")
})

test("inline summariser: perResult bounds the number of summaries in one turn", async () => {
  let turn = 7
  const { llm, calls } = collectingLlm()
  const summariser = createInlineSummariser({ llm, readContext: () => context({ perResult: 1 }), readTurn: () => turn })
  const agent = child({ provider: "p", model: "m" })
  assert.equal(await summariser.summarise(longBody(), { agent }), "condensed")
  assert.equal(await summariser.summarise(longBody(), { agent }), null)
  assert.equal(summariser.lastResult().reason, "per-result-limit", "the first result of the turn consumed the budget")
  assert.equal(calls.length, 1)
  turn = 8
  assert.equal(await summariser.summarise(longBody(), { agent }), "condensed")
  assert.equal(calls.length, 2, "a new turn gets a new allowance")
})

test("inline summariser: a model failure or empty summary never throws and never blocks the result", async () => {
  const failing = createInlineSummariser({
    llm: { stream: async function* () { throw new Error("model unreachable") } },
    readContext: () => context()
  })
  assert.equal(await failing.summarise(longBody(), { agent: child({ provider: "p", model: "m" }) }), null)
  assert.equal(failing.lastResult().status, "failed")
  assert.match(String(failing.lastResult().reason), /model unreachable/)

  const empty = collectingLlm([])
  const emptySummariser = createInlineSummariser({ llm: empty.llm, readContext: () => context() })
  assert.equal(await emptySummariser.summarise(longBody(), { agent: child({ provider: "p", model: "m" }) }), null)
  assert.equal(emptySummariser.lastResult().status, "failed")
  assert.equal(emptySummariser.lastResult().reason, "empty-summary")
})

test("inline summariser: no llm stream means unavailable, not a crash", async () => {
  const summariser = createInlineSummariser({ llm: {}, readContext: () => context() })
  assert.equal(summariser.available(), false)
  assert.equal(await summariser.summarise(longBody(), { agent: child({ provider: "p", model: "m" }) }), null)
})
