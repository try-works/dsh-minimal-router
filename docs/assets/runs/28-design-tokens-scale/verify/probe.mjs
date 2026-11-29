// Verifier harness (Run 28, S6): supporting probes.
// 1. --radius-popover (10px): the gear opens a vendor-popover portal outside the
//    shell, so measure it document-wide.
// 2. inherited line-height: some Overview mono labels set no line-height and
//    inherit the host's 15px; record the ancestor chain so the 15px value in the
//    table is attributed (it is not a source literal).
// 3. the responsive .router-statement rule at 390: confirm which font-size wins
//    (inline 19px vs the max-width:600 rule).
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

// --- 1. settings popover radius ---
await ev("(() => { const g=document.querySelector('[data-router-shell] .router-shell-gear'); if(g) g.click(); return true })()")
await sleep(900)
const settings = await ev(String.raw`(() => {
  const panel = document.querySelector('.router-shell-settings')
  if (panel === null) return { found: false }
  const s = getComputedStyle(panel)
  const r = panel.getBoundingClientRect()
  return { found: true, display: s.display, position: s.position, radius: s.borderRadius, borderColor: s.borderTopColor, borderStyle: s.borderTopStyle, width: +r.width.toFixed(1), height: +r.height.toFixed(1), inShell: document.querySelector('[data-router-shell] .router-shell-settings') !== null, text: (panel.innerText || '').replace(/\s+/g, ' ').slice(0, 120) }
})()`)
const settingsHit = await ev(String.raw`(() => {
  const panel = document.querySelector('.router-shell-settings')
  if (panel === null) return { found: false }
  const all = [...document.querySelectorAll('*')]
  const radius10 = all.filter((el) => { const s = getComputedStyle(el); return s.borderRadius === '10px' && el.getBoundingClientRect().width > 0 }).map((el) => el.tagName.toLowerCase() + '.' + (typeof el.className === 'string' ? el.className : ''))
  return { radius10elements: radius10.slice(0, 6) }
})()`)
await ev("(() => { const g=document.querySelector('[data-router-shell] .router-shell-gear'); if(g) g.click(); return true })()")
await sleep(500)

// --- 2. inherited line-height on Overview mono labels ---
const liveChain = await ev(String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  if (shell === null) return { found: false }
  const all = [...shell.querySelectorAll('div,span')]
  const live = all.find((el) => (el.textContent || '').trim() === 'LIVE')
  if (live === undefined) return { found: false, reason: 'LIVE not found' }
  const chain = []
  let node = live
  while (node !== null && chain.length < 12) {
    const s = getComputedStyle(node)
    chain.push({ tag: node.tagName.toLowerCase(), className: typeof node.className === 'string' ? node.className : '', fontSize: s.fontSize, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing })
    node = node.parentElement
  }
  return { found: true, chain }
})()`)

// --- 3. statement at 390 ---
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(1400)
const statement390 = await ev(String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  const el = shell === null ? null : shell.querySelector('.router-statement')
  if (el === null) return null
  const s = getComputedStyle(el)
  return { fontSize: s.fontSize, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing, inlineStyle: el.getAttribute('style') }
})()`)
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(600)
const out = { settings, settingsHit, liveChain, statement390, at: new Date().toISOString() }
writeFileSync(join(outDir, "probe.json"), JSON.stringify(out, null, 2) + "\n")
console.log(JSON.stringify(out, null, 1))
ws.close()
