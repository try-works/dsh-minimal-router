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
          setMainModel(data.mainModel ?? data.currentModel ?? null)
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
        gap: "12px",
        width: "100%",
        padding: "8px 12px",
        background: "transparent",
        border: "none",
        color: "inherit",
        font: "inherit",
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
          width: "28px",
          height: "16px",
          borderRadius: "999px",
          border: "1px solid currentColor",
          background: enabled ? "currentColor" : "transparent",
          opacity: enabled ? 0.85 : 0.45,
          position: "relative",
          boxSizing: "border-box"
        }
      },
      createElement("span", {
        style: {
          position: "absolute",
          top: "2px",
          left: enabled ? "14px" : "2px",
          width: "10px",
          height: "10px",
          borderRadius: "50%",
          background: enabled ? "var(--color-bg-primary, #ffffff)" : "currentColor",
          transition: "left 140ms ease"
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
