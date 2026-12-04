// @dsh-local-router/plugin — inline result summariser (Run 35, DEC-35-03 a).
//
// DSH has no per-result summarisation hook. This is the plugin-owned summariser
// that the tool-result pruner calls in summarise mode; it is opt-in through the
// saved Context document's lazySummary block and reads it live on every call, so
// a save applies without a restart.
//
// Honoured per result:
//   enabled      the only switch that permits a model call
//   model        agent (the child's own current model) | local | remote
//   reserve      token floor: a smaller body is skipped, and the value caps the
//                summary maxTokens (the budget the summary may spend)
//   perResult    how many results in one turn may be summarised
//
// Fail-open by construction: every failure returns null, so the pruner keeps the
// original body and never blocks the tool result. lastResult() reports what
// happened (including the route that produced a summary) for the audit row.

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)
const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0

/** Rough token estimate (4 characters per token) used by the reserve floor. */
export const estimateTokens = (text) => Math.ceil(String(text ?? "").length / 4)

const SUMMARY_INSTRUCTION = [
  "Condense the following tool result into a terse summary.",
  "Preserve verbatim every identifier, file path, command, error string, numeric value, and function signature.",
  "Keep every fact a later model would need to answer follow-up questions.",
  "Do not invent facts. Output only the summary text."
].join(" ")

const routeOf = (selection) =>
  isRecord(selection) && isNonEmptyString(selection.provider) && isNonEmptyString(selection.model)
    ? { provider: selection.provider, model: selection.model }
    : null

/**
 * Create the inline summariser. Every dependency is injected so the block's
 * semantics are testable without a live LLM or model catalogue.
 * @param options.llm            ctx.llm (stream)
 * @param options.readContext    () => saved context fragment (live read)
 * @param options.readMainModel  () => { provider, model } | null (remote route)
 * @param options.readLocalModel () => { provider, model } | null (local route)
 * @param options.readTurn       (agent) => turn number | null (perResult scope)
 */
export const createInlineSummariser = (options = {}) => {
  const opts = isRecord(options) ? options : {}
  const llm = opts.llm
  const readContext = typeof opts.readContext === "function" ? opts.readContext : () => null
  const readMainModel = typeof opts.readMainModel === "function" ? opts.readMainModel : () => null
  const readLocalModel = typeof opts.readLocalModel === "function" ? opts.readLocalModel : () => null
  const readTurn = typeof opts.readTurn === "function" ? opts.readTurn : () => null
  // One allowance per (session, turn): the page's perResult is "how many results
  // may be summarised", and its validation names "per turn".
  const counts = new Map()
  let last = null

  const blockNow = () => {
    const context = readContext()
    const block = isRecord(context) && isRecord(context.lazySummary) ? context.lazySummary : null
    return block !== null && block.enabled === true ? block : null
  }

  const available = () => blockNow() !== null && llm !== null && typeof llm?.stream === "function"

  const routeFor = (block, agent) => {
    const wanted = isNonEmptyString(block.model) ? block.model : "agent"
    if (wanted === "agent") {
      let selection = null
      try {
        selection = typeof agent?.model?.current === "function" ? agent.model.current() : null
      } catch {
        selection = null
      }
      return routeOf(selection) ?? routeOf(readMainModel())
    }
    if (wanted === "local") return routeOf(readLocalModel())
    if (wanted === "remote") return routeOf(readMainModel())
    return null
  }

  const turnKey = (agent) => {
    const sessionId = isNonEmptyString(agent?.session?.id) ? agent.session.id : "unknown-session"
    let turn = null
    try {
      turn = typeof readTurn === "function" ? readTurn(agent) : null
    } catch {
      turn = null
    }
    return sessionId + "|" + (Number.isInteger(turn) ? String(turn) : "all")
  }

  const skip = (reason) => {
    last = { status: "skipped", reason }
    return null
  }
  const fail = (reason) => {
    last = { status: "failed", reason }
    return null
  }

  /**
   * Summarise one result body. Never throws.
   * @returns the summary text, or null when the block is off, the body is under
   *          the reserve floor, the per-turn allowance is spent, or the model
   *          call failed (the caller keeps the original body).
   */
  const summarise = async (body, meta = {}) => {
    last = { status: "skipped", reason: "disabled" }
    const block = blockNow()
    if (block === null) return null
    if (llm === null || typeof llm?.stream !== "function") return fail("no-llm")
    if (!isNonEmptyString(body)) return skip("empty-body")
    const reserve = Number.isInteger(block.reserve) && block.reserve > 0 ? block.reserve : 0
    if (reserve > 0 && estimateTokens(body) < reserve) return skip("below-reserve")
    const perResult = Number.isInteger(block.perResult) && block.perResult >= 1 ? block.perResult : 1
    const key = turnKey(meta?.agent)
    const used = counts.get(key) ?? 0
    if (used >= perResult) return skip("per-result-limit")
    const route = routeFor(block, meta?.agent)
    if (route === null) return fail("no-route")
    // Counting the attempt (not only the success) bounds repeated failed calls.
    counts.set(key, used + 1)
    if (counts.size > 512) counts.clear()
    try {
      const messages = [
        { role: "user", content: [{ type: "text", text: SUMMARY_INSTRUCTION }] },
        { role: "user", content: [{ type: "text", text: body }] }
      ]
      let text = ""
      const request = {
        provider: route.provider,
        model: route.model,
        messages
      }
      if (reserve > 0) request.maxTokens = reserve
      for await (const chunk of llm.stream(request)) {
        if (chunk !== null && typeof chunk === "object" && chunk.type === "text-delta") text += chunk.text
      }
      const summary = text.trim()
      if (summary.length === 0) return fail("empty-summary")
      last = { status: "summarised", reason: null, provider: route.provider, model: route.model, blockModel: block.model }
      return summary
    } catch (error) {
      return fail("model-error: " + (error instanceof Error ? error.message : String(error)))
    }
  }

  return {
    available,
    summarise,
    lastResult: () => last,
    resetLast: () => {
      last = null
    }
  }
}
