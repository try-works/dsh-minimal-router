/**
 * Engine provider adapter: DSH talks to the connected engine directly.
 *
 * The engine is the source of truth for its model list, so listModels reads the
 * engine each call and prepareCall proxies chat completions. This is what lets a
 * connection alone make every served model routable, with no provider or model
 * configuration in DSH.
 *
 * @module @dsh-local-router/plugin/engine-adapter
 */

export const ENGINE_PROVIDER = "engine"
export const ENGINE_PROVIDER_NAME = "Engine"

/** Join the text blocks of one DSH message. */
const textOf = (message) =>
  Array.isArray(message?.content)
    ? message.content.filter((block) => block?.type === "text" && typeof block.text === "string").map((block) => block.text).join("")
    : ""

/** OpenAI chat-completions base for an engine endpoint (tolerates a trailing /v1 or /admin). */
export const engineBaseUrl = (endpoint) => {
  const raw = typeof endpoint === "string" && endpoint.length > 0 ? endpoint : "http://127.0.0.1:8000"
  const trimmed = raw.replace(/\/+$/u, "").replace(/\/admin(\/api)?$/u, "")
  return /\/v1$/u.test(trimmed) ? trimmed : trimmed + "/v1"
}

/**
 * Serialize DSH request messages into OpenAI chat-completions messages.
 * @param {object} options - GenerateOptions from the harness.
 * @returns {Array<object>} OpenAI messages, in order.
 */
export const serializeMessages = (options) => {
  const out = []
  const source = Array.isArray(options?.messages) ? options.messages : []
  let system = typeof options?.system === "string" && options.system.length > 0 ? options.system : ""
  for (const message of source) {
    if (message === null || typeof message !== "object") continue
    switch (message.role) {
      case "system": {
        const text = textOf(message)
        if (text.length > 0) system = system.length > 0 ? system + "\n\n" + text : text
        break
      }
      case "developer": {
        // Tool-addition/removal blocks are DSH bookkeeping, not model text.
        const text = textOf(message)
        if (text.length > 0) out.push({ role: "system", content: text })
        break
      }
      case "assistant": {
        const content = textOf(message)
        const toolCalls = []
        for (const block of Array.isArray(message.content) ? message.content : []) {
          if (block?.type !== "tool-call") continue
          toolCalls.push({
            id: typeof block.id === "string" ? block.id : "",
            type: "function",
            function: {
              name: typeof block.name === "string" ? block.name : "",
              arguments: typeof block.arguments === "string" ? block.arguments : JSON.stringify(block.arguments ?? {})
            }
          })
        }
        out.push({
          role: "assistant",
          ...content.length > 0 ? { content } : { content: null },
          ...toolCalls.length > 0 ? { tool_calls: toolCalls } : {}
        })
        break
      }
      case "tool": {
        out.push({
          role: "tool",
          tool_call_id: typeof message.toolCallId === "string" ? message.toolCallId : "",
          content: textOf(message)
        })
        break
      }
      default: {
        const content = textOf(message)
        if (content.length > 0) out.push({ role: "user", content })
      }
    }
  }
  if (system.length > 0) out.unshift({ role: "system", content: system })
  return out
}

/** OpenAI tool declarations from DSH ToolSchema[]. */
export const serializeTools = (tools) =>
  Array.isArray(tools)
    ? tools.filter((tool) => typeof tool?.name === "string" && tool.name.length > 0).map((tool) => ({
        type: "function",
        function: {
          name: tool.name,
          description: typeof tool.description === "string" ? tool.description : "",
          parameters: tool.parameters !== null && typeof tool.parameters === "object" ? tool.parameters : { type: "object", properties: {} }
        }
      }))
    : []

/** Map an engine finish_reason to the harness finish reason. */
const finishReason = (reason, hasContent) => {
  if (reason === "length") return { kind: "max-tokens" }
  if (reason === "tool_calls" || reason === "tool_use") return { kind: "tool-calls" }
  if (!hasContent) {
    return { kind: "error", failure: { message: "engine returned a completed response with no content", code: "EMPTY_RESPONSE" } }
  }
  return { kind: "stop" }
}

/**
 * Convert one non-streaming chat-completion body into the harness chunk protocol.
 * @param {object} body - engine response JSON.
 * @returns {Array<object>} StreamChunk sequence ending with finish.
 */
export const toChunks = (body) => {
  const choice = Array.isArray(body?.choices) ? body.choices[0] : undefined
  const message = choice?.message ?? {}
  const chunks = []
  let index = 0
  const reasoning = typeof message.reasoning_content === "string" ? message.reasoning_content : ""
  if (reasoning.length > 0) {
    chunks.push({ type: "block-start", index, blockType: "reasoning" })
    chunks.push({ type: "reasoning-delta", index, text: reasoning })
    chunks.push({ type: "block-end", index, block: { type: "reasoning", text: reasoning } })
    index += 1
  }
  const content = typeof message.content === "string" ? message.content : ""
  if (content.length > 0) {
    chunks.push({ type: "block-start", index, blockType: "text" })
    chunks.push({ type: "text-delta", index, text: content })
    chunks.push({ type: "block-end", index, block: { type: "text", text: content } })
    index += 1
  }
  const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : []
  for (const call of toolCalls) {
    const id = typeof call?.id === "string" ? call.id : ""
    const name = typeof call?.function?.name === "string" ? call.function.name : ""
    const args = typeof call?.function?.arguments === "string" ? call.function.arguments : JSON.stringify(call?.function?.arguments ?? {})
    chunks.push({ type: "block-start", index, blockType: "tool-call" })
    chunks.push({ type: "tool-call-delta", index, id, ...name.length > 0 ? { name } : {}, argumentsDelta: args })
    chunks.push({ type: "block-end", index, block: { type: "tool-call", id, name, arguments: args } })
    index += 1
  }
  const usage = body?.usage ?? {}
  chunks.push({
    type: "usage",
    usage: {
      inputTokens: Number.isFinite(usage.prompt_tokens) ? usage.prompt_tokens : 0,
      outputTokens: Number.isFinite(usage.completion_tokens) ? usage.completion_tokens : 0,
      totalTokens: Number.isFinite(usage.total_tokens) ? usage.total_tokens : 0
    }
  })
  chunks.push({ type: "finish", reason: finishReason(choice?.finish_reason, content.length > 0 || toolCalls.length > 0) })
  return chunks
}

/**
 * Build the duck-typed LlmAdapter the host registers for the engine provider.
 * @param {object} options - getConnection() and optional fetch/now injection.
 * @returns {object} adapter
 */
export const createEngineAdapter = ({ getConnection, fetchImpl, now = Date.now } = {}) => {
  const doFetch = typeof fetchImpl === "function" ? fetchImpl : (...args) => globalThis.fetch(...args)
  let cache = { at: Number.NEGATIVE_INFINITY, base: "", models: [] }
  const connectionOf = () => (typeof getConnection === "function" ? getConnection() : { endpoint: "", apiKey: "" })

  const authorized = () => {
    const connection = connectionOf() ?? {}
    const key = typeof connection.apiKey === "string" && connection.apiKey.length > 0 ? connection.apiKey : ""
    return {
      base: engineBaseUrl(connection.endpoint),
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...key.length > 0 ? { authorization: "Bearer " + key } : {}
      }
    }
  }

  return {
    providerInfo: (provider) => ({ id: provider, name: ENGINE_PROVIDER_NAME }),
    providerRetryPolicy: () => undefined,
    imageRequestPricing: () => undefined,
    imageRequestTarget: (_provider, _model, image) => image,
    async listModels() {
      const currentBase = engineBaseUrl(connectionOf()?.endpoint)
      if (cache.base === currentBase && now() - cache.at < 5000) return cache.models
      let body
      try {
        const { base, headers } = authorized()
        const response = await doFetch(base + "/models", { method: "GET", headers })
        if (!response.ok) return cache.models
        body = await response.json()
      } catch {
        return cache.models
      }
      const models = Array.isArray(body?.data)
        ? body.data
            .filter((model) => typeof model?.id === "string" && model.id.length > 0)
            .map((model) => ({ id: model.id, name: typeof model.name === "string" && model.name.length > 0 ? model.name : model.id }))
        : []
      cache = { at: now(), base: currentBase, models }
      return models
    },
    async resolveModel(_provider, model) {
      const models = await this.listModels()
      const found = models.find((entry) => entry.id === model)
      if (found === undefined) {
        throw new Error('engine does not serve model "' + String(model) + '"')
      }
      return { id: found.id, name: found.name, provider: ENGINE_PROVIDER, contextWindow: 131072, maxTokens: 8192, inputModalities: ["text"] }
    },
    prepareCall(_provider, model) {
      const adapter = this
      return {
        model: { id: model, name: model, provider: ENGINE_PROVIDER, contextWindow: 131072, maxTokens: 8192, inputModalities: ["text"] },
        stream: (options) => (async function* () {
          if (options?.signal?.aborted === true) throw new Error("engine request aborted")
          const { base, headers } = authorized()
          const payload = {
            model,
            messages: serializeMessages(options),
            stream: false,
            ...Array.isArray(options?.tools) && options.tools.length > 0 ? { tools: serializeTools(options.tools) } : {},
            ...Number.isFinite(options?.temperature) ? { temperature: options.temperature } : {},
            ...Number.isFinite(options?.maxTokens) ? { max_tokens: options.maxTokens } : {},
            ...Array.isArray(options?.stop) && options.stop.length > 0 ? { stop: options.stop } : {}
          }
          const response = await doFetch(base + "/chat/completions", { method: "POST", headers, body: JSON.stringify(payload), signal: options?.signal })
          const text = await response.text()
          if (!response.ok) throw new Error("engine chat request failed (" + response.status + "): " + text.slice(0, 240))
          let body
          try {
            body = JSON.parse(text)
          } catch {
            throw new Error("engine returned a non-JSON chat response")
          }
          for (const chunk of toChunks(body)) yield chunk
        })()
      }
    }
  }
}
