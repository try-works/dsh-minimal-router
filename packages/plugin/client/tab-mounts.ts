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
  readonly models: readonly { provider: string; model: string; label: string }[]
  readonly policyError: string | null
  /** A read error for the overview tab, or null (Run 29 T-034). */
  readonly overviewError: string | null
  /** The overview remount knob, bumped by the shell when a refresh happens with no editor open. */
  readonly mountKey: number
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
 * The overview's signature is "loading" until the first payload arrives, then
 * "ready" plus a mount key. The mount key only changes when the shell bumps it
 * (a Refresh with no editor open), so an open editor is never remounted: the
 * page re-renders on the fresh payload the shell delivers instead. It ignores
 * the evidence view, the revision and the payload data. An evidence tab follows
 * its own view and the shared revision (Refresh), never another tab's data.
 */
export const signatureForTab = (id: string, inputs: TabInputs): string =>
  id === "overview"
    ? inputs.overviewError !== null
      ? "overview:error:" + inputs.overviewError
      : inputs.overview === null
        ? "overview:loading"
        : "overview:ready:" + inputs.mountKey
    : String(inputs.revision) + "|" + signatureOf(inputs.view)

/** How an overview refresh should reach the page. */
export type OverviewRefresh = {
  /** Remount the tab (no editor, no draft to lose). */
  readonly bumpKey: boolean
  /** Re-render the mounted page in place (editor open, keep the draft). */
  readonly deliverEvent: boolean
}

/**
 * The overview refresh decision for a payload-key change: remount (bump the key)
 * when no editor is open, or deliver an in-place event when one is. An unchanged
 * key is neither. The key is the same {overview, models, policyError} triple the
 * mount receives, so a models/policyError-only change counts too (Run 20, B2).
 */
export const planOverviewRefresh = (
  previousKey: string | null,
  nextKey: string,
  editorOpen: boolean
): OverviewRefresh => {
  if (nextKey === previousKey) return { bumpKey: false, deliverEvent: false }
  return editorOpen
    ? { bumpKey: false, deliverEvent: true }
    : { bumpKey: true, deliverEvent: false }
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
