/**
 * Run 39 (DEC-39-02): one connected engine at a time.
 *
 * The connection's kind selects exactly one Engine source. There is no
 * fallback: an unknown kind is a settings error the pages surface, never a
 * silent switch to the other engine.
 */
import { ENGINE_KINDS } from "./contract.js"
import { createMlxServeSource } from "./mlx-serve.js"

/** Normalise a configured kind: the settings value decides, never a guess. */
export const engineKindOf = (connection) => {
  const kind = connection !== null && typeof connection === "object" ? connection.kind : undefined
  if (typeof kind !== "string") return null
  const normalised = kind.trim().toLowerCase()
  if (normalised === "mlx-serve" || normalised === "mlx_serve" || normalised === "mlxserve") return "mlx-serve"
  if (normalised === "omlx") return "omlx"
  return null
}

/**
 * The single active source for a connection.
 * @returns {{kind: string|null, source: object|null, error: string|null}}
 */
export const selectEngineSource = (connection, options = {}) => {
  const kind = engineKindOf(connection)
  if (kind === null) {
    return {
      kind: null,
      source: null,
      error: "unknown engine kind — expected one of " + ENGINE_KINDS.join(", ")
    }
  }
  if (kind === "mlx-serve") {
    return { kind, source: createMlxServeSource(options), error: null }
  }
  // oMLX stays on the existing adapter until the wrapper lands in the next slice
  // (run 39 R-39-05); the selector is the one place that decision lives.
  return { kind, source: options.omlxSource ?? null, error: options.omlxSource === undefined ? "oMLX source not wired in this build" : null }
}
