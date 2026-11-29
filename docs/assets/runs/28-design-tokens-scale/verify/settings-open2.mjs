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

const isMenuOpen = await ev("document.querySelectorAll('[role=menuitem]').length > 0 && [...document.querySelectorAll('[role=menuitem]')].some(el=>/settings/i.test(el.textContent||''))")
console.log("menu open?", isMenuOpen)
if (isMenuOpen !== true) {
  const account = await ev("(() => { const b=document.querySelector('[aria-label=\"Account menu\"]'); const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()")
  await clickAt(account.x, account.y)
  await sleep(900)
}
const item = await ev("(() => { const els=[...document.querySelectorAll('[role=menuitem]')]; const el=els.find(x=>/settings/i.test(x.textContent||'')); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,text:el.textContent.trim()} })()")
console.log("settings item", JSON.stringify(item))
if (item !== null) { await clickAt(item.x, item.y); await sleep(2600) }
const page = await ev(String.raw`(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' }
  const nav = [...document.querySelectorAll('button,a,[role=tab],[role=menuitem],li,div')].filter(vis).filter((el) => { const t=(el.textContent||'').trim(); return t.length < 40 && t.length > 0 }).map((el) => ({ tag: el.tagName.toLowerCase(), text: (el.textContent||'').replace(/\s+/g,' ').trim().slice(0,40), aria: el.getAttribute('aria-label') }))
  return { url: location.href, title: document.title, body: document.body.innerText.slice(0, 900), nav: nav.slice(0, 60), dialog: document.querySelectorAll('[role=dialog]').length }
})()`)
console.log(JSON.stringify(page, null, 1))
writeFileSync(join(outDir, "settings-page.json"), JSON.stringify({ item, page, at: new Date().toISOString() }, null, 2))
ws.close()
