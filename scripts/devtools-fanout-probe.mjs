import { Window } from "happy-dom"
import { Context, Effect, Layer, Schema } from "effect"
import { Html, BrowserHost } from "@effect/ui/html"
import { MessageLog } from "@effect/ui"
import * as Socket from "effect/socket/Socket"

const window = new Window({ url: "http://localhost/" })
globalThis.window = window
globalThis.document = window.document
globalThis.HTMLElement = window.HTMLElement
globalThis.CustomEvent = window.CustomEvent

const seen = []
const memory = {
  enabled: true,
  record: (entry) => { seen.push(entry._tag) }
}

// Reproduce the DevTools composition: memory sink + socket sink, fanned out.
const Fanout = Layer.unwrap(
  Effect.gen(function* () {
    const sent = yield* Layer.build(
      MessageLog.socket("ws://127.0.0.1:4774/log", { buffer: 1_000 }).pipe(
        Layer.provide(Socket.layerWebSocketConstructorGlobal)
      )
    )
    const socketLog = Context.get(sent, MessageLog.MessageLog)
    return Layer.succeed(MessageLog.MessageLog, MessageLog.fanoutAll([memory, socketLog]))
  })
)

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
    BrowserHost.mount(Counter, {}, host, { head: false }).pipe(Layer.provide(Fanout))
  )
)
await new Promise((r) => setTimeout(r, 1500))
console.log("local sink:", JSON.stringify(seen))
process.exit(0)