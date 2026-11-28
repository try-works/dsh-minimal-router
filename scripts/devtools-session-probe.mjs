import { Window } from "happy-dom"
import { Effect, Layer, Fiber, Schema } from "effect"
import { Html, BrowserHost } from "@effect/ui/html"
import { DevTools } from "@effect/ui-devtools"

const window = new Window({ url: "http://localhost/" })
globalThis.window = window
globalThis.document = window.document
globalThis.HTMLElement = window.HTMLElement
globalThis.CustomEvent = window.CustomEvent
globalThis.WebSocket = globalThis.WebSocket ?? undefined

const Counter = Html.component({
  name: "Counter",
  model: Schema.Struct({ count: Schema.Number }),
  message: Schema.TaggedStruct("Incremented", {})
}).make({
  init: () => ({ count: 0 }),
  update: { Incremented: ($) => $.evolve({ count: $.model.count + 1 }) },
  view: (h, model) => h.div(String(model.count))
})

const host = window.document.createElement("div")
window.document.body.append(host)
const fiber = Effect.runFork(
  Layer.launch(
    BrowserHost.mount(Counter, {}, host, { head: false }).pipe(
      Layer.provide(DevTools.layer({ position: "BottomRight", server: "http://127.0.0.1:4774" }))
    )
  )
)
await new Promise((r) => setTimeout(r, 4000))
console.log("dom:", host.innerHTML.slice(0, 120))
await Effect.runPromise(Fiber.interrupt(fiber))
await new Promise((r) => setTimeout(r, 500))

// ask the server
const H = { "content-type": "application/json", accept: "application/json, text/event-stream" }
const init = await fetch("http://127.0.0.1:4774/mcp", { method: "POST", headers: H, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "iso", version: "1" } } }) })
const sid = init.headers.get("mcp-session-id")
await init.text()
const H2 = { ...H, "mcp-session-id": sid }
const r = await fetch("http://127.0.0.1:4774/mcp", { method: "POST", headers: H2, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_sessions", arguments: {} } }) })
const text = await r.text()
console.log("sessions raw:", text.slice(0, 600))
process.exit(0)