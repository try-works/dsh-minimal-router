// Verifier experiment: does a conditional (production-shaped) document subscription
// created mid-life detach on dispose, while an unconditional one at mount leaks?
import { Effect, Fiber, Layer, Schema } from "effect"
import { UiSchema } from "@effect/ui"
import { BrowserHost, Html, HtmlSubscription } from "@effect/ui/html"
import { Window } from "happy-dom"

const variant = process.argv[2]
const win = new Window()
Object.assign(globalThis, {
  window: win, document: win.document, HTMLElement: win.HTMLElement,
  Element: win.Element, Node: win.Node, CustomEvent: win.CustomEvent, Event: win.Event
})
const added = []
const removed = []
const origAdd = win.document.addEventListener.bind(win.document)
const origRemove = win.document.removeEventListener.bind(win.document)
win.document.addEventListener = (name, ...a) => { added.push(name); return origAdd(name, ...a) }
win.document.removeEventListener = (name, ...a) => { removed.push(name); return origRemove(name, ...a) }

const Msg = UiSchema.TaggedEnum({ Toggled: {}, Announced: {} })
const Comp = Html.component({
  name: "Comp",
  model: Schema.Struct({ open: Schema.Boolean }),
  message: Msg
}).make({
  init: () => ({ open: false }),
  update: {
    Toggled: ($) => $.evolve({ open: !$.model.open }),
    Announced: ($) => $.model
  },
  view: (h, model) => h.div.children(
    h.button.attr("type", "button").attr("aria-label", "toggle").on("click", Msg.Toggled()).children("toggle"),
    h.p(model.open ? "open" : "closed")
  ),
  subscriptions: (args) => {
    const open = args.model.open
    if (variant === "unconditional") return [HtmlSubscription.onCustomEvent("probe:event", () => undefined)]
    return [open && HtmlSubscription.onCustomEvent("probe:event", () => undefined)]
  }
})

const container = win.document.createElement("div")
win.document.body.append(container)
const fiber = Effect.runFork(Layer.launch(BrowserHost.mount(Comp, {}, container, { head: false })))
await new Promise((r) => setTimeout(r, 80))
if (variant !== "unconditional" && variant !== "gated-closed") {
  const button = container.querySelector('button[aria-label="toggle"]')
  button?.dispatchEvent(new win.Event("click", { bubbles: true }))
  await new Promise((r) => setTimeout(r, 120))
}
console.log("variant:", variant, "text:", container.textContent)
console.log("addedBeforeDispose:", JSON.stringify(added))
await Effect.runPromise(Fiber.interrupt(fiber))
container.replaceChildren()
await new Promise((r) => setTimeout(r, 100))
console.log("added:", JSON.stringify(added))
console.log("removed:", JSON.stringify(removed))
console.log("leaked:", JSON.stringify(added.filter((n) => !removed.includes(n))))
setTimeout(() => { console.log("HANG"); process.exit(1) }, 2500)
setTimeout(() => { console.log("CLEAN"); process.exit(0) }, 1200)
