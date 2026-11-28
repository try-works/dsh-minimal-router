import { Window } from "happy-dom"
import { Effect, Layer, Schema } from "effect"
import { Html, BrowserHost } from "@effect/ui/html"
import { MessageLog } from "@effect/ui"

const window = new Window({ url: "http://localhost/" })
globalThis.window = window
globalThis.document = window.document
globalThis.HTMLElement = window.HTMLElement
globalThis.CustomEvent = window.CustomEvent

const entries = []
const ConsoleLog = Layer.succeed(MessageLog.MessageLog, {
  enabled: true,
  record: (entry) => { entries.push(entry._tag) }
})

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

Effect.runFork(
  Layer.launch(
    BrowserHost.mount(Counter, {}, host, { head: false }).pipe(Layer.provide(ConsoleLog))
  )
)
await new Promise((r) => setTimeout(r, 100))
console.log("dom:", host.innerHTML.slice(0, 40))
console.log("entries:", JSON.stringify(entries))
process.exit(0)