// Verifier harness (Run 28, S6): find and open the gear/popover.
import { writeFileSync, readFileSync } from "node:fs"
import { join } from "node:path"
const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r28v/state.json", "utf8"))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const targets = await (await fetch("http://127.0.0.1:" + state.cdpPort + "/json/list")).json()
const target = targets.find((e) => e.type === "page")
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let seq = 0; const pending = new Map()
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text }; return r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(600)

const before = await ev(String.raw`(() => {
  const gears = [...document.querySelectorAll('.router-shell-gear')]
  return {
    gearCount: gears.length,
    gears: gears.map((g) => { const r = g.getBoundingClientRect(); return { label: g.getAttribute('aria-label'), expanded: g.getAttribute('aria-expanded'), x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), visible: r.width > 0 && r.height > 0, insidePopoverTrigger: g.closest('ui-popover-trigger') !== null } }),
    panels: document.querySelectorAll('[data-router-settings-panel]').length,
    popoverContents: document.querySelectorAll('ui-popover-content').length,
    customElements: { popover: typeof customElements !== 'undefined' && customElements.get('ui-popover') !== undefined, popoverTrigger: typeof customElements !== 'undefined' && customElements.get('ui-popover-trigger') !== undefined }
  }
})()`)
console.log("[probe2] before=" + JSON.stringify(before, null, 1))

// real pointer click on the visible gear's centre (window-relative CDP coords)
const gear = (before.gears ?? []).find((g) => g.visible)
let afterClick = null
if (gear !== undefined) {
  const x = gear.x + gear.w / 2
  const y = gear.y + gear.h / 2
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 })
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 })
  await sleep(900)
  afterClick = await ev(String.raw`(() => {
    const panels = [...document.querySelectorAll('[data-router-settings-panel], .router-shell-settings')]
    const read = (el) => {
      const s = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return { tag: el.tagName.toLowerCase(), className: typeof el.className === 'string' ? el.className : '', radius: s.borderRadius, borderColor: s.borderTopColor, borderStyle: s.borderTopStyle, display: s.display, width: +r.width.toFixed(1), height: +r.height.toFixed(1), text: (el.innerText || '').replace(/\s+/g, ' ').slice(0, 100) }
    }
    return {
      expanded: [...document.querySelectorAll('.router-shell-gear')].map((g) => g.getAttribute('aria-expanded')),
      panels: panels.map(read),
      radius10: [...document.querySelectorAll('*')].filter((el) => { const s = getComputedStyle(el); return s.borderRadius === '10px' && el.getBoundingClientRect().width > 0 }).map((el) => el.tagName.toLowerCase() + '.' + (typeof el.className === 'string' ? el.className : '')).slice(0, 8)
    }
  })()`)
}
console.log("[probe2] after=" + JSON.stringify(afterClick, null, 1))
const out = { before, afterClick, at: new Date().toISOString() }
writeFileSync(join(outDir, "probe2.json"), JSON.stringify(out, null, 2) + "\n")
ws.close()
