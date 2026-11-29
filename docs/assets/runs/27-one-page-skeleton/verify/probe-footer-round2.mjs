// Round 2 re-verification (F-V27-01): footer at 390 and 1440 after the fix.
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
const clickTab = async (label) => { await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()===" + JSON.stringify(label) + "); if(b) b.click(); return true })()"); await sleep(2600) }
const SETUP = "const frames=[...document.querySelectorAll('[data-page-frame]')]; const frame=frames.find((el)=>{const r=el.getBoundingClientRect();return r.width>1&&getComputedStyle(el).display!=='none'});"
const measureExpr = "(() => {" + SETUP + " const footer=frame.querySelector('.page-frame-footer'); const cs=getComputedStyle(frame); const fr=frame.getBoundingClientRect(); const contentRight=fr.right-parseFloat(cs.paddingRight); const rect=(el)=>{const r=el.getBoundingClientRect();return {left:+r.left.toFixed(2),right:+r.right.toFixed(2),top:+r.top.toFixed(2),bottom:+r.bottom.toFixed(2),width:+r.width.toFixed(2),height:+r.height.toFixed(2)}}; const spans=[...footer.querySelectorAll('.page-frame-footer-text')].map((s)=>({text:s.textContent,rect:rect(s),scrollW:s.scrollWidth,clientW:s.clientWidth,ellipsized:s.scrollWidth>s.clientWidth+1,overflow:getComputedStyle(s).overflow,textOverflow:getComputedStyle(s).textOverflow,whiteSpace:getComputedStyle(s).whiteSpace})); const tops=[...new Set(spans.map((s)=>s.rect.top))]; return {frame:rect(frame),contentRight:+contentRight.toFixed(2),frameScrollW:frame.scrollWidth,frameClientW:frame.clientWidth,footer:Object.assign(rect(footer),{flexWrap:getComputedStyle(footer).flexWrap,lines:tops.length}),spans,clipped:spans.filter((s)=>s.rect.right>contentRight+0.5||s.ellipsized===true),allSpansWithinFrame:spans.every((s)=>s.rect.right<=fr.right+0.5&&s.ellipsized===false)} })()"
const measure = () => ev(measureExpr)
await send("Page.enable"); await send("Runtime.enable")
const out = {}

// 1440: footer must still be one line
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(800)
for (const tab of ["Engine", "Routing"]) {
  await clickTab(tab)
  const m = await measure()
  out["1440-" + tab] = m
  const s = await send("Page.captureScreenshot", { format: "png" })
  if (s.result?.data) writeFileSync(join(outDir, "engine-footer-1440-round2-" + tab.toLowerCase() + ".png"), Buffer.from(s.result.data, "base64"))
  console.log("1440 " + tab + " lines=" + m?.footer?.lines + " wrap=" + m?.footer?.flexWrap + " frameOverflow=" + (m?.frameScrollW > m?.frameClientW) + " clipped=" + JSON.stringify(m?.clipped?.length ?? null))
}

// 390: Engine footer must not overflow; labels fully visible
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(900)
await clickTab("Engine")
await ev("(() => { " + SETUP + " frame.querySelector('.page-frame-footer').scrollIntoView({ block: 'end' }); return true })()")
await sleep(600)
const m390 = await measure()
out["390-Engine"] = m390
const s390 = await send("Page.captureScreenshot", { format: "png" })
if (s390.result?.data) writeFileSync(join(outDir, "engine-footer-390-round2.png"), Buffer.from(s390.result.data, "base64"))
console.log("390 Engine " + JSON.stringify({ frameScrollW: m390?.frameScrollW, frameClientW: m390?.frameClientW, footer: m390?.footer, spans: m390?.spans, clipped: m390?.clipped, allSpansWithinFrame: m390?.allSpansWithinFrame }))
writeFileSync(join(outDir, "probe-footer-round2.json"), JSON.stringify(out, null, 2) + "\n")
ws.close()
