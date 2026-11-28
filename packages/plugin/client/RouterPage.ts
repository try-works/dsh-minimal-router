import { createElement as h, useEffect, useRef, useState } from "react"
import { RouterTokensCss } from "../../ui/src/tokens.ts"

declare const customElements: { get: (name: string) => unknown } | undefined

const uiTabsRegistered = typeof customElements !== "undefined" && customElements.get("ui-tabs") !== undefined
const uiPopoverRegistered = typeof customElements !== "undefined" && customElements.get("ui-popover") !== undefined

import { mountEffectPage, mountRouter } from "./mount.ts"
import { isTypingTarget } from "./keys.ts"
import {
  classifyEvidence,
  fetchEvidence,
  type EvidencePagePayload,
  type EvidenceSurfaceState,
  type EvidenceTab
} from "./evidence-client.ts"
import {
  ActivityPage,
  ENGINE_REFRESH_EVENT,
  EnginePage,
  EvidenceNotice,
  EvidenceStatus,
  ModelsPage,
  RoutingPage
} from "../../ui/src/EvidencePages.ts"
import type {
  ActivityPayload,
  EnginePayload,
  ModelsPayload,
  RoutingPayload
} from "../../domain/src/evidence.ts"

/**
 * Approved Router shell (R7e repair 3): five tabs, read-only health status and
 * one mounted Effect UI page. React owns the tab row, the same-origin fetch,
 * the stale/offline/partial recovery states and the mount container; the pages
 * own their approved layout.
 */

type ShellTab = "overview" | EvidenceTab

type View =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly payload: EvidencePagePayload; readonly surface: EvidenceSurfaceState }
  | { readonly status: "empty" }
  | { readonly status: "error"; readonly message: string }
  | { readonly status: "offline"; readonly payload: EvidencePagePayload | null }

const TABS: ReadonlyArray<{ readonly id: ShellTab; readonly label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "models", label: "Models" },
  { id: "routing", label: "Routing" },
  { id: "activity", label: "Activity" },
  { id: "engine", label: "Engine" }
]

const EMPTY_COPY: Record<EvidenceTab, string> = {
  models: "Start a model in the backend, then Refresh.",
  routing: "Send a subagent request to create one.",
  activity: "Widen the time filter; no rows invented.",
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
[data-router-shell] .router-shell-tab { font-family: var(--font-ui); font-size: 13px; line-height: 16px; color: var(--muted-label); background: transparent; border: 0; border-bottom: 2px solid transparent; padding: 0 0 12px; margin-bottom: -4px; cursor: pointer; white-space: nowrap; }
[data-router-shell] .router-shell-tab[data-active="true"] { color: var(--ink); font-weight: 500; border-bottom-color: var(--ink); }
[data-router-shell] .router-shell-status { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-family: var(--font-mono); font-size: 10px; line-height: 12px; color: var(--dim); padding-bottom: 12px; white-space: nowrap; }
[data-router-shell] .router-shell-status[data-health="degraded"] { color: var(--danger); }
[data-router-shell] .router-shell-actions { display: inline-flex; align-items: center; gap: 8px; padding-bottom: 6px; margin-left: 4px; }
[data-router-shell] .router-shell-action { font-family: var(--font-ui); font-size: 12px; line-height: 16px; color: var(--muted-label); background: transparent; border: 1px solid var(--stroke); border-radius: 6px; padding: 4px 8px; cursor: pointer; white-space: nowrap; min-height: 28px; transition: opacity 120ms ease-out, transform 120ms ease-out; }
[data-router-shell] .router-shell-action:hover { color: var(--ink); border-color: var(--stroke); }
[data-router-shell] .router-shell-action:focus-visible, [data-router-shell] .router-shell-tab:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
[data-router-shell] .router-shell-gear { font-size: 14px; line-height: 14px; padding: 2px 8px; min-width: 28px; }
[data-router-shell] .router-shell-settings { position: absolute; right: 32px; top: 52px; z-index: 20; width: 300px; display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; background: var(--bg); border: 1px solid var(--stroke); border-radius: 10px; box-shadow: 0 18px 44px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06); }
[data-router-shell] .router-shell-settings-title { font-family: var(--font-ui); font-size: 13px; line-height: 18px; font-weight: 500; color: var(--ink); }
[data-router-shell] .router-shell-settings-text { font-family: var(--font-ui); font-size: 13px; line-height: 18px; color: var(--muted-label-2); }
[data-router-shell] .router-shell-settings-action { align-self: flex-start; font-family: var(--font-ui); font-size: 13px; line-height: 18px; color: var(--ink); background: var(--bg); border: 1px solid var(--stroke); border-radius: 6px; padding: 4px 8px; cursor: pointer; }
[data-router-shell] .router-shell-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ink); }
[data-router-shell] [data-router-content] { min-height: 60vh; }
@media (max-width: 760px) {
  [data-router-shell] .router-shell-tabbar, [data-router-shell] ui-tabs-list { height: auto !important; min-height: 44px; padding: 0 20px !important; gap: 12px !important; flex-wrap: wrap !important; }
  [data-router-shell] .router-shell-tab { font-size: 13px; line-height: 16px; padding-bottom: 8px; }
  [data-router-shell] .router-shell-status { font-size: 10px; padding-bottom: 8px; }
  [data-router-shell] .router-shell-actions { padding-bottom: 4px; gap: 6px; }
  [data-router-shell] .router-shell-action { font-size: 12px; padding: 4px 6px; }
  [data-router-shell] .router-shell-settings { right: 20px; top: 60px; width: calc(100vw - 40px); max-width: 300px; }
}
@media (prefers-reduced-motion: reduce) {
  [data-router-shell] .router-shell-action { transition: none; }
}
`

const healthFor = (view: View, tab: ShellTab): { label: string; health: "ok" | "degraded" | "reading" } => {
  if (tab === "overview") return { label: "healthy", health: "ok" }
  if (view.status === "loading") return { label: "reading", health: "reading" }
  if (view.status === "offline") return { label: "offline", health: "degraded" }
  if (view.status === "error") return { label: "unreachable", health: "degraded" }
  return { label: "healthy", health: "ok" }
}

export const RouterPage = () => {
  const [tab, setTab] = useState<ShellTab>("overview")
  const [view, setView] = useState<View>({ status: "loading" })
  const [revision, setRevision] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [policyError, setPolicyError] = useState<string | null>(null)
  const host = useRef<HTMLDivElement | null>(null)
  const tabsRef = useRef<HTMLElement | null>(null)
  const popoverRef = useRef<HTMLElement | null>(null)
  const lastGood = useRef<Partial<Record<EvidenceTab, EvidencePagePayload>>>({})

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
    const controller = new AbortController()
    setView({ status: "loading" })
    fetchEvidence(tab, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        if (!result.ok) {
          if (result.status === null) {
            setView({ status: "offline", payload: lastGood.current[tab] ?? null })
          } else {
            setView({ status: "error", message: result.message })
          }
          return
        }
        lastGood.current[tab] = result.payload
        const surface = classifyEvidence(tab, result.payload, Date.now())
        if (surface === "empty" && tab !== "routing" && tab !== "activity") {
          setView({ status: "empty" })
          return
        }
        setView({ status: "ready", payload: result.payload, surface })
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setView({ status: "offline", payload: lastGood.current[tab] ?? null })
        }
      })
    return () => controller.abort()
  }, [tab, revision])

  useEffect(() => {
    if (tab !== "overview") return
    let cancelled = false
    fetch("/api/router/overview", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json" }
    })
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) {
          setOverview(data)
          setPolicyError(null)
        }
      })
      .catch(() => {
        if (!cancelled) setOverview(null)
      })
    fetch("/api/router/models", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json" }
    })
      .then((response) => response.json())
      .then((data: { view?: { models?: { id: string }[]; remoteModels?: { model: string }[]; residents?: { id: string }[] } }) => {
        if (cancelled) return
        const ids = [
          ...(data.view?.models ?? []).map((entry) => entry.id),
          ...(data.view?.remoteModels ?? []).map((entry) => entry.model)
        ]
        setModels(Array.from(new Set(ids)))
      })
      .catch(() => {
        if (!cancelled) setModels([])
      })
    return () => {
      cancelled = true
    }
  }, [tab, revision])

  useEffect(() => {
    const element = host.current
    if (element === null) return
    element.replaceChildren()
    const mounted: Array<{ dispose: () => Promise<void> }> = []
    const mount = (component: unknown, props: unknown) => {
      const node = element.ownerDocument.createElement("div")
      element.append(node)
      mounted.push(mountEffectPage(component, props, node))
    }
    if (tab === "overview") {
      const node = element.ownerDocument.createElement("div")
      if (overview === null) {
        // S1 loading state: one hairline row while the first projection loads.
        node.setAttribute("data-router-overview-loading", "")
        node.setAttribute(
          "style",
          "padding:24px 32px;font:12px/18px 'Geist Mono',monospace;color:var(--muted);border-top:1px solid var(--hairline);margin:8px 32px;"
        )
        node.textContent = "Loading overview…"
        element.append(node)
      } else {
        element.append(node)
        mounted.push(mountRouter(node, overview, { models, policyError }))
      }
    } else if (view.status === "ready") {
      const notice = noticeFor(tab, view.payload, view.surface)
      if (notice !== null) mount(EvidenceNotice, notice)
      const page = pageFor(tab, view.payload)
      if (page !== null) mount(page.component, page.props)
    } else if (view.status === "empty") {
      mount(EvidenceStatus, { tab, state: "empty", message: EMPTY_COPY[tab] })
    } else if (view.status === "error") {
      mount(EvidenceStatus, { tab, state: "error", message: view.message })
    } else if (view.status === "offline") {
      const [title, message] = OFFLINE_COPY[tab]
      mount(EvidenceNotice, { state: "offline", title, message })
      if (view.payload !== null) {
        const page = pageFor(tab, view.payload)
        if (page !== null) mount(page.component, page.props)
      } else {
        mount(EvidenceStatus, { tab, state: "error", message })
      }
    } else {
      mount(EvidenceStatus, { tab, state: "loading", message: "" })
    }
    return () => {
      element.replaceChildren()
      for (const entry of mounted) void entry.dispose()
    }
  }, [tab, view, revision, overview, models, policyError])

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

  // S1 keyboard: Cmd/Ctrl+R focuses the Router overview; 1-5 switch tabs.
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
      if (/^[1-5]$/.test(event.key)) {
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

  const onClick = (event: { target: EventTarget | null }) => {
    const target = event.target as HTMLElement | null
    if (target === null) return
    if (!uiPopoverRegistered) {
      if (target.closest("[data-router-settings-panel]") === null && target.closest("[data-router-settings-toggle]") === null) {
        setSettingsOpen(false)
      }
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

  const health = healthFor(view, tab)
  return h(
    "div",
    { "data-router-shell": "", style: { minHeight: "100vh", position: "relative" }, onClick },
    h("style", null, RouterTokensCss + "\n" + ShellCss),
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
                      { className: "router-shell-settings", role: "dialog", "aria-label": "Router settings", "data-router-settings-panel": "" },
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

