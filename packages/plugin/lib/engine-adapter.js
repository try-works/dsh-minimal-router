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

// DEC-37-11 (Owner, option C): the router owns this adapter, and DSH reads a
// model's context window ONLY from adapter.resolveModel(...).context.contextWindow
// (dsh-llm:2226/2231/2248 -> agent-loop:1079/1088 and compaction-basic:955-959).
// Registering role-scoped provider routes therefore gives a per-role window at
// spawn time, and the same number prices the role's compaction budget.
export const ROLE_PROVIDER_ROUTES = Object.freeze({
  "engine-l1": "l1",
  "engine-l2": "l2",
  "engine-l3": "l3",
  "engine-advisor": "advisor"
})
export const ROLE_PROVIDER_IDS = Object.freeze(Object.keys(ROLE_PROVIDER_ROUTES))
export const roleOfProviderRoute = (provider) => ROLE_PROVIDER_ROUTES[provider] ?? null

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
 * Build the per-request observation the adapter reports after a completion.
 * Every field is null unless the engine actually reports it - the adapter never
 * invents a token count or a timing. oMLX reports durations in seconds (a live
 * 64-token request read generation_duration 0.34 s), so the observation carries
 * milliseconds; the per-second rates pass through unchanged.
 * @param {object} body - the assembled chat-completion body (carries the id).
 * @param {object} [usage] - the engine's usage block.
 * @returns {{ engineRequestId: string|null, promptTokens: number|null, completionTokens: number|null, firstTokenMs: number|null, promptEvalMs: number|null, generationMs: number|null, generationTps: number|null, promptTps: number|null }}
 */
export const observationOf = (body, usage) => {
  const u = usage !== null && typeof usage === "object" ? usage : body?.usage ?? {}
  const finite = (value) => {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
  }
  const secondsToMs = (value) => {
    const number = Number(value)
    return Number.isFinite(number) ? Math.round(number * 1000) : null
  }
  const id = typeof body?.id === "string" && body.id.length > 0 ? body.id : null
  return {
    engineRequestId: id,
    promptTokens: finite(u.prompt_tokens),
    completionTokens: finite(u.completion_tokens),
    firstTokenMs: secondsToMs(u.time_to_first_token),
    promptEvalMs: secondsToMs(u.prompt_eval_duration),
    generationMs: secondsToMs(u.generation_duration),
    generationTps: finite(u.generation_tokens_per_second),
    promptTps: finite(u.prompt_tokens_per_second)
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

/**
 * DEC-37-10: read an SSE chat-completions stream and assemble the full completion.
 * Returns the assembled body plus the DECODE window (first delta -> last delta) and
 * the engine's usage, so a request can be measured without the prefill/queue time
 * that made the wall-clock number meaningless (live: 5 s wall for a cold model).
 */
export const readSseCompletion = async (response, now) => {
  const body = { choices: [{ index: 0, message: { role: "assistant" }, finish_reason: null }] }
  let decodeStart = null
  let decodeEnd = null
  let content = ""
  let reasoning = ""
  let usage = null
  // Run 39: mlx-serve reports its decode rate in a top-level timings block, not in
  // usage. Capture it here so the source's speedOf can read either wire shape.
  let timings = null
  let deltas = 0
  const toolCalls = []
  const decoder = new TextDecoder()
  let buffer = ""
  const note = () => {
    const at = now()
    if (decodeStart === null) decodeStart = at
    decodeEnd = at
  }
  const handle = (data) => {
    if (data.length === 0 || data === "[DONE]") return
    let event
    try {
      event = JSON.parse(data)
    } catch {
      return
    }
    if (event?.usage) usage = event.usage
    if (event?.timings !== null && typeof event?.timings === "object") timings = event.timings
    if (typeof event?.model === "string") body.model = event.model
    if (typeof event?.id === "string") body.id = event.id
    const choice = Array.isArray(event?.choices) ? event.choices[0] : undefined
    if (choice === undefined || choice === null) return
    if (choice.finish_reason) body.choices[0].finish_reason = choice.finish_reason
    const delta = choice.delta ?? {}
    const hasText = typeof delta.content === "string" && delta.content.length > 0
    const hasReasoning = typeof delta.reasoning_content === "string" && delta.reasoning_content.length > 0
    const hasTools = Array.isArray(delta.tool_calls) && delta.tool_calls.length > 0
    if (!hasText && !hasReasoning && !hasTools) return
    note()
    deltas += 1
    if (hasReasoning) reasoning += delta.reasoning_content
    if (hasText) content += delta.content
    if (hasTools) {
      for (const call of delta.tool_calls) {
        const index = Number.isInteger(call?.index) ? call.index : toolCalls.length
        const slot = toolCalls[index] ?? (toolCalls[index] = { id: "", type: "function", function: { name: "", arguments: "" } })
        if (typeof call?.id === "string" && call.id.length > 0) slot.id = call.id
        if (typeof call?.function?.name === "string" && call.function.name.length > 0) slot.function.name += call.function.name
        if (typeof call?.function?.arguments === "string" && call.function.arguments.length > 0) slot.function.arguments += call.function.arguments
      }
    }
  }
  const reader = response.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done === true) break
    buffer += decoder.decode(value, { stream: true })
    let newline = buffer.indexOf("\n")
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trimEnd()
      buffer = buffer.slice(newline + 1)
      if (line.startsWith("data:")) handle(line.slice(5).trim())
      newline = buffer.indexOf("\n")
    }
  }
  if (buffer.startsWith("data:")) handle(buffer.slice(5).trim())
  const message = body.choices[0].message
  if (reasoning.length > 0) message.reasoning_content = reasoning
  if (content.length > 0) message.content = content
  const calls = toolCalls.filter((call) => call !== undefined && call !== null)
  if (calls.length > 0) message.tool_calls = calls
  const tokens = Number.isFinite(Number(usage?.completion_tokens)) && Number(usage.completion_tokens) > 0
    ? Number(usage.completion_tokens)
    : deltas
  if (timings !== null) body.timings = timings
  return { body, decodeStart, decodeEnd, usage, timings, tokens }
}

export const createEngineAdapter = ({ getConnection, fetchImpl, now = Date.now, modelCapabilities = {}, onRequestSpeed = null, onRequestObserved = null, roleWindowFor = null, speedOf = null, observationOfRequest = null } = {}) => {
  // Run 39 (DEC-39-01): the active engine source owns the speed and observation
  // reads. The adapter never names a wire field; it falls back to the oMLX shape
  // only when no source is wired (the pre-run-39 behaviour).
  const speedRead = typeof speedOf === "function" ? speedOf : (body, usage) => ({
    generationTps: Number.isFinite(Number(usage?.generation_tokens_per_second)) ? Number(usage.generation_tokens_per_second) : null
  })
  const observeRead = typeof observationOfRequest === "function" ? observationOfRequest : observationOf
  // The role's configured context window for a role-scoped provider route, or null
  // when the route is not role-scoped / the role has no finite window (the Advisor's
  // "no cap", DEC-37-05).
  const roleWindowOf = (provider) => {
    const role = roleOfProviderRoute(provider)
    if (role === null || typeof roleWindowFor !== "function") return null
    try {
      const window = roleWindowFor(role)
      return Number.isFinite(window) && window > 0 ? Math.trunc(window) : null
    } catch {
      return null
    }
  }
  // DEC-37-10 (Owner): the engine's /admin/api/stats only exposes LIFETIME
  // aggregates (722,359 completion tokens over 63,347 s -> 18.2 tps), which must
  // never drive routing. Every request this adapter proxies is therefore measured
  // as a fresh observation: completion tokens over the wall time of the call.
  // Non-streaming on the wire (stream:false below), so the decode window cannot be
  // isolated exactly; this is a real per-request observation, not an average.
  const reportTps = (model, tps) => {
    if (typeof onRequestSpeed !== "function") return
    if (!Number.isFinite(tps) || tps <= 0) return
    try {
      onRequestSpeed(model, tps)
    } catch {}
  }
  const reportSpeed = (model, decodeStart, decodeEnd, tokens) => {
    if (typeof onRequestSpeed !== "function") return
    if (!Number.isFinite(tokens) || tokens <= 0) return
    const elapsedMs = decodeEnd - decodeStart
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return
    try {
      onRequestSpeed(model, tokens / (elapsedMs / 1000))
    } catch {}
  }
  // DEC-37-12: every proxied request also forwards its engine id and token/timing
  // usage as one observation, so the ledger can join the local per-request facts
  // (context tokens, oMLX request id) that the Activity page otherwise cannot see.
  const reportObserved = (model, observation) => {
    if (typeof onRequestObserved !== "function") return
    try {
      onRequestObserved(model, observation)
    } catch {}
  }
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
    const engineWindow = Number.isFinite(entry.contextWindow)
      ? entry.contextWindow
      : Number.isFinite(entry.context?.contextWindow)
        ? entry.context.contextWindow
        : null
    // DEC-37-11: a role route wins over the engine's advertised window.
    const contextWindow = roleWindowOf(provider) ?? engineWindow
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
            stream: true,
            stream_options: { include_usage: true },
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
          if (!response.ok) {
            let detail = ""
            try {
              detail = String(await response.text()).slice(0, 240)
            } catch {}
            const code = response.status === 401 || response.status === 403 ? "AUTH" : response.status === 429 ? "RATE_LIMIT" : response.status >= 500 ? "SERVER" : "INVALID_REQUEST"
            throw engineError("engine chat request failed (" + response.status + "): " + detail, code)
          }
          // DEC-37-10 (Owner): the engine exposes only LIFETIME aggregates, so every
          // proxied request is measured itself: decode window (first delta -> last
          // delta) over the engine's completion tokens. Streaming is what makes the
          // window observable; a non-streaming body falls back to no measurement
          // rather than recording the wall time (which includes model load/prefill).
          if (typeof response.body?.getReader === "function") {
            let assembled
            try {
              assembled = await readSseCompletion(response, now)
            } catch (error) {
              if (options?.signal?.aborted === true) throw engineError("engine request aborted", "ABORTED")
              throw engineError("engine stream read failed: " + (error?.message ?? String(error)), "TRANSPORT")
            }
            // The engine's own per-request measure wins (oMLX usage, mlx-serve
            // timings); the decode window is only the fallback. Both land in the one
            // sample store, so the floor gate sees a single scale (DEC-37-10/39-04).
            const reported = speedRead(assembled.body, assembled.usage)?.generationTps
            if (Number.isFinite(reported) && reported > 0) {
              reportTps(model, reported)
            } else if (assembled.decodeStart !== null && assembled.decodeEnd !== null) {
              reportSpeed(model, assembled.decodeStart, assembled.decodeEnd, assembled.tokens)
            }
            reportObserved(model, observeRead(assembled.body, assembled.usage))
            for (const chunk of toChunks(assembled.body)) yield chunk
            return
          }
          let text
          try {
            text = await response.text()
          } catch (error) {
            if (options?.signal?.aborted === true) throw engineError("engine request aborted", "ABORTED")
            throw engineError("engine body read failed: " + (error?.message ?? String(error)), "TRANSPORT")
          }
          let body
          try {
            body = JSON.parse(text)
          } catch {
            throw engineError("engine returned a non-JSON chat response", "SERVER")
          }
          // Run 39: the non-streaming path used to report no speed at all, which left
          // mlx-serve without a measured sample on this route.
          const reportedSpeed = speedRead(body, body?.usage)?.generationTps
          if (Number.isFinite(reportedSpeed) && reportedSpeed > 0) reportTps(model, reportedSpeed)
          reportObserved(model, observeRead(body, body?.usage))
          for (const chunk of toChunks(body)) yield chunk
        })()
      }
    }
  }
}
