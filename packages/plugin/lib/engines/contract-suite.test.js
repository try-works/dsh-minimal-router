import assert from "node:assert/strict"
import { test } from "node:test"
import { activityOf, catalogueOf as omlxCatalogue, contractOf as omlxContract, createOmlxSource, memoryOf as omlxMemory, speedOf as omlxSpeed } from "./omlx.js"
import { activityOf as mlxActivity, catalogueOf as mlxCatalogue, contractOf as mlxContract, createMlxServeSource, memoryOf as mlxMemory, speedOf as mlxSpeed } from "./mlx-serve.js"
import { missingSourceMembers } from "./contract.js"

// Run 39 R-39-03: ONE contract suite. Both engines are driven through the same
// assertions on their own recorded payloads, so a capability cannot exist in only
// one engine and a shape difference fails here.

const omlxFixtures = {
  models: { data: [{ id: "Qwen4-35B-A3B-oQ4e-mtp" }, { id: "Inkling-2-Mini-oQ8-mtp" }] },
  adminModels: {
    models: [
      { id: "Qwen4-35B-A3B-oQ4e-mtp", model_context_length: 262144, pinned: false, is_default: false },
      { id: "Inkling-2-Mini-oQ8-mtp", model_context_length: 131072, pinned: true, is_default: false }
    ]
  },
  settings: { engineMax: 16 },
  activity: {
    total_active_requests: 2,
    total_waiting_requests: 1,
    model_memory_used: 51_200_000_000,
    model_memory_max: 230_000_000_000,
    memory_pressure: { pressure_level: "ok", current_bytes: 1, soft_bytes: 2, hard_bytes: 3 }
  },
  completion: {
    id: "chatcmpl-omlx-1",
    usage: {
      prompt_tokens: 11909,
      completion_tokens: 192,
      generation_tokens_per_second: 192.15,
      prompt_tokens_per_second: 900.5,
      time_to_first_token: 0.42,
      prompt_eval_duration: 1.1,
      generation_duration: 1.0
    }
  }
}

const mlxFixtures = {
  models: { data: [{ id: "models/qwen2.5-7b.gguf", aliases: [], architecture: { context_length: 32768 } }] },
  props: { total_slots: 1, model_alias: "models/qwen2.5-7b.gguf", default_generation_settings: { n_ctx: 32768 } },
  slots: [{ id: 0, n_ctx: 32768, is_processing: true }],
  completion: {
    id: "chatcmpl-mlx-1",
    usage: { completion_tokens: 4, prompt_tokens: 31 },
    timings: { prompt_per_second: 181.7, predicted_per_second: 71.15, predicted_n: 4, prompt_n: 26, predicted_ms: 42.166 }
  }
}

const checkCatalogue = (entries, expected) => {
  assert.ok(Array.isArray(entries), "catalogue is an array")
  assert.equal(entries.length > 0, true, "catalogue is not empty")
  for (const entry of entries) {
    assert.equal(typeof entry.id, "string")
    assert.ok(Array.isArray(entry.aliases), "aliases is always an array")
    assert.ok(entry.contextWindow === null || Number.isFinite(entry.contextWindow), "contextWindow is a number or null")
  }
  if (expected !== undefined) assert.equal(entries[0].contextWindow, expected)
}

const checkContract = (contract) => {
  assert.ok(contract.contextWindow === null || Number.isFinite(contract.contextWindow))
  assert.ok(contract.concurrency === null || Number.isFinite(contract.concurrency))
  assert.ok(contract.modelAlias === null || typeof contract.modelAlias === "string")
}

const checkActivity = (activity) => {
  assert.ok(activity.processing === null || Number.isFinite(activity.processing), "processing number or null")
  assert.ok(activity.waiting === null || Number.isFinite(activity.waiting), "waiting number or null — an engine without a queue says null")
}

const checkMemory = (memory) => {
  const allNull = memory.usedBytes === null && memory.maxBytes === null && memory.pressure === null
  if (allNull) assert.equal(typeof memory.unavailable, "string", "an unavailable read carries the reason")
  else assert.equal(memory.unavailable, null)
}

const checkSpeed = (speed) => {
  assert.ok(speed.generationTps === null || Number.isFinite(speed.generationTps))
  assert.ok(speed.completionTokens === null || Number.isFinite(speed.completionTokens))
}

test("contract suite: oMLX satisfies the same normal form", () => {
  checkCatalogue(omlxCatalogue(omlxFixtures.models, omlxFixtures.adminModels), 262144)
  checkContract(omlxContract(omlxFixtures.settings, omlxFixtures.adminModels))
  checkActivity(activityOf(omlxFixtures.activity))
  checkMemory(omlxMemory(omlxFixtures.activity))
  checkSpeed(omlxSpeed(omlxFixtures.completion))
  assert.equal(omlxSpeed(omlxFixtures.completion).generationTps, 192.15)
  assert.equal(activityOf(omlxFixtures.activity).waiting, 1, "oMLX has a waiting queue")
  assert.equal(omlxMemory(omlxFixtures.activity).pressure, "ok")
})

test("contract suite: mlx-serve satisfies the same normal form", () => {
  checkCatalogue(mlxCatalogue(mlxFixtures.models), 32768)
  checkContract(mlxContract(mlxFixtures.props))
  checkActivity(mlxActivity(mlxFixtures.slots))
  checkMemory(mlxMemory(null, 501))
  checkSpeed(mlxSpeed(mlxFixtures.completion))
  assert.equal(mlxSpeed(mlxFixtures.completion).generationTps, 71.15)
  assert.equal(mlxActivity(mlxFixtures.slots).waiting, null, "mlx-serve declares no queue")
})

test("contract suite: both sources implement every member and answer every read", async () => {
  const omlx = createOmlxSource({
    getConnection: () => ({ kind: "omlx", endpoint: "http://127.0.0.1:11238", apiKey: "" }),
    fetchImpl: async (url) => {
      const path = String(url).replace("http://127.0.0.1:11238", "")
      const body =
        path === "/v1/models" ? omlxFixtures.models
          : path === "/admin/api/models" ? omlxFixtures.adminModels
            : path === "/admin/api/global-settings" ? omlxFixtures.settings
              : path === "/admin/api/activity" ? omlxFixtures.activity : {}
      return { ok: true, status: 200, json: async () => body }
    }
  })
  const mlx = createMlxServeSource({
    getConnection: () => ({ kind: "mlx-serve", endpoint: "http://127.0.0.1:8080", apiKey: "" }),
    fetchImpl: async (url) => {
      const path = String(url).replace("http://127.0.0.1:8080", "")
      const body =
        path === "/v1/models" ? mlxFixtures.models
          : path === "/props" ? mlxFixtures.props
            : path === "/slots" ? mlxFixtures.slots : {}
      return { ok: true, status: path === "/metrics.json" ? 501 : 200, json: async () => body }
    }
  })
  for (const source of [omlx, mlx]) {
    assert.deepEqual(missingSourceMembers(source), [], source.kind + " implements the contract")
    checkCatalogue(await source.catalogue())
    checkContract(await source.contract())
    checkActivity(await source.activity())
    checkMemory(await source.memory())
    checkSpeed(source.speedOf({ usage: {} }))
    assert.equal((await source.health()).status, "healthy")
  }
})

test("contract suite: the two engines differ only in the values they can report", () => {
  // Parity means same shape, not same numbers: oMLX reports a queue and pressure,
  // mlx-serve reports neither and says so.
  const omlxActivity = activityOf(omlxFixtures.activity)
  const mlxActivityValue = mlxActivity(mlxFixtures.slots)
  assert.equal(typeof omlxActivity.processing, "number")
  assert.equal(typeof mlxActivityValue.processing, "number")
  assert.equal(omlxActivity.waiting, 1)
  assert.equal(mlxActivityValue.waiting, null)
  assert.equal(omlxMemory(omlxFixtures.activity).unavailable, null)
  assert.match(mlxMemory(null, 501).unavailable, /--metrics/u)
})
