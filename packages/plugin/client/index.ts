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
      .then((data: { enabled?: boolean }) => {
        if (!cancelled) {
          setEnabled(data.enabled === true)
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
    }).catch(() => setEnabled(!next))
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
        fontFamily: "Geist Mono, ui-monospace, monospace",
        fontSize: "12px",
        lineHeight: "18px",
        color: "#111111",
        background: "transparent",
        border: "1px solid #DFDFDD",
        borderRadius: "6px",
        padding: "5px 10px",
        cursor: "pointer"
      }
    },
    enabled ? "Auto routing: On" : "Auto routing: Off"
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
