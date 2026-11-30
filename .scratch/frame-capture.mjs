// Frame-invariance proof: Routing in the error state at 1440 must keep the
// split rail and the live footer ("snapshot HH:MM · policy rN").
import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, existsSync, readFileSync, openSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"

const port = 52309
const cdpPort = 9358
const dataDir = join(tmpdir(), "frame-capture-" + Date.now())
mkdirSync(join(dataDir, "ledger"), { recursive: true })
const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }
delete env.OMLX_API_KEY
delete env.DSH_ROUTER_OMLX_API_KEY
delete env.OMLX_BASE_URL
delete env.DSH_ROUTER_OMLX_URL

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const rows = Array.from({ length: 5 }, (_, i) => ({
  id: "fr-" + (i + 1), requestId: "frame-capture:" + (i + 1), at: new Date(Date.now() - (5 - i) * 60000).toISOString(),
  omlxRequestId: null, agentId: null, turn: 1, step: 1,
  decision: i % 2 === 0 ? "remote" : "local", gate: i % 2 === 0 ? "scope" : "floor",
  model: i % 2 === 0 ? "deepseek-flash" : "omlx-local", provider: i % 2 === 0 ? "deepseek-official" : "omlx",
  selectedModel: i % 2 === 0 ? "deepseek-flash" : "omlx-local", reason: i % 2 === 0 ? "scope" : "floor",
  surface: "router_route", contextTokens: 12000 + i * 1000, floorTps: 9, latencyMs: 120 + i, applied: true, appliedBy: "mapper"
}))
writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n")

const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const logPath = join(dataDir, "dsh.log")
const fd = openSync(logPath, "w")
const dshProc = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(port)], { detached: true, stdio: ["ignore", fd, fd], env })
dshProc.unref()
let token = null
for (let i = 0; i < 120; i++) {
  await sleep(500)
  const text = existsSync(logPath) ? readFileSync(logPath, "utf8") : ""
  const m = text.match(/token=([A-Za-z0-9_-]+)/)
  if (m !== null) { token = m[1]; break }
}
if (token === null) { console.error("no token"); process.exit(1) }

const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=" + cdpPort, "--user-data-dir=" + join(dataDir, "chrome"), "--no-first-run", "about:blank"], { stdio: "ignore", detached: true })
chrome.unref()
let target = null
for (let i = 0; i < 60; i++) {
  try { const l = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target !== null) break } catch {}
  await sleep(300)
}
if (target === null) { console.error("chrome not up"); process.exit(1) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j) })
let seq = 0; const pending = new Map()
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "ERR" : r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: "http://127.0.0.1:" + port + "/?token=" + token })
await sleep(7000)
await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(n){n.click();return 1}return 0})()")
await sleep(4000)
await ev("(()=>{const t=[...document.querySelectorAll('button,[role=tab],a')].find(x=>(x.textContent||'').trim()==='Routing');if(!t)return 0;t.click();return 1})()")
await sleep(2500)

const before = await ev("(()=>{const fr=[...document.querySelectorAll('.page-frame')].find(e=>e.getBoundingClientRect().height>0);const ft=[...document.querySelectorAll('.page-frame-footer-text')].find(e=>e.getBoundingClientRect().height>0);const rail=[...document.querySelectorAll('.page-body')].find(e=>e.getBoundingClientRect().height>0);return {footer:ft?ft.textContent.trim():null,variant:fr?fr.getAttribute('data-variant'):null,hasRail:!!rail}})()")

await send("Fetch.enable", { patterns: [{ urlPattern: "*api/router/routing*" }] })
const onPaused = (e) => { const m = JSON.parse(e.data); if (m.method === "Fetch.requestPaused") send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify({ kind: "routing" }), "utf8").toString("base64") }) }
ws.addEventListener("message", onPaused)
await ev("(()=>{const b=document.querySelector('.router-shell-actions .router-shell-action');if(!b)return 0;b.click();return 1})()")
await sleep(3000)
const after = await ev("(()=>{const fr=[...document.querySelectorAll('.page-frame')].find(e=>e.getBoundingClientRect().height>0);const ft=[...document.querySelectorAll('.page-frame-footer-text')].find(e=>e.getBoundingClientRect().height>0);const rail=[...document.querySelectorAll('.page-body')].find(e=>e.getBoundingClientRect().height>0);const field=[...document.querySelectorAll('.router-state-field')].find(e=>e.getBoundingClientRect().height>0);const label=[...document.querySelectorAll('.router-state-label')].find(e=>e.getBoundingClientRect().height>0);return {footer:ft?ft.textContent.trim():null,variant:fr?fr.getAttribute('data-variant'):null,hasRail:!!rail,field:field?field.textContent.trim():null,state:label?label.textContent.trim():null}})()")
const shot = await send("Page.captureScreenshot", { format: "png" })
if (shot.result?.data) writeFileSync("docs/assets/runs/29-states-spacing-hygiene/verify-ui/routing-error-1440.png", Buffer.from(shot.result.data, "base64"))

console.log("BEFORE:", JSON.stringify(before))
console.log("AFTER :", JSON.stringify(after))
console.log("SPLIT_RAIL_KEPT:", after?.variant === "split" && after?.hasRail === true)
console.log("LIVE_FOOTER_KEPT:", typeof after?.footer === "string" && /snapshot \d\d:\d\d · policy r\d/.test(after.footer))
ws.close()
try { process.kill(-dshProc.pid, "SIGTERM") } catch {}
try { process.kill(-chrome.pid, "SIGTERM") } catch {}
