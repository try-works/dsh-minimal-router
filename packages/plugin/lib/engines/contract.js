/**
 * Run 39 (DEC-39-01/02/03/04): the Engine source contract.
 *
 * A source is the ONLY place an engine's wire shapes exist. Routing, telemetry
 * and the pages read this normal form, so a second engine cannot fork the
 * decision logic - and exactly one source is mounted at a time, chosen from the
 * connection's kind (DEC-39-02).
 *
 * Every read either returns the documented value or a declared "unavailable"
 * result (null plus a reason). A metric an engine cannot report is never
 * fabricated and never a zero that looks measured (DEC-39-03).
 */

/** The one connected engine's kind. Anything else is a settings error, not a fallback. */
export const ENGINE_KINDS = Object.freeze(["omlx", "mlx-serve"])

/** True when a value is a usable finite number (not NaN, not a numeric string bluff). */
export const finiteOrNull = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

/** Trim a trailing slash so path joins are stable. */
export const trimBase = (endpoint) => String(endpoint === undefined || endpoint === null ? "" : endpoint).replace(/\/+$/u, "")

/** A source read the engine does not implement, with the reason it cannot. */
export const unavailable = (reason) => ({ ok: false, reason })

/** The contract every engine source implements, as a runtime check for tests. */
export const SOURCE_MEMBERS = Object.freeze([
  "kind",
  "label",
  "catalogue",
  "contract",
  "activity",
  "memory",
  "speedOf",
  "observationOf",
  "health"
])

/** Assert one object is a complete source; returns the missing members. */
export const missingSourceMembers = (source) =>
  SOURCE_MEMBERS.filter((member) => {
    if (member === "kind" || member === "label") return typeof source?.[member] !== "string"
    return typeof source?.[member] !== "function"
  })
