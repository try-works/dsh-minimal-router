import "@ui-sdk/web/select"
import { createElement, useEffect, useState } from "react"
import { RouterIcon } from "./RouterIcon.ts"
import { RouterPage } from "./RouterPage.ts"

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

const SettingsStub = () => {
  const [policy, setPolicy] = useState<{ floorTps: number; mainModel: string; rev: number } | null>(null)
  const [remote, setRemote] = useState<{ provider: string; model: string }[]>([])
  const [floor, setFloor] = useState("")
  const [mainModel, setMainModel] = useState("")
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/router/policy", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } })
      .then((response) => response.json())
      .then((data: { policy?: { floorTps: number; mainModel: string; rev: number } }) => {
        if (data.policy !== undefined) {
          setPolicy(data.policy)
          setFloor(String(data.policy.floorTps))
          setMainModel(data.policy.mainModel)
        }
      })
      .catch(() => {})
    fetch("/api/router/models", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } })
      .then((response) => response.json())
      .then((data: { remoteModels?: { provider: string; model: string }[] }) => {
        if (Array.isArray(data.remoteModels)) setRemote(data.remoteModels)
      })
      .catch(() => {})
  }, [])

  const save = () => {
    if (policy === null) return
    const nextFloor = Number(floor)
    if (!Number.isFinite(nextFloor)) {
      setStatus("Floor must be a number")
      return
    }
    fetch("/api/router/policy", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ expectedRev: policy.rev, patch: { floorTps: nextFloor, mainModel } })
    })
      .then((response) => response.json())
      .then((data: { ok?: boolean; policy?: typeof policy; conflict?: boolean; error?: { message: string } }) => {
        if (data.ok === true && data.policy !== undefined && data.policy !== null) {
          setPolicy(data.policy)
          setFloor(String(data.policy.floorTps))
          setMainModel(data.policy.mainModel)
          setStatus("Saved")
        } else if (data.conflict === true) {
          setStatus("Policy changed elsewhere — reopen to retry")
        } else {
          setStatus(data.error?.message ?? "Save failed")
        }
      })
      .catch(() => setStatus("Save failed"))
  }

  const label = (text: string) =>
    createElement("span", { style: { fontSize: "13px", lineHeight: "20px", color: "inherit", minWidth: "120px" } }, text)
  const inputStyle = {
    flex: "1 1 auto",
    padding: "6px 10px",
    borderRadius: "6px",
    border: "1px solid rgba(127,127,127,0.35)",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontSize: "13px"
  }

  if (policy === null) {
    return createElement("div", { style: { padding: "16px", fontSize: "13px", opacity: 0.7 } }, "Loading router policy…")
  }

  const options = [...remote]
  if (!options.some((entry) => entry.model === mainModel) && mainModel.length > 0) {
    options.unshift({ provider: "policy", model: mainModel })
  }

  return createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: "14px", padding: "8px 0", maxWidth: "560px" } },
    createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: "12px" } },
      label("Floor (tps)"),
      createElement("input", {
        type: "number",
        min: 0,
        max: 100,
        value: floor,
        "aria-label": "Floor TPS",
        onChange: (event: { target: { value: string } }) => setFloor(event.target.value),
        style: inputStyle
      })
    ),
    createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: "12px" } },
      label("Main model"),
      createElement(
        "select",
        {
          value: mainModel,
          "aria-label": "Main model",
          onChange: (event: { target: { value: string } }) => setMainModel(event.target.value),
          style: inputStyle
        },
        ...options.map((entry) =>
          createElement("option", { key: entry.provider + ":" + entry.model, value: entry.model }, entry.model)
        )
      )
    ),
    createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: "12px" } },
      createElement("button", {
        type: "button",
        "data-router-policy-save": "",
        onClick: save,
        style: {
          padding: "6px 14px",
          borderRadius: "6px",
          border: "1px solid rgba(127,127,127,0.35)",
          background: "transparent",
          color: "inherit",
          font: "inherit",
          fontSize: "13px",
          cursor: "pointer"
        }
      }, "Save"),
      status === null ? null : createElement("span", { style: { fontSize: "12px", opacity: 0.7 } }, status)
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
      { style: { fontSize: "11px", opacity: 0.7, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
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
            borderRadius: "999px",
            border: "none",
            background: enabled ? "var(--dsw-alias-bg-elevated, #ffffff)" : "rgba(127, 127, 127, 0.35)",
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
            borderRadius: "50%",
            background: enabled ? "#111111" : "#ffffff",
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
        fontSize: "13px",
        lineHeight: "20px",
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
