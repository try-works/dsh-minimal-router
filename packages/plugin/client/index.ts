import "@ui-sdk/web/select"
import "@ui-sdk/web/tabs"
import "@ui-sdk/web/popover"
import "@ui-sdk/web/segmented-control"
import "@ui-sdk/web/pagination"
import "@ui-sdk/web/meter"
import "@ui-sdk/web/progress"
import uiSdkBaseCss from "../../../vendor/ui-sdk-web/browser/web.css"
import { createElement, useEffect, useRef, useState } from "react"
import { RouterIcon } from "./RouterIcon.ts"
import { RouterPage } from "./RouterPage.ts"
import { mountEffectPage } from "./mount.ts"
import { SettingsPage } from "../../ui/src/SettingsPages.ts"
import { RouterTokensCss } from "../../ui/src/tokens.ts"

if (typeof document !== "undefined" && document.head !== null) {
  const existing = document.head.querySelector("style[data-router-tokens]")
  if (existing === null) {
    const style = document.createElement("style")
    style.setAttribute("data-router-tokens", "")
    // Vendor base styles go in a low-priority cascade layer so the app's
    // scoped, unlayered styles always win without !important fights.
    style.textContent = "@layer ui-sdk-base {\n" + uiSdkBaseCss + "\n}\n" + RouterTokensCss
    document.head.appendChild(style)
  }
}

export const name = "router"
export const inject = ["slots"]

declare function require(id: string): any
// Prefer the host's own Switch primitive so the row matches the composer menu
// exactly; fall back to a local switch if the primitive is not resolvable.
let PrimitiveSwitch: any = null
try {
  PrimitiveSwitch = require("@deepseek-ai/dsh-client-ui-primitives").Switch ?? null
} catch {
  PrimitiveSwitch = null
}

const SettingsSection = () => {
  const [tab, setTab] = useState<"context" | "roles" | "connection">("context")
  const [doc, setDoc] = useState<unknown>(null)
  const [error, setError] = useState<string | null>(null)
  const hostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (tab === "connection") return
    let live = true
    setDoc(null)
    setError(null)
    fetch("/api/router/settings/pages", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data) => {
        if (live) setDoc(data)
      })
      .catch(() => {
        if (live) setError("Could not load the settings document from the host")
      })
    return () => {
      live = false
    }
  }, [tab])

  useEffect(() => {
    if (tab === "connection" || doc === null) return undefined
    const container = hostRef.current
    if (container === null) return undefined
    // Run 25 wave 2 (R-25-03): the served document carries the model window the
    // host knows; null leaves the page in its no-telemetry state.
    const windowTokens =
      typeof (doc as { windowTokens?: unknown } | null)?.windowTokens === "number"
        ? (doc as { windowTokens: number }).windowTokens
        : null
    const handle = mountEffectPage(SettingsPage, { doc, page: tab, windowTokens }, container)
    return () => {
      void handle.dispose()
    }
  }, [tab, doc])

  const tabButton = (id: "context" | "roles" | "connection", label: string) =>
    createElement(
      "button",
      {
        type: "button",
        key: id,
        "aria-pressed": tab === id ? "true" : "false",
        onClick: () => setTab(id),
        style: {
          height: "26px",
          padding: "0 10px",
          borderRadius: "var(--radius-input)",
          border: "1px solid " + (tab === id ? "var(--ink)" : "var(--line)"),
          background: tab === id ? "var(--ink)" : "transparent",
          color: tab === id ? "var(--bg)" : "var(--muted-label-2)",
          font: "inherit",
          cursor: "pointer"
        }
      },
      label
    )

  return createElement(
    "div",
    { "data-router-settings": tab, style: { display: "flex", flexDirection: "column", gap: "12px", padding: "18px 0" } },
    createElement(
      "div",
      { style: { display: "flex", gap: "6px" } },
      tabButton("context", "Context"),
      tabButton("roles", "Roles"),
      tabButton("connection", "Connection")
    ),
    tab === "connection"
      ? createElement(SettingsStub)
      : error !== null
        ? createElement("div", { role: "alert", style: { color: "var(--danger)", fontSize: "var(--type-meta-size)" } }, error)
        : createElement("div", { ref: hostRef, "data-router-settings-host": tab })
  )
}

const SettingsStub = () => {
  const [draft, setDraft] = useState<{
    endpoint: string
    ledgerDir: string
    pollSeconds: number
    advisory: boolean
    version: number
  } | null>(null)
  const [saved, setSaved] = useState<typeof draft>(null)
  const [policy, setPolicy] = useState<Record<string, unknown> | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  const load = () => {
    fetch("/api/router/settings", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } })
      .then((response) => response.json())
      .then((data) => {
        setDraft(data)
        setSaved(data)
        setDirty(false)
        setStatus(null)
      })
      .catch(() => setStatus("Could not load settings"))
    fetch("/api/router/overview", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } })
      .then((response) => response.json())
      .then((data: { policy?: Record<string, unknown> }) => {
        if (data.policy !== undefined) setPolicy(data.policy)
      })
      .catch(() => {})
  }

  useEffect(load, [])

  const edit = (patch: Record<string, unknown>) => {
    setDraft((current) => (current === null ? current : { ...current, ...patch }))
    setDirty(true)
  }

  const save = () => {
    if (draft === null) return
    fetch("/api/router/settings", {
      method: "PUT",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "if-match": String(draft.version)
      },
      body: JSON.stringify({
        endpoint: draft.endpoint,
        ledgerDir: draft.ledgerDir,
        pollSeconds: draft.pollSeconds,
        advisory: draft.advisory
      })
    })
      .then(async (response) => ({ status: response.status, data: await response.json() }))
      .then(({ status: code, data }) => {
        if (code === 200) {
          setDraft(data)
          setSaved(data)
          setDirty(false)
          setStatus("Saved")
        } else if (code === 409) {
          setDraft(data)
          setSaved(data)
          setDirty(false)
          setStatus("Settings changed elsewhere — showing the server value")
        } else {
          setStatus(data?.error?.message ?? "Save failed")
        }
      })
      .catch(() => setStatus("Save failed"))
  }

  const reset = () => {
    if (saved === null) return
    setDraft(saved)
    setDirty(false)
    setStatus(null)
  }

  const openOverview = () => {
    const target = globalThis as unknown as {
      window?: {
        dispatchEvent: (event: unknown) => boolean
        setTimeout: (callback: () => void, ms: number) => unknown
      }
      document?: { querySelector: (selector: string) => { closest?: (selector: string) => { dispatchEvent?: (event: unknown) => boolean } | null } | null }
      CustomEvent?: new (type: string) => unknown
      MouseEvent?: new (type: string, init?: { bubbles?: boolean }) => unknown
    }
    const globalWindow = target.window
    const Custom = target.CustomEvent
    const Mouse = target.MouseEvent
    if (Custom !== undefined) globalWindow?.dispatchEvent(new Custom("router:open-overview"))
    const icon = target.document?.querySelector("[data-router-icon]")
    const entry = icon?.closest?.('button, [role="button"], a')
    if (Mouse !== undefined) entry?.dispatchEvent?.(new Mouse("click", { bubbles: true }))
    if (Custom !== undefined) globalWindow?.setTimeout(() => globalWindow.dispatchEvent(new Custom("router:open-overview")), 80)
  }

  const inputStyle = {
    flex: "1 1 auto",
    padding: "6px 10px",
    borderRadius: "var(--radius-input)",
    border: "1px solid rgba(127,127,127,0.35)",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontSize: "var(--type-small-size)"
  }
  const buttonStyle = {
    padding: "6px 12px",
    borderRadius: "var(--radius-input)",
    border: "1px solid rgba(127,127,127,0.35)",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontSize: "var(--type-small-size)",
    cursor: "pointer"
  }
  const row = (caption: string, control: unknown) =>
    createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: "12px" } },
      createElement("span", { style: { fontSize: "var(--type-small-size)", lineHeight: "var(--type-small-line)", minWidth: "140px" } }, caption),
      control
    )

  if (draft === null) {
    return createElement("div", { style: { padding: "16px", fontSize: "var(--type-small-size)", opacity: 0.7 } }, "Loading router settings…")
  }

  return createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: "12px", padding: "8px 0", maxWidth: "620px" } },
    createElement("div", { style: { fontSize: "var(--type-body-size)", lineHeight: "var(--type-body-line)", fontWeight: 600 } }, "Router defaults"),
    row(
      "Endpoint",
      createElement("input", {
        value: draft.endpoint,
        "aria-label": "Endpoint",
        onChange: (event: { target: { value: string } }) => edit({ endpoint: event.target.value }),
        style: inputStyle
      })
    ),
    row(
      "Ledger directory (stored only)",
      createElement("input", {
        value: draft.ledgerDir,
        placeholder: "in-memory (stored only — not used by the host yet)",
        "aria-label": "Ledger directory",
        disabled: true,
        style: { ...inputStyle, opacity: 0.6 }
      })
    ),
    row(
      "Poll interval (s)",
      createElement("input", {
        type: "number",
        min: 1,
        max: 3600,
        value: String(draft.pollSeconds),
        "aria-label": "Poll interval seconds",
        onChange: (event: { target: { value: string } }) => edit({ pollSeconds: Number(event.target.value) }),
        style: inputStyle
      })
    ),
    row(
      "Advisory (stored only)",
      createElement("input", {
        type: "checkbox",
        checked: draft.advisory,
        "aria-label": "Advisory",
        disabled: true
      })
    ),
    createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: "12px" } },
      createElement("button", { type: "button", "data-router-settings-save": "", onClick: save, style: buttonStyle }, "Save"),
      createElement("button", { type: "button", "data-router-settings-reset": "", onClick: reset, style: buttonStyle }, "Reset"),
      dirty ? createElement("span", { style: { fontSize: "var(--type-meta-size)", opacity: 0.7 } }, "Unsaved changes") : null,
      status === null ? null : createElement("span", { style: { fontSize: "var(--type-meta-size)", opacity: 0.7 } }, status)
    ),
    createElement(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          paddingTop: "10px",
          borderTop: "1px solid rgba(127,127,127,0.25)"
        }
      },
      createElement("span", { style: { fontSize: "var(--type-small-size)", fontWeight: 600 } }, "Policy (read-only)"),
      createElement(
        "span",
        { style: { fontSize: "var(--type-meta-size)", opacity: 0.8 } },
        policy === null
          ? "Overview unavailable"
          : "scope " + String(policy.subagentScope) + " · floor " + String(policy.floorTps) + " tps · main " + String(policy.mainModel)
      ),
      createElement(
        "span",
        { style: { fontSize: "var(--type-meta-size)", opacity: 0.7 } },
        "Edit the sentence on Overview; this page never writes policy."
      ),
      createElement(
        "button",
        {
          type: "button",
          "data-router-open-overview": "",
          onClick: openOverview,
          style: {
            alignSelf: "flex-start",
            marginTop: "6px",
            padding: "6px 12px",
            borderRadius: "var(--radius-input)",
            border: "1px solid rgba(127,127,127,0.35)",
            background: "transparent",
            color: "inherit",
            font: "inherit",
            fontSize: "var(--type-small-size)",
            cursor: "pointer"
          }
        },
        "Open Overview"
      )
    )
  )
}

const AutoRoutingItem = (props: { sessionId?: string; session?: { id?: string } }) => {
  const sessionId = props.sessionId ?? props.session?.id ?? null
  const [enabled, setEnabled] = useState(false)
  const [mainModel, setMainModel] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (sessionId === null || sessionId === undefined || sessionId.length === 0) return
    let cancelled = false
    fetch(`/api/router/session-routing?sessionId=${encodeURIComponent(sessionId)}`, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json" }
    })
      .then((response) => response.json())
      .then((data: { enabled?: boolean; mainModel?: string | null; currentModel?: string | null }) => {
        if (!cancelled) {
          setEnabled(data.enabled === true)
          // The session's live model (picker selection) wins over the model
          // captured when routing was enabled.
          setMainModel(data.currentModel ?? data.mainModel ?? null)
          setReady(true)
        }
      })
      .catch(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  // Keep the displayed main model in sync with the picker while the menu is open.
  useEffect(() => {
    if (sessionId === null || sessionId === undefined || sessionId.length === 0) return
    const id = setInterval(() => {
      fetch(`/api/router/session-routing?sessionId=${encodeURIComponent(sessionId)}`, {
        credentials: "same-origin",
        cache: "no-store",
        headers: { accept: "application/json" }
      })
        .then((response) => response.json())
        .then((data: { enabled?: boolean; currentModel?: string | null }) => {
          // The server is the source of truth: after a restart or a stale
          // render the persisted toggle state must win over local state.
          if (typeof data.enabled === "boolean") setEnabled(data.enabled)
          if (typeof data.currentModel === "string") setMainModel(data.currentModel)
        })
        .catch(() => {})
    }, 1500)
    return () => clearInterval(id)
  }, [sessionId])

  const toggle = () => {
    if (sessionId === null || sessionId === undefined || !ready) return
    const next = !enabled
    setEnabled(next)
    fetch("/api/router/session-routing", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sessionId, enabled: next })
    })
      .then((response) => response.json())
      .then((data: { mainModel?: string | null }) => {
        if (typeof data.mainModel === "string") setMainModel(data.mainModel)
      })
      .catch(() => setEnabled(!next))
  }

  const label = createElement(
    "button",
    {
      type: "button",
      onClick: toggle,
      style: {
        display: "flex",
        flexDirection: "column",
        gap: "2px",
        flex: "1 1 auto",
        minWidth: 0,
        padding: 0,
        background: "transparent",
        border: "none",
        color: "inherit",
        font: "inherit",
        textAlign: "left",
        cursor: "pointer"
      }
    },
    createElement("span", null, "Auto routing"),
    createElement(
      "span",
      { style: { fontSize: "var(--type-meta-size)", opacity: 0.7, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
      mainModel === null ? "Main model follows the model picker" : "Main model · " + mainModel
    )
  )
  const control = PrimitiveSwitch !== null
    ? createElement(PrimitiveSwitch, {
        checked: enabled,
        onChange: () => toggle(),
        label: "Auto routing"
      })
    : createElement(
        "button",
        {
          type: "button",
          role: "switch",
          "aria-checked": enabled ? "true" : "false",
          onClick: toggle,
          style: {
            flex: "0 0 auto",
            width: "40px",
            height: "22px",
            padding: 0,
            borderRadius: "var(--radius-pill)",
            border: "none",
            background: enabled ? "var(--dsw-alias-bg-elevated, var(--bg))" : "rgba(127, 127, 127, 0.35)",
            position: "relative",
            boxSizing: "border-box",
            cursor: "pointer",
            transition: "background 160ms ease"
          }
        },
        createElement("span", {
          style: {
            position: "absolute",
            top: "3px",
            left: enabled ? "21px" : "3px",
            width: "16px",
            height: "16px",
            borderRadius: "var(--radius-round)",
            background: enabled ? "var(--ink)" : "var(--bg)",
            boxShadow: "0 1px 2px rgba(0,0,0,0.25)",
            transition: "left 160ms ease, background 160ms ease"
          }
        })
      )
  return createElement(
    "div",
    {
      "data-router-auto-routing": "",
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "16px",
        width: "100%",
        minHeight: "34px",
        padding: "0 8px",
        boxSizing: "border-box",
        borderRadius: "var(--dsw-radius-md, 8px)",
        color: "var(--dsw-alias-label-primary, inherit)",
        fontSize: "var(--type-small-size)",
        lineHeight: "var(--type-small-line)",
        fontFamily: "inherit"
      }
    },
    label,
    control
  )
}

export function apply(ctx: any) {
  const slots = ctx.slots
  if (slots === undefined) return
  const tryInject = (slot: string, register: () => unknown) => {
    try {
      slots.inject?.(slot, register)
    } catch {
      // Older hosts may not expose a given slot; the settings section still works.
    }
  }
  tryInject("sidebar.panellist", () =>
    slots.register(
      { name: "sidebar.panellist", id: "router", order: 20, label: "Router" },
      RouterIcon
    )
  )
  tryInject("main", () =>
    slots.register({ name: "main", key: "router" }, RouterPage)
  )
  tryInject("settings.section", () =>
    slots.register(
      { name: "settings.section", id: "router", order: 70, label: "Router" },
      SettingsSection
    )
  )
  tryInject("conversation.input.model.options", () =>
    slots.register(
      {
        name: "conversation.input.model.options",
        id: "router-auto-routing",
        order: 0,
        kind: "list",
        scope: "session",
        label: "Auto routing"
      },
      AutoRoutingItem
    )
  )
}
