// Verifier harness (Run 28 round 2): DSH Settings → Router live token check.
// Opens Settings from the account menu, selects the Router section, measures every
// visible text element there, and captures 1440 and 390.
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
const clickText = async (text) => {
  const hit = await ev("(() => { const els=[...document.querySelectorAll('button,a,[role=menuitem],[role=tab],li,div')]; const v=(el)=>{const r=el.getBoundingClientRect();const s=getComputedStyle(el);return r.width>1&&r.height>1&&s.display!=='none'&&s.visibility!=='hidden'}; const el=els.filter(v).find((x)=>(x.textContent||'').replace(/\s+/g,' ').trim()===" + JSON.stringify(text) + "); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,tag:el.tagName.toLowerCase()} })()")
  if (hit === null) return { clicked: false, text }
  await clickAt(hit.x, hit.y)
  return { clicked: true, text, tag: hit.tag }
}
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(800)

// 1. account menu -> Settings
const account = await ev("(() => { const b=document.querySelector('[aria-label=\"Account menu\"]'); const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()")
await clickAt(account.x, account.y)
await sleep(800)
const settingsClick = await clickText("Settings⌥⌘,")
await sleep(2500)
const afterSettings = await ev("(() => ({ url: location.href, text: document.body.innerText.slice(0, 600), tokensStyle: document.head.querySelector('style[data-router-tokens]') !== null }))()")
console.log("settings click", JSON.stringify(settingsClick), "url", afterSettings?.url, "tokensStyle", afterSettings?.tokensStyle)

// 2. find a Router nav entry in Settings and click it
const nav = await ev(String.raw`(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' }
  const els = [...document.querySelectorAll('button,a,[role=tab],[role=menuitem],li,div')].filter(vis)
  const hits = els.filter((el) => /^router$/i.test((el.textContent || '').trim()) || /router/i.test(el.getAttribute('aria-label') || ''))
  return hits.map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim().slice(0, 30), aria: el.getAttribute('aria-label'), x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } }).slice(0, 10)
})()`)
console.log("nav hits", JSON.stringify(nav, null, 1))

ws.close()
