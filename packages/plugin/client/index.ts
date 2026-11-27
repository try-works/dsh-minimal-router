import "@ui-sdk/web/select"
import { createElement, useEffect, useState } from "react"
import { RouterIcon } from "./RouterIcon.ts"
import { RouterPage } from "./RouterPage.ts"

export const name = "router"
export const inject = ["slots"]

const SettingsStub = () => null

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
        .then((data: { currentModel?: string | null }) => {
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

  return createElement(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": enabled ? "true" : "false",
      "data-router-auto-routing": "",
      onClick: toggle,
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "16px",
        width: "100%",
        minHeight: "34px",
        padding: "0 8px",
        borderRadius: "var(--dsw-radius-md, 8px)",
        background: "transparent",
        border: "none",
        color: "var(--dsw-alias-label-primary, inherit)",
        fontSize: "13px",
        lineHeight: "20px",
        fontFamily: "inherit",
        textAlign: "left",
        cursor: "pointer"
      }
    },
    createElement(
      "span",
      { style: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 } },
      createElement("span", null, "Auto routing"),
      createElement(
        "span",
        { style: { fontSize: "11px", opacity: 0.7, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
        mainModel === null ? "Main model follows the model picker" : "Main model · " + mainModel
      )
    ),
    createElement(
      "span",
      {
        "aria-hidden": "true",
        style: {
          flex: "0 0 auto",
          width: "40px",
          height: "22px",
          borderRadius: "999px",
          background: enabled ? "var(--dsw-alias-bg-elevated, #ffffff)" : "rgba(127, 127, 127, 0.35)",
          position: "relative",
          boxSizing: "border-box",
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
          borderRadius: "50%",
          background: enabled ? "#111111" : "#ffffff",
          boxShadow: "0 1px 2px rgba(0,0,0,0.25)",
          transition: "left 160ms ease, background 160ms ease"
        }
      })
    )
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
      SettingsStub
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
