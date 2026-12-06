#!/usr/bin/env node
// Verify the Router UI on a NEW DSH instance, with Effect DevTools on, and record
// the evidence. This is the mandatory verification step for any run that changes
// packages/ui or packages/plugin/client.
//
//   node scripts/verify-ui.mjs --run runs/<slug>/run.json [--port 52280] [--force-build-id <value>]
//
// It always: creates a fresh data dir, boots its own dsh instance (never reuses a
// running one), seeds ledger rows so the tabs have content, starts the DevTools
// server with --dispatch if it is not up, opens the page with routerDevtools=1,
// clicks every evidence tab, fails on a schema/error string, writes 1440 captures,
// and saves the DevTools sessions plus a report.json under the run's evidence.
import { spawn, spawnSync } from "node:child_process"
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf("--" + name)
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback
}
const runPath = arg("run")
if (runPath === undefined) {
  console.error("usage: verify-ui.mjs --run runs/<slug>/run.json [--port 52280] [--force-build-id <value>]")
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

// 1. seed ledger rows at the directory the plugin resolves. Every row is a NEW
// Run-36 write: one of the four gates (residency / headroom / floor / fallback)
// plus the fields the row now carries - the role it governed, the candidates the
// chain skipped (skips[]), the speed sample's provenance (tpsSource) and, when
// the step was not changed, notAppliedReason. Exactly ONE row below is the
// deliberate legacy fixture: a pre-Run-36 row with the removed "scope" gate,
// kept so this harness exercises the disk loader's LOAD_GATES tolerance
// (DEC-36-05) and the pages' by-name rendering of a historical gate.
const legacyRow = {
  id: "verify-legacy", requestId: "verify-ui:legacy",
  at: new Date(Date.now() - 6 * 60000).toISOString(),
  omlxRequestId: null, agentId: null, turn: 1, step: 1,
  // LEGACY: pre-Run-36 row. Both "gate: scope" and "scope" survive the loader.
  decision: "remote", gate: "scope", scope: "remoteOnly",
  model: "deepseek-flash", provider: "deepseek-official", selectedModel: "deepseek-flash",
  role: "l1", skips: [], tpsSource: "unknown",
  reason: "legacy row (pre-Run-36): main agents ran remote because of the removed scope",
  surface: "router_route", contextTokens: 12000, floorTps: 9, latencyMs: 120,
  applied: false, notAppliedReason: "step fixed"
}
const rows = Array.from({ length: 5 }, (_, i) => {
  const local = i % 2 === 1
  const model = local ? "omlx-local" : "deepseek-flash"
  // The gate that produced the decision: the failing gate for a remote row
  // (residency -> headroom -> floor), the met floor for a local row.
  const gate = local ? "floor" : i === 0 ? "residency" : i === 2 ? "headroom" : "floor"
  const skipReason = gate === "residency"
    ? "no local model is resident"
    : gate === "headroom"
      ? "local memory headroom 9.0% is below 15.0%"
      : "omlx-local 8.0 tps is below floor 9.0 tps"
  return {
    id: "verify-" + (i + 1), requestId: "verify-ui:" + (i + 1), at: new Date(Date.now() - (5 - i) * 60000).toISOString(),
    omlxRequestId: null, agentId: null,
    turn: 1, step: 1, decision: local ? "local" : "remote", gate,
    model, provider: local ? "omlx" : "deepseek-official", selectedModel: model,
    // R-36-08: the role the decision governed, never a guessed L1.
    role: ["l1", "l2", "l3", "advisor", "unknown"][i],
    // DEC-36-08: a remote row names the local candidates the chain passed over.
    skips: local ? [] : [{ model: "omlx-local", reason: skipReason }],
    // DEC-36-06/07: where the floor gate's speed sample came from.
    tpsSource: local ? (i === 3 ? "probe" : "measured") : i === 0 || i === 2 ? "unknown" : "measured",
    reason: local ? "local " + model + " 42.0 tps meets floor 9.0 tps" : skipReason,
    surface: "router_route",
    contextTokens: 12000 + i * 1000, floorTps: 9, latencyMs: 120 + i,
    // R-36-06: applied, or not applied with the reason the host recorded.
    applied: i !== 4, ...(i === 4 ? { notAppliedReason: "step fixed" } : { appliedBy: "mapper" })
  }
})
writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), [legacyRow, ...rows].map((r) => JSON.stringify(r)).join("\n") + "\n")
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
// The Overview is the page with the sentence, the engine meter and the two tables
// (sessions, recent calls). Capture it before the evidence tabs are cycled.
{
  const shot = await send("Page.captureScreenshot", { format: "png" })
  const file = join(outDir, "overview-1440.png")
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
  const gap = await ev("(()=>{const a=document.querySelector('.router-card[data-table=\"sessions\"]');const b=document.querySelector('.router-card[data-table=\"recent\"]');if(!a||!b)return null;return Math.round(b.getBoundingClientRect().top-a.getBoundingClientRect().bottom)})()")
  results.Overview = { file, gapBetweenTables: gap }
  if (typeof gap === "number" && gap < 8) failures.push("overview: the sessions and recent-calls tables have " + gap + "px between them")
}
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
  // mismatch without a .router-state-code line is a fidelity regression. Run 34
  // P4: the state's optional mono code line is .router-state-code.
  if (state?.schemaError === true) {
    const decodeField = await ev("(()=>{const f=document.querySelector('.router-state-code');return f?f.textContent.trim():null})()")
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
      const field = await ev("(()=>{const f=document.querySelector('.router-state-code');return f?f.textContent.trim():null})()")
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
  const url = entries.find((u) => u.includes("@try-works/dsh-minimal-router/client"))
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
  const url = entries.find((u) => u.includes("@try-works/dsh-minimal-router/client"))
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

// 6c-bis. Router main page: Context and Roles are tabs in the tab bar (the
// page is no longer in the DSH Settings section). Capture both at 1440 and 390,
// prove a switch marks the page dirty and Reset clears it.
const settingsReport = {}
if (args.includes("--settings")) {
  // DevTools MCP (port 4774): the agent-control path. The settings tabs are
  // driven through get_state -> dispatch -> wait -> diff_state, with a DOM
  // cross-check, so a run records behaviour and not only pixels.
  const dtUrl = "http://127.0.0.1:" + devtoolsPort + "/mcp"
  const dtHeaders = { "content-type": "application/json", accept: "application/json, text/event-stream" }
  const dtParse = async (response) => {
    const type = response.headers.get("content-type") ?? ""
    if (type.includes("text/event-stream")) {
      const text = await response.text()
      const line = text.split("\n").find((l) => l.startsWith("data:"))
      return line === undefined ? { raw: text.slice(0, 200) } : JSON.parse(line.slice(5).trim())
    }
    return response.json()
  }
  const dtInit = await fetch(dtUrl, { method: "POST", headers: dtHeaders, body: JSON.stringify({ jsonrpc: "2.0", id: 900, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "verify-ui-devtools", version: "1" } } }) }).catch(() => null)
  const dtSession = dtInit === null ? null : dtInit.headers.get("mcp-session-id")
  if (dtInit !== null) await dtInit.text().catch(() => {})
  const dtHeadersWith = dtSession === null ? dtHeaders : { ...dtHeaders, "mcp-session-id": dtSession }
  if (dtSession !== null) await fetch(dtUrl, { method: "POST", headers: dtHeadersWith, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }).catch(() => {})
  let dtSeq = 900
  const dtCall = async (name, callArgs) => {
    if (dtSession === null) return null
    const res = await fetch(dtUrl, { method: "POST", headers: dtHeadersWith, body: JSON.stringify({ jsonrpc: "2.0", id: ++dtSeq, method: "tools/call", params: { name, arguments: callArgs ?? {} } }) }).catch(() => null)
    if (res === null) return null
    const body = await dtParse(res)
    if (body?.error !== undefined) return { error: body.error }
    const text = body?.result?.content?.[0]?.text
    if (typeof text === "string") { try { return JSON.parse(text) } catch { return text } }
    return body?.result?.structuredContent ?? body
  }
  const devtoolsDir = join(outDir, "devtools")
  mkdirSync(devtoolsDir, { recursive: true })
  // Both tabs mount SettingsPage, so pick by the page its Model says it is on,
  // never by session order (the Roles tab is mounted before the Context pass).
  const settingsSession = async (page) => {
    const listed = await dtCall("list_sessions")
    const rows = Array.isArray(listed?.result) ? listed.result : Array.isArray(listed) ? listed : []
    const live = rows.filter((row) => row.app === "SettingsPage" && row.connected === true && row.controllable === true)
    for (const row of [...live].reverse()) {
      const state = await dtCall("get_state", { session: row.session, instance: 0 })
      const model = state?.result?.model
      if (model !== undefined && model.page === page) return row.session
    }
    return null
  }
  const bodyFor = async (needle) => (await ev("(()=>document.body.innerText.includes(" + JSON.stringify(needle) + "))()")) === true
  // Run 34 P3: the settings page carries its state as data attributes on the
  // display:contents carrier; the footer is actions-only (no hint line).
  const settingsState = async (page) =>
    (await ev("(function(p){const el=document.querySelector('[data-settings-page=\"' + p + '\"]');return el===null?null:{dirty:el.getAttribute('data-dirty'),status:el.getAttribute('data-status'),rev:el.getAttribute('data-rev'),inFrame:el.closest('[data-page-frame]')!==null}})(" + JSON.stringify(page) + ")"))
  // The frame's footer slot: one hairline and the action cluster, no status line.
  const settingsFooter = async (page) =>
    (await ev("(function(p){const tab=document.querySelector('[data-router-tab=\"' + p + '\"]');if(tab===null)return null;const footer=tab.querySelector('[data-frame-footer]');if(footer===null)return null;const buttons=[...footer.querySelectorAll('button')].map((b)=>(b.textContent||'').trim());return {buttons,text:(footer.innerText||'').trim()}})(" + JSON.stringify(page) + ")"))
  const clickExact = (label) => ev("(()=>{const els=[...document.querySelectorAll('button,[role=button],a,[role=tab],li,div,span')];const el=els.find((x)=>(x.textContent||'').trim()===" + JSON.stringify(label) + ");if(!el)return 0;el.click();return 1})()")
  // The shell tab row: click the React-owned button inside the ui-tabs-tab host.
  const clickTab = (label) => ev("(()=>{const els=[...document.querySelectorAll('.router-shell-tab')];const el=els.find((x)=>(x.textContent||'').trim()===" + JSON.stringify(label) + ");if(!el)return 0;el.click();return 1})()")
  // Wait for the shell tab bar to render the Context and Roles tabs.
  let tabBarReady = false
  for (let i = 0; i < 60; i++) {
    if ((await bodyFor("Context")) && (await bodyFor("Roles"))) { tabBarReady = true; break }
    await sleep(500)
  }
  settingsReport.tabBarReady = tabBarReady
  if (!tabBarReady) {
    failures.push("settings: the shell tab bar did not render the Context and Roles tabs")
  } else {
    // Context tab: renders the tool subset and prune controls.
    const openedContext = (await clickTab("Context")) === 1
    let contextRendered = false
    for (let i = 0; i < 40; i++) {
      if (await bodyFor("restrict child tools")) { contextRendered = true; break }
      await sleep(500)
    }
    settingsReport.contextVisible = contextRendered
    // Geometry parity with every other tab: PageFrame is 1180 centred with a
    // 32px gutter; the settings host must compute to the same box.
    const geometry = await ev(`(() => {
      const host = document.querySelector('[data-router-tab="context"] .page-frame')
      const other = document.querySelector('[data-router-tab="models"] .page-frame')
      if (host === null) return { missing: true }
      const pick = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { maxWidth: s.maxWidth, paddingLeft: s.paddingLeft, boxSizing: s.boxSizing, rowGap: s.rowGap, minHeight: s.minHeight, width: Math.round(r.width), height: Math.round(r.height) } }
      const h = pick(host)
      const f = other === null ? null : pick(other)
      return { host: h, otherFrame: f, sameMax: f === null ? null : h.maxWidth === f.maxWidth, samePadding: f === null ? null : h.paddingLeft === f.paddingLeft, sameGap: f === null ? null : h.rowGap === f.rowGap }
    })()`)
    settingsReport.geometry = geometry
    if (geometry?.missing === true) failures.push("layout: the Context page renders no page frame")
    else {
      if (geometry.host?.maxWidth !== "1180px") failures.push("layout: the settings frame is not 1180 wide (" + String(geometry.host?.maxWidth) + ")")
      if (geometry.host?.paddingLeft !== "32px") failures.push("layout: the settings frame has no 32px gutter (" + String(geometry.host?.paddingLeft) + ")")
      if (geometry.sameMax === false || geometry.samePadding === false || geometry.sameGap === false) failures.push("layout: the settings frame does not match the other tabs' frame (" + JSON.stringify(geometry) + ")")
    }
    settingsReport.state = await settingsState("context")
    settingsReport.footer = await settingsFooter("context")
    if (settingsReport.footer === null) failures.push("layout: the settings page has no frame footer slot")
    else {
      if (!settingsReport.footer.buttons.includes("Reset")) failures.push("layout: the frame footer lost Reset")
      if (!settingsReport.footer.buttons.some((label) => label.startsWith("Save"))) failures.push("layout: the frame footer lost Save changes")
      if (/saved|unsaved|no changes|rev \d|snapshot/i.test(String(settingsReport.footer.text))) failures.push("layout: the frame footer carries a status line (" + String(settingsReport.footer.text) + ")")
    }
    if (!contextRendered) {
      failures.push("settings: the Context tab did not render (clicked: " + openedContext + ")")
    } else {
      const shotContext = await send("Page.captureScreenshot", { format: "png" })
      const contextFile = join(outDir, "settings-context-1440.png")
      if (shotContext.result?.data) writeFileSync(contextFile, Buffer.from(shotContext.result.data, "base64"))
      await clickTab("Roles")
      await sleep(2000)
      const advisorVisible = await bodyFor("ADVISOR")
      const shotRoles = await send("Page.captureScreenshot", { format: "png" })
      const rolesFile = join(outDir, "settings-roles-1440.png")
      if (shotRoles.result?.data) writeFileSync(rolesFile, Buffer.from(shotRoles.result.data, "base64"))
      if (advisorVisible !== true) failures.push("settings: the Roles tab did not render the Advisor block")
      await clickTab("Context")
      await sleep(1500)
      const toggled = await ev("(()=>{const b=[...document.querySelectorAll('button[aria-label]')].find((x)=>x.getAttribute('aria-label')==='prune at append');if(!b)return 0;b.click();return 1})()")
      await sleep(1200)
      const dirtyShown = (await settingsState("context"))?.dirty === "true"
      const shotDirty = await send("Page.captureScreenshot", { format: "png" })
      const dirtyFile = join(outDir, "settings-context-dirty-1440.png")
      if (shotDirty.result?.data) writeFileSync(dirtyFile, Buffer.from(shotDirty.result.data, "base64"))
      if (toggled !== 1) failures.push("settings: the prune switch was not found by aria-label")
      if (dirtyShown !== true) failures.push("settings: toggling the switch did not mark the page dirty")
      await clickExact("Reset")
      await sleep(1000)
      const resetShown = (await settingsState("context"))?.dirty === "false"
      if (resetShown !== true) failures.push("settings: Reset did not restore the clean state")

      // DevTools cycle: Context. Read the Model, dispatch a real message,
      // re-read, diff, save through the Command, and cross-check the DOM.
      const devtoolsEvidence = {}
      const contextSession = await settingsSession("context")
      if (contextSession === null) {
        failures.push("devtools: no live SettingsPage session for the Context tab")
      } else {
        const before = await dtCall("get_state", { session: contextSession, instance: 0 })
        const beforeModel = before?.result?.model ?? null
        const dispatched = await dtCall("dispatch", { session: contextSession, instance: 0, messages: [{ _tag: "Toggled", path: "context.prune.enabled", value: false }] })
        // Let the render settle: the DOM cross-check reads the painted page.
        await sleep(900)
        const afterToggle = await dtCall("get_state", { session: contextSession, instance: 0 })
        const toggleSeq = Array.isArray(dispatched?.result?.outcomes) ? dispatched.result.outcomes[0]?.seq : null
        const diff = toggleSeq === null ? null : await dtCall("diff_state", { session: contextSession, instance: 0, seq: toggleSeq })
        const dirtyDom = (await settingsState("context"))?.dirty === "true"
        // Run 34 P2: the settings switch is the kit Switch, which reports inert
        // with the native disabled attribute (no aria-disabled), so accept both.
        const inertDom = await ev(`(() => { const b = [...document.querySelectorAll("button[aria-label='spill to disk']")][0]; if (b === undefined) return null; return b.disabled === true || b.getAttribute('aria-disabled') === 'true' ? 'true' : 'false' })()`)
        const entries = await dtCall("list_entries", { session: contextSession, limit: 12 })
        const saveDispatched = await dtCall("dispatch", { session: contextSession, instance: 0, messages: [{ _tag: "RequestedSave" }] })
        const waited = await dtCall("wait", { session: contextSession })
        const afterSave = await dtCall("get_state", { session: contextSession, instance: 0 })
        const savedModel = afterSave?.result?.model ?? null
        const saveSeq = Array.isArray(saveDispatched?.result?.outcomes) ? saveDispatched.result.outcomes[0]?.seq : null
        const chain = saveSeq === null ? null : await dtCall("get_chain", { session: contextSession, seq: saveSeq })
        const chainSteps = Array.isArray(chain?.result) ? chain.result.map((step) => step.is ?? step.step) : []
        const contextEvidence = {
          session: contextSession,
          instance: "/SettingsPage",
          before: beforeModel === null ? null : { pruneEnabled: beforeModel.draft?.context?.prune?.enabled, dirty: beforeModel.dirty, status: beforeModel.status, docRev: beforeModel.docRev, windowTokens: beforeModel.windowTokens },
          dispatched,
          afterToggle: afterToggle?.result?.model === undefined ? null : { pruneEnabled: afterToggle.result.model.draft?.context?.prune?.enabled, dirty: afterToggle.result.model.dirty, status: afterToggle.result.model.status },
          diffState: diff,
          dom: { dirty: dirtyDom === true, spillAriaDisabled: inertDom },
          entries: entries?.result?.rows ?? null,
          savedThrough: { dispatched: saveDispatched, waited, model: savedModel === null ? null : { status: savedModel.status, dirty: savedModel.dirty, docRev: savedModel.docRev, pruneEnabled: savedModel.draft?.context?.prune?.enabled } },
          chain: chainSteps
        }
        writeFileSync(join(devtoolsDir, "settings-context.json"), JSON.stringify(contextEvidence, null, 2) + "\n")
        devtoolsEvidence.context = {
          session: contextSession,
          toggleChanged: contextEvidence.before?.pruneEnabled === true && contextEvidence.afterToggle?.pruneEnabled === false,
          dirtyAfterToggle: contextEvidence.afterToggle?.dirty === true,
          diffPaths: Array.isArray(diff?.result?.changes) ? diff.result.changes.map((change) => (change.path ?? []).join(".")) : [],
          domDirty: dirtyDom === true,
          spillInert: inertDom === "true",
          savedStatus: savedModel?.status ?? null,
          savedRev: savedModel?.docRev ?? null,
          chain: chainSteps
        }
        if (devtoolsEvidence.context.toggleChanged !== true) failures.push("devtools: dispatch Toggled did not change draft.context.prune.enabled")
        if (devtoolsEvidence.context.diffPaths.join(",") !== "draft.context.prune.enabled,dirty") failures.push("devtools: diff_state did not report the prune + dirty changes (" + devtoolsEvidence.context.diffPaths.join(",") + ")")
        if (devtoolsEvidence.context.savedStatus !== "saved") failures.push("devtools: RequestedSave did not reach status saved (" + String(savedModel?.status) + ")")
        if (devtoolsEvidence.context.savedRev !== (contextEvidence.before?.docRev ?? 0) + 1) failures.push("devtools: the saved document did not bump rev")
        if (devtoolsEvidence.context.spillInert !== true) failures.push("devtools: the prune rows were not inert while the section switch was off")
        await dtCall("dispatch", { session: contextSession, instance: 0, messages: [{ _tag: "Toggled", path: "context.prune.enabled", value: true }, { _tag: "RequestedSave" }] })
        await dtCall("wait", { session: contextSession })
      }

      // DevTools cycle: Roles. Validate, refuse Save while invalid, fix, save.
      // The Context cycle above saved twice, so this page's document is stale by
      // design (If-Match). Reload first, exactly as a person would refresh.
      await send("Page.reload", {})
      await sleep(6500)
      await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(n){n.click();return 1}return 0})()")
      await sleep(3500)
      await clickTab("Roles")
      await sleep(2500)
      const rolesSession = await settingsSession("roles")
      if (rolesSession === null) {
        failures.push("devtools: no live SettingsPage session for the Roles tab")
      } else {
        const rBefore = await dtCall("get_state", { session: rolesSession, instance: 0 })
        const edit = await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "ActionPressed", path: "roles.l3.fallbacks" }] })
        const editSeq = Array.isArray(edit?.result?.outcomes) ? edit.result.outcomes[0]?.seq : null
        const editDiff = editSeq === null ? null : await dtCall("diff_state", { session: rolesSession, instance: 0, seq: editSeq })
        const invalidSave = await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "RequestedSave" }] })
        const afterInvalid = await dtCall("get_state", { session: rolesSession, instance: 0 })
        const invalidEntries = await dtCall("list_entries", { session: rolesSession, limit: 20 })
        const invalidRows = invalidEntries?.result?.rows ?? []
        const commandsRan = invalidRows.filter((row) => row.tag === "CommandStarted").length
        // Owner (2026-12-03): L1 and the Advisor are user configurable, so a model
        // or floor edit must land; only their on/off is refused.
        const editableEdit = await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "ChangedNumber", path: "roles.l1.floorTps", value: 44 }, { _tag: "ChangedNumber", path: "roles.advisor.floorTps", value: 25 }] })
        const editableSeq = Array.isArray(editableEdit?.result?.outcomes) ? editableEdit.result.outcomes[0]?.seq : null
        const editableDiff = editableSeq === null ? null : await dtCall("diff_state", { session: rolesSession, instance: 0, seq: editableSeq })
        const roEdit = await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "Toggled", path: "roles.l1.enabled", value: false }, { _tag: "Toggled", path: "roles.advisor.enabled", value: false }] })
        const roSeq = Array.isArray(roEdit?.result?.outcomes) ? roEdit.result.outcomes[0]?.seq : null
        const roDiff = roSeq === null ? null : await dtCall("diff_state", { session: rolesSession, instance: 0, seq: roSeq })
        const roState = await dtCall("get_state", { session: rolesSession, instance: 0 })
        const rolesEvidence = {
          session: rolesSession,
          instance: "/SettingsPage",
          before: rBefore?.result?.model === undefined ? null : { l3: rBefore.result.model.draft?.roles?.l3, advisorFloor: rBefore.result.model.draft?.roles?.advisor?.floorTps, status: rBefore.result.model.status },
          added: edit,
          diffState: editDiff,
          saveWhileInvalid: { dispatched: invalidSave, status: afterInvalid?.result?.model?.status ?? null, field: afterInvalid?.result?.model?.field ?? null, message: afterInvalid?.result?.model?.message ?? null, commandsStarted: commandsRan },
          editable: { dispatched: editableEdit, diff: editableDiff, l1Model: roState?.result?.model?.draft?.roles?.l1?.model ?? null, advisorFloor: roState?.result?.model?.draft?.roles?.advisor?.floorTps ?? null },
          readOnly: { dispatched: roEdit, diff: roDiff, l1Enabled: roState?.result?.model?.draft?.roles?.l1?.enabled ?? null, advisorEnabled: roState?.result?.model?.draft?.roles?.advisor?.enabled ?? null }
        }
        writeFileSync(join(devtoolsDir, "settings-roles.json"), JSON.stringify(rolesEvidence, null, 2) + "\n")
        devtoolsEvidence.roles = {
          session: rolesSession,
          addedSlot: Array.isArray(editDiff?.result?.changes) ? editDiff.result.changes.some((change) => (change.path ?? []).join(".") === "draft.roles.l3.fallbacks.0") : false,
          blockedWhileInvalid: afterInvalid?.result?.model?.status === "blocked",
          commandsStartedWhileInvalid: commandsRan,
          // Two dispatches are two entries, so the diff only carries the first:
          // assert the pair on the Model and the first on the diff.
          editableApplied: (roState?.result?.model?.draft?.roles?.l1?.floorTps === 44 && roState?.result?.model?.draft?.roles?.advisor?.floorTps === 25)
            && (Array.isArray(editableDiff?.result?.changes) ? editableDiff.result.changes.some((change) => (change.path ?? []).join(".") === "draft.roles.l1.floorTps") : false),
          l1Enabled: roState?.result?.model?.draft?.roles?.l1?.enabled ?? null,
          advisorEnabled: roState?.result?.model?.draft?.roles?.advisor?.enabled ?? null,
          readOnlyRefused: Array.isArray(roDiff?.result?.changes) ? roDiff.result.changes.length === 0 : false
        }
        if (devtoolsEvidence.roles.addedSlot !== true) failures.push("devtools: adding a fallback slot did not reach the Model")
        if (devtoolsEvidence.roles.blockedWhileInvalid !== true) failures.push("devtools: an empty fallback slot did not block Save")
        if (commandsRan !== 0) failures.push("devtools: RequestedSave ran the Command while the draft was invalid")
        if (devtoolsEvidence.roles.editableApplied !== true) failures.push("devtools: an L1 / Advisor floor edit did not reach the Model")
        if (devtoolsEvidence.roles.l1Enabled !== true) failures.push("devtools: L1 was switched off by a dispatch")
        if (devtoolsEvidence.roles.advisorEnabled !== true) failures.push("devtools: the Advisor was switched off by a dispatch")
        if (devtoolsEvidence.roles.readOnlyRefused !== true) failures.push("devtools: a toggle on an always-on role changed the Model")
        // DEC-25-18: the L1 model row and the Overview's main-model selector are
        // one slot, so a save on Roles must move policy.mainModel.
        // A clean draft first: the invalid fallback slot above would block Save.
        await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "ResetDraft" }] })
        await sleep(300)
        const l1State = await dtCall("get_state", { session: rolesSession, instance: 0 })
        const l1Model = l1State?.result?.model?.draft?.roles?.l1?.model ?? null
        const l1Fallbacks = l1State?.result?.model?.draft?.roles?.l1?.fallbacks ?? []
        const l1Catalogue = Array.isArray(l1State?.result?.model?.catalogue) ? l1State.result.model.catalogue : []
        const l1Pick = l1Catalogue.find((id) => id !== l1Model && !l1Fallbacks.includes(id))
        let l1Slot = null
        if (typeof l1Pick === "string") {
          await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "PickedOption", path: "roles.l1.model", value: l1Pick }, { _tag: "RequestedSave" }] })
          await dtCall("wait", { session: rolesSession })
          // The PUT is a Command effect: give it the moment before reading the policy.
          await sleep(1500)
          const policyNow = await ev("fetch('/api/router/policy',{credentials:'same-origin'}).then((r)=>r.json()).then((j)=>j.policy)")
          const reread = await dtCall("get_state", { session: rolesSession, instance: 0 })
          l1Slot = { picked: l1Pick, policyModel: policyNow?.mainModel?.model ?? null, documentModel: reread?.result?.model?.doc?.roles?.l1?.model ?? null, status: reread?.result?.model?.status ?? null, field: reread?.result?.model?.field ?? null, message: reread?.result?.model?.message ?? null }
          if (typeof l1Model === "string") {
            await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "PickedOption", path: "roles.l1.model", value: l1Model }, { _tag: "RequestedSave" }] })
            await dtCall("wait", { session: rolesSession })
          }
        }
        // Two forms of the same rule: when the catalogue has a spare id, prove the
        // WRITE moves the policy; when it does not (a two-model engine), prove the
        // READ mirror serves the policy's model. One of the two must hold.
        if (l1Slot === null) {
          const mirror = await ev("Promise.all([fetch('/api/router/policy',{credentials:'same-origin'}).then((r)=>r.json()), fetch('/api/router/settings/pages',{credentials:'same-origin'}).then((r)=>r.json())]).then(([p,d])=>({ policy: p.policy?.mainModel?.model ?? null, doc: d.roles?.l1?.model ?? null }))")
          l1Slot = { mirrorOnly: true, policyModel: mirror?.policy ?? null, documentModel: mirror?.doc ?? null }
        }
        devtoolsEvidence.roles.l1Slot = l1Slot
        if (l1Slot.mirrorOnly === true) {
          if (l1Slot.policyModel !== null && l1Slot.policyModel !== l1Slot.documentModel) failures.push("devtools: the settings document does not mirror the policy main model (" + JSON.stringify(l1Slot) + ")")
        } else if (l1Slot.policyModel !== l1Slot.picked) failures.push("devtools: a Roles L1 model save did not move policy.mainModel (" + JSON.stringify(l1Slot) + ")")
        else if (l1Slot.documentModel !== l1Slot.picked) failures.push("devtools: the saved document does not mirror the policy main model")
        await dtCall("dispatch", { session: rolesSession, instance: 0, messages: [{ _tag: "ResetDraft" }] })
      }
      settingsReport.devtools = devtoolsEvidence
      await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
      await sleep(1200)
      // The Roles pass above left Roles active: open Context first, or the two
      // mobile captures become the same frame (the hash check below catches it).
      await clickTab("Context")
      await sleep(1500)
      const shotContext390 = await send("Page.captureScreenshot", { format: "png" })
      const context390 = join(outDir, "settings-context-390.png")
      if (shotContext390.result?.data) writeFileSync(context390, Buffer.from(shotContext390.result.data, "base64"))
      const context390Text = await ev("(()=>document.body.innerText.includes('restrict child tools'))()")
      if (context390Text !== true) failures.push("settings: the 390 Context capture did not show the Context page")
      // No control may paint past the 20px gutter at 390.
      const bleed390 = await ev(`(() => {
        const host = document.querySelector('[data-router-tab="context"] .page-frame')
        if (host === null) return null
        const box = host.getBoundingClientRect()
        const innerRight = box.right - 20
        const offenders = [...host.querySelectorAll('select, input, button')]
          .map((el) => ({ tag: el.tagName.toLowerCase(), label: el.getAttribute('aria-label'), right: Math.round(el.getBoundingClientRect().right) }))
          .filter((el) => el.right > innerRight + 1)
        return { innerRight: Math.round(innerRight), offenders: offenders.slice(0, 5), count: offenders.length }
      })()`)
      if (bleed390 !== null && bleed390.count > 0) failures.push("layout: controls paint past the 390 gutter: " + JSON.stringify(bleed390.offenders))
      await clickTab("Roles")
      await sleep(1500)
      const shotRoles390 = await send("Page.captureScreenshot", { format: "png" })
      const roles390 = join(outDir, "settings-roles-390.png")
      if (shotRoles390.result?.data) writeFileSync(roles390, Buffer.from(shotRoles390.result.data, "base64"))
      const hash = (file) => (existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : null)
      const context390Hash = hash(context390)
      const roles390Hash = hash(roles390)
      if (context390Hash === roles390Hash) failures.push("settings: the two 390 captures are the same frame")
      const overflow390 = await ev("(()=>{const b=document.body;return {scrollW:b.scrollWidth,clientW:b.clientWidth,overflows:b.scrollWidth>b.clientWidth+1}})()")
      if (overflow390?.overflows === true) failures.push("settings: horizontal overflow at 390")
      await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
      settingsReport.captures = { contextFile, rolesFile, dirtyFile, context390, roles390 }
      settingsReport.interaction = { toggled: toggled === 1, dirtyShown: dirtyShown === true, resetShown: resetShown === true }
      settingsReport.mobile = { ...(overflow390 ?? {}), contextCaptured: context390Text === true, distinct: context390Hash !== roles390Hash, gutter: bleed390 === null ? null : { innerRight: bleed390.innerRight, offenders: bleed390.count } }
      // Wide window: the frame caps at 1180 and centres, so on a 1728 viewport
      // the settings column must sit between equal margins, not hug the sidebar.
      await send("Emulation.setDeviceMetricsOverride", { width: 1728, height: 900, deviceScaleFactor: 1, mobile: false })
      await sleep(1200)
      await clickTab("Context")
      await sleep(1500)
      const wideBox = await ev(`(() => {
        const wrapper = document.querySelector('[data-router-tab="context"]')
        const host = wrapper === null ? null : wrapper.querySelector('.page-frame')
        if (wrapper === null || host === null) return null
        const w = wrapper.getBoundingClientRect()
        const h = host.getBoundingClientRect()
        return { wrapperWidth: Math.round(w.width), width: Math.round(h.width), left: Math.round(h.left), right: Math.round(w.right - h.right), centred: Math.abs((h.left - w.left) - (w.right - h.right)) <= 1 }
      })()`)
      const shotWide = await send("Page.captureScreenshot", { format: "png" })
      const wideFile = join(outDir, "settings-context-wide-1728.png")
      if (shotWide.result?.data) writeFileSync(wideFile, Buffer.from(shotWide.result.data, "base64"))
      settingsReport.wide = { ...(wideBox ?? {}), file: wideFile }
      if (wideBox === null) failures.push("layout: the wide capture found no settings page frame")
      else {
        if (wideBox.width !== Math.min(1180, wideBox.wrapperWidth)) failures.push("layout: the settings column is not the frame width at 1728 (" + wideBox.width + " vs " + Math.min(1180, wideBox.wrapperWidth) + ")")
        if (wideBox.centred !== true) failures.push("layout: the settings column is not centred at 1728 (" + JSON.stringify(wideBox) + ")")
      }
    }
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
