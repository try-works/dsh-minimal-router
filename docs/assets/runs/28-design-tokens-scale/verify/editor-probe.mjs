// Verifier harness (Run 28, S6): editor-open tracking + radius.
// The Overview editor overlay carries two values the default-state table cannot
// see: the popover radius (--radius-popover, 10px) and the caption's 0.08em
// letter-spacing. Both are measured here on the live page.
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
await sleep(700)
const clicked = await ev("(() => { const b=[...document.querySelectorAll('[data-router-shell] button[aria-label^=\"Edit \"]')].find((x)=>x.getBoundingClientRect().width>0); if(!b) return {clicked:false}; b.click(); return {clicked:true, label:b.getAttribute('aria-label')} })()")
await sleep(900)
const probe = await ev(String.raw`(() => {
  const pop = document.querySelector('[data-router-shell] .router-editor-popover')
  if (pop === null) return { found: false }
  const s = getComputedStyle(pop)
  const r = pop.getBoundingClientRect()
  const span = pop.querySelector('span')
  const spans = [...pop.querySelectorAll('span')].map((el) => { const cs = getComputedStyle(el); return { text: (el.textContent || '').trim().slice(0, 24), fontSize: cs.fontSize, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing, color: cs.color } }).slice(0, 6)
  const close = pop.querySelector('button[aria-label="Close editor"]')
  const closeRead = close === null ? null : (() => { const cs = getComputedStyle(close); return { text: (close.textContent || '').trim(), fontSize: cs.fontSize, lineHeight: cs.lineHeight } })()
  return { found: true, popover: { radius: s.borderRadius, borderColor: s.borderTopColor, width: +r.width.toFixed(1), height: +r.height.toFixed(1) }, spans, close: closeRead, firstSpanLetterSpacing: span === null ? null : getComputedStyle(span).letterSpacing }
})()`)
// close again
const closed = await ev("(() => { const b=document.querySelector('[data-router-shell] button[aria-label=\"Close editor\"]'); if(b) b.click(); return true })()")
await sleep(400)
writeFileSync(join(outDir, "editor-probe.json"), JSON.stringify({ clicked, probe, closed, at: new Date().toISOString() }, null, 2) + "\n")
console.log(JSON.stringify({ clicked, probe }, null, 1))
ws.close()
