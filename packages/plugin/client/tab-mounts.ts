/**
 * Pure tab-lifetime decisions for the Router page.
 *
 * The React shell owns the wrapper elements and the mounted Effect UI pages;
 * this module decides, from the previous registry and the active tab, whether a
 * tab wrapper is mounted, activated, hidden, disposed or remounted. It has no
 * imports so the rule is testable with node:test, without React or a DOM.
 *
 * A tab is a slot, not a page view: switching away hides its wrapper and keeps
 * the mounted page (and its Model). Content is replaced only when the tab's
 * semantic signature changes, and everything is disposed only on unmount.
 */

/** What a tab's content would be mounted from. */
export type TabInputs = {
  readonly revision: number
  /** The evidence view for this tab; ignored for the overview tab. */
  readonly view: unknown
  /** The overview payload; ignored for an evidence tab. */
  readonly overview: unknown
  readonly models: readonly string[]
  readonly policyError: string | null
}

/** One mounted wrapper. The signature is what its content was mounted from. */
export type TabRecord = { readonly signature: string }

/** The wrappers that exist, by tab id. */
export type TabRegistry = Readonly<Record<string, TabRecord>>

export type TabAction =
  | { readonly kind: "mount"; readonly id: string; readonly signature: string }
  | { readonly kind: "activate"; readonly id: string }
  | { readonly kind: "hide"; readonly id: string }
  | { readonly kind: "dispose"; readonly id: string }

export type TabPlan = {
  /** Run in order. A remount is a dispose followed by a mount. */
  readonly actions: ReadonlyArray<TabAction>
  readonly registry: TabRegistry
}

export type TabDisposal = {
  readonly actions: ReadonlyArray<TabAction>
  readonly registry: TabRegistry
}

/**
 * A semantic signature of a value.
 *
 * The API answers with fresh objects on every read (and stamps each response
 * with a new fetchedAt), so comparing references would remount a tab and drop
 * its Model — an open editor, a session. The payloads are decoded JSON, and
 * JSON keeps their key order, so equal data gives an equal string.
 */
export const signatureOf = (value: unknown): string => {
  try {
    return JSON.stringify(value) ?? "undefined"
  } catch {
    // Unreachable for JSON data; a constant avoids remounting forever.
    return "unserializable"
  }
}

/**
 * The signature a tab's content is mounted from.
 *
 * The overview ignores the evidence view and the revision: its page is driven
 * by the overview payload and the model list. An evidence tab follows its own
 * view and the shared revision (Refresh), never another tab's data.
 */
export const signatureForTab = (id: string, inputs: TabInputs): string =>
  id === "overview"
    ? signatureOf({
        overview: projectOverview(inputs.overview),
        models: inputs.models,
        policyError: inputs.policyError
      })
    : String(inputs.revision) + "|" + signatureOf(inputs.view)

/**
 * Project volatile freshness fields out of the overview so only rendered
 * facts count toward the signature. fetchedAt and staleAt change on every
 * read; headroom and recent are what the page renders.
 */
const projectOverview = (overview: unknown): unknown => {
  if (overview === null || typeof overview !== "object") return overview
  const projected: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(overview as Record<string, unknown>)) {
    if (key === "fetchedAt" || key === "staleAt") continue
    projected[key] = value
  }
  return projected
}

/**
 * The decisions for one render: hide every inactive wrapper, then make the
 * active tab visible. The active tab is mounted on first activation, activated
 * when its signature is unchanged, and disposed and mounted again when it
 * changed.
 */
export const planTabs = (
  previous: TabRegistry,
  activeId: string,
  activeSignature: string
): TabPlan => {
  const actions: TabAction[] = []
  for (const id of Object.keys(previous)) {
    if (id !== activeId) actions.push({ kind: "hide", id })
  }
  const current = previous[activeId]
  if (current === undefined) {
    actions.push({ kind: "mount", id: activeId, signature: activeSignature })
    return { actions, registry: { ...previous, [activeId]: { signature: activeSignature } } }
  }
  if (current.signature === activeSignature) {
    actions.push({ kind: "activate", id: activeId })
    return { actions, registry: previous }
  }
  actions.push({ kind: "dispose", id: activeId })
  actions.push({ kind: "mount", id: activeId, signature: activeSignature })
  return { actions, registry: { ...previous, [activeId]: { signature: activeSignature } } }
}

/** Unmounting the page disposes every wrapper. */
export const planDispose = (registry: TabRegistry): TabDisposal => ({
  actions: Object.keys(registry).map((id) => ({ kind: "dispose" as const, id })),
  registry: {}
})
