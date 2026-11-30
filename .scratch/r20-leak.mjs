// Which listener leaks + does the real Overview mount hang?
import { Effect, Fiber, Layer, Schema } from "effect"
import { BrowserHost, Html, HtmlSubscription } from "@effect/ui/html"
import { Window } from "happy-dom"

const win = new Window()
Object.assign(globalThis, { window: win, document: win.document, HTMLElement: win.HTMLElement, Element: win.Element, Node: win.Node, customElements: win.customElements })

// instrument with event names
const added = []
const removed = []
const origAdd = win.document.addEventListener.bind(win.document)
const origRemove = win.document.removeEventListener.bind(win.document)
win.document.addEventListener = (name, ...a) => { added.push(name); return origAdd(name, ...a) }
win.document.removeEventListener = (name, ...a) => { removed.push(name); return origRemove(name, ...a) }

const Comp = Html.component({ name: "Comp", model: Schema.Struct({}), message: Schema.Never }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => h.p("hi"),
  subscriptions: () => [HtmlSubscription.onCustomEvent("probe:event", () => undefined)]
})

const container = win.document.createElement("div")
win.document.body.append(container)
const fiber = Effect.runFork(Layer.launch(BrowserHost.mount(Comp, {}, container, { head: false })))
await new Promise((r) => setTimeout(r, 80))
console.log("added:", JSON.stringify(added))
await Effect.runPromise(Fiber.interrupt(fiber))
container.replaceChildren()
await new Promise((r) => setTimeout(r, 80))
console.log("removed:", JSON.stringify(removed))
console.log("leaked:", JSON.stringify(added.filter((n) => !removed.includes(n))))
setTimeout(() => { console.log("HANG"); process.exit(1) }, 2000)
setTimeout(() => { console.log("CLEAN"); process.exit(0) }, 500)
