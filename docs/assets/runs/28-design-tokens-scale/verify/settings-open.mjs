// Verifier harness (Run 28 round 2): open DSH Settings and select the Router section.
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
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text + ' ' + (r.result.exceptionDetails.exception?.description ?? '') }; return r.result?.result?.value }
const clickAt = async (x, y) => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }) }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(700)

const openMenu = await ev("(() => { const b=document.querySelector('[aria-label=\"Account menu\"]'); if(!b) return {ok:false}; const r=b.getBoundingClientRect(); return {ok:true, x:r.x+r.width/2, y:r.y+r.height/2} })()")
console.log("account menu", JSON.stringify(openMenu))
if (openMenu?.ok) await clickAt(openMenu.x, openMenu.y)
await sleep(900)
const menu = await ev(String.raw`(() => {
  const all = [...document.querySelectorAll('[role=menuitem],[role=menuitemradio],[role=option],button,a,li')]
  const vis = all.filter((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' })
  return vis.map((el) => ({ tag: el.tagName.toLowerCase(), role: el.getAttribute('role'), text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50), aria: el.getAttribute('aria-label'), x: +(el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2).toFixed(1), y: +(el.getBoundingClientRect().y + el.getBoundingClientRect().height / 2).toFixed(1) })).filter((e) => e.y > 0).slice(0, 60)
})()`)
console.log("menu", JSON.stringify(menu, null, 1))
writeFileSync(join(outDir, "settings-menu.json"), JSON.stringify({ openMenu, menu, at: new Date().toISOString() }, null, 2))
ws.close()
