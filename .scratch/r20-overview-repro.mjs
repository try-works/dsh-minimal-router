import { Effect, Fiber } from "effect"
import { Window } from "happy-dom"
import { mountRouter } from "../packages/plugin/client/mount.ts"
import "@ui-sdk/web/select"
import "@ui-sdk/web/tabs"
import "@ui-sdk/web/popover"

const win = new Window()
Object.assign(globalThis, { window: win, document: win.document, HTMLElement: win.HTMLElement, Element: win.Element, Node: win.Node, customElements: win.customElements })

const container = win.document.createElement("div")
win.document.body.append(container)
const mounted = mountRouter(container)
await new Promise((r) => setTimeout(r, 80))
console.log("mounted, text len:", container.textContent?.length)
await mounted.dispose()
await new Promise((r) => setTimeout(r, 80))
console.log("disposed, childElementCount:", container.childElementCount)
setTimeout(() => { console.log("HANG"); process.exit(1) }, 2000)
setTimeout(() => { console.log("CLEAN"); process.exit(0) }, 500)
