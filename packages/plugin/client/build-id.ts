/**
 * Client-side build id for the host/client handshake (Run 30).
 *
 * The client bundle is stamped with __ROUTER_BUILD_ID__ at build time by
 * scripts/build-client.mjs (esbuild --define). Outside the bundle (tests, a
 * hand-inlined module) the global is absent, so clientBuildId is "". An empty
 * id compares as "unknown" — the handshake fails open, never to a false alarm.
 */
declare const __ROUTER_BUILD_ID__: string | undefined

export const clientBuildId: string = typeof __ROUTER_BUILD_ID__ === "string" ? __ROUTER_BUILD_ID__ : ""

export type BuildComparison = "match" | "mismatch" | "unknown"

/**
 * The three-branch comparison (R-30-02). A missing or empty id on either side
 * is "unknown" (fail-open), never "mismatch".
 */
export const compareBuildIds = (
  hostId: string | undefined | null,
  clientId: string | undefined | null
): BuildComparison => {
  const host = typeof hostId === "string" && hostId.length > 0 ? hostId : null
  const client = typeof clientId === "string" && clientId.length > 0 ? clientId : null
  if (host === null || client === null) return "unknown"
  return host === client ? "match" : "mismatch"
}

/**
 * Direction-agnostic copy naming both ids (DEC-30-04): it never asserts that
 * the host alone is stale, because a cached OLD client bundle reports an OLD
 * stamped id — a real mismatch with the remedy "reload, then restart".
 */
export const buildMismatchCopy = (hostId: string, clientId: string): string =>
  "Host build " + hostId + " and client build " + clientId + " differ. Reload the page; if the mismatch persists, restart DSH."
