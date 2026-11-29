// Extra verifier probes (Run 27): the 390 Engine content-box overflow and a
// footer capture that shows the rail's right edge next to the footer's.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r27v/state.json", "utf8"))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const list = await (await fetch("http://127.0.0.1:" + state.cdpPort + "/json/list")).json()
const target = list.find((e) => e.type === "page")
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let seq = 0; const pending = new Map()
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text + " " + (r.result.exceptionDetails.exception?.description ?? "") }; return r.result?.result?.value }
const clickTab = async (label) => { await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()===" + JSON.stringify(label) + "); if(!b) return false; b.click(); return true })()"); await sleep(2600) }
const capture = async (name, width, height) => { const s = await send("Page.captureScreenshot", { format: "png" }); if (s.result?.data) writeFileSync(join(outDir, name), Buffer.from(s.result.data, "base64")); return { file: join(outDir, name), w: width, h: height } }
await send("Page.enable"); await send("Runtime.enable")
const out = {}

// 1. Engine at 390: what overflows the frame's content box?
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(700)
await clickTab("Engine")
out.engine390 = await ev(`(() => {
  const frames = [...document.querySelectorAll('[data-page-frame]')]
  const frame = frames.find((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && getComputedStyle(el).display !== 'none' })
  const cs = getComputedStyle(frame)
  const fr = frame.getBoundingClientRect()
  const contentLeft = fr.left + parseFloat(cs.paddingLeft)
  const contentRight = fr.right - parseFloat(cs.paddingRight)
  const cls = (el) => String((el.className && el.className.baseVal !== undefined) ? el.className.baseVal : el.className)
  const offenders = [...frame.querySelectorAll('*')].map((el) => {
    const r = el.getBoundingClientRect()
    return { tag: el.tagName, cls: cls(el).slice(0, 70), left: +r.left.toFixed(1), right: +r.right.toFixed(1), width: +r.width.toFixed(1), scrollW: el.scrollWidth, clientW: el.clientWidth }
  }).filter((x) => x.right > contentRight + 1 || x.left < contentLeft - 1)
  return { frame: { left: +fr.left.toFixed(1), right: +fr.right.toFixed(1), width: +fr.width.toFixed(1) }, paddingLeft: cs.paddingLeft, paddingRight: cs.paddingRight, contentLeft: +contentLeft.toFixed(1), contentRight: +contentRight.toFixed(1), frameScrollW: frame.scrollWidth, frameClientW: frame.clientWidth, offenders: offenders.slice(0, 25), text: frame.innerText.replace(/\s+/g, ' ').slice(0, 200) }
})()`)
await capture("engine-390.png", 390, 844)
console.log("engine390", JSON.stringify(out.engine390?.offenders ?? out.engine390))

// 2. Routing at 1440: scroll the footer into view and capture rail + footer together.
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(900)
await clickTab("Routing")
out.routingFooter = await ev(`(() => {
  const frames = [...document.querySelectorAll('[data-page-frame]')]
  const frame = frames.find((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && getComputedStyle(el).display !== 'none' })
  const footer = frame.querySelector('.page-frame-footer')
  footer.scrollIntoView({ block: 'end' })
  return true
})()`)
await sleep(700)
out.routingFooterRects = await ev(`(() => {
  const frames = [...document.querySelectorAll('[data-page-frame]')]
  const frame = frames.find((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && getComputedStyle(el).display !== 'none' })
  const cs = getComputedStyle(frame); const fr = frame.getBoundingClientRect()
  const footer = frame.querySelector('.page-frame-footer'); const rail = frame.querySelector('.router-rail')
  const frr = footer.getBoundingClientRect(); const rr = rail.getBoundingClientRect()
  const scroll = [...document.querySelectorAll('*')].filter((el) => el.scrollTop > 0).map((el) => ({ tag: el.tagName, cls: String(el.className).slice(0, 40), scrollTop: el.scrollTop })).slice(0, 5)
  return { footerRight: +frr.right.toFixed(2), railRight: +rr.right.toFixed(2), delta: +(rr.right - frr.right).toFixed(2), contentRight: +(fr.right - parseFloat(cs.paddingRight)).toFixed(2), footerVisible: frr.top < window.innerHeight && frr.bottom > 0, scrollContainers: scroll }
})()`)
out.routingFooter1440 = await capture("routing-footer-1440.png", 1440, 900)
console.log("routingFooterRects", JSON.stringify(out.routingFooterRects))

// 3. Routing at 390: footer + rail (single column) capture.
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(900)
await clickTab("Routing")
await ev(`(() => { const frames=[...document.querySelectorAll('[data-page-frame]')]; const f=frames.find((el)=>{const r=el.getBoundingClientRect();return r.width>1&&getComputedStyle(el).display!=='none'}); f.querySelector('.page-frame-footer').scrollIntoView({block:'end'}); return true })()`)
await sleep(700)
out.routingFooter390Rects = await ev(`(() => {
  const frames = [...document.querySelectorAll('[data-page-frame]')]
  const frame = frames.find((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && getComputedStyle(el).display !== 'none' })
  const footer = frame.querySelector('.page-frame-footer'); const rail = frame.querySelector('.router-rail')
  const frr = footer.getBoundingClientRect(); const rr = rail.getBoundingClientRect()
  const grid = frame.querySelector('.page-body')
  return { footerRight: +frr.right.toFixed(2), railRight: +rr.right.toFixed(2), delta: +(rr.right - frr.right).toFixed(2), grid: grid === null ? null : getComputedStyle(grid).gridTemplateColumns, footerVisible: frr.top < window.innerHeight && frr.bottom > 0 }
})()`)
out.routingFooter390 = await capture("routing-footer-390.png", 390, 844)
console.log("routingFooter390Rects", JSON.stringify(out.routingFooter390Rects))
writeFileSync(join(outDir, "probe.json"), JSON.stringify(out, null, 2) + "\n")
ws.close()
