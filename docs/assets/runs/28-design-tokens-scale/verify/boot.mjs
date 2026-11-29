// Verifier harness (Run 28, S6): fresh instance, seeded ledger rows, headless Chrome.
// Usage: node boot.mjs --port 52346 --cdp 9412
import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, existsSync, readFileSync, openSync, rmSync } from "node:fs"
import { join } from "node:path"

const args = process.argv.slice(2)
const arg = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback }
const port = Number(arg("port", "52346"))
const cdpPort = Number(arg("cdp", "9412"))
const dataDir = "/tmp/r28v"
const outDir = new URL(".", import.meta.url).pathname
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[boot] " + line)

// 0. fresh data dir
rmSync(dataDir, { recursive: true, force: true })
mkdirSync(join(dataDir, "ledger"), { recursive: true })

// 1. Seed ledger rows with the EXACT schema the host validates
//    (packages/plugin/lib/host.js validateRow): omlxRequestId and agentId are
//    required keys and must be null or string; gate/scope/surface are closed
//    enums; turn/step/policyRev are non-negative integers.
const now = Date.now()
const at = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString()
const seed = [
  { id: "verify-28-1", requestId: "verify-28:1", omlxRequestId: null, agentId: null, decision: "remote", model: "deepseek-flash", reason: "main agents always run remote (mainScope remoteOnly)", contextTokens: 14200, floorTps: 9, latencyMs: 121, at: at(6), gate: "scope", scope: "remoteOnly", policyRev: 1, turn: 1, step: 1, applied: true, surface: "pre-step", provider: "deepseek-official", selectedModel: "deepseek-flash" },
  { id: "verify-28-2", requestId: "verify-28:2", omlxRequestId: null, agentId: "ver28", decision: "local", model: "qwen3-coder-30b", reason: "local 41.7 tps meets floor 9.0 tps", contextTokens: 9800, floorTps: 9, latencyMs: 118, at: at(5), gate: "floor", scope: "localAndRemote", policyRev: 1, turn: 1, step: 2, applied: true, surface: "pre-step", provider: "omlx", selectedModel: "qwen3-coder-30b" },
  { id: "verify-28-3", requestId: "verify-28:3", omlxRequestId: "omlx-verify-28-3", agentId: "ver28", decision: "local", model: "qwen3-coder-30b", reason: "local 39.0 tps meets floor 9.0 tps", contextTokens: 10100, floorTps: 9, latencyMs: 116, at: at(4), gate: "floor", scope: "localAndRemote", policyRev: 1, turn: 2, step: 1, applied: true, surface: "router_route", provider: "omlx", selectedModel: "qwen3-coder-30b" },
  { id: "verify-28-4", requestId: "verify-28:4", omlxRequestId: null, agentId: null, decision: "remote", model: "deepseek-flash", reason: "no local model is resident; residency gate sends the call remote", contextTokens: 18300, floorTps: 9, latencyMs: 130, at: at(3), gate: "residency", scope: "localAndRemote", policyRev: 1, turn: 2, step: 2, applied: false, surface: "pre-step", provider: "deepseek-official", selectedModel: "deepseek-flash", deferredTo: "local" },
  { id: "verify-28-5", requestId: "verify-28:5", omlxRequestId: null, agentId: "ver28", decision: "local", model: "qwen3-coder-30b", reason: "local 37.4 tps meets floor 9.0 tps", contextTokens: 22300, floorTps: 9, latencyMs: 127, at: at(2), gate: "headroom", scope: "localAndRemote", policyRev: 1, turn: 3, step: 1, applied: true, surface: "agent/status", provider: "omlx", selectedModel: "qwen3-coder-30b" },
  { id: "verify-28-6", requestId: "verify-28:6", omlxRequestId: null, agentId: null, decision: "remote", model: "deepseek-flash", reason: "local pool below floor; fallback to remote", contextTokens: 16400, floorTps: 9, latencyMs: 134, at: at(1), gate: "fallback", scope: "localAndRemote", policyRev: 1, turn: 3, step: 2, applied: false, surface: "pre-step", provider: "deepseek-official", selectedModel: "deepseek-flash", limitation: "floor unavailable" }
]
writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), seed.map((row) => JSON.stringify(row)).join("\n") + "\n")
log("seeded " + seed.length + " ledger rows at " + join(dataDir, "ledger", "ledger.jsonl"))

// 2. DevTools server (expected up with --dispatch; start if missing)
const devtoolsUp = async () => { try { const r = await fetch("http://127.0.0.1:4774/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "boot", version: "1" } } }) }); return r.status < 500 } catch { return false } }
let devtoolsStarted = false
if (!(await devtoolsUp())) {
  const bin = "node_modules/@effect/ui-devtools/dist/node/internal/bin.js"
  if (!existsSync(bin)) { console.error("[boot] devtools package missing; run pnpm vendor"); process.exit(2) }
  spawn(process.execPath, [bin, "--port", "4774", "--dispatch"], { stdio: "ignore", detached: true }).unref()
  for (let i = 0; i < 40 && !(await devtoolsUp()); i++) await sleep(300)
  if (!(await devtoolsUp())) { console.error("[boot] devtools server did not come up"); process.exit(2) }
  devtoolsStarted = true
}
log("devtools up on 4774 (started now: " + devtoolsStarted + ")")

// 3. fresh dsh instance on its own port, own data dir, OMLX_* unset
const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }
for (const key of Object.keys(env)) if (key.startsWith("OMLX_") || key.startsWith("DSH_ROUTER_OMLX_")) delete env[key]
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
if (token === null) { console.error("[boot] dsh did not print a token; see " + logPath); process.exit(1) }
log("dsh up on " + port)

// 4. headless Chrome with a fresh profile
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=" + cdpPort, "--user-data-dir=" + join(dataDir, "chrome"), "--no-first-run", "--window-size=1440,900", "about:blank"], { stdio: "ignore", detached: true })
chrome.unref()
let target = null
for (let i = 0; i < 60; i++) {
  try { const l = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target !== null) break } catch {}
  await sleep(300)
}
if (target === null) { console.error("[boot] chrome did not start"); process.exit(1) }
log("chrome up; CDP " + cdpPort)
writeFileSync(join(dataDir, "state.json"), JSON.stringify({ port, cdpPort, dataDir, token, dshPid: dshProc.pid, chromePid: chrome.pid, devtoolsStarted, seededRows: seed.length, at: new Date().toISOString() }, null, 2) + "\n")
console.log(JSON.stringify({ port, cdpPort, dataDir, tokenLength: token.length, dshPid: dshProc.pid, chromePid: chrome.pid }))
