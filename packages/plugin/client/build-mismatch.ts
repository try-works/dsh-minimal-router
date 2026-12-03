import { buildMismatchCopy, compareBuildIds } from "./build-id.ts"

export type BuildMismatch = { readonly hostId: string; readonly clientId: string }

/**
 * Build the persistent, non-dismissible banner element for a host/client build
 * mismatch (R-30-02). Returns null unless the two ids actually differ — a
 * missing id or an equal id renders nothing (fail-open, DEC-30-02). The banner
 * is built with the provided document so it is testable with happy-dom without
 * a React runtime, and the React shell appends the returned element verbatim.
 */
export const renderBuildMismatchBanner = (
  hostId: string | undefined | null,
  clientId: string | undefined | null,
  document: Document
): HTMLElement | null => {
  if (compareBuildIds(hostId, clientId) !== "mismatch") return null
  const banner = document.createElement("div")
  banner.setAttribute("role", "alert")
  banner.setAttribute("aria-live", "assertive")
  banner.setAttribute("data-router-build-mismatch", "")
  banner.textContent = buildMismatchCopy(hostId as string, clientId as string)
  banner.setAttribute("class", "router-build-mismatch")
  return banner
}
