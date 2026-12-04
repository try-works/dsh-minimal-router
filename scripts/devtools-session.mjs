#!/usr/bin/env node
// Boot a live DSH instance + headless Chrome with the Router page open and
// Effect UI DevTools on, then stay alive so an agent can drive the page through
// the DevTools MCP server on 4774. Evidence only: never part of the test suite.
//
//   node scripts/devtools-session.mjs [--port 52290] [--tab Context]
import { spawn, spawnSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf("--" + name)
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback
}
const port = Number(arg("port", "52290"))
const cdpPort = Number(arg("cdp", "9411"))
const devtoolsPort = 4774
const tab = arg("tab", "Context")
// --data-dir <path> reuses an existing router data dir (the live engine
// connection, the real ledger, the saved settings). Without it the session gets
// a throwaway temp dir seeded with three synthetic ledger rows, so a capture can
// never disturb real data.
const sharedDataDir = arg("data-dir", "")
const dataDir = sharedDataDir !== "" ? sharedDataDir : join(tmpdir(), "devtools-session-" + Date.now())
mkdirSync(join(dataDir, "ledger"), { recursive: true })
// Three synthetic rows: NEW Run-36 writes only (four gates, role, skips,
// tpsSource, applied/not-applied reason). No legacy scope row: verify-ui owns
// the one deliberate migration fixture.
const seedRow = (i) => {
  const local = i % 2 === 1
  const model = local ? "omlx-local" : "deepseek-flash"
  const gate = local ? "floor" : i === 0 ? "residency" : "fallback"
  const skipReason = gate === "residency" ? "no local model is resident" : "omlx-local 8.0 tps is below floor 9.0 tps"
  return {
    id: "dt-" + (i + 1), requestId: "devtools:" + (i + 1), at: new Date(Date.now() - (3 - i) * 60000).toISOString(),
    omlxRequestId: null, agentId: null, turn: 1, step: 1, decision: local ? "local" : "remote",
    gate, model, provider: local ? "omlx" : "deepseek-official", selectedModel: model,
    role: ["l1", "l2", "l3"][i],
    skips: local || gate === "fallback" ? [] : [{ model: "omlx-local", reason: skipReason }],
    tpsSource: local ? "measured" : "unknown",
    reason: local ? "local " + model + " 42.0 tps meets floor 9.0 tps" : skipReason,
    surface: "router_route", contextTokens: 12000 + i * 1000,
    floorTps: 9, latencyMs: 120 + i,
    applied: i !== 2, ...(i === 2 ? { notAppliedReason: "step fixed" } : { appliedBy: "mapper" })
  }
}
const rows = sharedDataDir === "" ? Array.from({ length: 3 }, (_, i) => seedRow(i)) : []
if (rows.length > 0) writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n")
const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[devtools-session] " + line)

// 1. DevTools server with dispatch on (the harness may already own 4774).
const up = async () => {
  try {
    const r = await fetch("http://127.0.0.1:" + devtoolsPort + "/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "probe", version: "1" } } }) })
    return r.ok || r.status === 400
  } catch { return false }
}
if (!(await up())) {
  spawn(process.execPath, ["node_modules/@effect/ui-devtools/dist/node/internal/bin.js", "--port", String(devtoolsPort), "--dispatch"], { stdio: "ignore", detached: true }).unref()
  for (let i = 0; i < 40 && !(await up()); i++) await sleep(300)
}
log("devtools up on " + devtoolsPort)

// 2. dsh instance on its own port and data dir.
const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const logPath = join(dataDir, "dsh.log")
const { openSync, readFileSync } = await import("node:fs")
const fd = openSync(logPath, "w")
const child = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(port)], { detached: true, stdio: ["ignore", fd, fd], env })
child.unref()
let token = null
for (let i = 0; i < 120; i++) {
  await sleep(500)
  const text = readFileSync(logPath, "utf8")
  const m = text.match(/token=([A-Za-z0-9_-]+)/)
  if (m !== null) { token = m[1]; break }
}
if (token === null) { console.error("instance did not print a token; see " + logPath); process.exit(1) }
log("instance up on " + port)

// 3. headless Chrome, CDP, open the page with the DevTools flag.
spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=" + cdpPort, "--user-data-dir=" + join(dataDir, "chrome"), "--no-first-run", "about:blank"], { stdio: "ignore", detached: true }).unref()
let target = null
for (let i = 0; i < 60; i++) {
  try { const l = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target != null) break } catch {}
  await sleep(300)
}
if (target === null) { console.error("chrome did not start"); process.exit(1) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j) })
let seq = 0
const waiting = new Map()
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data)
  if (m.id !== undefined && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id) }
})
const send = (method, params) => new Promise((resolve) => { const id = ++seq; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "ERR" : r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: "http://127.0.0.1:" + port + "/?token=" + token })
await sleep(6000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(7000)
// The Router main page lives behind the sidebar entry; open it like a person would.
await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(n){n.click();return 1}return 0})()")
await sleep(4000)
for (let i = 0; i < 40; i++) {
  const ok = await ev("(()=>document.body.innerText.includes('Context')&&document.body.innerText.includes('Roles'))()")
  if (ok === true) break
  await sleep(500)
}
const clicked = await ev("(()=>{const el=[...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()===" + JSON.stringify(tab) + ");if(!el)return 0;el.click();return 1})()")
await sleep(3000)
const rendered = await ev("(()=>document.body.innerText.includes('restrict child tools')||document.body.innerText.includes('ADVISOR'))()")
log("tab " + tab + " clicked=" + clicked + " rendered=" + rendered)
waitingWrite({ port, cdpPort, dataDir, token, tab, clicked, rendered })
function waitingWrite(value) { writeFileSync("/tmp/devtools-session.json", JSON.stringify(value, null, 2)) }
console.log(JSON.stringify({ ready: true, port, cdpPort, dataDir, token, tab, clicked, rendered }))
setInterval(() => {}, 1 << 30)
