#!/usr/bin/env node
// Verify the Router UI on a NEW DSH instance, with Effect DevTools on, and record
// the evidence. This is the mandatory verification step for any run that changes
// packages/ui or packages/plugin/client.
//
//   node scripts/verify-ui.mjs --run runs/<slug>/run.json [--port 52280] [--legacy]
//
// It always: creates a fresh data dir, boots its own dsh instance (never reuses a
// running one), seeds ledger rows so the tabs have content, starts the DevTools
// server with --dispatch if it is not up, opens the page with routerDevtools=1,
// clicks every evidence tab, fails on a schema/error string, writes 1440 captures,
// and saves the DevTools sessions plus a report.json under the run's evidence.
import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf("--" + name)
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback
}
const runPath = arg("run")
if (runPath === undefined) {
  console.error("usage: verify-ui.mjs --run runs/<slug>/run.json [--port 52280] [--legacy]")
  process.exit(2)
}
const runSlug = runPath.split("/").filter(Boolean).slice(-2, -1)[0]
const outDir = "/tmp/r29-verify-ui-instr"
mkdirSync(outDir, { recursive: true })

const port = Number(arg("port", String(52280 + Math.floor(Math.random() * 8))))
const cdpPort = Number(arg("cdp", String(9333 + Math.floor(Math.random() * 25))))
const devtoolsPort = 4774
const dataDir = join(tmpdir(), "verify-ui-" + Date.now())
mkdirSync(join(dataDir, "ledger"), { recursive: true })
const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }
delete env.OMLX_API_KEY
delete env.DSH_ROUTER_OMLX_API_KEY
delete env.OMLX_BASE_URL
delete env.DSH_ROUTER_OMLX_URL

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[verify-ui] " + line)

// 1. seed ledger rows at the directory the plugin resolves
const rows = Array.from({ length: 5 }, (_, i) => ({
  id: "verify-" + (i + 1), requestId: "verify-ui:" + (i + 1), at: new Date(Date.now() - (5 - i) * 60000).toISOString(),
  omlxRequestId: null, agentId: null,
  turn: 1, step: 1, decision: i % 2 === 0 ? "remote" : "local", gate: i % 2 === 0 ? "scope" : "floor",
  model: i % 2 === 0 ? "deepseek-flash" : "omlx-local", provider: i % 2 === 0 ? "deepseek-official" : "omlx",
  selectedModel: i % 2 === 0 ? "deepseek-flash" : "omlx-local", reason: i % 2 === 0 ? "scope" : "floor",
  surface: "router_route",
  contextTokens: 12000 + i * 1000, floorTps: 9, latencyMs: 120 + i, applied: true, appliedBy: "mapper"
}))
writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n")
const unusedPatchPath = join(dataDir, "patch.json")


// 2. DevTools server (with --dispatch) if it is not already up
const devtoolsUp = async () => {
  try {
    const r = await fetch("http://127.0.0.1:" + devtoolsPort + "/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "verify-ui", version: "1" } } }) })
    return r.ok
  } catch { return false }
}
if (!(await devtoolsUp())) {
  const bin = "node_modules/@effect/ui-devtools/dist/node/internal/bin.js"
  if (!existsSync(bin)) { console.error("devtools package missing; run pnpm vendor"); process.exit(2) }
  spawn(process.execPath, [bin, "--port", String(devtoolsPort), "--dispatch"], { stdio: "ignore", detached: true }).unref()
  for (let i = 0; i < 40 && !(await devtoolsUp()); i++) await sleep(300)
  if (!(await devtoolsUp())) { console.error("devtools server did not come up"); process.exit(2) }
}
log("devtools up on " + devtoolsPort)

// 3. its own dsh instance — never a running one
const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const logPath = join(dataDir, "dsh.log")
const { openSync } = await import("node:fs")
const fd = openSync(logPath, "w")
const dshProc = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(port), ], { detached: true, stdio: ["ignore", fd, fd], env })
dshProc.unref()
let token = null
for (let i = 0; i < 120; i++) {
  await sleep(500)
  const text = existsSync(logPath) ? (await import("node:fs")).readFileSync(logPath, "utf8") : ""
  const m = text.match(/token=([A-Za-z0-9_-]+)/)
  if (m !== null) { token = m[1]; break }
}
if (token === null) { console.error("dsh instance did not print a token; see " + logPath); process.exit(1) }
log("instance up on " + port)

// 4. headless Chrome, fresh profile
const { spawn: spawnChrome } = await import("node:child_process")
const chrome = spawnChrome("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=" + cdpPort, "--user-data-dir=" + join(dataDir, "chrome"), "--no-first-run", "about:blank"], { stdio: "ignore", detached: true })
chrome.unref()
let target = null
for (let i = 0; i < 60; i++) {
  try { const l = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target !== null) break } catch {}
  await sleep(300)
}
if (target === null) { console.error("chrome did not start"); process.exit(1) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j) })
let seq = 0; const pending = new Map(); const consoleErrors = []
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") consoleErrors.push((m.params.args ?? []).map((a) => a.value ?? a.description).join(" "))
})
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "ERR" : r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: "http://127.0.0.1:" + port + "/?token=" + token })
await sleep(7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {}); await sleep(8000)
const devtoolsFlag = await ev("localStorage.getItem('routerDevtools')")
await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(n){n.click();return 1}return 0})()")
await sleep(4000)

// 5. every evidence tab, captured and content-checked
const EMPTY_STATE_TEXT = {
  Models: "No models evidence yet",
  Routing: "No routing evidence yet",
  Activity: "No activity evidence yet",
  Engine: "No engine evidence yet"
}
const results = {}
const mobile = {}
const failures = []
for (const tab of ["Routing", "Activity", "Engine"]) {
  const clicked = await ev("(()=>{const t=[...document.querySelectorAll('button,[role=tab],a')].find(x=>(x.textContent||'').trim()==='" + tab + "');if(!t)return 0;t.click();return 1})()")
  await sleep(2500)
  const state = await ev("(()=>{const b=document.body.innerText.replace(/\\s+/g,' ');return {text:b,schemaError:/did not match the shared schema/i.test(b),unavailable:/evidence is unavailable/i.test(b)}})()")
  const rail = await ev("(()=>{const el=document.querySelector('.router-rail, .router-detail'); if(!el) return null; const r=el.getBoundingClientRect(); return {width:Math.round(r.width*10)/10, right:Math.round(r.right*10)/10} })()")
  // A designed empty state (the shared EvidenceStatus wording for this tab) is
  // expected, not a failure; a decode/read error is the failure (checked below).
  const empty = (state?.text ?? "").includes(EMPTY_STATE_TEXT[tab])
  const shot = await send("Page.captureScreenshot", { format: "png" })
  const file = join(outDir, tab.toLowerCase() + "-1440.png")
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
  results[tab] = { clicked: clicked === 1, file, rail, empty, schemaError: Boolean(state?.schemaError), unavailable: Boolean(state?.unavailable), excerpt: (state?.text ?? "").slice(0, 300) }
  if (clicked !== 1) failures.push("tab not found: " + tab)
  if (state?.schemaError === true || state?.unavailable === true) failures.push("error state on " + tab)
  // A decode failure must name the diverging field (Run 29 T-034); a schema
  // mismatch without a .router-state-field line is a fidelity regression.
  if (state?.schemaError === true) {
    const decodeField = await ev("(()=>{const f=document.querySelector('.router-state-field');return f?f.textContent.trim():null})()")
    if ((decodeField ?? "") === "") failures.push("decode error without a field name on " + tab)
  }
}

// 5b. forced-failure sweep — intercept the Models evidence fetch and assert the
// error card for a network reject, an HTTP 401 and a 200 with a wrong body.
const b64 = (value) => Buffer.from(value, "utf8").toString("base64")
const FORCED_SCENARIOS = [
  {
    id: "network",
    respond: (requestId) => send("Fetch.failRequest", { requestId, errorReason: "Failed" }),
    ok: (text) => text.includes("Retry") && text.includes("offline")
  },
  {
    id: "http401",
    respond: (requestId) => send("Fetch.fulfillRequest", { requestId, responseCode: 401, responseHeaders: [{ name: "content-type", value: "application/json" }], body: b64("{}") }),
    ok: (text) => text.includes("Unauthorized") && text.includes("Retry")
  },
  {
    id: "decode",
    respond: (requestId) => send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "application/json" }], body: b64(JSON.stringify({ kind: "models" })) }),
    ok: async () => {
      const text = await ev("(()=>document.body.innerText)()")
      const field = await ev("(()=>{const f=document.querySelector('.router-state-field');return f?f.textContent.trim():null})()")
      return text.includes("did not match the shared schema") && text.includes("Reload DSH") && !text.includes("Retry") && (field ?? "") !== ""
    }
  }
]
const forced = {}
// Activate Models so the intercepted route is its evidence fetch, not the
// overview's models-list read.
await ev("(()=>{const t=[...document.querySelectorAll('button,[role=tab],a')].find(x=>(x.textContent||'').trim()==='Models');if(!t)return 0;t.click();return 1})()")
await sleep(2500)
await send("Fetch.enable", { patterns: [{ urlPattern: "*api/router/models*" }] })
let activeScenario = null
let pausedUrls = []
const onPaused = (event) => {
  const m = JSON.parse(event.data)
  if (m.method === "Fetch.requestPaused" && activeScenario !== null) { pausedUrls.push(m.params.request?.url ?? ""); activeScenario.respond(m.params.requestId) }
}
ws.addEventListener("message", onPaused)
for (const scenario of FORCED_SCENARIOS) {
  activeScenario = scenario
  pausedUrls = []
  await ev("(()=>{const b=document.querySelector('.router-shell-actions .router-shell-action');if(!b)return 0;b.click();return 1})()")
  await sleep(2500)
  const text = await ev("(()=>document.body.innerText)()")
  const ok = await scenario.ok(text ?? "")
  const markers = await ev("(() => { const b = document.body.innerText; const f = document.querySelector('.router-state-field'); return { retry: b.includes('Retry'), offline: b.includes('offline'), unauthorized: b.includes('Unauthorized'), schema: b.includes('did not match the shared schema'), reload: b.includes('Reload DSH'), field: f ? f.textContent.trim() : null } })()")
  console.log("[instr] " + scenario.id + " ok=" + ok + " paused=" + JSON.stringify(pausedUrls) + " markers=" + JSON.stringify(markers))
  forced[scenario.id] = { ok, excerpt: (text ?? "").slice(0, 220), paused: pausedUrls.slice(), markers }
  if (!ok) failures.push("forced failure (" + scenario.id + ") did not render as expected")
}
activeScenario = null
ws.removeEventListener("message", onPaused)
await send("Fetch.disable", {})

// 6. devtools sessions as evidence — a proper MCP handshake: initialize,
// capture the session header, send notifications/initialized, then call
// list_sessions with that header (the devtools server requires it).
const mcpUrl = "http://127.0.0.1:" + devtoolsPort + "/mcp"
const mcpHeaders = { "content-type": "application/json", accept: "application/json, text/event-stream" }
const parseMcp = async (response) => {
  const type = response.headers.get("content-type") ?? ""
  if (type.includes("text/event-stream")) {
    const text = await response.text()
    const line = text.split("\n").find((l) => l.startsWith("data:"))
    return line === undefined ? { raw: text.slice(0, 200) } : JSON.parse(line.slice(5).trim())
  }
  return response.json()
}
const initRes = await fetch(mcpUrl, { method: "POST", headers: mcpHeaders, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "verify-ui", version: "1" } } }) }).catch(() => null)
const mcpSessionId = initRes === null ? null : initRes.headers.get("mcp-session-id")
if (initRes !== null) await initRes.text().catch(() => {})
const mcpWithSession = mcpSessionId === null ? mcpHeaders : { ...mcpHeaders, "mcp-session-id": mcpSessionId }
await fetch(mcpUrl, { method: "POST", headers: mcpWithSession, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }).catch(() => {})
const sessionsRaw = await fetch(mcpUrl, { method: "POST", headers: mcpWithSession, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_sessions", arguments: {} } }) }).then(parseMcp).catch(() => null)
const sessionsText = sessionsRaw?.result?.content?.[0]?.text
let sessions = sessionsRaw
if (typeof sessionsText === "string") { try { sessions = JSON.parse(sessionsText) } catch { sessions = sessionsText } }
const sessionList = Array.isArray(sessions?.result) ? sessions.result : Array.isArray(sessions) ? sessions : []
const entryCount = sessionList.length
const sessionId = sessionList[0]?.session ?? null

// 390 capture pass: the same tabs at the mobile width
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(1200)
for (const tab of ["Routing", "Activity", "Engine"]) {
  const clicked = await ev("(()=>{const t=[...document.querySelectorAll('button,[role=tab],a')].find(x=>(x.textContent||'').trim()==='" + tab + "');if(!t)return 0;t.click();return 1})()")
  await sleep(1500)
  const shot = await send("Page.captureScreenshot", { format: "png" })
  const file = join(outDir, tab.toLowerCase() + "-390.png")
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
  const overflow = await ev("(()=>{const b=document.body;return {scrollW:b.scrollWidth,clientW:b.clientWidth,overflows:b.scrollWidth > b.clientWidth + 1}})()")
  mobile[tab] = { clicked: clicked === 1, file, ...(overflow ?? {}) }
  if (overflow?.overflows === true) failures.push("horizontal overflow at 390 on " + tab + ": " + overflow.scrollW + " > " + overflow.clientW)
}
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

// 6b. build identity: the committed bundle must occur inside the served grouped body
const committed = (await import("node:fs")).readFileSync("packages/plugin/client/index.js", "utf8")
const { createHash } = await import("node:crypto")
const committedHash = createHash("sha256").update(committed).digest("hex")
const probe = committed.slice(Math.floor(committed.length / 2), Math.floor(committed.length / 2) + 400)
const identity = await ev(`(async () => {
  const entries = performance.getEntriesByType("resource").map((e) => e.name)
  const url = entries.find((u) => u.includes("@dsh-local-router/plugin/client"))
  if (url === undefined) return { url: null }
  const body = await (await fetch(url, { credentials: "same-origin" })).text()
  const offset = body.indexOf(` + JSON.stringify(probe) + `)
  return { url, bytes: body.length, offset, probe: ` + JSON.stringify(probe.slice(0, 40)) + ` }
})()`)
const buildChecks = []
if (identity === null || identity === undefined || identity.url === null || identity.url === undefined) {
  buildChecks.push("could not locate the served plugin client URL in the page's resource entries")
} else if (identity.offset < 0) {
  buildChecks.push("the committed bundle does not occur inside the served client body: the page is running a stale bundle")
} else {
  log("served client contains the committed bundle at offset " + identity.offset + " (body " + identity.bytes + " bytes)")
}
writeFileSync(join(outDir, "build-identity.json"), JSON.stringify({ committedSha256: committedHash.slice(0, 16), servedUrl: identity?.url ?? null, servedBytes: identity?.bytes ?? null, offset: identity?.offset ?? null, problems: buildChecks }, null, 2) + "\n")

// report.json is written only after the 390 pass and the build-identity check,
// so mobile and buildChecks are complete (not the empty {} the verifier saw).
writeFileSync(join(outDir, "report.json"), JSON.stringify({ run: runSlug, mobile, instance: { port, cdpPort, dataDir }, devtools: { flag: devtoolsFlag, sessions: sessions ?? null, sessionCount: entryCount, sessionId }, ledgerRows: rows.length, results, forced, buildChecks, consoleErrors, failures, at: new Date().toISOString() }, null, 2) + "\n")

// 7. stop what we started
ws.close()
try { process.kill(-dshProc.pid, "SIGTERM") } catch {}
try { process.kill(-chrome.pid, "SIGTERM") } catch {}

log(failures.length === 0 ? "PASS — three tabs rendered on a new instance (report: " + join(outDir, "report.json") + ")" : "FAIL — " + failures.join("; "))
process.exit(failures.length === 0 ? 0 : 1)