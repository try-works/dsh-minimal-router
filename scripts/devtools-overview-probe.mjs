import { Window } from "happy-dom"
import { Effect, Layer, Schema } from "effect"
import { Html, BrowserHost } from "@effect/ui/html"
import { MessageLog } from "@effect/ui"
import * as Socket from "effect/socket/Socket"
import { DevTools } from "@effect/ui-devtools"
import { Overview } from "../packages/ui/src/Overview.ts"
import { fixturePolicy } from "../packages/domain/src/policy.ts"

const window = new Window({ url: "http://localhost/" })
globalThis.window = window
globalThis.document = window.document
globalThis.HTMLElement = window.HTMLElement
globalThis.CustomEvent = window.CustomEvent

const mode = process.argv[2] ?? "plain"
const entries = []
const Plain = Layer.succeed(MessageLog.MessageLog, { enabled: true, record: (e) => { entries.push(e._tag) } })
const LayerToUse = mode === "devtools"
  ? DevTools.layer({ position: "BottomRight", server: "http://127.0.0.1:4774" }).pipe(
      Layer.provide(Socket.layerWebSocketConstructorGlobal)
    )
  : Plain

const host = window.document.createElement("div")
window.document.body.append(host)

Effect.runFork(
  Layer.launch(
    BrowserHost.mount(
      Overview,
      { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null },
      host,
      { head: false }
    ).pipe(Layer.provide(LayerToUse))
  )
)
await new Promise((r) => setTimeout(r, mode === "devtools" ? 2500 : 200))
console.log(mode, "dom:", host.innerHTML.length, "entries:", JSON.stringify(entries.slice(0, 6)))
process.exit(0)