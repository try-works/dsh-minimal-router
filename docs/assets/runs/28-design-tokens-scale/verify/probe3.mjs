// Verifier harness (Run 28, S6): popover structure + settings radius.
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
await sleep(500)
const gear = await ev("(() => { const g=document.querySelector('.router-shell-gear'); const r=g.getBoundingClientRect(); return { x:r.x+r.width/2, y:r.y+r.height/2 } })()")
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: gear.x, y: gear.y, button: "left", clickCount: 1 })
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: gear.x, y: gear.y, button: "left", clickCount: 1 })
await sleep(1000)
const structure = await ev(String.raw`(() => {
  const content = document.querySelector('ui-popover-content')
  if (content === null) return { found: false }
  const read = (el) => {
    const s = getComputedStyle(el)
    return { tag: el.tagName.toLowerCase(), className: typeof el.className === 'string' ? el.className : '', attrs: [...el.attributes].map((a) => a.name + '=' + a.value).slice(0, 8), radius: s.borderRadius, borderColor: s.borderTopColor, background: s.backgroundColor, display: s.display, fontSize: s.fontSize, lineHeight: s.lineHeight }
  }
  const walk = (el, depth) => depth > 3 ? [] : [read(el), ...[...el.children].flatMap((c) => walk(c, depth + 1))]
  return { found: true, html: content.outerHTML.slice(0, 1600), nodes: walk(content, 0) }
})()`)
console.log(JSON.stringify(structure, null, 1))
// close it again with the pointer so no capture is left open
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: gear.x, y: gear.y, button: "left", clickCount: 1 })
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: gear.x, y: gear.y, button: "left", clickCount: 1 })
await sleep(500)
writeFileSync(join(outDir, "probe3.json"), JSON.stringify({ structure, at: new Date().toISOString() }, null, 2) + "\n")
ws.close()
