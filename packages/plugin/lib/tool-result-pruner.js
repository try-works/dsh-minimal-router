// @dsh-local-router/plugin — bundled tool-result pruner (Run 24, DEC-24-07..09).
//
// A pure module: no DSH imports, no filesystem, no network. The host wires it
// onto the `tools/post-execute` waterfall (see index.js) and supplies the
// summarise function, the spill writer and the audit-row writer. Every
// reduction is fail-open: a throw, a missing summariser, a failed spill or a
// non-subagent result returns the original body untouched, so the pruner can
// never corrupt what the model sees.
//
// Modes (DEC-24-01/04/08): off | reference | summarise | headTail.
// Subagent-only (DEC-24-02): a non-subagent result is returned with mode
// "skipped". Audit rows follow DEC-24-09:
//   { at, tool, sessionId, subagent, charsBefore, charsAfter, mode, error?, spillPath? }
//
// Retention (F-24-01): the waterfall replaces content BEFORE the tool/result
// event commits, so the original is NOT in the session log. Reference mode is
// therefore only honest when the host can spill the body to disk; without a
// working spill it reports "reference-unretained" and says so in the text
// rather than claiming the text can be re-read.

export const TRIM_MARKER = "\n\n[... tool result middle pruned ...]\n\n"

export const MODES = ["off", "reference", "summarise", "headTail"]

/** Low-friction defaults per DEC-24-03 (the 20000/10000/4000-char budget). */
/**
 * Derive the char budget from the model's context window instead of a fixed
 * literal. A 20,000-char trigger is meaningless on an 8,192-token window (the
 * trigger is most of the window) and needlessly aggressive on a 1M-token one.
 *
 * Rule: the trigger is `charRatio` of the window expressed in characters
 * (4 chars ~ 1 token), clamped to [minChars, DEFAULT_BUDGET.maxChars]. The head
 * and tail keep the shipped 5:2 proportions of the trigger.
 *
 * @param {object} options
 * @param {number} [options.contextWindow]  model context window in tokens
 * @param {number} [options.maxChars]       explicit override (wins)
 * @param {number} [options.headChars]
 * @param {number} [options.tailChars]
 * @param {number} [options.charRatio]      fraction of the window, default 0.25
 * @param {number} [options.minChars]       floor, default 2000
 */
export function resolveBudget(options = {}) {
  const opts = options !== null && typeof options === "object" ? options : {}
  const explicitMax = Number.isInteger(opts.maxChars) && opts.maxChars > 0 ? opts.maxChars : null
  const window = Number.isFinite(opts.contextWindow) && opts.contextWindow > 0 ? Math.floor(opts.contextWindow) : null
  const charRatio = Number.isFinite(opts.charRatio) && opts.charRatio > 0 && opts.charRatio < 1 ? opts.charRatio : 0.25
  const minChars = Number.isInteger(opts.minChars) && opts.minChars > 0 ? opts.minChars : 2000
  let maxChars
  let source
  if (explicitMax !== null) {
    maxChars = explicitMax
    source = "config"
  } else if (window !== null) {
    const derived = Math.round(window * 4 * charRatio)
    maxChars = Math.min(Math.max(derived, minChars), DEFAULT_BUDGET.maxChars)
    source = "context-window"
  } else {
    maxChars = DEFAULT_BUDGET.maxChars
    source = "default"
  }
  const headChars = Number.isInteger(opts.headChars) && opts.headChars >= 0 ? opts.headChars : Math.round(maxChars * 0.5)
  const tailChars = Number.isInteger(opts.tailChars) && opts.tailChars >= 0 ? opts.tailChars : Math.round(maxChars * 0.2)
  return { maxChars, headChars, tailChars, source, contextWindow: window }
}

export const DEFAULT_BUDGET = Object.freeze({
  maxChars: 20000,
  headChars: 10000,
  tailChars: 4000
})

/** Count Unicode code points without splitting a surrogate pair. */
export function codePointLength(text) {
  return Array.from(String(text)).length
}

/**
 * Pointer text for reference mode. `retained` is the honest retention
 * statement: either a spill path or a warning that nothing was kept.
 */
function referenceReplacement(opts) {
  const where = [opts.callId ? "call " + opts.callId : null, opts.sessionId ? "session " + opts.sessionId : null]
    .filter(Boolean)
    .join(", ")
  return [
    "[tool result pruned: reference]",
    (opts.tool || "tool") + " produced a " + opts.chars + "-character result; the body is not copied here.",
    opts.retained,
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
 * @param options.summarise  async (body: string) => string | null
 * @param options.spill      async (body: string, meta) => string | null; returns
 *                           a path or pointer that makes the body retrievable.
 * @param options.now        () => string timestamp for audit rows.
 */
export function createToolResultPruner(options = {}) {
  const opts = options !== null && typeof options === "object" ? options : {}
  // A typo must not silently disable the pruner (verified live: mode
  // "bogus-mode" booted cleanly and coerced to off). The requested value is
  // reported so the host can warn instead of pretending it was configured.
  const invalidMode = opts.mode !== undefined && !MODES.includes(opts.mode)
  const mode = MODES.includes(opts.mode) ? opts.mode : "off"
  const maxChars = Number.isInteger(opts.maxChars) && opts.maxChars > 0 ? opts.maxChars : DEFAULT_BUDGET.maxChars
  const headChars = Number.isInteger(opts.headChars) && opts.headChars >= 0 ? opts.headChars : DEFAULT_BUDGET.headChars
  const tailChars = Number.isInteger(opts.tailChars) && opts.tailChars >= 0 ? opts.tailChars : DEFAULT_BUDGET.tailChars
  const summarise = typeof opts.summarise === "function" ? opts.summarise : null
  const preserve = typeof opts.preserve === "function" ? opts.preserve : null
  const spill = typeof opts.spill === "function" ? opts.spill : null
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

    const audit = (modeValue, charsAfter, error, spillPath) => ({
      at: now(),
      tool,
      sessionId,
      subagent,
      charsBefore,
      charsAfter,
      mode: modeValue,
      // V-24-01: an unknown mode used to vanish into mode:"off". The row itself now
      // says what was asked for, so the durable record shows the coercion.
      ...(invalidMode === true ? { invalidMode: true, requestedMode: opts.mode } : {}),
      ...(error !== undefined ? { error } : {}),
      ...(spillPath !== undefined ? { spillPath } : {})
    })

    const untouched = (modeValue) => ({ result: pass(source, body), audit: audit(modeValue, charsBefore) })

    try {
      if (mode === "off") return untouched("off")
      if (!subagent) return untouched("skipped")
      if (charsBefore <= maxChars) return untouched("below-threshold")

      if (mode === "reference") {
        // No spill means no honest pointer: report the loss instead of claiming
        // the text survives (F-24-01).
        if (spill === null) {
          const nextBody = referenceReplacement({
            tool, sessionId, callId, chars: charsBefore,
            retained: "The full text was NOT retained: this host has no spill writer, so re-run the tool if you need the body."
          })
          return { result: pass(source, nextBody), audit: audit("reference-unretained", codePointLength(nextBody)) }
        }
        const path = await spill(body, { tool, sessionId, callId })
        if (typeof path !== "string" || path.trim().length === 0) {
          // A spill that cannot give back a retrievable location must not be
          // presented as a reference; fail open to the original body.
          return { result: pass(source, body), audit: audit("reference-spill-failed", charsBefore, "spill returned no path") }
        }
        const nextBody = referenceReplacement({
          tool, sessionId, callId, chars: charsBefore,
          retained: "The full text is written to " + path + " and can be read back on request."
        })
        return { result: pass(source, nextBody), audit: audit("reference", codePointLength(nextBody), undefined, path) }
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
        // Measured (plugin-arms-v6): a model summary alone dropped every
        // identifier in the body. The index is deterministic, so the summary
        // keeps the facts a later turn needs without trusting the model to.
        let nextBody = summary
        if (preserve !== null) {
          const kept = await preserve(body)
          const list = Array.isArray(kept) ? kept.filter((item) => typeof item === "string" && item.length > 0) : []
          if (list.length > 0) nextBody = summary + "\n\nIdentifiers preserved: " + list.join(" ")
        }
        return { result: pass(source, nextBody), audit: audit("summarise", codePointLength(nextBody)) }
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

  return { apply, mode, maxChars, headChars, tailChars, invalidMode, requestedMode: opts.mode }
}
