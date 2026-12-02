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
import { spawn, spawnSync } from "node:child_process"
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
  console.error("usage: verify-ui.mjs --run runs/<slug>/run.json [--port 52280] [--legacy] [--force-build-id <value>]")
  process.exit(2)
}
const runSlug = runPath.split("/").filter(Boolean).slice(-2, -1)[0]
const outDir = join("docs", "assets", "runs", runSlug, "verify-ui")
mkdirSync(outDir, { recursive: true })

const port = Number(arg("port", String(52280 + Math.floor(Math.random() * 8))))
const cdpPort = Number(arg("cdp", String(9333 + Math.floor(Math.random() * 25))))
const devtoolsPort = 4774
// Run 30 (DEC-30-03): a controlled mismatch. When set, the harness boots a SECOND
// instance whose host reports this forced id through the real /api/router/health
// route, then asserts the banner/warn/chip on that live pair.
const forceBuildId = arg("force-build-id")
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
let seq = 0; const pending = new Map(); const consoleErrors = []; const consoleWarns = []
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") consoleErrors.push((m.params.args ?? []).map((a) => a.value ?? a.description).join(" "))
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "warning") consoleWarns.push((m.params.args ?? []).map((a) => a.value ?? a.description).join(" "))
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
      return text.includes("did not match the shared schema") && text.includes("Reload page") && !text.includes("Retry") && (field ?? "") !== ""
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
const onPaused = (event) => {
  const m = JSON.parse(event.data)
  if (m.method === "Fetch.requestPaused" && activeScenario !== null) activeScenario.respond(m.params.requestId)
}
ws.addEventListener("message", onPaused)
for (const scenario of FORCED_SCENARIOS) {
  activeScenario = scenario
  await ev("(()=>{const b=document.querySelector('.router-shell-actions .router-shell-action');if(!b)return 0;b.click();return 1})()")
  await sleep(2500)
  const text = await ev("(()=>document.body.innerText)()")
  const ok = await scenario.ok(text ?? "")
  forced[scenario.id] = { ok, excerpt: (text ?? "").slice(0, 220) }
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

// 6b. client bundle identity: the committed bundle must occur inside the served
// grouped body. This is a CLIENT-ONLY check (the page is running the bundle the
// repo built); the host-vs-client handshake is the separate 6c block below.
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
// 6c. host-vs-client handshake (Run 30 R-30-03): the live /api/router/health
// buildId must equal the served client's stamped id. A missing host id or a
// mismatch fails. This is distinct from the client-bundle-identity check above.
const buildIdSource = (await import("node:fs")).readFileSync("packages/plugin/lib/build-id.js", "utf8")
const committedBuildId = (/export const buildId = "([0-9a-f]{64})"/.exec(buildIdSource) ?? [])[1] ?? null
const handshake = await ev(`(async () => {
  const entries = performance.getEntriesByType("resource").map((e) => e.name)
  const url = entries.find((u) => u.includes("@dsh-local-router/plugin/client"))
  let hostBuildId = null
  try {
    const health = await (await fetch("/api/router/health", { credentials: "same-origin" })).json()
    hostBuildId = typeof health.buildId === "string" ? health.buildId : null
  } catch (e) {}
  let clientBuildId = null
  if (url !== undefined) {
    try {
      const body = await (await fetch(url, { credentials: "same-origin" })).text()
      const m = /clientBuildId[ =]*[^;"]*"([0-9a-f]{64})"/.exec(body)
      clientBuildId = m === null ? null : m[1]
    } catch (e) {}
  }
  return { url: url ?? null, hostBuildId, clientBuildId }
})()`)
const handshakeChecks = []
if (handshake?.hostBuildId == null) {
  handshakeChecks.push("the live /api/router/health reported no buildId")
} else if (handshake.clientBuildId == null) {
  handshakeChecks.push("the served client bundle carries no stamped build id")
} else if (handshake.hostBuildId !== handshake.clientBuildId) {
  handshakeChecks.push("host build id " + handshake.hostBuildId + " differs from served client build id " + handshake.clientBuildId)
}
if (committedBuildId !== null && handshake?.clientBuildId != null && handshake.clientBuildId !== committedBuildId) {
  handshakeChecks.push("the served client build id " + handshake.clientBuildId + " differs from the committed lib/build-id.js id " + committedBuildId)
}
const bannerNow = await ev("(()=>{const b=document.querySelector('[data-router-build-mismatch]');return b?b.textContent.trim():null})()")
if (bannerNow !== null) handshakeChecks.push("a build-mismatch banner rendered on a matching build: " + bannerNow)
for (const check of handshakeChecks) failures.push(check)
if (handshakeChecks.length === 0) log("host build id " + handshake.hostBuildId + " === served client build id " + handshake.clientBuildId)
writeFileSync(join(outDir, "build-identity.json"), JSON.stringify({
  clientBundle: { committedSha256: committedHash.slice(0, 16), servedUrl: identity?.url ?? null, servedBytes: identity?.bytes ?? null, offset: identity?.offset ?? null, problems: buildChecks },
  handshake: { committedBuildId, hostBuildId: handshake?.hostBuildId ?? null, clientBuildId: handshake?.clientBuildId ?? null, result: handshakeChecks.length === 0 ? "match" : "fail", problems: handshakeChecks }
}, null, 2) + "\n")

// 6c-ter. LAYOUT INTEGRITY (Run 32, R-32-03) runs BEFORE the report is written, so a
// layout failure is part of the same report and the same exit code. It owns its own
// fresh instance; delegating keeps the active-tab-scoped probe with its assertions.
const layoutCheck = spawnSync(process.execPath, ["scripts/layout-check.mjs", "--run", runPath], { encoding: "utf8", timeout: 420000 })
const layoutLine = String(layoutCheck.status === 0 ? layoutCheck.stdout : (layoutCheck.stderr || layoutCheck.stdout)).trim().split("\n").filter(Boolean).pop() ?? ""
const layout = { status: layoutCheck.status === 0 ? "pass" : "fail", exitCode: layoutCheck.status, line: layoutLine, report: join("runs", runSlug || "", "evidence", "layout", "layout.json") }
if (layoutCheck.status === 0) {
  log("layout check: " + layoutLine)
} else {
  failures.push("layout check failed: " + String(layoutCheck.stderr || layoutCheck.stdout).trim().split("\n").slice(-3).join(" | "))
}

// 6c-bis. Router Settings section (Run 25, gated by --settings): discover the
// DSH Settings dialog, open the Router section, capture Context and Roles at
// 1440 and 390, and prove a switch marks the page dirty and Reset clears it.
const settingsReport = {}
if (args.includes("--settings")) {
  const bodyFor = async (needle) => (await ev("(()=>document.body.innerText.includes(" + JSON.stringify(needle) + "))()")) === true
  const clickExact = (label) => ev("(()=>{const els=[...document.querySelectorAll('button,[role=button],a,[role=tab],li,div,span')];const el=els.find((x)=>(x.textContent||'').trim()===" + JSON.stringify(label) + ");if(!el)return 0;el.click();return 1})()")
  const clickAria = (label) => ev("(()=>{const el=document.querySelector('[aria-label=" + JSON.stringify(label) + "]');if(!el)return 0;el.click();return 1})()")
  // The DSH Settings surface is a modal dialog with its own nav (General / Models /
  // Built-in plugins / Agent presets / Router). Open it from a shell affordance, then
  // click Router inside the dialog. Record which opener actually worked.
  const dialogOpen = async () => (await bodyFor("Open configuration file")) || (await bodyFor("Built-in plugins"))
  const openers = ["More", "Account menu", "Settings", "Preferences"]
  settingsReport.openers = []
  let openedBy = null
  for (const opener of openers) {
    let clicked = (await clickExact(opener)) === 1
    if (!clicked) clicked = (await clickAria(opener)) === 1
    await sleep(1500)
    const open = await dialogOpen()
    settingsReport.openers.push({ opener, clicked, open })
    if (open === true) {
      openedBy = opener
      break
    }
    if (clicked === true) { await clickAria("Close"); await sleep(400) }
  }
  settingsReport.openedBy = openedBy
  if (openedBy !== null) {
    const inRouter = (await bodyFor("Router defaults")) || (await bodyFor("restrict child tools"))
    if (!inRouter) {
      // The sidebar also has a Router item: click the match that lives inside the
      // settings dialog (the one whose ancestor mentions the configuration file).
      const clickedInDialog = await ev("(()=>{const all=[...document.querySelectorAll('button,a,li,div,span')].filter((x)=>(x.textContent||'').trim()==='Router');const inDialog=all.filter((x)=>{let n=x;while(n){if((n.textContent||'').includes('Open configuration file'))return true;n=n.parentElement}return false});const el=inDialog[inDialog.length-1];if(!el)return 0;el.click();return 1})()")
      await sleep(2000)
      settingsReport.routerClick = { clickedInDialog, inDialogMatches: true }
    }
  }
  settingsReport.contextVisible = await bodyFor("restrict child tools")
  if (!(await bodyFor("restrict child tools"))) {
    failures.push("settings: the Context page did not render (openers: " + JSON.stringify(settingsReport.openers) + ")")
  } else {
    const shotContext = await send("Page.captureScreenshot", { format: "png" })
    const contextFile = join(outDir, "settings-context-1440.png")
    if (shotContext.result?.data) writeFileSync(contextFile, Buffer.from(shotContext.result.data, "base64"))
    await clickExact("Roles")
    await sleep(2000)
    const advisorVisible = await bodyFor("ADVISOR")
    const shotRoles = await send("Page.captureScreenshot", { format: "png" })
    const rolesFile = join(outDir, "settings-roles-1440.png")
    if (shotRoles.result?.data) writeFileSync(rolesFile, Buffer.from(shotRoles.result.data, "base64"))
    if (advisorVisible !== true) failures.push("settings: the Roles page did not render the Advisor block")
    await clickExact("Context")
    await sleep(1500)
    const toggled = await ev("(()=>{const b=[...document.querySelectorAll('button[aria-label]')].find((x)=>x.getAttribute('aria-label')==='prune at append');if(!b)return 0;b.click();return 1})()")
    await sleep(1200)
    const dirtyShown = await bodyFor("unsaved changes")
    const shotDirty = await send("Page.captureScreenshot", { format: "png" })
    const dirtyFile = join(outDir, "settings-context-dirty-1440.png")
    if (shotDirty.result?.data) writeFileSync(dirtyFile, Buffer.from(shotDirty.result.data, "base64"))
    if (toggled !== 1) failures.push("settings: the prune switch was not found by aria-label")
    if (dirtyShown !== true) failures.push("settings: toggling the switch did not mark the page dirty")
    await clickExact("Reset")
    await sleep(1000)
    const resetShown = await bodyFor("no changes")
    if (resetShown !== true) failures.push("settings: Reset did not restore the clean state")
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await sleep(1200)
    const shotContext390 = await send("Page.captureScreenshot", { format: "png" })
    const context390 = join(outDir, "settings-context-390.png")
    if (shotContext390.result?.data) writeFileSync(context390, Buffer.from(shotContext390.result.data, "base64"))
    await clickExact("Roles")
    await sleep(1500)
    const shotRoles390 = await send("Page.captureScreenshot", { format: "png" })
    const roles390 = join(outDir, "settings-roles-390.png")
    if (shotRoles390.result?.data) writeFileSync(roles390, Buffer.from(shotRoles390.result.data, "base64"))
    const overflow390 = await ev("(()=>{const b=document.body;return {scrollW:b.scrollWidth,clientW:b.clientWidth,overflows:b.scrollWidth>b.clientWidth+1}})()")
    if (overflow390?.overflows === true) failures.push("settings: horizontal overflow at 390")
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    settingsReport.captures = { contextFile, rolesFile, dirtyFile, context390, roles390 }
    settingsReport.interaction = { toggled: toggled === 1, dirtyShown: dirtyShown === true, resetShown: resetShown === true }
    settingsReport.mobile = overflow390 ?? null
  }
}

// 6d. write the NORMAL report (with the handshake block) before the forced pass,
// so a forced run can never overwrite the host/client equality evidence.
writeFileSync(join(outDir, "report.json"), JSON.stringify({
  run: runSlug, settings: settingsReport, mobile, instance: { port, cdpPort, dataDir }, devtools: { flag: devtoolsFlag, sessions: sessions ?? null, sessionCount: entryCount, sessionId }, ledgerRows: rows.length, results, forced, buildChecks, layout,
  handshake: { committedBuildId, hostBuildId: handshake?.hostBuildId ?? null, clientBuildId: handshake?.clientBuildId ?? null, result: handshakeChecks.length === 0 ? "match" : "fail", problems: handshakeChecks },
  consoleErrors, failures, at: new Date().toISOString()
}, null, 2) + "\n")

// 6e. controlled mismatch (--force-build-id <value>): boot a SECOND instance
// whose host reports a forced id through the real /api/router/health route and
// assert the banner, console.warn and chip suppression. No CDP rewrite of the
// route — the forced id is served by the real host (DEC-30-03/05).
const mismatch = {}
if (forceBuildId !== undefined) {
  const forcedPort = port + 40
  const forcedDataDir = join(tmpdir(), "verify-ui-forced-" + Date.now())
  mkdirSync(join(forcedDataDir, "ledger"), { recursive: true })
  const forcedEnv = { ...process.env, DSH_ROUTER_DATA_DIR: forcedDataDir, DSH_ROUTER_FORCE_BUILD_ID: forceBuildId }
  delete forcedEnv.OMLX_API_KEY
  delete forcedEnv.DSH_ROUTER_OMLX_API_KEY
  delete forcedEnv.OMLX_BASE_URL
  delete forcedEnv.DSH_ROUTER_OMLX_URL
  const forcedLogPath = join(forcedDataDir, "dsh.log")
  const forcedFd = openSync(forcedLogPath, "w")
  const forcedProc = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(forcedPort)], { detached: true, stdio: ["ignore", forcedFd, forcedFd], env: forcedEnv })
  forcedProc.unref()
  let forcedToken = null
  for (let i = 0; i < 120; i++) {
    await sleep(500)
    const text = existsSync(forcedLogPath) ? (await import("node:fs")).readFileSync(forcedLogPath, "utf8") : ""
    const m = text.match(/token=([A-Za-z0-9_-]+)/)
    if (m !== null) { forcedToken = m[1]; break }
  }
  if (forcedToken === null) {
    mismatch.error = "forced-mismatch instance did not print a token"
    failures.push(mismatch.error)
  } else {
    log("forced-mismatch instance up on " + forcedPort + " (host reports buildId " + forceBuildId + ")")
    const warnsBefore = consoleWarns.length
    await send("Runtime.enable")
    await send("Page.navigate", { url: "http://127.0.0.1:" + forcedPort + "/?token=" + forcedToken })
    await sleep(7000)
    await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(n){n.click();return 1}return 0})()")
    await sleep(4000)
    const bannerText = await ev("(()=>{const b=document.querySelector('[data-router-build-mismatch]');return b?b.textContent.trim():null})()")
    const chipText = await ev("(()=>{const c=[...document.querySelectorAll('ui-select')].find(x=>x.getAttribute('aria-label')==='Main model');return c?(c.textContent||''):null})()")
    const newWarns = consoleWarns.slice(warnsBefore)
    mismatch.bannerText = bannerText
    mismatch.chipText = chipText
    mismatch.consoleWarns = newWarns
    mismatch.bannerOk = bannerText !== null && bannerText.includes(forceBuildId) && bannerText.includes(committedBuildId ?? "") && bannerText.includes("Reload the page") && bannerText.includes("restart DSH")
    mismatch.warnOk = newWarns.some((w) => w.includes(forceBuildId) && w.includes(committedBuildId ?? ""))
    mismatch.chipNotDanger = chipText === null || !chipText.includes("no model selected")
    if (mismatch.bannerOk !== true) failures.push("forced-mismatch banner missing ids or remedy: " + JSON.stringify(bannerText))
    if (mismatch.warnOk !== true) failures.push("forced-mismatch console.warn did not name both ids: " + JSON.stringify(newWarns))
    if (mismatch.chipNotDanger !== true) failures.push("forced-mismatch chip still reads 'no model selected'")
    mismatch.ok = mismatch.bannerOk === true && mismatch.warnOk === true && mismatch.chipNotDanger === true
    const shot = await send("Page.captureScreenshot", { format: "png" })
    if (shot.result?.data) writeFileSync(join(outDir, "build-mismatch-1440.png"), Buffer.from(shot.result.data, "base64"))
  }
  writeFileSync(join(outDir, "report-forced.json"), JSON.stringify({ run: runSlug, forcedBuildId: forceBuildId, committedBuildId, mismatch, failures, at: new Date().toISOString() }, null, 2) + "\n")
  try { process.kill(-forcedProc.pid, "SIGTERM") } catch {}
}

// 7. stop what we started
ws.close()
try { process.kill(-dshProc.pid, "SIGTERM") } catch {}
try { process.kill(-chrome.pid, "SIGTERM") } catch {}

const forcedPath = forceBuildId !== undefined ? ", forced: " + join(outDir, "report-forced.json") : ""
log(failures.length === 0 ? "PASS — three tabs rendered on a new instance, layout check green (report: " + join(outDir, "report.json") + forcedPath + ")" : "FAIL — " + failures.join("; "))
process.exit(failures.length === 0 ? 0 : 1)
