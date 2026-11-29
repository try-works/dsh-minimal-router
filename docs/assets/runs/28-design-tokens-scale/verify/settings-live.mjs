// Verifier harness (Run 28 round 2): live token check of the DSH Settings → Router
// section. Opens Settings from the account menu when needed, selects Router, then
// measures the section subtree at 1440 and 390.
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

// ensure the settings Router nav exists; otherwise open Settings via the account menu
const navRouter = () => ev("(() => { const b=[...document.querySelectorAll('button')].filter(x=>x.textContent.trim()==='Router').map(x=>{const r=x.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,big:r.width>120,x0:r.x}}).filter(x=>x.x0>300); return b[0] ?? null })()")
let nav = await navRouter()
if (nav === null) {
  const account = await ev("(() => { const b=document.querySelector('[aria-label=\"Account menu\"]'); const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()")
  await clickAt(account.x, account.y)
  await sleep(900)
  const item = await ev("(() => { const els=[...document.querySelectorAll('[role=menuitem]')]; const el=els.find(x=>/settings/i.test(x.textContent||'')); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()")
  if (item !== null) { await clickAt(item.x, item.y); await sleep(2600) }
  nav = await navRouter()
}
if (nav === null) { console.error("[settings] cannot reach the Router settings section"); process.exit(2) }
await clickAt(nav.x, nav.y)
await sleep(1800)

const MEASURE = String.raw`(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' }
  const hasText = (el) => { for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim().length > 0) return true; return false }
  const label = (el) => { const cls = (typeof el.className === 'string' && el.className.trim().length > 0) ? '.' + el.className.trim().split(/\s+/).join('.') : ''; return el.tagName.toLowerCase() + cls }
  const all = [...document.querySelectorAll('body *')].filter(vis)
  const title = all.find((el) => (el.textContent || '').trim() === 'Router defaults' && el.children.length === 0)
  if (title === undefined) return { found: false, body: document.body.innerText.slice(0, 500) }
  // section root: nearest ancestor that also holds the save button / an input
  let root = title
  for (let i = 0; i < 6 && root !== null; i++) { if (root.querySelector('input, [data-router-settings-save]') !== null) break; root = root.parentElement }
  if (root === null) root = title.parentElement
  const els = [...root.querySelectorAll('*')].filter(vis)
  const textEls = els.filter(hasText)
  const fs = new Map(), lh = new Map(), fw = new Map(), radius = new Map()
  const add = (m, k, s) => { const key = String(k); if (!m.has(key)) m.set(key, { value: key, count: 0, samples: [] }); const e = m.get(key); e.count += 1; if (e.samples.length < 3) e.samples.push(s) }
  for (const el of textEls) {
    const s = getComputedStyle(el)
    const sample = label(el) + ' "' + (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) + '"'
    add(fs, s.fontSize, sample); add(lh, s.lineHeight, sample); add(fw, s.fontWeight, sample)
  }
  for (const el of els) {
    const s = getComputedStyle(el)
    if (s.borderRadius !== '0px') add(radius, s.borderRadius, label(el) + ' "' + (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30) + '"')
  }
  const one = (sel) => { const el = [...root.querySelectorAll(sel)].find(vis); if (el === undefined) return null; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { tag: label(el), text: (el.textContent || '').trim().slice(0, 40), fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight, borderRadius: s.borderRadius, height: +r.height.toFixed(1), width: +r.width.toFixed(1) } }
  const sorted = (m) => [...m.values()].sort((a, b) => parseFloat(a.value) - parseFloat(b.value))
  return {
    found: true,
    root: { tag: label(root), width: +root.getBoundingClientRect().width.toFixed(1) },
    title: one('div'),
    input: one('input'),
    save: one('[data-router-settings-save]'),
    fontSizes: sorted(fs), lineHeights: sorted(lh), fontWeights: sorted(fw), radii: sorted(radius),
    body: root.innerText.replace(/\s+/g, ' ').slice(0, 500)
  }
})()`

const out = { at1440: await ev(MEASURE) }
const shot1 = await send("Page.captureScreenshot", { format: "png" })
if (shot1.result?.data) writeFileSync(join(outDir, "settings-1440.png"), Buffer.from(shot1.result.data, "base64"))
console.log("[settings] 1440", JSON.stringify(out.at1440, null, 1))

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(1500)
out.at390 = await ev(MEASURE)
const shot2 = await send("Page.captureScreenshot", { format: "png" })
if (shot2.result?.data) writeFileSync(join(outDir, "settings-390.png"), Buffer.from(shot2.result.data, "base64"))
console.log("[settings] 390", JSON.stringify(out.at390, null, 1))
out.at = new Date().toISOString()
writeFileSync(join(outDir, "settings-live.json"), JSON.stringify(out, null, 2))
ws.close()
