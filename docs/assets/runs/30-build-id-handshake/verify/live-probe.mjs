// Run 30 verifier: independent live check of the host/client build-id handshake.
// Boots two throwaway DSH instances (matching port 52330, forced port 52331),
// drives a headless Chrome over CDP, and reads the Effect UI DevTools MCP.
import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, existsSync, readFileSync, openSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"

const ROOT = "/Users/erik/DEV/dsh-local-router"
const OUT = join(ROOT, "docs/assets/runs/30-build-id-handshake/verify")
mkdirSync(OUT, { recursive: true })
const DSH = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (l) => console.log("[ver30] " + l)
const report = { at: new Date().toISOString(), instances: {}, checks: {}, failures: [], artifacts: [] }
const fail = (m) => { report.failures.push(m); log("FAIL: " + m) }

// ---------- env: OMLX_* unset ----------
const baseEnv = { ...process.env }
for (const k of Object.keys(baseEnv)) if (k.startsWith("OMLX_")) delete baseEnv[k]
for (const k of ["DSH_ROUTER_OMLX_URL", "DSH_ROUTER_OMLX_API_KEY", "DSH_ROUTER_FORCE_BUILD_ID"]) delete baseEnv[k]

const rows = Array.from({ length: 5 }, (_, i) => ({
  id: "ver30-" + (i + 1), requestId: "ver30:" + (i + 1), at: new Date(Date.now() - (5 - i) * 60000).toISOString(),
  omlxRequestId: null, agentId: null, turn: 1, step: 1,
  decision: i % 2 === 0 ? "remote" : "local", gate: i % 2 === 0 ? "scope" : "floor",
  model: i % 2 === 0 ? "deepseek-flash" : "omlx-local", provider: i % 2 === 0 ? "deepseek-official" : "omlx",
  selectedModel: i % 2 === 0 ? "deepseek-flash" : "omlx-local", reason: i % 2 === 0 ? "scope" : "floor",
  surface: "router_route", contextTokens: 12000 + i * 1000, floorTps: 9, latencyMs: 120 + i,
  applied: true, appliedBy: "mapper"
}))

const boot = async (port, dataDir, extraEnv) => {
  mkdirSync(join(dataDir, "ledger"), { recursive: true })
  writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n")
  const logPath = join(dataDir, "dsh.log")
  const fd = openSync(logPath, "w")
  const proc = spawn(DSH, ["--profile", "router-test", "--no-open", "--port", String(port)], {
    detached: true, stdio: ["ignore", fd, fd], env: { ...baseEnv, DSH_ROUTER_DATA_DIR: dataDir, ...extraEnv }
  })
  proc.unref()
  let token = null
  for (let i = 0; i < 120; i++) {
    await sleep(500)
    const text = existsSync(logPath) ? readFileSync(logPath, "utf8") : ""
    const m = text.match(/token=([A-Za-z0-9_-]+)/)
    if (m) { token = m[1]; break }
  }
  return { proc, token, logPath, port, dataDir }
}

// ---------- CDP ----------
class Cdp {
  constructor(ws) { this.ws = ws; this.seq = 0; this.pending = new Map(); this.warns = []; this.errors = []; this.fetchHandler = null; this.fetchPaused = 0 }
  static async connect(url) {
    const ws = new WebSocket(url)
    await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
    const c = new Cdp(ws)
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data)
      if (m.id && c.pending.has(m.id)) { c.pending.get(m.id)(m); c.pending.delete(m.id) }
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "warning") c.warns.push((m.params.args ?? []).map((a) => a.value ?? a.description).join(" "))
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") c.errors.push((m.params.args ?? []).map((a) => a.value ?? a.description).join(" "))
      if (m.method === "Fetch.requestPaused") { c.fetchPaused++; if (c.fetchHandler) c.fetchHandler(m.params).catch((err) => log("fetch handler: " + err)) }
    })
    return c
  }
  send(method, params = {}) {
    return new Promise((res) => { const id = ++this.seq; this.pending.set(id, res); this.ws.send(JSON.stringify({ id, method, params })) })
  }
  async ev(expression) {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
    if (r.result?.exceptionDetails) throw new Error("eval: " + JSON.stringify(r.result.exceptionDetails).slice(0, 400))
    return r.result?.result?.value
  }
  async shot(file) {
    const s = await this.send("Page.captureScreenshot", { format: "png" })
    if (s.result?.data) { writeFileSync(file, Buffer.from(s.result.data, "base64")); report.artifacts.push(file) }
  }
}

// ---------- DevTools MCP ----------
const mcpCall = async (tool, args = {}) => {
  const url = "http://127.0.0.1:4774/mcp"
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" }
  const init = await fetch(url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ver30", version: "1" } } }) })
  if (!init.ok) throw new Error("devtools initialize failed: " + init.status)
  const sid = init.headers.get("mcp-session-id")
  await init.text()
  const hs = sid === null ? headers : { ...headers, "mcp-session-id": sid }
  await fetch(url, { method: "POST", headers: hs, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) })
  const res = await fetch(url, { method: "POST", headers: hs, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: tool, arguments: args } }) })
  const text = await res.text()
  const line = text.split("\n").find((l) => l.startsWith("data:"))
  const body = line ? JSON.parse(line.slice(5).trim()) : JSON.parse(text)
  const content = body?.result?.content?.[0]?.text
  if (content === undefined) return body
  try { return JSON.parse(content) } catch { return content }
}

// ---------- page helpers ----------
const healthNow = () => cdp.ev("(async()=>{const r=await fetch('/api/router/health',{credentials:'same-origin'});return {status:r.status,body:await r.json()}})()")
const clientStamp = () => cdp.ev("(async()=>{const u=performance.getEntriesByType('resource').map(e=>e.name).find(u=>u.includes('@dsh-local-router/plugin/client'));if(!u)return null;const b=await (await fetch(u,{credentials:'same-origin'})).text();const m=/clientBuildId[^]{0,60}?([0-9a-f]{64})/.exec(b);return {url:u,bytes:b.length,clientBuildId:m?m[1]:null}})()")
const bannerText = () => cdp.ev("(()=>{const b=document.querySelector('[data-router-build-mismatch]');return b?b.textContent.trim():null})()")
const routerMounted = () => cdp.ev("(()=>!!document.querySelector('[data-router-build-mismatch-host]')||!!document.querySelector('.router-scope-chip'))()")
const tabLabels = () => cdp.ev("(()=>{const want=['Overview','Models','Routing','Activity','Engine'];const seen=[];for(const el of document.querySelectorAll('button,[role=tab],a')){const t=(el.textContent||'').trim();if(want.includes(t)&&!seen.includes(t))seen.push(t)}return seen})()")
const bodyText = async () => String(await cdp.ev("(()=>document.body.innerText.slice(0,900))()") ?? "").replace(/\s+/g, " ").slice(0, 600)
const clickText = (text) => cdp.ev("(()=>{const n=[...document.querySelectorAll('button,[role=tab],a,li')].find(x=>(x.textContent||'').trim()==='" + text + "');if(n){n.click();return 1}return 0})()")
const chipText = () => cdp.ev("(()=>{const c=[...document.querySelectorAll('ui-select')].find(x=>x.getAttribute('aria-label')==='Main model');return c?(c.textContent||''):null})()")
const clickRouterIfNeeded = async () => { if (!(await routerMounted())) { await clickText("Router"); await sleep(4000) } }

const openApp = async (port, token) => {
  await cdp.send("Page.navigate", { url: "http://127.0.0.1:" + port + "/?token=" + token })
  await sleep(7000)
  const flag0 = await cdp.ev("(()=>localStorage.getItem('routerDevtools'))()")
  await cdp.ev("(()=>localStorage.setItem('routerDevtools','1'))()")
  await cdp.send("Page.reload", {})
  await sleep(9000)
  const flag = await cdp.ev("(()=>localStorage.getItem('routerDevtools'))()")
  await clickText("Router")
  await sleep(4000)
  return { flag0, flag }
}

let cdp = null

const main = async () => {
  for (const d of ["/tmp/r30v", "/tmp/r30v-forced", "/tmp/r30v-chrome"]) (await import("node:fs")).rmSync(d, { recursive: true, force: true })
  for (const p of [52330, 52331]) {
    const busy = await new Promise((res) => { const s = spawn("lsof", ["-nP", "-iTCP:" + p, "-sTCP:LISTEN"]); let out = ""; s.stdout.on("data", (d) => out += d); s.on("close", () => res(out.trim().length > 0)) })
    if (busy) throw new Error("port " + p + " already in use")
  }
  const sessions0 = await mcpCall("list_sessions")
  report.devtoolsPreexisting = Array.isArray(sessions0?.result) ? sessions0.result.length : null
  log("devtools MCP reachable, sessions before: " + report.devtoolsPreexisting)

  const normal = await boot(52330, "/tmp/r30v", {})
  if (normal.token === null) throw new Error("normal instance did not print a token")
  log("normal instance up on 52330")
  report.instances.normal = { port: 52330, dataDir: normal.dataDir, pid: normal.proc.pid, buildIdOverride: null }

  const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
    "--headless=new", "--remote-debugging-port=9461", "--user-data-dir=/tmp/r30v-chrome",
    "--no-first-run", "--no-default-browser-check", "about:blank"
  ], { stdio: "ignore", detached: true })
  chrome.unref()
  let target = null
  for (let i = 0; i < 60; i++) {
    try { const l = await (await fetch("http://127.0.0.1:9461/json/list")).json(); target = l.find((e) => e.type === "page"); if (target) break } catch {}
    await sleep(300)
  }
  if (target === null) throw new Error("chrome did not start")
  cdp = await Cdp.connect(target.webSocketDebuggerUrl)
  await cdp.send("Page.enable"); await cdp.send("Runtime.enable")
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

  const opened = await openApp(52330, normal.token)
  report.instances.normal.devtoolsFlag = opened

  const h0 = await healthNow()
  const stamp0 = await clientStamp()
  const banner0 = await bannerText()
  const tabs0 = await tabLabels()
  const chip0 = await chipText()
  await cdp.shot(join(OUT, "live-normal-1440.png"))
  report.instances.normal.health = h0
  report.instances.normal.client = stamp0
  report.instances.normal.bannerText = banner0
  report.instances.normal.chipText = chip0
  report.instances.normal.tabs = tabs0
  report.checks.match = {
    hostBuildId: h0?.body?.buildId ?? null,
    servedClientBuildId: stamp0?.clientBuildId ?? null,
    equal: h0?.body?.buildId != null && h0.body.buildId === stamp0?.clientBuildId,
    noBanner: banner0 === null,
    tabs: tabs0,
    chip: chip0,
    consoleWarns: cdp.warns.filter((w) => w.includes("differ"))
  }
  if (!report.checks.match.equal) fail("normal instance: host buildId != served client id")
  if (banner0 !== null) fail("normal instance: a build-mismatch banner rendered on a matching pair")
  if (!["Overview", "Models", "Routing", "Activity", "Engine"].every((t) => tabs0.includes(t))) fail("normal instance: five tabs did not render")

  let devtools = { ok: false }
  try {
    const sessions = await mcpCall("list_sessions")
    const list = Array.isArray(sessions?.result) ? sessions.result : []
    const candidates = list.filter((e) => e.app === "Overview" && e.connected === true && e.controllable === true)
    const entry = candidates.length === 0 ? null : candidates[candidates.length - 1]
    devtools.sessions = list.map((e) => ({ session: e.session, app: e.app, connected: e.connected, controllable: e.controllable, entries: e.entries }))
    if (entry === null) fail("devtools: no connected Overview session")
    else {
      const sid = entry.session
      devtools.sessionId = sid
      devtools.before = await mcpCall("get_state", { session: sid, instance: 0 })
      devtools.ledgerProbe = (devtools.before?.result?.model?.overview?.recent ?? []).map((r) => r.requestId)
      if (!devtools.ledgerProbe.some((id) => String(id).startsWith("ver30:"))) fail("devtools: picked a session that is not this instance (no ver30 ledger rows)")
      const revBefore = h0?.body?.policyRev ?? null
      devtools.dispatch = await mcpCall("dispatch", { session: sid, instance: 0, messages: [{ _tag: "CommittedScope", scope: "localOnly" }] })
      devtools.wait = await mcpCall("wait", { session: sid, instance: 0, timeout: 5000 })
      await sleep(1500)
      const h1 = await healthNow()
      devtools.revBefore = revBefore
      devtools.revAfter = h1?.body?.policyRev ?? null
      devtools.revBumped = typeof revBefore === "number" && typeof h1?.body?.policyRev === "number" && h1.body.policyRev > revBefore
      devtools.after = await mcpCall("get_state", { session: sid, instance: 0 })
      const seq = devtools.dispatch?.result?.outcomes?.[0]?.seq ?? null
      devtools.seq = seq
      if (typeof seq === "number") devtools.diff = await mcpCall("diff_state", { session: sid, seq })
      devtools.ok = devtools.revBumped === true
      if (!devtools.ok) fail("devtools: dispatch did not bump the live policy revision on 52330")
    }
  } catch (e) { devtools.error = String(e); fail("devtools flow: " + e) }
  report.devtools = devtools

  const realHealth = h0.body
  const stripped = { ...realHealth }; delete stripped.buildId
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*api/router/health*", requestStage: "Request" }] })
  cdp.fetchHandler = async (p) => {
    await cdp.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify(stripped), "utf8").toString("base64") })
  }
  await cdp.send("Page.reload", {}); await sleep(9000); await clickRouterIfNeeded(); await sleep(3000)
  const bannerStripped = await bannerText()
  const tabsStripped = await tabLabels()
  const bodyStripped = await bodyText()
  await cdp.shot(join(OUT, "live-fail-open-no-buildid-1440.png"))
  report.checks.noBuildId = { banner: bannerStripped, tabs: tabsStripped, excerpt: bodyStripped, fulfilled: cdp.fetchPaused > 0, interceptedPayload: stripped }
  if (bannerStripped !== null) fail("fail-open (no buildId): a banner rendered")
  if (!["Overview", "Models", "Routing", "Activity", "Engine"].every((t) => tabsStripped.includes(t))) fail("fail-open (no buildId): page did not work")

  cdp.fetchHandler = async (p) => { await cdp.send("Fetch.failRequest", { requestId: p.requestId, errorReason: "Failed" }) }
  await cdp.send("Page.reload", {}); await sleep(9000); await clickRouterIfNeeded(); await sleep(3000)
  const bannerFailed = await bannerText()
  const tabsFailed = await tabLabels()
  const bodyFailed = await bodyText()
  await cdp.shot(join(OUT, "live-fail-open-fetch-failed-1440.png"))
  report.checks.fetchFailed = { banner: bannerFailed, tabs: tabsFailed, excerpt: bodyFailed }
  if (bannerFailed !== null) fail("fail-open (health fetch failed): a banner rendered")
  if (!["Overview", "Models", "Routing", "Activity", "Engine"].every((t) => tabsFailed.includes(t))) fail("fail-open (health fetch failed): page did not work")
  await cdp.send("Fetch.disable", {}); cdp.fetchHandler = null
  await cdp.send("Page.reload", {}); await sleep(9000); await clickRouterIfNeeded(); await sleep(2000)
  report.checks.afterFailOpenRestore = { banner: await bannerText(), tabs: await tabLabels() }

  const forced = await boot(52331, "/tmp/r30v-forced", { DSH_ROUTER_FORCE_BUILD_ID: "forced-verifier-build" })
  if (forced.token === null) throw new Error("forced instance did not print a token")
  log("forced instance up on 52331")
  report.instances.forced = { port: 52331, dataDir: forced.dataDir, pid: forced.proc.pid, buildIdOverride: "forced-verifier-build" }

  await cdp.send("Page.navigate", { url: "http://127.0.0.1:52331/?token=" + forced.token })
  await sleep(7000)
  const forcedFlag0 = await cdp.ev("(()=>localStorage.getItem('routerDevtools'))()")
  await cdp.ev("(()=>localStorage.setItem('routerDevtools','1'))()")
  await cdp.send("Page.reload", {}); await sleep(9000); await clickText("Router"); await sleep(4000)
  const fh0 = await healthNow()
  const fstamp = await clientStamp()
  const warnMarker = cdp.warns.length
  await cdp.send("Page.reload", {}); await sleep(9000); await clickRouterIfNeeded(); await sleep(3500)
  const loadWarns = cdp.warns.slice(warnMarker)
  const ftabLabels = await tabLabels()
  const fbanner = await bannerText()
  await cdp.shot(join(OUT, "live-forced-1440.png"))
  const chip = await chipText()
  const dismissControls = await cdp.ev("(()=>{const b=document.querySelector('[data-router-build-mismatch]');if(!b)return null;return b.querySelectorAll('button,[role=button],a,[aria-label]').length})()")
  await cdp.ev("(()=>{const b=document.querySelector('[data-router-build-mismatch]');if(b)b.click();return 1})()")
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
  await sleep(1000)
  const bannerAfterClickEscape = await bannerText()
  const bannerAfterEscapeTabs = await tabLabels()
  await clickText("Routing"); await sleep(2500)
  const bannerOnRouting = await bannerText()
  await cdp.shot(join(OUT, "live-forced-routing-1440.png"))
  const routingExcerpt = await bodyText()
  await cdp.send("Page.reload", {}); await sleep(9000); await clickRouterIfNeeded(); await sleep(3000)
  const bannerAfterReload = await bannerText()

  report.instances.forced.health = fh0
  report.instances.forced.client = fstamp
  const hostId = fh0?.body?.buildId ?? null
  const clientId = fstamp?.clientBuildId ?? null
  const forcedWarns = loadWarns.filter((w) => w.includes("forced-verifier-build") && clientId !== null && w.includes(clientId))
  report.checks.mismatch = {
    hostBuildId: hostId, servedClientBuildId: clientId, differ: hostId !== clientId,
    bannerText: fbanner, chipText: chip, tabs: ftabLabels, dismissControls,
    bannerAfterClickEscape, bannerAfterEscapeTabs, bannerOnRouting, bannerAfterReload, routingExcerpt,
    consoleWarnsThisLoad: loadWarns, consoleWarnsNamingBothIds: forcedWarns, countNamingBothIds: forcedWarns.length
  }
  if (hostId !== "forced-verifier-build") fail("forced instance: host did not report the forced id")
  if (clientId === null) fail("forced instance: served client id missing")
  if ((fbanner ?? "").includes("forced-verifier-build") === false) fail("forced instance: banner did not name the forced host id")
  if (clientId !== null && (fbanner ?? "").includes(clientId) === false) fail("forced instance: banner did not name the client id")
  if ((fbanner ?? "").includes("Reload the page") === false || (fbanner ?? "").includes("restart DSH") === false) fail("forced instance: banner did not carry the remedy")
  if (dismissControls === null || dismissControls > 0) fail("forced instance: banner exposes a dismiss control")
  if (bannerAfterClickEscape === null) fail("forced instance: banner disappeared after click/Escape")
  if (bannerOnRouting === null) fail("forced instance: banner disappeared on the Routing tab")
  if (bannerAfterReload === null) fail("forced instance: banner did not re-render after reload")
  if (forcedWarns.length !== 1) fail("forced instance: expected exactly one console.warn naming both ids this load, saw " + forcedWarns.length)
  if ((chip ?? "").includes("no model selected")) fail("forced instance: Overview chip reads 'no model selected'")
  if (!["Overview", "Models", "Routing", "Activity", "Engine"].every((t) => ftabLabels.includes(t))) fail("forced instance: five tabs did not render")

  try { process.kill(-normal.proc.pid, "SIGTERM") } catch {}
  try { process.kill(-forced.proc.pid, "SIGTERM") } catch {}
  try { process.kill(-chrome.pid, "SIGTERM") } catch {}
  report.ok = report.failures.length === 0
  writeFileSync(join(OUT, "live-report.json"), JSON.stringify(report, null, 2) + "\n")
  log(JSON.stringify({ ok: report.ok, failures: report.failures, match: report.checks.match, mismatch: { bannerOk: report.checks.mismatch ? report.checks.mismatch.bannerText : null, warns: report.checks.mismatch ? report.checks.mismatch.countNamingBothIds : null, chip: report.checks.mismatch ? report.checks.mismatch.chipText : null, tabs: report.checks.mismatch ? report.checks.mismatch.tabs : null }, devtools: { sessionId: report.devtools ? report.devtools.sessionId : null, revBefore: report.devtools ? report.devtools.revBefore : null, revAfter: report.devtools ? report.devtools.revAfter : null, bumped: report.devtools ? report.devtools.revBumped : null } }, null, 2))
}

main().catch(async (e) => {
  report.error = String(e)
  report.ok = false
  try { writeFileSync(join(OUT, "live-report.json"), JSON.stringify(report, null, 2) + "\n") } catch {}
  console.error("ERROR", e)
  process.exit(1)
})
