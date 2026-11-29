// @dsh-local-router/plugin — bundled tool-result pruner (Run 24, DEC-24-07..09).
//
// A pure module: no DSH imports, no filesystem, no network. The host wires it
// onto the `tools/post-execute` waterfall (see index.js) and supplies the
// summarise function plus the audit-row writer. Every reduction is fail-open:
// a throw, a missing summariser, or a non-subagent result returns the original
// body untouched, so the pruner can never corrupt what the model sees.
//
// Modes (DEC-24-01/04/08): off | reference | summarise | headTail.
// Subagent-only (DEC-24-02): a non-subagent result is returned with mode
// "skipped". Audit rows follow DEC-24-09:
//   { at, tool, sessionId, subagent, charsBefore, charsAfter, mode, error? }

export const TRIM_MARKER = "\n\n[... tool result middle pruned ...]\n\n"

export const MODES = ["off", "reference", "summarise", "headTail"]

/** Low-friction defaults per DEC-24-03 (the 20000/10000/4000-char budget). */
export const DEFAULT_BUDGET = Object.freeze({
  maxChars: 20000,
  headChars: 10000,
  tailChars: 4000
})

/** Count Unicode code points without splitting a surrogate pair. */
export function codePointLength(text) {
  return Array.from(String(text)).length
}

/** One-line metadata pointer; never copies the body text. */
function referenceReplacement(opts) {
  const tool = opts.tool
  const sessionId = opts.sessionId
  const callId = opts.callId
  const chars = opts.chars
  const where = [callId ? "call " + callId : null, sessionId ? "session " + sessionId : null]
    .filter(Boolean)
    .join(", ")
  return [
    "[tool result pruned: reference]",
    (tool || "tool") + " produced a " + chars + "-character result; the full text is NOT copied here.",
    "The result is retained in the session log and can be re-read on request.",
    "Reference: " + (where || "unavailable") + "."
  ].join("\n")
}

/** Keep the configured head, the trim marker, then the configured tail. */
function headTailReplacement(body, headChars, tailChars) {
  const points = Array.from(body)
  const head = points.slice(0, headChars).join("")
  const tail = points.slice(Math.max(headChars, points.length - tailChars)).join("")
  return head + TRIM_MARKER + tail
}

/**
 * Create one pruner with a fixed mode and character budget.
 * @param options.mode       off | reference | summarise | headTail (default off)
 * @param options.maxChars   trigger threshold (default 20000)
 * @param options.headChars  head retained in headTail mode (default 10000)
 * @param options.tailChars  tail retained in headTail mode (default 4000)
 * @param options.summarise  async (body: string) => string | null; the host
 *                           supplies it with an identifier-preserving prompt.
 * @param options.now        () => string timestamp for audit rows.
 */
export function createToolResultPruner(options = {}) {
  const opts = options !== null && typeof options === "object" ? options : {}
  const mode = MODES.includes(opts.mode) ? opts.mode : "off"
  const maxChars = Number.isInteger(opts.maxChars) && opts.maxChars > 0 ? opts.maxChars : DEFAULT_BUDGET.maxChars
  const headChars = Number.isInteger(opts.headChars) && opts.headChars >= 0 ? opts.headChars : DEFAULT_BUDGET.headChars
  const tailChars = Number.isInteger(opts.tailChars) && opts.tailChars >= 0 ? opts.tailChars : DEFAULT_BUDGET.tailChars
  const summarise = typeof opts.summarise === "function" ? opts.summarise : null
  const now = typeof opts.now === "function" ? opts.now : () => new Date().toISOString()

  const pass = (source, body) => ({ ...source, body })

  /**
   * Reduce one tool result. Returns { result, audit } where `result` is the
   * (possibly) reduced normalized result and `audit` is the DEC-24-09 row.
   * Never throws: every failure path returns the original body plus an error
   * audit row.
   */
  const apply = async (result) => {
    const source = result !== null && typeof result === "object" ? result : {}
    const tool = typeof source.tool === "string" ? source.tool : ""
    const sessionId = typeof source.sessionId === "string" ? source.sessionId : ""
    const callId = typeof source.callId === "string" ? source.callId : undefined
    const subagent = source.subagent === true
    const body = typeof source.body === "string" ? source.body : ""
    const charsBefore = codePointLength(body)

    const audit = (modeValue, charsAfter, error) => ({
      at: now(),
      tool,
      sessionId,
      subagent,
      charsBefore,
      charsAfter,
      mode: modeValue,
      ...(error !== undefined ? { error } : {})
    })

    const untouched = (modeValue) => ({ result: pass(source, body), audit: audit(modeValue, charsBefore) })

    try {
      if (mode === "off") return untouched("off")
      if (!subagent) return untouched("skipped")
      if (charsBefore <= maxChars) return untouched("below-threshold")

      if (mode === "reference") {
        const nextBody = referenceReplacement({ tool, sessionId, callId, chars: charsBefore })
        return { result: pass(source, nextBody), audit: audit("reference", codePointLength(nextBody)) }
      }

      if (mode === "headTail") {
        const nextBody = headTailReplacement(body, headChars, tailChars)
        return { result: pass(source, nextBody), audit: audit("headTail", codePointLength(nextBody)) }
      }

      if (mode === "summarise") {
        if (summarise === null) return untouched("summarise-unavailable")
        const summary = await summarise(body)
        if (typeof summary !== "string" || summary.trim().length === 0) {
          return untouched("summarise-unavailable")
        }
        return { result: pass(source, summary), audit: audit("summarise", codePointLength(summary)) }
      }

      // Unknown mode is unreachable (validated at construction); fail open.
      return untouched("off")
    } catch (error) {
      return {
        result: pass(source, body),
        audit: audit("error", charsBefore, error instanceof Error ? error.message : String(error))
      }
    }
  }

  return { apply, mode, maxChars, headChars, tailChars }
}
