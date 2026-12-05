import assert from "node:assert/strict"
import { test } from "node:test"
import { observationOf as mlxObservationOf, speedOf as mlxSpeedOf } from "./engines/mlx-serve.js"
import { createEngineAdapter, engineBaseUrl, observationOf, serializeMessages, serializeTools, toChunks } from "./engine-adapter.js"

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  async json() { return body },
  async text() { return JSON.stringify(body) }
})

const textResponse = (text, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  async json() { return JSON.parse(text) },
  async text() { return text }
})

const adapterWith = (handler, connection = { endpoint: "http://127.0.0.1:8000", apiKey: "k" }) => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    return handler(url, init)
  }
  return { adapter: createEngineAdapter({ getConnection: () => connection, fetchImpl, now: () => 1000 }), calls }
}

test("engine adapter: engineBaseUrl normalizes endpoint forms", () => {
  assert.equal(engineBaseUrl("http://127.0.0.1:8000"), "http://127.0.0.1:8000/v1")
  assert.equal(engineBaseUrl("http://127.0.0.1:8000/v1"), "http://127.0.0.1:8000/v1")
  assert.equal(engineBaseUrl("http://127.0.0.1:8000/admin/api"), "http://127.0.0.1:8000/v1")
  assert.equal(engineBaseUrl("http://127.0.0.1:8000/"), "http://127.0.0.1:8000/v1")
})

test("engine adapter: listModels reads the engine and maps ids", async () => {
  const { adapter, calls } = adapterWith(() => jsonResponse({ data: [{ id: "Inkling-2-Mini-oQ4e-mtp" }, { id: "Qwen3.8-27B-oQ4e-mtp", name: "Qwen" }] }))
  const models = await adapter.listModels("engine")
  assert.deepEqual(models, [
    { id: "Inkling-2-Mini-oQ4e-mtp", name: "Inkling-2-Mini-oQ4e-mtp", provider: "engine" },
    { id: "Qwen3.8-27B-oQ4e-mtp", name: "Qwen", provider: "engine" }
  ])
  for (const model of models) {
    assert.equal(model.provider, "engine")
    assert.ok(model.id.length > 0 && model.name.length > 0)
  }
  assert.equal(calls[0].url, "http://127.0.0.1:8000/v1/models")
  assert.equal(calls[0].init.headers.authorization, "Bearer k")
})

test("engine adapter: listModels returns the last catalog when the engine fails", async () => {
  let fail = false
  const { adapter } = adapterWith(() => (fail ? Promise.reject(new Error("down")) : jsonResponse({ data: [{ id: "m1" }] })))
  assert.deepEqual(await adapter.listModels("engine"), [{ id: "m1", name: "m1", provider: "engine" }])
  fail = true
  assert.deepEqual(await adapter.listModels("engine"), [{ id: "m1", name: "m1", provider: "engine" }])
})

test("engine adapter: resolveModel returns advertised info and rejects unknown ids", async () => {
  const { adapter } = adapterWith(() => jsonResponse({ data: [{ id: "m1" }] }))
  const resolved = await adapter.resolveModel("engine", "m1")
  assert.equal(resolved.id, "m1")
  assert.equal(resolved.provider, "engine")
  // No invented limits: absent unless the engine reports them.
  assert.equal(resolved.context, undefined)
  assert.equal(resolved.defaultMaxTokens, undefined)
  await assert.rejects(() => adapter.resolveModel("engine", "nope"), /does not serve model/)
})

test("engine adapter: serializeMessages maps DSH roles and tool calls", () => {
  const messages = serializeMessages({
    system: "SYS",
    messages: [
      { role: "user", content: [{ type: "text", text: "hi" }] },
      { role: "assistant", content: [
        { type: "text", text: "calling" },
        { type: "tool-call", id: "tc1", name: "read", arguments: "{\"path\":\"a\"}" }
      ] },
      { role: "tool", toolCallId: "tc1", content: [{ type: "text", text: "out" }] }
    ]
  })
  assert.deepEqual(messages[0], { role: "system", content: "SYS" })
  assert.deepEqual(messages[1], { role: "user", content: "hi" })
  assert.equal(messages[2].role, "assistant")
  assert.equal(messages[2].tool_calls[0].id, "tc1")
  assert.equal(messages[2].tool_calls[0].function.name, "read")
  assert.deepEqual(messages[3], { role: "tool", tool_call_id: "tc1", content: "out" })
})

test("engine adapter: serializeTools maps tool schemas", () => {
  const tools = serializeTools([{ name: "read", description: "Read a file", parameters: { type: "object", properties: { path: { type: "string" } } } }])
  assert.equal(tools[0].type, "function")
  assert.equal(tools[0].function.name, "read")
  assert.deepEqual(tools[0].function.parameters.properties.path, { type: "string" })
})

test("engine adapter: toChunks maps reasoning, text, tool calls, usage and finish", () => {
  const chunks = toChunks({
    choices: [{ message: {
      reasoning_content: "think",
      content: "answer",
      tool_calls: [{ id: "tc9", function: { name: "read", arguments: "{}" } }]
    }, finish_reason: "tool_calls" }],
    usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 }
  })
  const types = chunks.map((chunk) => chunk.type)
  assert.deepEqual(types, [
    "block-start", "reasoning-delta", "block-end",
    "block-start", "text-delta", "block-end",
    "block-start", "tool-call-delta", "block-end",
    "usage", "finish"
  ])
  assert.deepEqual(chunks[0], { type: "block-start", index: 0, blockType: "reasoning" })
  assert.deepEqual(chunks[3], { type: "block-start", index: 1, blockType: "text" })
  assert.equal(chunks[7].id, "tc9")
  assert.deepEqual(chunks[9].usage, { inputTokens: 3, outputTokens: 4, totalTokens: 7 })
  assert.deepEqual(chunks[10].reason, { kind: "tool-calls" })
})

test("engine adapter: toChunks reports an empty completed response as an error finish", () => {
  const chunks = toChunks({ choices: [{ message: { content: "" }, finish_reason: "stop" }], usage: {} })
  assert.equal(chunks.at(-1).type, "finish")
  assert.equal(chunks.at(-1).reason.kind, "error")
})

test("engine adapter: prepareCall streams the engine completion as harness chunks", async () => {
  const { adapter, calls } = adapterWith(() => textResponse(JSON.stringify({
    choices: [{ message: { content: "ok" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
  })))
  const call = adapter.prepareCall("engine", "Inkling-2-Mini-oQ4e-mtp")
  const chunks = []
  for await (const chunk of call.stream({ messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }], signal: undefined })) chunks.push(chunk)
  assert.deepEqual(chunks.map((chunk) => chunk.type), ["block-start", "text-delta", "block-end", "usage", "finish"])
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.model, "Inkling-2-Mini-oQ4e-mtp")
  assert.equal(body.stream, true, "DEC-37-10: the wire streams so the decode window is observable")
  assert.deepEqual(body.stream_options, { include_usage: true }, "the engine reports usage in the final chunk")
  assert.equal(calls[0].url, "http://127.0.0.1:8000/v1/chat/completions")
})

test("engine adapter: prepareCall surfaces an engine HTTP failure", async () => {
  const { adapter } = adapterWith(() => textResponse("bad key", 401))
  const call = adapter.prepareCall("engine", "m1")
  await assert.rejects(async () => {
    for await (const _chunk of call.stream({ messages: [] })) void _chunk
  }, /engine chat request failed \(401\)/)
})

test("engine adapter: usage counts are disjoint and keep cache/reasoning", () => {
  const chunks = toChunks({
    choices: [{ message: { content: "x" }, finish_reason: "stop" }],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 20,
      total_tokens: 120,
      prompt_tokens_details: { cached_tokens: 80 },
      completion_tokens_details: { reasoning_tokens: 5 }
    }
  })
  const usage = chunks.find((chunk) => chunk.type === "usage").usage
  assert.equal(usage.inputTokens, 20)
  assert.equal(usage.outputTokens, 20)
  assert.equal(usage.totalTokens, 120)
  assert.equal(usage.cacheReadTokens, 80)
  assert.equal(usage.reasoningTokens, 5)
})

test("engine adapter: a reasoning-only interrupted assistant turn is not serialized", () => {
  const messages = serializeMessages({
    messages: [
      { role: "user", content: [{ type: "text", text: "hi" }] },
      { role: "assistant", content: [{ type: "reasoning", text: "thinking..." }] }
    ]
  })
  assert.equal(messages.length, 1)
  assert.equal(messages[0].role, "user")
})

test("engine adapter: a stale catalog is not served after the endpoint changes", async () => {
  let current = "http://a:8000"
  const calls = []
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: current, apiKey: "" }),
    now: () => 2000,
    fetchImpl: async (url) => {
      calls.push(url)
      if (url.startsWith("http://a:8000")) return jsonResponse({ data: [{ id: "a1" }] })
      return Promise.reject(new Error("down"))
    }
  })
  const fromA = await adapter.listModels("engine")
  assert.deepEqual(fromA.map((model) => model.id), ["a1"])
  current = "http://b:8000"
  const fromB = await adapter.listModels("engine")
  assert.deepEqual(fromB, [])
})

test("engine adapter: tool calls without id or name are dropped", () => {
  const chunks = toChunks({
    choices: [{ message: { content: "x", tool_calls: [{ id: "", function: { name: "", arguments: "{}" } }] }, finish_reason: "stop" }],
    usage: {}
  })
  assert.equal(chunks.filter((chunk) => chunk.type === "tool-call-delta").length, 0)
  assert.equal(chunks.at(-1).reason.kind, "stop")
})

test("engine adapter: reads context length from engine admin metadata", async () => {
  const { adapter } = adapterWith((url) => {
    if (url.endsWith("/admin/api/models")) {
      return jsonResponse({ models: [{ id: "Inkling-2-Mini-oQ4e-mtp", model_context_length: 262144 }] })
    }
    return jsonResponse({ data: [{ id: "Inkling-2-Mini-oQ4e-mtp" }] })
  })
  const models = await adapter.listModels("engine")
  assert.deepEqual(models[0].context, { contextWindow: 262144 })
  const resolved = await adapter.resolveModel("engine", "Inkling-2-Mini-oQ4e-mtp")
  assert.deepEqual(resolved.context, { contextWindow: 262144 })
  const prepared = adapter.prepareCall("engine", "Inkling-2-Mini-oQ4e-mtp")
  assert.deepEqual(prepared.model.context, { contextWindow: 262144 })
})
test("engine adapter: model_type vlm advertises image input and max_model_len fallback", async () => {
  const { adapter } = adapterWith((url) => {
    if (url.endsWith("/admin/api/models")) return jsonResponse({ models: [] })
    return jsonResponse({
      data: [{ id: "Inkling-2-Mini-oQ4e-mtp", model_type: "vlm", max_model_len: 1048576 }]
    })
  })
  const models = await adapter.listModels("engine")
  assert.deepEqual(models[0].inputModalities, ["text", "image"])
  assert.deepEqual(models[0].context, { contextWindow: 1048576 })
  const resolved = await adapter.resolveModel("engine", "Inkling-2-Mini-oQ4e-mtp")
  assert.deepEqual(resolved.inputModalities, ["text", "image"])
  const prepared = adapter.prepareCall("engine", "Inkling-2-Mini-oQ4e-mtp")
  assert.deepEqual(prepared.model.inputModalities, ["text", "image"])
})
test("engine adapter: excludes models without context when the engine reports it elsewhere", async () => {
  const { adapter } = adapterWith((url) => {
    if (url.endsWith("/admin/api/models")) {
      return jsonResponse({ models: [{ id: "with-ctx", model_context_length: 262144 }] })
    }
    return jsonResponse({
      data: [
        { id: "with-ctx", model_type: "vlm", max_model_len: 262144 },
        { id: "no-ctx" }
      ]
    })
  })
  const models = await adapter.listModels("engine")
  assert.deepEqual(models.map((model) => model.id), ["with-ctx"])
  const report = adapter.capabilitiesReport()
  assert.equal(report.sources.admin, true)
  assert.deepEqual(report.excluded, [{ id: "no-ctx", reason: "no contextWindow from engine metadata" }])
})

test("engine adapter: modelCapabilities overrides win over engine metadata", async () => {
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url) => {
      if (url.endsWith("/admin/api/models")) return jsonResponse({ models: [{ id: "m", model_context_length: 8192 }] })
      return jsonResponse({ data: [{ id: "m", model_type: "llm", max_model_len: 8192 }] })
    },
    now: () => 1000,
    modelCapabilities: { m: { contextWindow: 262144, inputModalities: ["text", "image"] } }
  })
  const models = await adapter.listModels("engine")
  assert.deepEqual(models[0].context, { contextWindow: 262144 })
  assert.deepEqual(models[0].inputModalities, ["text", "image"])
})
test("engine adapter: schema drift keeps last-good capabilities and reports missing keys", async () => {
  let phase = 0
  let clock = 1000
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url) => {
      if (url.endsWith("/admin/api/models")) {
        return jsonResponse(
          phase === 0
            ? { models: [{ id: "m", model_context_length: 262144 }] }
            : { models: [{ id: "m" }] }
        )
      }
      return jsonResponse(
        phase === 0
          ? { data: [{ id: "m", model_type: "vlm", max_model_len: 262144 }] }
          : { data: [{ id: "m" }] }
      )
    },
    now: () => clock
  })
  const first = await adapter.listModels("engine")
  assert.deepEqual(first[0].inputModalities, ["text", "image"])
  assert.deepEqual(first[0].context, { contextWindow: 262144 })

  phase = 1
  clock += 6000
  const second = await adapter.listModels("engine")
  assert.deepEqual(second.map((entry) => entry.id), ["m"])
  assert.deepEqual(second[0].inputModalities, ["text", "image"])
  const report = adapter.capabilitiesReport()
  assert.equal(report.stale, true)
  assert.deepEqual(report.drift.missingKeys.sort(), ["max_model_len", "model_context_length", "model_type"].sort())
})
test("engine adapter: invalidateCapabilities forces a fresh read after load/unload", async () => {
  let phase = 0
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url) => {
      if (url.endsWith("/admin/api/models")) return jsonResponse({ models: [{ id: "m", model_context_length: 8192 }] })
      return jsonResponse({
        data: phase === 0 ? [{ id: "m" }] : [{ id: "m" }, { id: "m2", model_type: "vlm", max_model_len: 8192 }]
      })
    },
    now: () => 1000
  })
  const first = await adapter.listModels("engine")
  assert.deepEqual(first.map((entry) => entry.id), ["m"])
  phase = 1
  adapter.invalidateCapabilities()
  const second = await adapter.listModels("engine")
  assert.deepEqual(second.map((entry) => entry.id), ["m", "m2"])
  assert.deepEqual(second[1].inputModalities, ["text", "image"])
})
test("engine adapter: image parts become image_url data URLs", () => {
  const messages = serializeMessages({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "what is this" },
          { type: "image", mimeType: "image/png", data: "AAAA" }
        ]
      }
    ]
  })
  assert.deepEqual(messages, [
    {
      role: "user",
      content: [
        { type: "text", text: "what is this" },
        { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }
      ]
    }
  ])
})

test("engine adapter: prepareCall sends image parts to the engine", async () => {
  let sent = null
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url, init) => {
      if (url.endsWith("/chat/completions")) {
        sent = JSON.parse(init.body)
        return jsonResponse({
          choices: [{ message: { content: "ok" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 1 }
        })
      }
      return jsonResponse({ data: [{ id: "m" }] })
    },
    now: () => 1000
  })
  const call = adapter.prepareCall("engine", "m")
  for await (const _chunk of call.stream({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "what is this" },
          { type: "image", mimeType: "image/png", data: "AAAA" }
        ]
      }
    ]
  })) {
    // drain
  }
  assert.equal(sent.messages[0].content[1].type, "image_url")
  assert.equal(sent.messages[0].content[1].image_url.url, "data:image/png;base64,AAAA")
})

// DEC-37-10 (Owner): the engine's /admin/api/stats exposes only LIFETIME averages,
// which must never drive routing. Each proxied request is measured instead.
test("engine adapter: a proxied request records a fresh per-request speed observation", async () => {
  let clock = 5_000
  const seen = []
  const sse = (events) => {
    const chunks = events.map((event) => "data: " + JSON.stringify(event) + "\n\n")
    let index = 0
    const encoded = chunks.map((chunk) => new TextEncoder().encode(chunk))
    return {
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: async () => {
            if (index >= encoded.length) return { done: true, value: undefined }
            const value = encoded[index]
            index += 1
            clock += 600 // 600 ms between the first and the last delta
            return { done: false, value }
          }
        })
      }
    }
  }
  const events = [
    { id: "x", model: "local-a", choices: [{ index: 0, delta: { role: "assistant", content: "po" } }] },
    { choices: [{ index: 0, delta: { content: "ng" }, finish_reason: "stop" }], usage: { prompt_tokens: 3, completion_tokens: 60, total_tokens: 63 } }
  ]
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url) => (url.endsWith("/chat/completions") ? sse(events) : jsonResponse({ data: [{ id: "local-a" }] })),
    now: () => clock,
    onRequestSpeed: (model, tps) => seen.push({ model, tps })
  })
  const prepared = adapter.prepareCall("engine", "local-a")
  const chunks = []
  for await (const chunk of prepared.stream({ messages: [{ role: "user", content: "hi" }] })) chunks.push(chunk)
  assert.equal(seen.length, 1, "one request, one observation")
  assert.equal(seen[0].model, "local-a")
  // 60 completion tokens over the 600 ms decode window (NOT the whole wall time)
  assert.equal(Math.round(seen[0].tps), 100)
  const text = chunks.filter((chunk) => chunk.type === "text-delta").map((chunk) => chunk.text).join("")
  assert.equal(text, "pong", "the streamed deltas are assembled back into the reply")
})

test("engine adapter: a request without usage tokens records no observation", async () => {
  const seen = []
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url) => url.endsWith("/chat/completions")
      ? jsonResponse({ id: "x", choices: [{ index: 0, message: { role: "assistant", content: "pong" }, finish_reason: "stop" }] })
      : jsonResponse({ data: [{ id: "local-a" }] }),
    now: () => 5_000,
    onRequestSpeed: (model, tps) => seen.push({ model, tps })
  })
  const prepared = adapter.prepareCall("engine", "local-a")
  for await (const _chunk of prepared.stream({ messages: [{ role: "user", content: "hi" }] })) { /* drain */ }
  assert.equal(seen.length, 0, "no usage, no invented speed")
})

// DEC-37-11 (Owner, option C): a role-scoped provider route is how a role's own
// context window reaches DSH (and therefore compaction).
test("engine adapter: a role-scoped provider route carries the role's context window", async () => {
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url) => jsonResponse({
      data: [{ id: "local-a", model_type: "llm", max_model_len: 262144 }]
    }),
    now: () => 1_000,
    roleWindowFor: (role) => (role === "l2" ? 131_000 : role === "l3" ? 262_000 : null)
  })
  const base = await adapter.resolveModel("engine", "local-a")
  const l2 = await adapter.resolveModel("engine-l2", "local-a")
  const l3 = await adapter.resolveModel("engine-l3", "local-a")
  const advisor = await adapter.resolveModel("engine-advisor", "local-a")
  assert.equal(base.context.contextWindow, 262_144, "the base route keeps the engine's window")
  assert.equal(l2.context.contextWindow, 131_000, "l2 serves the l2 window")
  assert.equal(l3.context.contextWindow, 262_000, "l3 serves the l3 window")
  assert.equal(advisor.context.contextWindow, 262_144, "a null role window (no cap) keeps the engine's")
})

test("engine adapter: an unknown role route is not invented", async () => {
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async () => jsonResponse({ data: [{ id: "local-a", model_type: "llm", max_model_len: 262144 }] }),
    now: () => 1_000,
    roleWindowFor: () => 131_000
  })
  const unknown = await adapter.resolveModel("engine-xyz", "local-a")
  assert.equal(unknown.context.contextWindow, 262_144, "only known role routes are role-scoped")
})

// DEC-37-12: the adapter reports the engine's own request id and token/timing
// usage as one observation through onRequestObserved (onRequestSpeed stays as-is).
test("engine adapter: a proxied request reports the engine id and prompt/generation timings", async () => {
  let clock = 5_000
  const seen = []
  const sse = (events) => {
    const encoded = events.map((event) => new TextEncoder().encode("data: " + JSON.stringify(event) + "\n\n"))
    let index = 0
    return {
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: async () => (index >= encoded.length ? { done: true, value: undefined } : { done: false, value: encoded[index++] })
        })
      }
    }
  }
  const events = [
    { id: "chatcmpl-b0df6131", model: "local-a", choices: [{ index: 0, delta: { role: "assistant", content: "hi" } }] },
    {
      choices: [{ index: 0, delta: { content: "!", finish_reason: "stop" } }],
      usage: {
        prompt_tokens: 321,
        completion_tokens: 12,
        total_tokens: 333,
        time_to_first_token: 0.18,
        prompt_eval_duration: 0.52,
        generation_duration: 0.34,
        generation_tokens_per_second: 189.9,
        prompt_tokens_per_second: 617.3
      }
    }
  ]
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8000", apiKey: "k" }),
    fetchImpl: async (url) => (url.endsWith("/chat/completions") ? sse(events) : jsonResponse({ data: [{ id: "local-a" }] })),
    now: () => clock,
    onRequestObserved: (model, observation) => seen.push({ model, observation })
  })
  const prepared = adapter.prepareCall("engine", "local-a")
  for await (const _chunk of prepared.stream({ messages: [{ role: "user", content: "hi" }] })) void _chunk
  assert.equal(seen.length, 1, "one request, one observation")
  assert.equal(seen[0].model, "local-a")
  assert.deepEqual(seen[0].observation, {
    engineRequestId: "chatcmpl-b0df6131",
    promptTokens: 321,
    completionTokens: 12,
    firstTokenMs: 180,
    promptEvalMs: 520,
    generationMs: 340,
    generationTps: 189.9,
    promptTps: 617.3
  })
})

test("engine adapter: observationOf leaves every field null when the engine reports nothing", () => {
  assert.deepEqual(observationOf({ choices: [] }, {}), {
    engineRequestId: null,
    promptTokens: null,
    completionTokens: null,
    firstTokenMs: null,
    promptEvalMs: null,
    generationMs: null,
    generationTps: null,
    promptTps: null
  })
  assert.deepEqual(observationOf(undefined, undefined).engineRequestId, null, "a missing body is not a guessed id")
  assert.equal(observationOf({ id: "" }, { prompt_tokens: 4 }).promptTokens, 4, "the id stays null but the tokens are read")
})

// Run 39: the adapter takes the engine's speed and observation reads from the
// active source, so mlx-serve's timings reach the same sample store.
test("engine adapter: the source speedOf feeds the one sample store (mlx-serve timings)", async () => {
  const speeds = []
  const observations = []
  const events = [
    { id: "chatcmpl-mlx-9", choices: [{ index: 0, delta: { role: "assistant", content: "hi" } }] },
    {
      choices: [{ index: 0, delta: { content: "!", finish_reason: "stop" } }],
      usage: { completion_tokens: 4, prompt_tokens: 31 },
      timings: { predicted_per_second: 71.15, predicted_n: 4, predicted_ms: 42.166 }
    }
  ]
  const sse = (list) => {
    const encoded = list.map((event) => new TextEncoder().encode("data: " + JSON.stringify(event) + "\n\n"))
    let index = 0
    return {
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: async () => (index >= encoded.length ? { done: true, value: undefined } : { done: false, value: encoded[index++] })
        })
      }
    }
  }
  const adapter = createEngineAdapter({
    getConnection: () => ({ endpoint: "http://127.0.0.1:8080" }),
    fetchImpl: async (url) => (url.endsWith("/chat/completions") ? sse(events) : jsonResponse({ data: [{ id: "models/qwen.gguf" }] })),
    // The REAL mlx-serve source reads, not a stub: this pins the wire shape the
    // engine actually sends (timings.predicted_per_second).
    speedOf: mlxSpeedOf,
    observationOfRequest: mlxObservationOf,
    onRequestSpeed: (model, tps) => speeds.push([model, tps]),
    onRequestObserved: (model, observation) => observations.push(observation)
  })
  const prepared = adapter.prepareCall("mlx-serve", "models/qwen.gguf")
  const chunks = []
  for await (const chunk of prepared.stream({ messages: [{ role: "user", content: "hi" }] })) chunks.push(chunk)
  assert.ok(chunks.length > 0)
  assert.deepEqual(speeds[0], ["models/qwen.gguf", 71.15], "the engine's timings feed the store")
  assert.equal(observations.length, 1)
  assert.equal(observations[0].generationTps, 71.15, "the observation carries the same measure")
})

