import { createElement as h, useEffect, useRef, useState } from "react"
import { injectRouterRecipes, RouterTokensCss } from "../../ui/src/tokens.ts"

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
import { buildMismatchCopy, clientBuildId, compareBuildIds } from "./build-id.ts"
import { renderBuildMismatchBanner, type BuildMismatch } from "./build-mismatch.ts"
import {
  ActivityPage,
  ENGINE_REFRESH_EVENT,
  EnginePage,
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
  RoutingPayload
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
  { id: "roles", label: "Roles" }
]

const EMPTY_COPY: Record<EvidenceTab, string> = {
  models: "Start a model in the backend, then Refresh.",
  routing: "Enable Auto routing for this session, then send a message. Each decision is written to the ledger and kept across restarts.",
  activity: "Decisions appear here once routing records a request. History is persisted in the ledger file and survives restarts.",
  engine: "Choose an adapter, then test the connection."
}

const OFFLINE_COPY: Record<EvidenceTab, readonly [string, string]> = {
  models: ["Local backend offline", "Policy only. Remote models still routable."],
  routing: ["No current decision", "Offline: routing falls back to remote. No edits."],
  activity: ["Ledger offline", "Cached rows stay visible, labelled offline."],
  engine: ["Backend unreachable", "Saved endpoint retained; routing policy untouched."]
}

const clock = (iso: string | null | undefined): string => {
  if (iso === null || iso === undefined) return "—"
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(11, 16) : "—"
}

/**
 * Run 29 (DEC-29-06 / F-29-V3): a state keeps the frame shape of the tab it
 * replaces — the same variant and the same live footer. The pages own their
 * footer, so this mirrors their computation from the last good payload; before
 * the first read it falls back to the placeholder footer the state used to
 * hardcode.
 */
// Activity is a six-column table; inside the 8/12 split column the fixed cells
// (612px) exceed the content column once the DSH sidebar is accounted for, and
// the flex request cell collapsed until its text stacked one glyph per line.
// Its canonical design is full-width, so it goes railless (closes F-27-01).
const variantFor = (tab: ShellTab): "railless" | "split" =>
  tab === "overview" || tab === "engine" || tab === "activity" || tab === "context" || tab === "roles" ? "railless" : "split"

const frameFor = (tab: ShellTab, payload: EvidencePagePayload | null): { variant: "railless" | "split"; footer: { left: string; right: string } } => {
  const right = "read-only · seven tabs"
  if (tab === "context" || tab === "roles") return { variant: "railless", footer: { left: "router settings", right: "seven tabs" } }
  if (tab === "overview") return { variant: "railless", footer: { left: "router policy", right } }
  if (payload !== null && payload.kind === "engine") {
    return { variant: "railless", footer: { left: `snapshot ${clock(payload.evidence.telemetry.readAt)} · local backend ${payload.adapter.label} ${payload.adapter.version}`, right } }
  }
  if (payload !== null) {
    return { variant: variantFor(tab), footer: { left: `snapshot ${clock(payload.evidence.telemetry.readAt)} · policy r${payload.evidence.policy.rev}`, right } }
  }
  return { variant: variantFor(tab), footer: { left: "snapshot — · policy —", right } }
}

const noticeFor = (
  tab: EvidenceTab,
  payload: EvidencePagePayload,
  surface: EvidenceSurfaceState
): { state: "stale" | "partial"; title: string; message: string } | null => {
  if (surface === "partial") {
    if (tab === "models") return { state: "partial", title: "Pool metrics missing", message: "Model list and policy loaded; per-model metrics are not captured." }
    if (tab === "routing") return { state: "partial", title: "Adapter metrics unavailable", message: "Gates and decisions render; adapter metrics are missing." }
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
  return null
}

const ShellCss = `
[data-router-shell] { min-height: 100vh; background: var(--bg); color: var(--ink); font-family: var(--font-prose); }
/* ui-tabs-list is a vendor element: its part styles are inline, so the layout
   rule needs !important to win against them. */
[data-router-shell] .router-shell-tabbar, [data-router-shell] ui-tabs-list { display: flex !important; align-items: end !important; gap: 24px !important; height: 44px; padding: 0 32px; box-sizing: border-box; border-bottom: 1px solid var(--line); }
[data-router-shell] .router-shell-tab { font-family: var(--font-ui); font-size: var(--type-small-size); line-height: var(--type-small-line); color: var(--muted-label); background: transparent; border: 0; border-bottom: 2px solid transparent; padding: 0 0 12px; margin-bottom: -4px; cursor: pointer; white-space: nowrap; }
[data-router-shell] .router-shell-tab[data-active="true"] { color: var(--ink); font-weight: 500; border-bottom-color: var(--ink); }
[data-router-shell] .router-shell-status { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-family: var(--font-mono); font-size: var(--type-mono-meta-size); line-height: var(--type-mono-meta-line); color: var(--dim); padding-bottom: 12px; white-space: nowrap; }
[data-router-shell] .router-shell-status[data-health="degraded"] { color: var(--danger); }
[data-router-shell] .router-shell-actions { display: inline-flex; align-items: center; gap: 8px; padding-bottom: 6px; margin-left: 4px; }
[data-router-shell] .router-shell-action { font-family: var(--font-ui); font-size: var(--type-meta-size); line-height: var(--type-meta-line); color: var(--muted-label); background: transparent; border: 1px solid var(--stroke); border-radius: var(--radius-input); padding: 4px 8px; cursor: pointer; white-space: nowrap; min-height: 28px; transition: opacity 120ms ease-out, transform 120ms ease-out; }
[data-router-shell] .router-shell-action:hover { color: var(--ink); border-color: var(--stroke); }
/* One focus language for the whole page (Run 17, R-17-01). The shell controls
   had a ring, but every UI SDK part rendered inside the shell and every editor
   control either fell back to the browser/vendor ring or had none. One grouped
   rule covers them all so keyboard focus always looks identical. */
[data-router-shell] .router-shell-action:focus-visible,
[data-router-shell] .router-shell-tab:focus-visible,
[data-router-shell] ui-select-trigger > button:focus-visible,
[data-router-shell] ui-tabs-tab > button:focus-visible,
[data-router-shell] .router-chip:focus-visible,
[data-router-shell] .router-button:focus-visible,
[data-router-shell] .router-pager button:focus-visible,
[data-router-shell] .router-pager a:focus-visible,
[data-router-shell] .router-export:focus-visible,
[data-router-shell] .router-input:focus-visible,
[data-router-shell] .router-model-button:focus-visible,
[data-router-shell] .router-editor-popover button:focus-visible,
[data-router-shell] .router-editor-popover input[type="range"]:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}
[data-router-shell] .router-shell-gear { font-size: var(--type-body-size); line-height: var(--type-body-line); padding: 2px 8px; min-width: 28px; }
[data-router-shell] .router-shell-settings { position: absolute; right: 32px; top: 52px; z-index: 20; width: 300px; display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; background: var(--bg); border: 1px solid var(--stroke); border-radius: var(--radius-popover); box-shadow: 0 18px 44px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06); }
[data-router-shell] .router-shell-settings-title { font-family: var(--font-ui); font-size: var(--type-small-size); line-height: var(--type-small-line); font-weight: 500; color: var(--ink); }
[data-router-shell] .router-shell-settings-text { font-family: var(--font-ui); font-size: var(--type-small-size); line-height: var(--type-small-line); color: var(--muted-label-2); }
[data-router-shell] .router-shell-settings-action { align-self: flex-start; font-family: var(--font-ui); font-size: var(--type-small-size); line-height: var(--type-small-line); color: var(--ink); background: var(--bg); border: 1px solid var(--stroke); border-radius: var(--radius-input); padding: 4px 8px; cursor: pointer; }
[data-router-shell] .router-shell-dot { width: 6px; height: 6px; border-radius: var(--radius-round); background: var(--ink); }
[data-router-shell] [data-router-content] { min-height: 60vh; }
/* The Context/Roles pages have no PageFrame of their own; the host node
   carries the canonical frame gutters so their content starts 32px inside
   the panel like every other tab, 20px under 760 (matches .page-frame). */
[data-router-shell] .router-settings-host { width: 100%; max-width: 1180px; margin: 0 auto; padding: 32px; box-sizing: border-box; }
@media (max-width: 760px) {
  [data-router-shell] .router-settings-host { padding: 20px; }
  [data-router-shell] .router-shell-tabbar, [data-router-shell] ui-tabs-list { height: auto !important; min-height: 44px; padding: 0 20px !important; gap: 12px !important; flex-wrap: wrap !important; }
  [data-router-shell] .router-shell-tab { font-size: var(--type-small-size); line-height: var(--type-small-line); padding-bottom: 8px; }
  [data-router-shell] .router-shell-status { font-size: var(--type-mono-meta-size); padding-bottom: 8px; }
  [data-router-shell] .router-shell-actions { padding-bottom: 4px; gap: 6px; }
  [data-router-shell] .router-shell-action { font-size: var(--type-meta-size); padding: 4px 6px; }
  [data-router-shell] .router-shell-settings { right: 20px; top: 60px; width: calc(100vw - 40px); max-width: 300px; }
}
@media (prefers-reduced-motion: reduce) {
  [data-router-shell] .router-shell-action { transition: none; }
}
`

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
        const frame = frameFor(id, null)
        const state = settingsDocs[id] ?? { status: "loading" as const }
        if (state.status === "ready") {
          const servedDoc = state.doc as SettingsDoc & { windowTokens?: unknown }
          const windowTokens = typeof servedDoc.windowTokens === "number" ? servedDoc.windowTokens : null
          // SettingsPage carries no frame; the shell hosts it with the canonical
          // PageFrame gutters (.router-settings-host) so it aligns with the other
          // tabs instead of sitting flush on the sidebar divider.
          const node = doc.createElement("div")
          node.className = "router-settings-host"
          content.wrapper.append(node)
          content.mounted.push(mountEffectPage(SettingsPage, { doc: state.doc, page: id, windowTokens }, node))
        } else if (state.status === "error") {
          mount(content, EvidenceStatus, { tab: id, state: "error", message: state.message, retryable: true, ...frame })
        } else {
          mount(content, EvidenceStatus, { tab: id, state: "loading", message: "", ...frame })
        }
        return
      }
      if (id === "overview") {
        const frame = frameFor("overview", null)
        if (overviewError !== null) {
          mount(content, EvidenceStatus, { tab: "overview", state: "error", message: overviewError, retryable: true, ...frame })
        } else if (overview === null) {
          // Initial in-flight read renders the shared loading state, not a raw text node.
          mount(content, EvidenceStatus, { tab: "overview", state: "loading", message: "", ...frame })
        } else {
          const node = doc.createElement("div")
          content.wrapper.append(node)
          content.mounted.push(mountRouter(node, overview, { models, policyError, buildMismatch: buildMismatch !== null }))
        }
        return
      }
      const frame = frameFor(id, lastGood.current[id] ?? null)
      const view = views[id] ?? LOADING_VIEW
      if (view.status === "ready") {
        const notice = noticeFor(id, view.payload, view.surface)
        if (notice !== null) mount(content, EvidenceNotice, notice)
        const page = pageFor(id, view.payload)
        if (page !== null) mount(content, page.component, page.props)
      } else if (view.status === "empty") {
        mount(content, EvidenceStatus, { tab: id, state: "empty", message: EMPTY_COPY[id], hint: view.hint, ...frame })
      } else if (view.status === "error") {
        mount(content, EvidenceStatus, {
          tab: id,
          state: "error",
          message: view.message,
          retryable: view.retryable,
          ...(view.field === undefined ? {} : { field: view.field }),
          ...frame
        })
      } else if (view.status === "offline") {
        const [title, message] = OFFLINE_COPY[id]
        mount(content, EvidenceNotice, { state: "offline", title, message })
        if (view.payload !== null) {
          const page = pageFor(id, view.payload)
          if (page !== null) mount(content, page.component, page.props)
        } else {
          mount(content, EvidenceStatus, { tab: id, state: "error", message, ...frame })
        }
      } else {
        mount(content, EvidenceStatus, { tab: id, state: "loading", message: "", ...frame })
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

  // A click anywhere outside the chip editor closes it (Run 17, R-17-04). The
  // editor's state lives in the Effect UI page, so the shell signals it by a
  // document event; a document listener is needed because the DSH sidebar sits
  // outside [data-router-shell], where the shell's own onClick never fires.
  useEffect(() => {
    type AnyEvent = { target?: EventTarget | null; detail?: { key?: string; open?: boolean } }
    const scope = globalThis as {
      document?: {
        addEventListener?: (type: string, handler: (event: AnyEvent) => void) => void
        removeEventListener?: (type: string, handler: (event: AnyEvent) => void) => void
        dispatchEvent?: (event: unknown) => boolean
        querySelector?: (selector: string) => { focus?: () => void } | null
      }
      CustomEvent?: new (type: string) => unknown
    }
    const doc = scope.document
    const CustomEventCtor = scope.CustomEvent
    if (typeof doc?.addEventListener !== "function" || CustomEventCtor === undefined) return
    const onDocumentClick = (event: AnyEvent) => {
      const target = event.target as { closest?: (selector: string) => unknown } | null
      if (target === null || typeof target.closest !== "function") return
      if (target.closest("[data-router-editor]") !== null) return
      if (target.closest(".router-chip") !== null) return
      // The shell's own chrome (Refresh, the gear, the tab row) is navigation,
      // not a dismissal of the editor: a refresh must not discard an open draft
      // (Run 20, R-20-01).
      if (target.closest(".router-shell-actions") !== null) return
      if (target.closest(".router-shell-tabbar") !== null) return
      if (target.closest("[data-router-settings-panel]") !== null) return
      doc.dispatchEvent?.(new CustomEventCtor("router:close-editor"))
    }
    // The page announces a closed editor with the chip that opened it; the shell
    // owns the document, so it restores focus (Run 17, F-17-01). A page-local
    // Html.ref does not resolve for a chip rendered inside an array, which is
    // why HtmlCommand.focus could not do this from the page.
    const onEditorClosed = (event: AnyEvent) => {
      const key = event.detail?.key
      if (typeof key !== "string" || key.length === 0) return
      const target = doc.querySelector?.(`[data-router-shell] [aria-label="Edit ${key}"]`) as { focus?: () => void } | null
      target?.focus?.()
    }
    // The page announces whether an editor is open, so the shell can remount
    // (no editor) or deliver an in-place refresh event (editor open) on Refresh.
    const onEditorState = (event: AnyEvent) => {
      const open = event.detail?.open
      if (typeof open === "boolean") setEditorOpen(open)
    }
    doc.addEventListener("click", onDocumentClick)
    doc.addEventListener("router:editor-closed", onEditorClosed)
    doc.addEventListener("router:editor-state", onEditorState)
    return () => {
      doc.removeEventListener?.("click", onDocumentClick)
      doc.removeEventListener?.("router:editor-closed", onEditorClosed)
      doc.removeEventListener?.("router:editor-state", onEditorState)
    }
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
    { "data-router-shell": "", style: { minHeight: "100vh", position: "relative" }, onClick },
    h("style", null, RouterTokensCss + "\n" + ShellCss),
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
        ),
    !uiTabsRegistered
      ? h("div", { ref: host, role: "tabpanel", "aria-label": tab, "data-router-content": "" })
      : null
  )
}

