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
        // Preserve multimodal parts: DSH image blocks carry mimeType + base64 data
        // and OpenAI-compatible engines expect a data URL image_url part.
        const parts = []
        let hasImage = false
        for (const block of Array.isArray(message.content) ? message.content : []) {
          if (block === null || typeof block !== "object") continue
          if (block.type === "text" && typeof block.text === "string" && block.text.length > 0) {
            parts.push({ type: "text", text: block.text })
          } else if (
            block.type === "image" &&
            typeof block.mimeType === "string" &&
            block.mimeType.length > 0 &&
            typeof block.data === "string" &&
            block.data.length > 0
          ) {
            hasImage = true
            parts.push({
              type: "image_url",
              image_url: { url: "data:" + block.mimeType + ";base64," + block.data }
            })
          }
        }
        if (!hasImage) {
          const content = textOf(message)
          if (content.length > 0) out.push({ role: "user", content })
        } else {
          out.push({ role: "user", content: parts })
        }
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
export const createEngineAdapter = ({ getConnection, fetchImpl, now = Date.now, modelCapabilities = {} } = {}) => {
  const doFetch = typeof fetchImpl === "function" ? fetchImpl : (...args) => globalThis.fetch(...args)
  let cache = { at: Number.NEGATIVE_INFINITY, base: "", models: [] }
  // Last capability reconciliation: which sources answered, what was excluded.
  let capabilityReport = { fetchedAt: null, sources: { models: false, admin: false }, advertised: 0, excluded: [] }
  // Keys the capability mapping depends on. A disappearing key means the
  // engine payload changed shape; keep the last-good catalog instead of
  // silently degrading to text-only / no-context models.
  const requiredKeys = { models: ["model_type", "max_model_len"], admin: ["model_context_length"] }
  let lastGoodKeys = { models: new Set(), admin: new Set() }
  let lastGoodModels = []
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
      const { base, headers } = authorized()
      const adminUrl = engineAdminBaseUrl(connectionOf()?.endpoint) + "/models"
      // Read both engine surfaces: /v1/models carries model_type + max_model_len,
      // /admin/api/models carries model_context_length and runtime flags.
      const [modelsResult, adminResult] = await Promise.allSettled([
        doFetch(base + "/models", { method: "GET", headers }),
        doFetch(adminUrl, { method: "GET", headers })
      ])
      let body
      if (modelsResult.status === "fulfilled" && modelsResult.value.ok) {
        try {
          body = await modelsResult.value.json()
        } catch {
          body = undefined
        }
      }
      if (body === undefined) return cache.base === currentBase ? cache.models : []
      const adminContexts = new Map()
      let adminOk = false
      if (adminResult.status === "fulfilled" && adminResult.value.ok) {
        try {
          const adminBody = await adminResult.value.json()
          adminOk = true
          for (const entry of Array.isArray(adminBody?.models) ? adminBody.models : []) {
            if (
              entry !== null &&
              typeof entry === "object" &&
              typeof entry.id === "string" &&
              Number.isFinite(entry.model_context_length)
            ) {
              adminContexts.set(entry.id, entry.model_context_length)
            }
          }
        } catch {}
      }
      const modelRows = Array.isArray(body?.data) ? body.data : []
      const currentKeys = { models: new Set(), admin: new Set() }
      for (const row of modelRows) {
        if (row === null || typeof row !== "object") continue
        for (const key of requiredKeys.models) if (row[key] !== undefined) currentKeys.models.add(key)
      }
      for (const key of requiredKeys.admin) {
        if (Array.from(adminContexts.keys()).length > 0) currentKeys.admin.add(key)
      }
      const missingKeys = []
      for (const surface of ["models", "admin"]) {
        for (const key of requiredKeys[surface]) {
          if (lastGoodKeys[surface].has(key) && !currentKeys[surface].has(key)) missingKeys.push(key)
        }
      }
      if (missingKeys.length > 0) {
        capabilityReport = {
          fetchedAt: now(),
          sources: { models: true, admin: adminOk },
          advertised: lastGoodModels.length,
          excluded: capabilityReport.excluded,
          stale: true,
          drift: { missingKeys, at: now() }
        }
        cache = { at: now(), base: currentBase, models: lastGoodModels }
        return lastGoodModels
      }
      lastGoodKeys = currentKeys
      const seen = new Set()
      const entries = []
      const excluded = []
      for (const model of modelRows) {
        const id = typeof model?.id === "string" ? model.id : ""
        if (id.length === 0 || seen.has(id)) continue
        seen.add(id)
        const modelType = typeof model.model_type === "string" ? model.model_type.toLowerCase() : ""
        const vision = ["vlm", "vision", "multimodal", "image"].some((kind) => modelType.includes(kind))
        const override = modelCapabilities !== null && typeof modelCapabilities === "object" ? modelCapabilities[id] : undefined
        const contextWindow = Number.isFinite(override?.contextWindow)
          ? override.contextWindow
          : Number.isFinite(adminContexts.get(id))
            ? adminContexts.get(id)
            : Number.isFinite(model.max_model_len)
              ? model.max_model_len
              : undefined
        const modalities = Array.isArray(override?.inputModalities)
          ? override.inputModalities
          : vision
            ? ["text", "image"]
            : undefined
        entries.push({
          id,
          name: typeof model.name === "string" && model.name.length > 0 ? model.name : id,
          provider,
          ...modalities === undefined ? {} : { inputModalities: modalities },
          ...Number.isFinite(contextWindow) ? { context: { contextWindow } } : {},
          contextKnown: Number.isFinite(contextWindow)
        })
      }
      // DSH cannot switch a session to a model without a contextWindow
      // (MODEL_SWITCH_COMPACTION_FAILED). When the engine reports context for at
      // least one model, treat that as the contract and only advertise models
      // that satisfy it; models with no known context are reported, not guessed.
      const someKnown = entries.some((entry) => entry.contextKnown)
      const models = []
      for (const entry of entries) {
        if (someKnown && !entry.contextKnown) {
          excluded.push({ id: entry.id, reason: "no contextWindow from engine metadata" })
          continue
        }
        const { contextKnown, ...model } = entry
        models.push(model)
      }
      capabilityReport = {
        fetchedAt: now(),
        sources: { models: true, admin: adminOk },
        advertised: models.length,
        excluded,
        stale: false,
        drift: null
      }
      lastGoodModels = models
      cache = { at: now(), base: currentBase, models }
      return models
    },
    capabilitiesReport: () => ({ ...capabilityReport, sources: { ...capabilityReport.sources }, excluded: capabilityReport.excluded.slice() }),
    /** A model load/unload changes what the engine serves; drop the cache. */
    invalidateCapabilities: () => {
      cache = { at: Number.NEGATIVE_INFINITY, base: "", models: [] }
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
