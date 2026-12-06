import { createElement as h, useEffect, useRef, useState } from "react"
import { injectRouterRecipes } from "../../ui/src/tokens.ts"

// Run 34 P1: the interaction recipes are one sheet per document, injected at
// module load, not per tab mount (F-34-10 keeps the per-mount token block for P5).
if (typeof document !== "undefined" && document.head !== null) {
  injectRouterRecipes(document)
}

declare const customElements: { get: (name: string) => unknown } | undefined

const uiTabsRegistered = typeof customElements !== "undefined" && customElements.get("ui-tabs") !== undefined
const uiPopoverRegistered = typeof customElements !== "undefined" && customElements.get("ui-popover") !== undefined

import { mountEffectPage, mountRouter } from "./mount.ts"
import { isTypingTarget } from "./keys.ts"
import {
  planDispose,
  planOverviewRefresh,
  planTabs,
  signatureForTab,
  signatureOf,
  type TabInputs,
  type TabRegistry
} from "./tab-mounts.ts"
import {
  classifyEvidence,
  emptyHint,
  evidenceStatusMessage,
  fetchEvidence,
  fetchHealth,
  type EvidencePagePayload,
  type EvidenceSurfaceState,
  type EvidenceTab
} from "./evidence-client.ts"
// The shell stylesheet: imported for its one-per-document injection (F-34-10).
import "./ShellCss.ts"
import { buildMismatchCopy, clientBuildId, compareBuildIds } from "./build-id.ts"
import { renderBuildMismatchBanner, type BuildMismatch } from "./build-mismatch.ts"
import {
  ActivityPage,
  ENGINE_REFRESH_EVENT,
  EnginePage,
  TelemetryPage,
  EvidenceNotice,
  EvidenceStatus,
  ModelsPage,
  RoutingPage
} from "../../ui/src/EvidencePages.ts"
import { SettingsPage, type SettingsDoc } from "../../ui/src/SettingsPages.ts"
import type {
  ActivityPayload,
  EnginePayload,
  ModelsPayload,
  RoutingPayload,
  TelemetryPayload
} from "../../domain/src/evidence.ts"

/**
 * Approved Router shell (R7e repair 3): seven tabs, read-only health status and
 * one mounted Effect UI page. React owns the tab row, the same-origin fetch,
 * the stale/offline/partial recovery states and the mount container; the pages
 * own their approved layout.
 */

type SettingsTab = "context" | "roles"
type ShellTab = "overview" | EvidenceTab | SettingsTab

/** The Context/Roles tab state: the served settings document, or a read error. */
type SettingsDocState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly doc: SettingsDoc }
  | { readonly status: "error"; readonly message: string }

type View =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly payload: EvidencePagePayload; readonly surface: EvidenceSurfaceState }
  | { readonly status: "empty"; readonly hint: string }
  | { readonly status: "error"; readonly message: string; readonly field?: string; readonly retryable: boolean }
  | { readonly status: "offline"; readonly payload: EvidencePagePayload | null }

/** Identity-stable placeholder so a tab that never loaded compares equal to itself. */
const LOADING_VIEW: View = { status: "loading" }

type TabDisposable = { dispose: () => Promise<void> }

/**
 * One wrapper per tab. The wrapper is the tab's slot in the panel: a tab
 * switch only toggles `hidden`, so the mounted Effect UI page keeps its Model.
 */
type TabContent = {
  readonly wrapper: HTMLDivElement
  mounted: Array<TabDisposable>
}

/** Dispose a wrapper's content but keep the wrapper element. */
const disposeContent = (content: TabContent) => {
  for (const mounted of content.mounted) void mounted.dispose()
  content.mounted = []
  content.wrapper.replaceChildren()
}

const TABS: ReadonlyArray<{ readonly id: ShellTab; readonly label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "models", label: "Models" },
  { id: "routing", label: "Routing" },
  { id: "activity", label: "Activity" },
  { id: "engine", label: "Engine" },
  { id: "context", label: "Context" },
  { id: "roles", label: "Roles" },
  { id: "telemetry", label: "Telemetry" }
]

const EMPTY_COPY: Record<EvidenceTab, string> = {
  models: "Start a model in the backend, then Refresh.",
  routing: "Enable Auto routing for this session, then send a message. Each decision is written to the ledger and kept across restarts.",
  activity: "Decisions appear here once routing records a request. History is persisted in the ledger file and survives restarts.",
  engine: "Choose an adapter, then test the connection.",
  telemetry: "Send a request through the router; every series is computed from the ledger and the request observations."
}

const OFFLINE_COPY: Record<EvidenceTab, readonly [string, string]> = {
  models: ["Local backend offline", "Policy only. Remote models still routable."],
  routing: ["No current decision", "Offline: routing falls back to remote. No edits."],
  activity: ["Ledger offline", "Cached rows stay visible, labelled offline."],
  engine: ["Backend unreachable", "Saved endpoint retained; routing policy untouched."],
  telemetry: ["Telemetry offline", "The series cannot be read; the last read is not faked."]
}

const clock = (iso: string | null | undefined): string => {
  if (iso === null || iso === undefined) return "—"
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(11, 16) : "—"
}

/**
 * Run 34 P3 (F-34-09): one frame for seven tabs. The shell no longer keeps a
 * parallel footer map; the page owns its own frame and its own footer slot, and
 * the frame's footer is actions-only (DEC-34-03). The shell only names the
 * variant the page renders with.
 */
// Activity is a six-column table; inside the 8/12 split column the fixed cells
// (612px) exceed the content column once the DSH sidebar is accounted for, and
// the flex request cell collapsed until its text stacked one glyph per line.
// Its canonical design is full-width, so it goes railless (closes F-27-01).
const variantFor = (tab: ShellTab): "railless" | "split" =>
  tab === "overview" || tab === "engine" || tab === "activity" || tab === "context" || tab === "roles" ? "railless" : "split"

const noticeFor = (
  tab: EvidenceTab,
  payload: EvidencePagePayload,
  surface: EvidenceSurfaceState
): { state: "stale" | "partial"; title: string; message: string } | null => {
  if (surface === "partial") {
    if (tab === "models") return { state: "partial", title: "Pool metrics missing", message: "Model list and policy loaded; per-model metrics are not captured." }
    // The Routing board has no notice band: missing adapter values already read as
    // em dashes in the ceiling and contract cards. Only staleness is worth a band.
    if (tab === "routing") return null
    if (tab === "activity") return { state: "partial", title: "Some rows lack adapter metrics", message: "Gaps are marked; values are never invented." }
    return { state: "partial", title: "Connection OK · models failed", message: "0 models discovered; the connection is saved." }
  }
  if (surface !== "stale") return null
  if (tab === "models") {
    return { state: "stale", title: `Snapshot ${clock(payload.evidence.telemetry.readAt)} · stale`, message: "Pool memory and KV may have moved. Refresh." }
  }
  if (tab === "routing") {
    const at = payload.kind === "routing" ? payload.view.current?.at ?? null : null
    return { state: "stale", title: `Decision ${clock(at)} · superseded`, message: "A newer call may be pending; showing the last decision." }
  }
  if (tab === "activity") {
    return { state: "stale", title: `Cached ledger · ${clock(payload.evidence.telemetry.readAt)}`, message: "New rows wait for refresh; filters, selection and pager still apply." }
  }
  return { state: "stale", title: `Health ${clock(payload.kind === "engine" ? payload.health.checkedAt : null)} · stale`, message: "Last health result shown with its timestamp." }
}

const pageFor = (tab: EvidenceTab, payload: EvidencePagePayload) => {
  if (tab === "models" && payload.kind === "models") {
    return { component: ModelsPage, props: { payload: payload as ModelsPayload } }
  }
  if (tab === "routing" && payload.kind === "routing") {
    return { component: RoutingPage, props: { payload: payload as RoutingPayload } }
  }
  if (tab === "activity" && payload.kind === "activity") {
    return { component: ActivityPage, props: { payload: payload as ActivityPayload } }
  }
  if (tab === "engine" && payload.kind === "engine") {
    return { component: EnginePage, props: { payload: payload as EnginePayload } }
  }
  if (tab === "telemetry" && payload.kind === "telemetry") {
    return { component: TelemetryPage, props: { payload: payload as TelemetryPayload } }
  }
  return null
}

const healthFor = (view: View | SettingsDocState, tab: ShellTab): { label: string; health: "ok" | "degraded" | "reading" } => {
  if (tab === "overview") return { label: "healthy", health: "ok" }
  if (view.status === "loading") return { label: "reading", health: "reading" }
  if (view.status === "offline") return { label: "offline", health: "degraded" }
  if (view.status === "error") return { label: "unreachable", health: "degraded" }
  return { label: "healthy", health: "ok" }
}

export const RouterPage = () => {
  const [tab, setTab] = useState<ShellTab>("overview")
  // One view per evidence tab: a tab switch must not overwrite the data of the
  // tab being hidden (the overview page watches its own inputs, not this).
  const [views, setViews] = useState<Partial<Record<EvidenceTab, View>>>({})
  // The Context/Roles tabs: the served settings document, or a read error.
  const [settingsDocs, setSettingsDocs] = useState<Partial<Record<SettingsTab, SettingsDocState>>>({})
  const [revision, setRevision] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null)
  const [models, setModels] = useState<{ provider: string; model: string; label: string }[]>([])
  const [policyError, setPolicyError] = useState<string | null>(null)
  // Run 29 (T-034): a read error for the Overview tab, distinct from
  // overview === null (the in-flight loading state). Cleared on success/retry.
  const [overviewError, setOverviewError] = useState<string | null>(null)
  // Whether the Overview chip editor is open, as the page announces it (Run 20).
  const [editorOpen, setEditorOpen] = useState(false)
  // Run 30 (DEC-30-04): a host/client build mismatch, detected once on mount.
  // null means match or unknown — the handshake fails open and shows no banner.
  const [buildMismatch, setBuildMismatch] = useState<BuildMismatch | null>(null)
  const host = useRef<HTMLDivElement | null>(null)
  const buildMismatchHost = useRef<HTMLDivElement | null>(null)
  const tabsRef = useRef<HTMLElement | null>(null)
  const popoverRef = useRef<HTMLElement | null>(null)
  const lastGood = useRef<Partial<Record<EvidenceTab, EvidencePagePayload>>>({})
  const tabMounts = useRef<Partial<Record<ShellTab, TabContent>>>({})
  const tabRegistry = useRef<TabRegistry>({})
  // The revision a tab's data was loaded at. A tab loads on first activation
  // and after Refresh, never merely because it became active again: every
  // response carries a fresh fetchedAt stamp, so a redundant read would look
  // like changed data and remount the tab.
  const fetchedRevision = useRef<Partial<Record<ShellTab, number>>>({})
  // The overview payload last delivered to the mounted page (Run 20, R-20-01).
  const lastOverviewPayload = useRef<string | null>(null)
  // The overview remount knob, bumped when a fresh payload arrives with no
  // editor open (Run 20, R-20-01).
  const overviewMountKey = useRef(0)
  const viewFor = (id: ShellTab): View | SettingsDocState => {
    if (id === "context" || id === "roles") return settingsDocs[id] ?? { status: "loading" }
    if (id === "overview") return LOADING_VIEW
    return views[id] ?? LOADING_VIEW
  }

  // Run 30 (R-30-02): compare the stamped client build id against the host's
  // reported build id exactly once on mount. A mismatch renders a persistent
  // banner and warns; a missing id on either side, an equal id, or a failed
  // fetch fails open (no banner, no warning) — DEC-30-02.
  useEffect(() => {
    let cancelled = false
    fetchHealth()
      .then((result) => {
        if (cancelled) return
        if (!result.ok) return
        if (compareBuildIds(result.health.buildId, clientBuildId) !== "mismatch") return
        const hostId = result.health.buildId as string
        console.warn(buildMismatchCopy(hostId, clientBuildId))
        setBuildMismatch({ hostId, clientId: clientBuildId })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Populate the banner host only while the ids differ; clear it otherwise.
  useEffect(() => {
    const hostEl = buildMismatchHost.current
    if (hostEl === null) return
    hostEl.replaceChildren()
    if (buildMismatch === null) return
    const banner = renderBuildMismatchBanner(buildMismatch.hostId, buildMismatch.clientId, hostEl.ownerDocument)
    if (banner !== null) hostEl.append(banner)
  }, [buildMismatch])

  useEffect(() => {
    const el = tabsRef.current
    if (el === null) return
    const onValueChange = (event: Event) => {
      const v = (event as { detail?: { value?: string } })?.detail?.value
      if (v !== undefined) setTab(v as ShellTab)
    }
    el.addEventListener("valuechange", onValueChange)
    return () => el.removeEventListener("valuechange", onValueChange)
  }, [])

  useEffect(() => {
    const el = popoverRef.current
    if (el === null) return
    const onOpenChange = (event: Event) => {
      const v = (event as { detail?: { value?: boolean } })?.detail?.value; if (v !== undefined) setSettingsOpen(v)
    }
    el.addEventListener("openchange", onOpenChange)
    return () => el.removeEventListener("openchange", onOpenChange)
  }, [])

  useEffect(() => {
    if (tab === "overview") return
    if (tab === "context" || tab === "roles") return
    if (fetchedRevision.current[tab] === revision) return
    const controller = new AbortController()
    const evidenceTab: EvidenceTab = tab
    const write = (next: View) => setViews((current) => ({ ...current, [evidenceTab]: next }))
    write(LOADING_VIEW)
    fetchEvidence(evidenceTab, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        fetchedRevision.current[evidenceTab] = revision
        if (!result.ok) {
          if (result.status === null) {
            write({ status: "offline", payload: lastGood.current[evidenceTab] ?? null })
          } else {
            write({
              status: "error",
              message: result.message,
              retryable: result.retryable,
              ...(result.field === undefined ? {} : { field: result.field })
            })
          }
          return
        }
        lastGood.current[evidenceTab] = result.payload
        const surface = classifyEvidence(evidenceTab, result.payload, Date.now())
        if (surface === "empty") {
          write({ status: "empty", hint: emptyHint(evidenceTab, result.payload) })
          return
        }
        write({ status: "ready", payload: result.payload, surface })
      })
      .catch(() => {
        if (controller.signal.aborted) return
        fetchedRevision.current[evidenceTab] = revision
        write({ status: "offline", payload: lastGood.current[evidenceTab] ?? null })
      })
    return () => controller.abort()
  }, [tab, revision])

  // Context/Roles tabs load the served settings document on first activation
  // and after Refresh, then mount the page from it.
  useEffect(() => {
    if (tab !== "context" && tab !== "roles") return
    if (fetchedRevision.current[tab] === revision) return
    let cancelled = false
    const target = tab
    setSettingsDocs((current) => ({ ...current, [target]: { status: "loading" } }))
    fetch("/api/router/settings/pages", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json" }
    })
      .then((response) => {
        if (!response.ok) return Promise.reject(new Error(String(response.status)))
        return response.json()
      })
      .then((data: SettingsDoc) => {
        if (cancelled) return
        fetchedRevision.current[target] = revision
        setSettingsDocs((current) => ({ ...current, [target]: { status: "ready", doc: data } }))
      })
      .catch(() => {
        if (cancelled) return
        fetchedRevision.current[target] = revision
        setSettingsDocs((current) => ({ ...current, [target]: { status: "error", message: "Could not load the settings document from the host" } }))
      })
    return () => {
      cancelled = true
    }
  }, [tab, revision])

  useEffect(() => {
    if (tab !== "overview") return
    if (fetchedRevision.current.overview === revision) return
    let cancelled = false
    // Mark the revision only once both reads settled, so a switch made
    // mid-flight leaves the tab to retry when it is next shown.
    let pending = 2
    const settled = () => {
      if (cancelled) return
      pending -= 1
      if (pending === 0) fetchedRevision.current.overview = revision
    }
    // error → loading on Retry (SM3): clear any prior read error before re-reading.
    setOverviewError(null)
    fetch("/api/router/overview", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json" }
    })
      .then(async (response): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number }> => {
        if (!response.ok) return { ok: false, status: response.status }
        return { ok: true, data: (await response.json()) as Record<string, unknown> }
      })
      .then((result) => {
        if (cancelled) return
        if (result.ok) {
          setOverview(result.data)
          setOverviewError(null)
          setPolicyError(null)
        } else {
          setOverviewError(evidenceStatusMessage(result.status))
        }
        settled()
      })
      .catch(() => {
        if (cancelled) return
        setOverviewError("Cannot reach the router host.")
        settled()
      })
    fetch("/api/router/models", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json" }
    })
      .then((response) => response.json())
      .then((data: { view?: { remoteModels?: { provider: string; model: string; label?: string }[] } }) => {
        if (cancelled) return
        // The main model is remote; the picker lists only runtime-discovered remote
        // models so it can write provider+model+label (R-23-03).
        const refs = (data.view?.remoteModels ?? []).map((entry) => ({
          provider: entry.provider,
          model: entry.model,
          label: typeof entry.label === "string" && entry.label.length > 0 ? entry.label : entry.model
        }))
        setModels(refs)
        settled()
      })
      .catch(() => {
        if (cancelled) return
        setModels([])
        settled()
      })
    return () => {
      cancelled = true
    }
  }, [tab, revision])

  useEffect(() => {
    const element = host.current
    if (element === null) return
    const doc = element.ownerDocument
    const mounts = tabMounts.current

    const ensureWrapper = (id: ShellTab): TabContent => {
      const existing = mounts[id]
      if (existing !== undefined && existing.wrapper.isConnected) return existing
      const wrapper = doc.createElement("div")
      wrapper.setAttribute("data-router-tab", id)
      element.append(wrapper)
      const content: TabContent = { wrapper, mounted: [] }
      mounts[id] = content
      return content
    }

    const mount = (content: TabContent, component: unknown, props: unknown) => {
      const node = doc.createElement("div")
      content.wrapper.append(node)
      content.mounted.push(mountEffectPage(component, props, node))
    }

    const show = (content: TabContent) => {
      content.wrapper.hidden = false
      content.wrapper.style.display = ""
    }

    const hide = (content: TabContent) => {
      content.wrapper.hidden = true
      content.wrapper.style.display = "none"
    }

    // Fill an active wrapper. The notices and the page composition are the
    // approved ones from before; the wrapper is the only per-tab addition.
    const fill = (content: TabContent, id: ShellTab) => {
      if (id === "context" || id === "roles") {
        const state = settingsDocs[id] ?? { status: "loading" as const }
        if (state.status === "ready") {
          const servedDoc = state.doc as SettingsDoc & { windowTokens?: unknown; effective?: unknown }
          const windowTokens = typeof servedDoc.windowTokens === "number" ? servedDoc.windowTokens : null
          // Run 35 R-35-04: the host resolves what the pruner, the tool subset and
          // the summariser actually do; the page must render that, not a client
          // mirror of the same rules. The mirror stays only as the fallback for an
          // older host that sends no block.
          const effective = typeof servedDoc.effective === "object" && servedDoc.effective !== null ? servedDoc.effective : undefined
          // Run 34 P3 (F-34-09): the page renders its own PageFrame, so it
          // mounts straight into the tab wrapper like the other five tabs.
          mount(content, SettingsPage, { doc: state.doc, page: id, windowTokens, effective })
        } else if (state.status === "error") {
          mount(content, EvidenceStatus, { tab: id, state: "error", message: state.message, retryable: true, variant: variantFor(id) })
        } else {
          mount(content, EvidenceStatus, { tab: id, state: "loading", message: "", variant: variantFor(id) })
        }
        return
      }
      if (id === "overview") {
        if (overviewError !== null) {
          mount(content, EvidenceStatus, { tab: "overview", state: "error", message: overviewError, retryable: true, variant: "railless" })
        } else if (overview === null) {
          // Initial in-flight read renders the shared loading state, not a raw text node.
          mount(content, EvidenceStatus, { tab: "overview", state: "loading", message: "", variant: "railless" })
        } else {
          const node = doc.createElement("div")
          content.wrapper.append(node)
          content.mounted.push(mountRouter(node, overview, { models, policyError, buildMismatch: buildMismatch !== null }))
        }
        return
      }
      const variant = variantFor(id)
      const view = views[id] ?? LOADING_VIEW
      if (view.status === "ready") {
        const notice = noticeFor(id, view.payload, view.surface)
        if (notice !== null) mount(content, EvidenceNotice, notice)
        const page = pageFor(id, view.payload)
        if (page !== null) mount(content, page.component, page.props)
      } else if (view.status === "empty") {
        mount(content, EvidenceStatus, { tab: id, state: "empty", message: EMPTY_COPY[id], hint: view.hint, variant })
      } else if (view.status === "error") {
        mount(content, EvidenceStatus, {
          tab: id,
          state: "error",
          message: view.message,
          retryable: view.retryable,
          ...(view.field === undefined ? {} : { field: view.field }),
          variant
        })
      } else if (view.status === "offline") {
        const [title, message] = OFFLINE_COPY[id]
        mount(content, EvidenceNotice, { state: "offline", title, message })
        if (view.payload !== null) {
          const page = pageFor(id, view.payload)
          if (page !== null) mount(content, page.component, page.props)
        } else {
          mount(content, EvidenceStatus, { tab: id, state: "error", message, variant })
        }
      } else {
        mount(content, EvidenceStatus, { tab: id, state: "loading", message: "", variant })
      }
    }

    // The rule lives in ./tab-mounts.ts so it is testable without React: a tab
    // loads on first activation, is activated when its signature is unchanged,
    // and is disposed and mounted again only when its own data changed.
    // The remount/dispatch keys off the same {overview, models, policyError}
    // triple the mount receives, so a models/policyError-only change also
    // remounts (no editor) or re-renders (editor open), and the two fetch halves
    // cannot leave a stale sibling behind (Run 20, B2). No editor open bumps the
    // mount key before planTabs so the remount uses the new key; an editor open
    // sets a flag delivered after the loop.
    let deliverOverview = false
    if (tab === "overview" && overview !== null) {
      const payloadKey = signatureOf({ overview, models, policyError, buildMismatch: buildMismatch !== null })
      const decision = planOverviewRefresh(lastOverviewPayload.current, payloadKey, editorOpen)
      if (decision.bumpKey || decision.deliverEvent) lastOverviewPayload.current = payloadKey
      if (decision.bumpKey) overviewMountKey.current += 1
      if (decision.deliverEvent) deliverOverview = true
    }
    const inputs: TabInputs = {
      revision,
      view: tab === "overview" ? LOADING_VIEW : tab === "context" || tab === "roles" ? settingsDocs[tab] ?? { status: "loading" } : views[tab] ?? LOADING_VIEW,
      overview,
      models,
      policyError,
      overviewError,
      mountKey: overviewMountKey.current
    }
    const plan = planTabs(tabRegistry.current, tab, signatureForTab(tab, inputs))
    tabRegistry.current = plan.registry

    for (const action of plan.actions) {
      const id = action.id as ShellTab
      if (action.kind === "hide") {
        // A tab switch hides the inactive tab; its page stays mounted.
        const content = mounts[id]
        if (content !== undefined) hide(content)
      } else if (action.kind === "dispose") {
        const content = mounts[id]
        if (content !== undefined) disposeContent(content)
      } else if (action.kind === "activate") {
        const content = mounts[id]
        if (content !== undefined && content.wrapper.isConnected) show(content)
        else {
          const created = ensureWrapper(id)
          show(created)
          fill(created, id)
        }
      } else {
        const content = ensureWrapper(id)
        show(content)
        fill(content, id)
      }
    }

    // A Refresh that changed the payload reaches the already-mounted page as a
    // document event it subscribes to (Run 20, R-20-01): the page's root props are
    // fixed at mount, so a re-render is delivered by message instead of a remount,
    // which keeps an open editor and its draft.
    if (deliverOverview) {
      const CustomEventCtor = (globalThis as { CustomEvent?: new (type: string, init?: { detail?: unknown }) => Event }).CustomEvent
      if (CustomEventCtor !== undefined) {
        doc.dispatchEvent(
          new CustomEventCtor("router:overview-refreshed", { detail: { overview, models, policyError, buildMismatch: buildMismatch !== null } })
        )
      }
    }
  }, [tab, views, settingsDocs, revision, overview, models, policyError, overviewError, editorOpen, buildMismatch])

  // The tab content outlives tab switches; it is disposed only when this page
  // unmounts (or the app tears the shell down).
  useEffect(() => {
    return () => {
      const disposal = planDispose(tabRegistry.current)
      tabRegistry.current = disposal.registry
      for (const action of disposal.actions) {
        const content = tabMounts.current[action.id as ShellTab]
        if (content === undefined) continue
        disposeContent(content)
        content.wrapper.remove()
      }
      tabMounts.current = {}
    }
  }, [])

  useEffect(() => {
    if (!settingsOpen) return
    const onKeyDown = (event: { key: string }) => {
      if (event.key === "Escape") setSettingsOpen(false)
    }
    const globalWindow = globalThis.window
    globalWindow?.addEventListener("keydown", onKeyDown)
    return () => globalWindow?.removeEventListener("keydown", onKeyDown)
  }, [settingsOpen])

  // "Open Overview" from Settings: switch the open Router panel to Overview.
  useEffect(() => {
    const onOpen = () => setTab("overview")
    const globalWindow = globalThis.window
    globalWindow?.addEventListener("router:open-overview", onOpen)
    return () => globalWindow?.removeEventListener("router:open-overview", onOpen)
  }, [])

  // S1 keyboard: Cmd/Ctrl+R focuses the Router overview; 1-7 switch tabs.
  useEffect(() => {
    const onKeyDown = (event: {
      key: string
      metaKey?: boolean
      ctrlKey?: boolean
      preventDefault?: () => void
      target?: EventTarget | null
    }) => {
      if (isTypingTarget(event.target ?? null)) return
      if ((event.metaKey === true || event.ctrlKey === true) && (event.key === "r" || event.key === "R")) {
        event.preventDefault?.()
        setTab("overview")
        return
      }
      if (/^[1-7]$/.test(event.key)) {
        const entry = TABS[Number(event.key) - 1]
        if (entry !== undefined) setTab(entry.id)
      }
    }
    const globalWindow = globalThis.window
    globalWindow?.addEventListener("keydown", onKeyDown)
    return () => globalWindow?.removeEventListener("keydown", onKeyDown)
  }, [])

  const retry = () => setRevision((value) => value + 1)

  // The Engine page fires a typed event when a save or probe settles; the shell
  // refetches evidence then, instead of guessing with a timer.
  useEffect(() => {
    const onEngineRefresh = () => setRevision((value) => value + 1)
    const globalWindow = globalThis.window
    globalWindow?.addEventListener(ENGINE_REFRESH_EVENT, onEngineRefresh)
    return () => globalWindow?.removeEventListener(ENGINE_REFRESH_EVENT, onEngineRefresh)
  }, [])

  // The page announces whether an editor is open, so the shell can remount (no
  // editor) or deliver an in-place refresh event (editor open) on Refresh.
  // Run 34 P3: the kit Popover owns Escape, outside press and focus return, so
  // the shell's router:close-editor dispatch and router:editor-closed listener
  // have no producer or consumer left and are deleted. router:editor-state is
  // the one live channel.
  useEffect(() => {
    type AnyEvent = { detail?: { open?: boolean } }
    const scope = globalThis as {
      document?: {
        addEventListener?: (type: string, handler: (event: AnyEvent) => void) => void
        removeEventListener?: (type: string, handler: (event: AnyEvent) => void) => void
      }
    }
    const doc = scope.document
    if (typeof doc?.addEventListener !== "function") return
    const onEditorState = (event: AnyEvent) => {
      const open = event.detail?.open
      if (typeof open === "boolean") setEditorOpen(open)
    }
    doc.addEventListener("router:editor-state", onEditorState)
    return () => doc.removeEventListener?.("router:editor-state", onEditorState)
  }, [])

  const onClick = (event: { target: EventTarget | null }) => {
    const target = event.target as HTMLElement | null
    if (target === null) return
    if (!uiPopoverRegistered) {
      if (target.closest("[data-router-settings-panel]") === null && target.closest("[data-router-settings-toggle]") === null) {
        setSettingsOpen(false)
      }
    }
    if (target.closest("[data-router-reload]") !== null) {
      const scope = globalThis as { location?: { reload?: () => void } }
      scope.location?.reload?.()
      return
    }
    if (target.closest("[data-router-retry]") !== null) {
      retry()
      return
    }
    if (target.closest("[data-router-open-engine]") !== null) {
      setTab("engine")
      retry()
      return
    }
  }

  const health = healthFor(tab === "overview" ? LOADING_VIEW : viewFor(tab), tab)
  return h(
    "div",
    { "data-router-shell": "", style: { position: "relative" }, onClick },
    h("div", { ref: buildMismatchHost, "data-router-build-mismatch-host": "" }),
    uiTabsRegistered
      ? h(
          "ui-tabs",
          {
            ref: tabsRef,
            "data-router-shell-tabs": "",
            value: tab
          },
          h(
            "ui-tabs-list",
            { className: "router-shell-tabbar", role: "tablist", "aria-label": "Router views" },
            ...TABS.map((entry) =>
              h(
                "ui-tabs-tab",
                { key: entry.id, value: entry.id, "data-router-shell-tab": "" },
                h(
                  "button",
                  {
                    type: "button",
                    "data-active": String(tab === entry.id),
                    className: "router-shell-tab",
                    onClick: () => setTab(entry.id)
                  },
                  entry.label
                )
              )
            ),
            // P8 (ui-review blocker 2): the status and the actions are one group.
            // At 1440 it sits on the tab line; below 760 the CSS gives it its own
            // 44px row (16XM-0), so the composition changes without a second DOM.
            h(
              "span",
              { className: "router-shell-meta" },
              h(
                "span",
                { className: "router-shell-status", "data-health": health.health },
                h("span", { className: "router-shell-dot", "aria-hidden": true }),
                health.label
              ),
              h(
                "span",
                { className: "router-shell-actions" },
                h(
                  "button",
                  {
                    type: "button",
                    className: "router-shell-action",
                    "aria-label": "Refresh evidence",
                    onClick: retry
                  },
                  "Refresh"
                ),
                uiPopoverRegistered
                  ? h(
                      "ui-popover",
                      { ref: popoverRef },
                      h(
                        "ui-popover-trigger",
                        null,
                        h(
                          "button",
                          {
                            type: "button",
                            className: "router-shell-action router-shell-gear",
                            "aria-label": "Router settings",
                            "data-router-settings-toggle": ""
                          },
                          "⚙"
                        )
                      ),
                      h(
                        "ui-popover-content",
                        { class: "router-shell-settings", role: "dialog", "aria-label": "Router settings", "data-router-settings-panel": "" },
                        h("div", { className: "router-shell-settings-title" }, "Router settings"),
                        h(
                          "div",
                          { className: "router-shell-settings-text" },
                          "Policy stays on Overview. Adapter configuration lives on Engine. DSH Settings → Router holds the remaining defaults."
                        ),
                        h(
                          "button",
                          {
                            type: "button",
                            className: "router-shell-settings-action",
                            "data-router-open-engine": ""
                          },
                          "Open Engine"
                        )
                      )
                    )
                  : h(
                      "button",
                      {
                        type: "button",
                        className: "router-shell-action router-shell-gear",
                        "aria-label": "Router settings",
                        "aria-expanded": settingsOpen,
                        "data-router-settings-toggle": "",
                        onClick: () => setSettingsOpen((open) => !open)
                      },
                      "⚙"
                    )
              )
            )
          ),
        h("ui-tabs-panel", { ref: host, value: tab, "data-router-content": "" })
        )
      : h(
          "nav",
          { className: "router-shell-tabbar", role: "tablist", "aria-label": "Router views" },
          ...TABS.map((entry) =>
            h(
              "button",
              {
                key: entry.id,
                type: "button",
                role: "tab",
                "aria-selected": tab === entry.id,
                "data-active": String(tab === entry.id),
                className: "router-shell-tab",
                onClick: () => setTab(entry.id)
              },
              entry.label
            )
          ),
          // P8 (ui-review blocker 2): one status/actions group, same as the
          // ui-tabs branch above; the 760 block owns the 44px row.
          h(
            "span",
            { className: "router-shell-meta" },
            h(
              "span",
              { className: "router-shell-status", "data-health": health.health },
              h("span", { className: "router-shell-dot", "aria-hidden": true }),
              health.label
            ),
            h(
              "span",
              { className: "router-shell-actions" },
              h(
                "button",
                {
                  type: "button",
                  className: "router-shell-action",
                  "aria-label": "Refresh evidence",
                  onClick: retry
                },
                "Refresh"
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "router-shell-action router-shell-gear",
                  "aria-label": "Router settings",
                  "aria-expanded": settingsOpen,
                  "data-router-settings-toggle": "",
                  onClick: () => setSettingsOpen((open) => !open)
                },
                "⚙"
              )
            )
          )
        ),
    !uiTabsRegistered
      ? h("div", { ref: host, role: "tabpanel", "aria-label": tab, "data-router-content": "" })
      : null
  )
}