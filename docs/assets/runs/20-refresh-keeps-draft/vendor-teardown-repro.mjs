// Minimal repro for the @effect/ui subscription teardown gap (Run 20 follow-up).
// An unconditional HtmlSubscription.onCustomEvent document listener leaks on dispose:
// the BrowserHost's own "visibilitychange" listener is removed, but the subscription's
// "probe:event" listener is not. A single mount+dispose still exits (the happy-dom
// listener does not keep node alive by itself), but the 9-test mount.test.ts process
// hangs because the leaked listener/fiber survives across tests.
//
// Run: NODE --experimental-strip-types docs/assets/runs/20-refresh-keeps-draft/vendor-teardown-repro.mjs
import { Effect, Fiber, Layer, Schema } from "effect"
import { BrowserHost, Html, HtmlSubscription } from "@effect/ui/html"
import { Window } from "happy-dom"

const win = new Window()
Object.assign(globalThis, { window: win, document: win.document, HTMLElement: win.HTMLElement, Element: win.Element, Node: win.Node, customElements: win.customElements })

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
