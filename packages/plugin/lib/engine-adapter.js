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
/** Engine admin base (model metadata such as context length lives here). */
export const engineAdminBaseUrl = (endpoint) => engineBaseUrl(endpoint).replace(/\/v1$/u, "") + "/admin/api"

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
        // An interrupted or reasoning-only turn has no text and no calls; sending
        // an assistant message with neither content nor tool_calls is rejected by
        // OpenAI-compatible servers, so drop it.
        if (content.length === 0 && toolCalls.length === 0) break
        out.push({
          role: "assistant",
          ...content.length > 0 ? { content } : { content: "" },
          ...toolCalls.length > 0 ? { tool_calls: toolCalls } : {}
        })
        break
      }
      case "tool": {
        out.push({
          role: "tool",
          tool_call_id: typeof message.toolCallId === "string" ? message.toolCallId : "",
          content: textOf(message).length > 0 ? textOf(message) : "(no output)"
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

/** Disjoint harness token counts (cached input is not uncached input). */
const usageOf = (usage) => {
  const prompt = Number.isFinite(usage?.prompt_tokens) ? usage.prompt_tokens : 0
  const cached = Number.isFinite(usage?.prompt_tokens_details?.cached_tokens) ? usage.prompt_tokens_details.cached_tokens : 0
  const completion = Number.isFinite(usage?.completion_tokens) ? usage.completion_tokens : 0
  const reasoning = Number.isFinite(usage?.completion_tokens_details?.reasoning_tokens) ? usage.completion_tokens_details.reasoning_tokens : 0
  const total = Number.isFinite(usage?.total_tokens) ? usage.total_tokens : prompt + completion
  return {
    inputTokens: Math.max(0, prompt - cached),
    outputTokens: completion,
    totalTokens: total,
    ...cached > 0 ? { cacheReadTokens: cached } : {},
    ...reasoning > 0 ? { reasoningTokens: reasoning } : {}
  }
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
  let emitted = reasoning.length > 0 ? 1 : 0
  if (content.length > 0) {
    chunks.push({ type: "block-start", index, blockType: "text" })
    chunks.push({ type: "text-delta", index, text: content })
    chunks.push({ type: "block-end", index, block: { type: "text", text: content } })
    index += 1
    emitted += 1
  }
  const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : []
  for (const call of toolCalls) {
    const id = typeof call?.id === "string" ? call.id : ""
    const name = typeof call?.function?.name === "string" ? call.function.name : ""
    const args = typeof call?.function?.arguments === "string" ? call.function.arguments : JSON.stringify(call?.function?.arguments ?? {})
    if (id.length === 0 || name.length === 0) continue
    chunks.push({ type: "block-start", index, blockType: "tool-call" })
    chunks.push({ type: "tool-call-delta", index, id, name, argumentsDelta: args })
    chunks.push({ type: "block-end", index, block: { type: "tool-call", id, name, arguments: args } })
    index += 1
    emitted += 1
  }
  chunks.push({ type: "usage", usage: usageOf(body?.usage) })
  chunks.push({ type: "finish", reason: finishReason(choice?.finish_reason, emitted > 0) })
  return chunks
}

/** Throw a typed engine failure so DSH classifies and retries it. */
const engineError = (message, code) => {
  const error = new Error(message)
  error.code = code
  error.failure = { message, code }
  return error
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

  // Context length comes from the engine's own admin metadata; when the engine
  // does not report one it stays omitted rather than invented.
  const modelInfo = (provider, entry) => {
    const contextWindow = Number.isFinite(entry.contextWindow)
      ? entry.contextWindow
      : Number.isFinite(entry.context?.contextWindow)
        ? entry.context.contextWindow
        : null
    const modalities = Array.isArray(entry.inputModalities) ? entry.inputModalities : ["text"]
    return {
      id: entry.id,
      name: entry.name,
      provider,
      ...contextWindow === null ? {} : { context: { contextWindow } },
      inputModalities: modalities
    }
  }

  return {
    providerInfo: (provider) => ({ id: provider, name: ENGINE_PROVIDER_NAME }),
    providerRetryPolicy: () => undefined,
    imageRequestPricing: () => undefined,
    imageRequestTarget: (_provider, _model, image) => ({
      width: Number.isFinite(image?.width) ? image.width : 0,
      height: Number.isFinite(image?.height) ? image.height : 0,
      maxBytes: Number.isFinite(image?.bytes) ? image.bytes : Number.isFinite(image?.maxBytes) ? image.maxBytes : 0
    }),
    async listModels(provider) {
      const currentBase = engineBaseUrl(connectionOf()?.endpoint)
      if (cache.base === currentBase && now() - cache.at < 5000) return cache.models
      let body
      try {
        const { base, headers } = authorized()
        const response = await doFetch(base + "/models", { method: "GET", headers })
        if (!response.ok) return cache.base === currentBase ? cache.models : []
        body = await response.json()
      } catch {
        return cache.base === currentBase ? cache.models : []
      }
      // The engine's admin metadata carries model_context_length; DSH needs a
      // contextWindow when it switches a session to this provider/model.
      const contexts = new Map()
      try {
        const { headers: adminHeaders } = authorized()
        const adminResponse = await doFetch(engineAdminBaseUrl(connectionOf()?.endpoint) + "/models", {
          method: "GET",
          headers: adminHeaders
        })
        if (adminResponse.ok) {
          const adminBody = await adminResponse.json()
          for (const entry of Array.isArray(adminBody?.models) ? adminBody.models : []) {
            if (entry !== null && typeof entry === "object" && typeof entry.id === "string" && Number.isFinite(entry.model_context_length)) {
              contexts.set(entry.id, entry.model_context_length)
            }
          }
        }
      } catch {}
      const seen = new Set()
      const models = []
      for (const model of Array.isArray(body?.data) ? body.data : []) {
        const id = typeof model?.id === "string" ? model.id : ""
        if (id.length === 0 || seen.has(id)) continue
        seen.add(id)
        // oMLX reports vision capability as model_type: "vlm" and a real
        // max_model_len; both are engine facts, not guesses.
        const modelType = typeof model.model_type === "string" ? model.model_type.toLowerCase() : ""
        const vision = ["vlm", "vision", "multimodal", "image"].some((kind) => modelType.includes(kind))
        const contextWindow = Number.isFinite(contexts.get(id))
          ? contexts.get(id)
          : Number.isFinite(model.max_model_len)
            ? model.max_model_len
            : undefined
        models.push({
          id,
          name: typeof model.name === "string" && model.name.length > 0 ? model.name : id,
          provider,
          ...vision ? { inputModalities: ["text", "image"] } : {},
          ...Number.isFinite(contextWindow) ? { context: { contextWindow } } : {}
        })
      }
      cache = { at: now(), base: currentBase, models }
      return models
    },
    async resolveModel(provider, model, signal) {
      if (signal?.aborted === true) throw engineError("engine resolve aborted", "ABORTED")
      const models = await this.listModels(provider)
      const found = models.find((entry) => entry.id === model)
      if (found === undefined) {
        throw engineError('engine does not serve model "' + String(model) + '"', "INVALID_REQUEST")
      }
      return modelInfo(provider, found)
    },
    prepareCall(provider, model) {
      const cached = cache.models.find((entry) => entry.id === model)
      return {
        model: modelInfo(provider, cached ?? { id: model, name: model }),
        stream: (options) => (async function* () {
          if (options?.signal?.aborted === true) throw engineError("engine request aborted", "ABORTED")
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
          let response
          try {
            response = await doFetch(base + "/chat/completions", { method: "POST", headers, body: JSON.stringify(payload), signal: options?.signal })
          } catch (error) {
            if (options?.signal?.aborted === true) throw engineError("engine request aborted", "ABORTED")
            throw engineError("engine transport failed: " + (error?.message ?? String(error)), "TRANSPORT")
          }
          let text
          try {
            text = await response.text()
          } catch (error) {
            if (options?.signal?.aborted === true) throw engineError("engine request aborted", "ABORTED")
            throw engineError("engine body read failed: " + (error?.message ?? String(error)), "TRANSPORT")
          }
          if (!response.ok) {
            const code = response.status === 401 || response.status === 403 ? "AUTH" : response.status === 429 ? "RATE_LIMIT" : response.status >= 500 ? "SERVER" : "INVALID_REQUEST"
            throw engineError("engine chat request failed (" + response.status + "): " + text.slice(0, 240), code)
          }
          let body
          try {
            body = JSON.parse(text)
          } catch {
            throw engineError("engine returned a non-JSON chat response", "SERVER")
          }
          for (const chunk of toChunks(body)) yield chunk
        })()
      }
    }
  }
}
