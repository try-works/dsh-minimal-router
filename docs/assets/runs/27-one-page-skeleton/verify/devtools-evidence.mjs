// DevTools evidence for Run 27 (S6): get_state -> dispatch -> wait -> diff_state.
// The page must be mounted (Router open) for the client to open /log and /control;
// a dispatch targets a live, controllable session only.
import { writeFileSync, readFileSync } from "node:fs"
import { join } from "node:path"
const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r27v/state.json", "utf8"))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// --- browser: reload, open Router, leave Overview mounted (no tab switching) ---
const targets = await (await fetch("http://127.0.0.1:" + state.cdpPort + "/json/list")).json()
const target = targets.find((e) => e.type === "page")
const browser = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { browser.addEventListener("open", res); browser.addEventListener("error", rej) })
let seq = 0; const pending = new Map()
browser.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); browser.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text }; return r.result?.result?.value }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.reload", {})
await sleep(9000)
await ev("localStorage.setItem('routerDevtools','1')")
for (let i = 0; i < 20; i++) {
  const opened = await ev("(() => { const els=[...document.querySelectorAll('button,a,li,[role=button]')]; const n=els.find(x=>(x.textContent||'').trim()==='Router'); if(n){n.click();return true} return false })()")
  if (opened === true) break
  await sleep(500)
}
let mounted = false
for (let i = 0; i < 40; i++) { const n = await ev("document.querySelectorAll('[data-page-frame]').length"); if (typeof n === "number" && n > 0) { mounted = true; break } await sleep(500) }
await sleep(2500)
console.log("[devtools] page mounted=" + mounted + " overviewEditor=" + JSON.stringify(await ev("null")))

// --- MCP ---
const url = "http://127.0.0.1:4774/mcp"
const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" }
const parse = async (r) => { const type = r.headers.get("content-type") ?? ""; if (type.includes("text/event-stream")) { const text = await r.text(); const line = text.split("\n").find((l) => l.startsWith("data:")); return line === undefined ? { raw: text.slice(0, 200) } : JSON.parse(line.slice(5).trim()) } return r.json() }
const init = await fetch(url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "r27-verifier", version: "1" } } }) })
const sessionHeader = init.headers.get("mcp-session-id"); await init.text()
const h = sessionHeader === null ? headers : { ...headers, "mcp-session-id": sessionHeader }
await fetch(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) })
let callId = 2
const call = async (name, args) => { const res = await fetch(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", id: ++callId, method: "tools/call", params: { name, arguments: args } }) }); const body = await parse(res); const text = body?.result?.content?.[0]?.text; if (text === undefined) return body; try { return JSON.parse(text) } catch { return text } }

const sessions = await call("list_sessions", {})
const rows = sessions?.result ?? sessions
const list = Array.isArray(rows) ? rows : []
console.log("[devtools] sessions=" + JSON.stringify(list))
const live = list.filter((s) => s.app === "Overview" && s.connected === true && s.controllable === true)
const targetSession = live[live.length - 1]
if (targetSession === undefined) {
  console.error("[devtools] NO controllable Overview session after a fresh mount - dispatch cannot be recorded")
  writeFileSync(join(outDir, "devtools.json"), JSON.stringify({ sessions: list, error: "no controllable session", at: new Date().toISOString() }, null, 2) + "\n")
  browser.close(); process.exit(2)
}
const session = targetSession.session
const instances = await call("list_instances", { session })
const state0 = await call("get_state", { session, instance: 0 })
const at0 = state0?.result?.at ?? state0?.at ?? null
const editor0 = state0?.result?.model?.editor ?? state0?.model?.editor ?? null
console.log("[devtools] session=" + session + " at=" + at0 + " editor=" + JSON.stringify(editor0))

const dispatch = await call("dispatch", { session, instance: 0, messages: [{ _tag: "OpenEditor", key: "floorTps", value: "50" }] })
console.log("[devtools] dispatch=" + JSON.stringify(dispatch?.result ?? dispatch).slice(0, 400))
const waited = await call("wait", { session, instance: 0, since: at0, timeout: 8000 })
console.log("[devtools] wait=" + JSON.stringify(waited?.result ?? waited).slice(0, 300))
const state1 = await call("get_state", { session, instance: 0 })
const at1 = state1?.result?.at ?? state1?.at ?? null
const editor1 = state1?.result?.model?.editor ?? state1?.model?.editor ?? null
console.log("[devtools] after at=" + at1 + " editor=" + JSON.stringify(editor1))
const updateSeq = ((dispatch?.result ?? dispatch)?.outcomes ?? []).find((o) => o._tag === "Updated")?.seq ?? at1
const diff = await call("diff_state", { session, seq: updateSeq, from: at0 })
console.log("[devtools] diff (seq " + updateSeq + " from " + at0 + ")=" + JSON.stringify(diff?.result ?? diff).slice(0, 1500))
const updateEntry = await call("get_entry", { session, seq: updateSeq })
console.log("[devtools] get_entry=" + JSON.stringify(updateEntry?.result ?? updateEntry).slice(0, 800))
const entries = await call("list_entries", { session, instance: 0, filter: "messages", limit: 8 })
await sleep(800)
const shot = await send("Page.captureScreenshot", { format: "png" })
const shotFile = join(outDir, "overview-editor-1440.png")
if (shot.result?.data) writeFileSync(shotFile, Buffer.from(shot.result.data, "base64"))
const domEditor = await ev("(() => { const el = document.querySelector('.router-editor-popover, [data-router-editor], input[type=range]'); return { found: el !== null, text: document.body.innerText.match(/Floor tps|floor tps|50/gi)?.slice(0,5) ?? null } })()")
const evidence = { session, instance: 0, at0, editor0, updateSeq, at1, editor1, instances: instances?.result ?? instances, sessions: list, dispatch: dispatch?.result ?? dispatch, wait: waited?.result ?? waited, diff: diff?.result ?? diff, updateEntry: updateEntry?.result ?? updateEntry, entries: entries?.result ?? entries, domEditor, screenshot: shotFile, at: new Date().toISOString() }
writeFileSync(join(outDir, "devtools.json"), JSON.stringify(evidence, null, 2) + "\n")
browser.close()
