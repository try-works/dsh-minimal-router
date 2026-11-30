// Run 20 S6 live verification: editor open + real payload change + Refresh -> draft survives.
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
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
// hard reload to fetch the rebuilt bundle
await send("Page.reload"); await sleep(8000)

const out = {}
// open Router
out.routerOpened = await evl(`(() => { const n = [...document.querySelectorAll("button,[role='button'],a,li")].find((x) => (x.textContent||"").trim()==="Router"); if (n) { n.click(); return true } return false })()`)
await sleep(5000)
// open floor editor
out.editorOpened = await evl(`(() => { const c = document.querySelector('button[aria-label="Edit floorTps"]'); if (!c) return false; c.click(); return true })()`)
await sleep(900)
// set draft 42
out.draftSet = await evl(`(() => { const r = document.querySelector('input[aria-label="Edit floorTps"]'); if (!r) return false; r.value = "42"; r.dispatchEvent(new Event("input", { bubbles: true })); return true })()`)
await sleep(600)
out.before = await evl(`(() => { const pop = document.querySelector('.router-editor-popover'); const r = document.querySelector('input[aria-label="Edit floorTps"]'); return { pop: !!pop, range: r ? r.value : null }; })()`)
out.floorBefore = await readFloor()
await send("Page.captureScreenshot", { format: "png" }).then(async (r) => { const fs = await import("node:fs"); fs.mkdirSync("docs/assets/runs/20-refresh-keeps-draft", { recursive: true }); fs.writeFileSync("docs/assets/runs/20-refresh-keeps-draft/s6-before-refresh.png", Buffer.from(r.result.data, "base64")) })
// real payload change: toggle floor
out.payload = await evl(`(async () => { const o = await (await fetch('/api/router/overview')).json(); const rev = o?.policy?.rev ?? 1; const cur = o?.policy?.floorTps ?? 30; const nf = cur === 44 ? 30 : 44; const r = await fetch('/api/router/policy',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({expectedRev:rev,patch:{floorTps:nf}})}); return { rev, cur, nf, status: r.status }; })()`)
await sleep(500)
// click Refresh
out.refreshClicked = await evl(`(() => { const b = document.querySelector('button[aria-label="Refresh evidence"]'); if (!b) return false; b.click(); return true })()`)
await sleep(5000)
out.after = await evl(`(() => { const pop = document.querySelector('.router-editor-popover'); const r = document.querySelector('input[aria-label="Edit floorTps"]'); return { pop: !!pop, range: r ? r.value : null }; })()`)
out.floorAfter = await readFloor()
await send("Page.captureScreenshot", { format: "png" }).then(async (r) => { const fs = await import("node:fs"); fs.writeFileSync("docs/assets/runs/20-refresh-keeps-draft/s6-after-refresh.png", Buffer.from(r.result.data, "base64")) })

console.log(JSON.stringify(out, null, 2))
ws.close(); process.exit(0)
