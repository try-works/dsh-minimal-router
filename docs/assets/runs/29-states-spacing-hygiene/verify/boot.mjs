// Verifier harness (Run 29, S6): fresh instance with ZERO ledger rows, DevTools up,
// headless Chrome on CDP. Usage: node boot.mjs --port 52352 --cdp 9415
import { spawn, spawnSync } from "node:child_process"
import { mkdirSync, writeFileSync, existsSync, readFileSync, openSync, rmSync } from "node:fs"
import { join } from "node:path"

const args = process.argv.slice(2)
const arg = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback }
const port = Number(arg("port", "52352"))
const cdpPort = Number(arg("cdp", "9415"))
const dataDir = "/tmp/r29v"
const outDir = new URL(".", import.meta.url).pathname
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[boot] " + line)

// 0. fresh data dir, ledger dir present but NO ledger rows: the first boot must be empty.
rmSync(dataDir, { recursive: true, force: true })
mkdirSync(join(dataDir, "ledger"), { recursive: true })
log("zero-row data dir at " + dataDir)

// 1. DevTools server on 4774 with --dispatch (start only if missing)
const devtoolsUp = async () => { try { const r = await fetch("http://127.0.0.1:4774/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "r29-boot", version: "1" } } }) }); return r.status < 500 } catch { return false } }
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

// 2. fresh dsh instance on its own port, own data dir, OMLX_* unset
const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }
for (const key of Object.keys(env)) if (key.startsWith("OMLX_") || key.startsWith("DSH_ROUTER_OMLX_")) delete env[key]
const logPath = join(dataDir, "dsh.log")
const fd = openSync(logPath, "w")
const dshProc = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(port)], { detached: true, stdio: ["ignore", fd, fd], env })
dshProc.unref()
const readToken = () => { for (let i = 0; i < 160; i++) { const text = existsSync(logPath) ? readFileSync(logPath, "utf8") : ""; const m = text.match(/token=([A-Za-z0-9_-]+)/); if (m !== null) return m[1]; spawnSync("sleep", ["0.5"]) } return null }
let token = null
for (let i = 0; i < 160 && token === null; i++) { await sleep(500); const text = existsSync(logPath) ? readFileSync(logPath, "utf8") : ""; const m = text.match(/token=([A-Za-z0-9_-]+)/); if (m !== null) token = m[1] }
if (token === null) { console.error("[boot] dsh did not print a token; see " + logPath); process.exit(1) }
log("dsh up on " + port)

// 3. headless Chrome with a fresh profile
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=" + cdpPort, "--user-data-dir=" + join(dataDir, "chrome"), "--no-first-run", "--window-size=1440,900", "about:blank"], { stdio: "ignore", detached: true })
chrome.unref()
let target = null
for (let i = 0; i < 80; i++) {
  try { const l = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target !== null) break } catch {}
  await sleep(300)
}
if (target === null) { console.error("[boot] chrome did not start"); process.exit(1) }
log("chrome up; CDP " + cdpPort)

writeFileSync(join(dataDir, "state.json"), JSON.stringify({ port, cdpPort, dataDir, token, dshPid: dshProc.pid, chromePid: chrome.pid, devtoolsStarted, startedAt: new Date().toISOString() }, null, 2) + "\n")
console.log(JSON.stringify({ port, cdpPort, dataDir, tokenLength: token.length, dshPid: dshProc.pid, chromePid: chrome.pid }))
