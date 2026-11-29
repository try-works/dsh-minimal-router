// Run 29 verifier: seed 5 ledger rows with the host schema, restart the host
// (the ledger is loaded once at startup), and confirm the shared empty state is
// gone. Also records the ready Routing/Activity frame so the state frame can be
// compared with the tab it replaces.
import { spawn } from "node:child_process"
import { readFileSync, writeFileSync, mkdirSync, existsSync, openSync } from "node:fs"
import { join } from "node:path"
import { connect, sleep, openRouter, clickTab, snapshotTab } from "./cdp.mjs"

const outDir = new URL(".", import.meta.url).pathname
const dataDir = "/tmp/r29v"
const stateFile = join(dataDir, "state.json")
const before = JSON.parse(readFileSync(stateFile, "utf8"))
const { port, cdpPort } = before
const log = (line) => console.log("[seed] " + line)
const now = Date.now()
const at = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString()

// Host schema: id/requestId/model/reason/at strings; omlxRequestId+agentId null|string;
// decision local|remote; contextTokens/floorTps/latencyMs finite numbers; gate/scope/surface
// closed enums; turn/step/policyRev non-negative integers.
const seed = [
  { id: "verify-29-1", requestId: "verify-29:1", omlxRequestId: null, agentId: null, decision: "remote", model: "deepseek-flash", reason: "main agents always run remote (mainScope remoteOnly)", contextTokens: 14200, floorTps: 9, latencyMs: 121, at: at(300), gate: "scope", scope: "remoteOnly", policyRev: 1, turn: 1, step: 1, applied: true, surface: "pre-step", provider: "deepseek-official", selectedModel: "deepseek-flash" },
  { id: "verify-29-2", requestId: "verify-29:2", omlxRequestId: null, agentId: "ver29", decision: "local", model: "qwen3-coder-30b", reason: "local 41.7 tps meets floor 9.0 tps", contextTokens: 9800, floorTps: 9, latencyMs: 118, at: at(240), gate: "floor", scope: "localAndRemote", policyRev: 1, turn: 1, step: 2, applied: true, surface: "pre-step", provider: "omlx", selectedModel: "qwen3-coder-30b" },
  { id: "verify-29-3", requestId: "verify-29:3", omlxRequestId: "omlx-verify-29-3", agentId: "ver29", decision: "local", model: "qwen3-coder-30b", reason: "local 39.0 tps meets floor 9.0 tps", contextTokens: 10100, floorTps: 9, latencyMs: 116, at: at(180), gate: "floor", scope: "localAndRemote", policyRev: 1, turn: 2, step: 1, applied: true, surface: "router_route", provider: "omlx", selectedModel: "qwen3-coder-30b" },
  { id: "verify-29-4", requestId: "verify-29:4", omlxRequestId: null, agentId: null, decision: "remote", model: "deepseek-flash", reason: "no local model is resident; residency gate sends the call remote", contextTokens: 18300, floorTps: 9, latencyMs: 130, at: at(120), gate: "residency", scope: "localAndRemote", policyRev: 1, turn: 2, step: 2, applied: false, surface: "pre-step", provider: "deepseek-official", selectedModel: "deepseek-flash", deferredTo: "local" },
  { id: "verify-29-5", requestId: "verify-29:5", omlxRequestId: null, agentId: "ver29", decision: "local", model: "qwen3-coder-30b", reason: "local 37.4 tps meets floor 9.0 tps", contextTokens: 22300, floorTps: 9, latencyMs: 127, at: at(60), gate: "headroom", scope: "localAndRemote", policyRev: 1, turn: 3, step: 1, applied: true, surface: "agent/status", provider: "omlx", selectedModel: "qwen3-coder-30b" }
]
mkdirSync(join(dataDir, "ledger"), { recursive: true })
writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), seed.map((row) => JSON.stringify(row)).join("\n") + "\n")
log("seeded " + seed.length + " rows")

// restart the host: the ledger file is read once at startup (index.js loadLedgerRows)
try { process.kill(before.dshPid, "SIGTERM") } catch {}
const up = async () => { try { const r = await fetch("http://127.0.0.1:" + port + "/api/router/health"); return r.status > 0 } catch { return false } }
for (let i = 0; i < 60 && (await up()); i++) await sleep(250)
const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }
for (const key of Object.keys(env)) if (key.startsWith("OMLX_") || key.startsWith("DSH_ROUTER_OMLX_")) delete env[key]
const logPath = join(dataDir, "dsh2.log")
const fd = openSync(logPath, "w")
const proc = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(port)], { detached: true, stdio: ["ignore", fd, fd], env })
proc.unref()
let token = null
for (let i = 0; i < 160 && token === null; i++) {
  await sleep(500)
  const text = existsSync(logPath) ? readFileSync(logPath, "utf8") : ""
  const m = text.match(/token=([A-Za-z0-9_-]+)/)
  if (m !== null) token = m[1]
}
if (token === null) { console.error("[seed] restarted dsh did not print a token"); process.exit(1) }
for (let i = 0; i < 80 && !(await up()); i++) await sleep(300)
const health = await fetch("http://127.0.0.1:" + port + "/api/router/health").then((r) => (r.ok ? r.json() : null)).catch(() => null)
log("restarted dsh pid=" + proc.pid + " health ledgerRows=" + (health?.ledgerRows ?? "?"))
writeFileSync(stateFile, JSON.stringify({ ...before, token, dshPid: proc.pid, restartedAt: new Date().toISOString(), seededRows: seed.length }, null, 2) + "\n")

const browser = await connect(cdpPort)
const { ev, send, navigate, screenshot, metrics } = browser
await metrics(1440, 900)
await navigate("http://127.0.0.1:" + port + "/?token=" + token, 7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(8000)
log("router opened=" + (await openRouter(ev)))
await sleep(2500)
const pageHealth = await ev("fetch('/api/router/health').then(r=>r.json()).then(j=>({ledgerRows:j.ledgerRows,policyRev:j.policyRev})).catch(e=>({error:String(e)}))")
log("page health=" + JSON.stringify(pageHealth))

const capture = async (label) => {
  await clickTab(ev, label)
  await sleep(800)
  const snap = await snapshotTab(ev)
  const file = join(outDir, "seeded-" + label.toLowerCase() + "-1440.png")
  await screenshot(file)
  const rows = await ev("(() => { const s=document.querySelector('[data-router-shell]'); return { activityRows: s.querySelectorAll('.router-activity-row').length, decisions: s.querySelectorAll('.router-decision-head').length, gates: [...s.querySelectorAll('.router-gate')].filter((g) => g.getBoundingClientRect().width > 0).length } })()")
  return { snap, file, rows }
}
const routing = await capture("Routing")
const activity = await capture("Activity")
const checks = {
  "routing empty gone": (routing.snap?.state ?? null) === null && !(routing.snap?.bodyText ?? "").includes("No routing evidence yet"),
  "routing decision visible": routing.rows.decisions === 1 && routing.rows.gates === 5,
  "routing seeded row visible": (routing.snap?.bodyText ?? "").includes("verify-29:5") && (routing.snap?.bodyText ?? "").includes("Current decision"),
  "activity empty gone": (activity.snap?.state ?? null) === null && !(activity.snap?.bodyText ?? "").includes("No activity evidence yet"),
  "activity rows visible": activity.rows.activityRows === 5,
  "activity seeded rows in text": (activity.snap?.bodyText ?? "").includes("verify-29:1") && (activity.snap?.bodyText ?? "").includes("5 rows · page 1 of 1"),
  "tab row still five": (routing.snap?.tabs ?? []).length === 5
}
const out = { instance: { port, cdpPort, dataDir, tokenLength: token.length }, seededRows: seed.length, health, pageHealth, routing: { snap: routing.snap, file: routing.file, rows: routing.rows }, activity: { snap: activity.snap, file: activity.file, rows: activity.rows }, checks, at: new Date().toISOString() }
writeFileSync(join(outDir, "seeded.json"), JSON.stringify(out, null, 2) + "\n")
console.log(JSON.stringify({ checks, routingFrame: routing.snap?.frame, routingRows: routing.rows, activityRows: activity.rows, routingTail: (routing.snap?.bodyText ?? "").slice(-260), activityTail: (activity.snap?.bodyText ?? "").slice(-200) }))
browser.close()
