// Minimal repro: one unconditional onCustomEvent subscription, mount + dispose, does the process exit?
import { Effect, Fiber, Layer, Schema } from "effect"
import { BrowserHost, Html, HtmlSubscription } from "@effect/ui/html"
import { Window } from "happy-dom"

const win = new Window()
Object.assign(globalThis, { window: win, document: win.document, HTMLElement: win.HTMLElement, Element: win.Element, Node: win.Node, customElements: win.customElements })

const Message = Schema.Never
const Comp = Html.component({ name: "Comp", model: Schema.Struct({}), message: Message }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => h.p("hi"),
  subscriptions: () => [HtmlSubscription.onCustomEvent("probe:event", () => undefined)]
})

// instrument add/removeEventListener on the document
let addCount = 0, removeCount = 0
const origAdd = win.document.addEventListener.bind(win.document)
const origRemove = win.document.removeEventListener.bind(win.document)
win.document.addEventListener = (...a) => { addCount += 1; return origAdd(...a) }
win.document.removeEventListener = (...a) => { removeCount += 1; return origRemove(...a) }

const container = win.document.createElement("div")
win.document.body.append(container)
const fiber = Effect.runFork(Layer.launch(BrowserHost.mount(Comp, {}, container, { head: false })))
await new Promise((r) => setTimeout(r, 80))
console.log("after mount: addCount=" + addCount + " removeCount=" + removeCount)
await Effect.runPromise(Fiber.interrupt(fiber))
container.replaceChildren()
await new Promise((r) => setTimeout(r, 80))
console.log("after dispose: addCount=" + addCount + " removeCount=" + removeCount)

// schedule a self-check: if the process is still alive in 2s, that is the hang
setTimeout(() => { console.log("HANG: process still alive 2s after dispose"); process.exit(1) }, 2000)
setTimeout(() => { console.log("CLEAN: process would exit"); process.exit(0) }, 500)
