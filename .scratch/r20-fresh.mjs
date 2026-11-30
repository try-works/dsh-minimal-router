const CDP = "http://127.0.0.1:9350"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target = null
for (let i = 0; i < 50; i += 1) { try { const l = await (await fetch(CDP + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target) break } catch {} await sleep(200) }
if (!target) { console.log("NO TARGET"); process.exit(1) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let id = 0; const pending = new Map()
ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id !== undefined && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const evl = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Page.navigate", { url: process.argv[2] })
await sleep(7000)
await evl(`(() => { try { localStorage.routerDevtools = "1"; } catch {} return localStorage.routerDevtools })()`)
await send("Page.reload"); await sleep(8000)
await evl(`(() => { const n = [...document.querySelectorAll("button,[role='button'],a,li")].find((x) => (x.textContent||"").trim()==="Router"); if (n) n.click(); return !!n })()`)
await sleep(5000)
console.log("READY");
// Keep the page open for 60s so the MCP can dispatch
await sleep(60000)
ws.close(); process.exit(0)
