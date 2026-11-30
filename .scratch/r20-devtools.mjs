const CDP = "http://127.0.0.1:9350"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target = null
for (let i = 0; i < 50; i += 1) { try { const l = await (await fetch(CDP + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target) break } catch {} await sleep(200) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let id = 0; const pending = new Map()
ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id !== undefined && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const evl = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __ex: r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text }; return r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: process.argv[2] })
await sleep(7000)
// enable devtools + reload
await evl(`(() => { try { localStorage.routerDevtools = "1"; } catch {} return localStorage.routerDevtools })()`)
await send("Page.reload"); await sleep(8000)
// open Router
await evl(`(() => { const n = [...document.querySelectorAll("button,[role='button'],a,li")].find((x) => (x.textContent||"").trim()==="Router"); if (n) n.click(); return !!n })()`)
await sleep(5000)
const out = {}
// Editor-open path
await evl(`(() => { const c = document.querySelector('button[aria-label="Edit floorTps"]'); if (c) c.click(); return !!c })()`)
await sleep(900)
await evl(`(() => { const r = document.querySelector('input[aria-label="Edit floorTps"]'); if (r) { r.value = "42"; r.dispatchEvent(new Event("input", { bubbles: true })); } return !!r })()`)
await sleep(600)
out.p1 = await evl(`(async () => { const o = await (await fetch('/api/router/overview')).json(); const rev = o?.policy?.rev ?? 1; const cur = o?.policy?.floorTps ?? 30; const nf = cur === 44 ? 30 : 44; const r = await fetch('/api/router/policy',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({expectedRev:rev,patch:{floorTps:nf}})}); return { rev, cur, nf, status: r.status }; })()`)
await sleep(12000)
await evl(`(() => { const b = document.querySelector('button[aria-label="Refresh evidence"]'); if (b) b.click(); return !!b })()`)
await sleep(5000)
out.p1after = await evl(`(() => { const pop = document.querySelector('.router-editor-popover'); const r = document.querySelector('input[aria-label="Edit floorTps"]'); return { pop: !!pop, range: r ? r.value : null }; })()`)
// Editor-closed path
await evl(`(() => { const x = document.querySelector('button[aria-label="Close editor"]'); if (x) x.click(); return !!x })()`)
await sleep(800)
out.p2 = await evl(`(async () => { const o = await (await fetch('/api/router/overview')).json(); const rev = o?.policy?.rev ?? 1; const cur = o?.policy?.floorTps ?? 30; const nf = cur === 44 ? 30 : 44; const r = await fetch('/api/router/policy',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({expectedRev:rev,patch:{floorTps:nf}})}); return { rev, cur, nf, status: r.status }; })()`)
await sleep(12000)
await evl(`(() => { const b = document.querySelector('button[aria-label="Refresh evidence"]'); if (b) b.click(); return !!b })()`)
await sleep(5000)
out.p2after = await evl(`(() => ({ pop: !!document.querySelector('.router-editor-popover') }))()`)
console.log(JSON.stringify(out, null, 2))
ws.close(); process.exit(0)
