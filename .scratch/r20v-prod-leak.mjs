// Independent verifier experiment: dispose the Overview with the floor editor OPEN.
import "@ui-sdk/web/select"
import "@ui-sdk/web/tabs"
import "@ui-sdk/web/popover"
import "@ui-sdk/web/segmented-control"
import "@ui-sdk/web/pagination"
import "@ui-sdk/web/meter"
import "@ui-sdk/web/progress"
import { Window } from "happy-dom"

const win = new Window()
Object.assign(globalThis, {
  window: win, document: win.document, HTMLElement: win.HTMLElement,
  Element: win.Element, Node: win.Node, customElements: win.customElements,
  CustomEvent: win.CustomEvent, Event: win.Event
})
const log = []
const origAdd = win.document.addEventListener.bind(win.document)
const origRemove = win.document.removeEventListener.bind(win.document)
win.document.addEventListener = (name, ...a) => { log.push("add:" + name); return origAdd(name, ...a) }
win.document.removeEventListener = (name, ...a) => { log.push("remove:" + name); return origRemove(name, ...a) }
const { mountRouter } = await import("../packages/plugin/client/mount.ts")

const container = win.document.createElement("div")
win.document.body.append(container)
const mounted = mountRouter(container, null)
await new Promise((r) => setTimeout(r, 80))
const chip = container.querySelector('button[aria-label="Edit floorTps"]')
chip?.dispatchEvent(new win.Event("click", { bubbles: true }))
await new Promise((r) => setTimeout(r, 120))
const pop = container.querySelector(".router-editor-popover")
console.log("popoverOpen:", !!pop, "range:", pop?.querySelector("input")?.value)
console.log("logBeforeDispose:", JSON.stringify(log))
await mounted.dispose()
await new Promise((r) => setTimeout(r, 150))
console.log("logAfterDispose:", JSON.stringify(log))
const adds = log.filter((l) => l.startsWith("add:")).map((l) => l.slice(4))
const removes = log.filter((l) => l.startsWith("remove:")).map((l) => l.slice(7))
console.log("leaked:", JSON.stringify(adds.filter((n) => !removes.includes(n))))
console.log("childCount:", container.childElementCount)
setTimeout(() => { console.log("HANG"); process.exit(1) }, 2500)
setTimeout(() => { console.log("CLEAN"); process.exit(0) }, 1500)
