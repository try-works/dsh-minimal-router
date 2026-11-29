// Verifier harness (Run 28 round 2): find and open DSH Settings → Router.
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
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(800)

const candidates = await ev(String.raw`(() => {
  const all = [...document.querySelectorAll('button,a,[role=button],[role=menuitem],li,div[tabindex]')]
  const vis = all.filter((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' })
  const describe = (el) => ({ tag: el.tagName.toLowerCase(), text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), aria: el.getAttribute('aria-label'), cls: typeof el.className === 'string' ? el.className.slice(0, 60) : '', href: el.getAttribute('href') })
  const hits = vis.filter((el) => /setting|prefer|gear|config/i.test((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '') + ' ' + (typeof el.className === 'string' ? el.className : ''))).map(describe)
  const sidebar = vis.filter((el) => el.getBoundingClientRect().left < 280 && el.getBoundingClientRect().top < 900).map(describe).slice(0, 40)
  return { hits: hits.slice(0, 30), sidebar: sidebar.slice(0, 40), hash: location.hash, url: location.href, title: document.title }
})()`)
console.log(JSON.stringify(candidates, null, 1))
writeFileSync(join(outDir, "settings-probe.json"), JSON.stringify({ candidates, at: new Date().toISOString() }, null, 2))
ws.close()
