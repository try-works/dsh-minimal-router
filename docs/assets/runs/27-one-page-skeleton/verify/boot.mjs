// Verifier harness (Run 27): fresh instance, seeded ledger rows, headless Chrome.
// Usage: node boot.mjs --port 52330 --cdp 9390
import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, existsSync, readFileSync, openSync, rmSync } from "node:fs"
import { join } from "node:path"

const args = process.argv.slice(2)
const arg = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback }
const port = Number(arg("port", "52330"))
const cdpPort = Number(arg("cdp", "9390"))
const dataDir = "/tmp/r27v"
const outDir = new URL(".", import.meta.url).pathname
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[boot] " + line)

// 0. fresh data dir (the task's rm -rf /tmp/r27v is also done by the caller)
rmSync(dataDir, { recursive: true, force: true })
mkdirSync(join(dataDir, "ledger"), { recursive: true })

// 1. Seed ledger rows with the EXACT schema the host validates (host.js validateRow):
//    omlxRequestId and agentId must be present and null; a missing key is invalid
//    and loadLedgerRows drops the row silently.
const now = Date.now()
const seed = [
  { id: "verify-27-1", requestId: "verify-27:1", omlxRequestId: null, agentId: null, decision: "remote", model: "deepseek-flash", reason: "remoteOnly scope only permits remote models", contextTokens: 12000, floorTps: 9, latencyMs: 121, at: new Date(now - 4 * 60000).toISOString(), gate: "scope", scope: "remoteOnly", policyRev: 1, turn: 1, step: 1, applied: false, surface: "pre-step", provider: "deepseek-official", selectedModel: "deepseek-flash" },
  { id: "verify-27-2", requestId: "verify-27:2", omlxRequestId: null, agentId: null, decision: "local", model: "qwen3-coder-30b", reason: "local 42.0 tps meets floor 9.0 tps", contextTokens: 9800, floorTps: 9, latencyMs: 118, at: new Date(now - 3 * 60000).toISOString(), gate: "floor", scope: "localAndRemote", policyRev: 1, turn: 1, step: 2, applied: true, surface: "pre-step", provider: "omlx", selectedModel: "qwen3-coder-30b" },
  { id: "verify-27-3", requestId: "verify-27:3", omlxRequestId: null, agentId: null, decision: "local", model: "qwen3-coder-30b", reason: "local 39.0 tps meets floor 9.0 tps", contextTokens: 10100, floorTps: 9, latencyMs: 116, at: new Date(now - 2 * 60000).toISOString(), gate: "floor", scope: "localAndRemote", policyRev: 1, turn: 2, step: 1, applied: true, surface: "pre-step", provider: "omlx", selectedModel: "qwen3-coder-30b" },
  { id: "verify-27-4", requestId: "verify-27:4", omlxRequestId: null, agentId: null, decision: "remote", model: "deepseek-flash", reason: "no local model is resident", contextTokens: 15300, floorTps: 9, latencyMs: 130, at: new Date(now - 1 * 60000).toISOString(), gate: "residency", scope: "localAndRemote", policyRev: 1, turn: 2, step: 2, applied: false, surface: "pre-step", provider: "deepseek-official", selectedModel: "deepseek-flash" }
]
writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), seed.map((r) => JSON.stringify(r)).join("\n") + "\n")
log("seeded " + seed.length + " ledger rows at " + join(dataDir, "ledger", "ledger.jsonl"))

// 2. DevTools server (already expected up with --dispatch; start if missing)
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
