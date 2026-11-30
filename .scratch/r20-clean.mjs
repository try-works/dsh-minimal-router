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
const readFloor = () => evl(`(() => { const els = [...document.querySelectorAll('.router-overview *')].filter(e => e.children.length === 0 && /TPS FLOOR/.test(e.textContent||'')); return els.map(e => e.textContent.trim()); })()`)

await send("Page.enable"); await send("Runtime.enable")
// reload fresh
await send("Page.reload"); await sleep(7000)

const out = {}
out.floorAfterReload = await readFloor()
// open editor + set draft 42
await evl(`(() => { const c = document.querySelector('button[aria-label="Edit floorTps"]'); c && c.click(); return !!c })()`)
await sleep(700)
await evl(`(() => { const r = document.querySelector('input[aria-label="Edit floorTps"]'); if (r) { r.value="42"; r.dispatchEvent(new Event('input',{bubbles:true})); } return !!r })()`)
await sleep(500)
await evl(`(() => { const p = document.querySelector('.router-overview'); if (p) p.setAttribute('data-r20-clean','1'); return !!p })()`)
out.before = await evl(`(() => { const pop = document.querySelector('.router-editor-popover'); const r = document.querySelector('input[aria-label="Edit floorTps"]'); return { pop: !!pop, range: r?r.value:null }; })()`)
// POST toggle
out.payload = await evl(`(async () => { const o = await (await fetch('/api/router/overview')).json(); const rev=o.policy.rev, cur=o.policy.floorTps; const nf = cur===44?30:44; const r = await fetch('/api/router/policy',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({expectedRev:rev,patch:{floorTps:nf}})}); return {rev,cur,nf,status:r.status}; })()`)
// click Refresh
await evl(`(() => { const b = document.querySelector('button[aria-label="Refresh evidence"]'); b && b.click(); return !!b })()`)
await sleep(6000)
out.after = await evl(`(() => { const pop = document.querySelector('.router-editor-popover'); const r = document.querySelector('input[aria-label="Edit floorTps"]'); const p = document.querySelector('.router-overview'); return { pop: !!pop, range: r?r.value:null, pageMarkerKept: p ? p.getAttribute('data-r20-clean') : null, overviewCount: document.querySelectorAll('.router-overview').length }; })()`)
out.floorAfterRefresh = await readFloor()
console.log(JSON.stringify(out, null, 2));
ws.close(); process.exit(0)
