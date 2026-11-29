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
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text }; return r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(900)
await ev("(() => { const b=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')].find(x=>(x.textContent||'').trim()==='Engine'); if(b) b.click(); return true })()")
await sleep(2600)
const rects = await ev(`(() => {
  const frames = [...document.querySelectorAll('[data-page-frame]')]
  const frame = frames.find((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && getComputedStyle(el).display !== 'none' })
  const footer = frame.querySelector('.page-frame-footer')
  footer.scrollIntoView({ block: 'end' })
  const spans = [...footer.querySelectorAll('.page-frame-footer-text')].map((s) => ({ text: s.textContent, left: +s.getBoundingClientRect().left.toFixed(1), right: +s.getBoundingClientRect().right.toFixed(1) }))
  const fr = frame.getBoundingClientRect(); const cs = getComputedStyle(frame)
  return { frameRight: +fr.right.toFixed(1), contentRight: +(fr.right - parseFloat(cs.paddingRight)).toFixed(1), frameScrollW: frame.scrollWidth, frameClientW: frame.clientWidth, spans }
})()`)
await sleep(600)
const shot = await send("Page.captureScreenshot", { format: "png" })
const file = join(outDir, "engine-footer-390.png")
if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
console.log(JSON.stringify({ rects, file }))
writeFileSync(join(outDir, "probe-engine-footer.json"), JSON.stringify({ rects, file }, null, 2) + "\n")
ws.close()
