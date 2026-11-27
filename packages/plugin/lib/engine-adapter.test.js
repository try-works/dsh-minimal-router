import assert from "node:assert/strict"
import { test } from "node:test"
import { createEngineAdapter, engineBaseUrl, serializeMessages, serializeTools, toChunks } from "./engine-adapter.js"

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
    { id: "Inkling-2-Mini-oQ4e-mtp", name: "Inkling-2-Mini-oQ4e-mtp" },
    { id: "Qwen3.8-27B-oQ4e-mtp", name: "Qwen" }
  ])
  assert.equal(calls[0].url, "http://127.0.0.1:8000/v1/models")
  assert.equal(calls[0].init.headers.authorization, "Bearer k")
})

test("engine adapter: listModels returns the last catalog when the engine fails", async () => {
  let fail = false
  const { adapter } = adapterWith(() => (fail ? Promise.reject(new Error("down")) : jsonResponse({ data: [{ id: "m1" }] })))
  assert.deepEqual(await adapter.listModels("engine"), [{ id: "m1", name: "m1" }])
  fail = true
  assert.deepEqual(await adapter.listModels("engine"), [{ id: "m1", name: "m1" }])
})

test("engine adapter: resolveModel returns advertised info and rejects unknown ids", async () => {
  const { adapter } = adapterWith(() => jsonResponse({ data: [{ id: "m1" }] }))
  const resolved = await adapter.resolveModel("engine", "m1")
  assert.equal(resolved.id, "m1")
  assert.equal(resolved.provider, "engine")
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
  assert.equal(body.stream, false)
  assert.equal(calls[0].url, "http://127.0.0.1:8000/v1/chat/completions")
})

test("engine adapter: prepareCall surfaces an engine HTTP failure", async () => {
  const { adapter } = adapterWith(() => textResponse("bad key", 401))
  const call = adapter.prepareCall("engine", "m1")
  await assert.rejects(async () => {
    for await (const _chunk of call.stream({ messages: [] })) void _chunk
  }, /engine chat request failed \(401\)/)
})
