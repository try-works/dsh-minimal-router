import assert from "node:assert/strict"
import { test } from "node:test"
import {
  activityOf,
  catalogueOf,
  contractOf,
  createMlxServeSource,
  memoryOf,
  observationOf,
  speedOf
} from "./mlx-serve.js"
import { ENGINE_KINDS, missingSourceMembers } from "./contract.js"

// Fixtures copied from the live mlx-serve 26.12.2 responses recorded in
// runs/39-mlx-serve-adapter/run.json (analysis.probed).
const models = {
  models: [{ name: "models/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf", model: "models/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf" }],
  object: "list",
  data: [
    {
      id: "models/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf",
      aliases: ["models/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf"],
      object: "model",
      architecture: { input_modalities: ["text"], context_length: 32768 }
    }
  ]
}
const props = { total_slots: 1, model_alias: "models/qwen2.5-7b.gguf", model_ftype: "Q4_K - Medium", default_generation_settings: { n_ctx: 32768, params: {} } }
const slots = [{ id: 0, n_ctx: 32768, is_processing: true, id_task: 688401, n_prompt_tokens: 1393 }]
const completion = {
  id: "chatcmpl-mlx-1",
  choices: [{ message: { role: "assistant", content: "hi" } }],
  usage: { completion_tokens: 4, prompt_tokens: 31, total_tokens: 35, prompt_tokens_details: { cached_tokens: 5 } },
  timings: { cache_n: 5, prompt_n: 26, prompt_ms: 143.08, prompt_per_second: 181.7, predicted_n: 4, predicted_ms: 42.166, predicted_per_second: 71.15 }
}

test("mlx-serve: catalogue normalises /v1/models (data[] and models[]) once per id", () => {
  const entries = catalogueOf(models)
  assert.equal(entries.length, 1, "the same model in both arrays is one entry")
  assert.equal(entries[0].id, "models/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf")
  assert.deepEqual(entries[0].aliases, [entries[0].id])
  assert.equal(entries[0].contextWindow, 32768, "the declared window comes from architecture")
})

test("mlx-serve: contract reads the served window and the slot ceiling from /props", () => {
  assert.deepEqual(contractOf(props), { contextWindow: 32768, concurrency: 1, modelAlias: "models/qwen2.5-7b.gguf" })
  // A payload without the fields is unavailable values, never zeros.
  assert.deepEqual(contractOf({}), { contextWindow: null, concurrency: null, modelAlias: null })
})

test("mlx-serve: activity counts processing slots and declares no waiting queue", () => {
  assert.deepEqual(activityOf(slots), { processing: 1, waiting: null, contextWindow: 32768 })
  assert.deepEqual(activityOf([]), { processing: 0, waiting: null, contextWindow: null })
})

test("mlx-serve: memory is unavailable with the reason unless --metrics answered", () => {
  assert.equal(memoryOf(null, 501).unavailable, "mlx-serve exposes memory metrics only when started with --metrics")
  assert.equal(memoryOf(null, 501).usedBytes, null, "no fabricated memory")
  const withMetrics = memoryOf({ memory_used_bytes: 1024, memory_total_bytes: 4096, memory_pressure: "ok" }, 200)
  assert.deepEqual(withMetrics, { usedBytes: 1024, maxBytes: 4096, pressure: "ok", unavailable: null })
})

test("mlx-serve: speed is the engine's own per-request timings", () => {
  const speed = speedOf(completion)
  assert.equal(speed.generationTps, 71.15, "timings.predicted_per_second, not a wall-clock guess")
  assert.equal(speed.promptTps, 181.7)
  assert.equal(speed.completionTokens, 4)
  assert.equal(speed.promptTokens, 31)
})

test("mlx-serve: the observation carries the engine id and timings for the ledger join", () => {
  const observation = observationOf(completion)
  assert.equal(observation.engineRequestId, "chatcmpl-mlx-1")
  assert.equal(observation.generationTps, 71.15)
  assert.equal(observation.generationMs, 42.166)
  assert.equal(observation.completionTokens, 4)
})

test("contract: every engine source is complete and one of the known kinds", async () => {
  const source = createMlxServeSource({
    getConnection: () => ({ kind: "mlx-serve", endpoint: "http://127.0.0.1:8080/", apiKey: "" }),
    fetchImpl: async (url) => {
      const path = String(url).replace("http://127.0.0.1:8080", "")
      const body = path === "/v1/models" ? models : path === "/props" ? props : path === "/slots" ? slots : path === "/health" ? {} : null
      return { ok: true, status: path === "/metrics.json" ? 501 : 200, json: async () => body }
    }
  })
  assert.deepEqual(missingSourceMembers(source), [], "the source implements the contract")
  assert.ok(ENGINE_KINDS.includes(source.kind))
  assert.equal((await source.catalogue())[0].id, "models/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf")
  assert.equal((await source.contract()).concurrency, 1)
  assert.equal((await source.activity()).processing, 1)
  assert.equal((await source.memory()).unavailable !== null, true)
  assert.equal((await source.health()).status, "healthy")
})

test("contract: mlx-serve declares the gaps oMLX fills instead of inventing them", () => {
  // R-39-04: the parity table's gaps are explicit, not silent.
  assert.equal(activityOf(slots).waiting, null, "no waiting queue")
  assert.equal(memoryOf(null, 501).pressure, null, "no pressure without metrics")
})
