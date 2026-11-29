// Run 29 verifier: DevTools evidence (get_state -> dispatch -> wait -> diff_state)
// with a live DOM cross-check, on the verifier's own instance.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { connect, sleep, openRouter } from "./cdp.mjs"

const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r29v/state.json", "utf8"))
const { port, cdpPort } = state
const log = (line) => console.log("[devtools] " + line)
const sleepMs = sleep

const url = "http://127.0.0.1:4774/mcp"
const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" }
const parse = async (r) => { const type = r.headers.get("content-type") ?? ""; if (type.includes("text/event-stream")) { const text = await r.text(); const line = text.split("\n").find((l) => l.startsWith("data:")); return line === undefined ? { raw: text.slice(0, 200) } : JSON.parse(line.slice(5).trim()) } return r.json() }
const init = await fetch(url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "r29-verifier", version: "1" } } }) })
const sessionHeader = init.headers.get("mcp-session-id"); await init.text()
const h = sessionHeader === null ? headers : { ...headers, "mcp-session-id": sessionHeader }
await fetch(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) })
let callId = 2
const call = async (name, args) => { const res = await fetch(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", id: ++callId, method: "tools/call", params: { name, arguments: args } }) }); const body = await parse(res); const text = body?.result?.content?.[0]?.text; if (text === undefined) return body; try { return JSON.parse(text) } catch { return text } }

const listSessions = async () => { const sessions = await call("list_sessions", {}); const rows = sessions?.result ?? sessions; return Array.isArray(rows) ? rows : (rows?.sessions ?? []) }
const before = (await listSessions()).map((s) => s.session)
log("sessions before reload=" + JSON.stringify(before))

const browser = await connect(cdpPort)
const { ev, send, navigate, screenshot, metrics } = browser
await metrics(1440, 900)
await navigate("http://127.0.0.1:" + port + "/?token=" + state.token, 7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleepMs(8000)
const opened = await openRouter(ev)
await sleepMs(3000)
log("router opened=" + opened)

const all = await listSessions()
const live = all.filter((s) => s.connected === true && s.controllable === true)
const fresh = live.filter((s) => !before.includes(s.session))
const target = (fresh.length > 0 ? fresh : live).slice(-1)[0]
if (target === undefined) { console.error("[devtools] no controllable session"); writeFileSync(join(outDir, "devtools.json"), JSON.stringify({ error: "no controllable session", sessions: all }, null, 2) + "\n"); browser.close(); process.exit(2) }
const session = target.session
log("selected session=" + session + " app=" + target.app + " fresh=" + fresh.map((s) => s.session).join(","))

const readModel = (r) => r?.result ?? r
const state0 = readModel(await call("get_state", { session, instance: 0 }))
const at0 = state0?.at ?? null
const editor0 = state0?.model?.editor ?? null
log("at0=" + at0 + " editor=" + JSON.stringify(editor0))
const dispatch = await call("dispatch", { session, instance: 0, messages: [{ _tag: "OpenEditor", key: "floorTps", value: "50" }] })
const dispatchResult = dispatch?.result ?? dispatch
const waited = await call("wait", { session, instance: 0, since: at0, timeout: 8000 })
const waitedResult = waited?.result ?? waited
const state1 = readModel(await call("get_state", { session, instance: 0 }))
const at1 = state1?.at ?? null
const editor1 = state1?.model?.editor ?? null
const updateSeq = (dispatchResult?.outcomes ?? []).find((o) => o._tag === "Updated")?.seq ?? at1
const diff = await call("diff_state", { session, seq: updateSeq, from: at0 })
const diffResult = diff?.result ?? diff
await sleepMs(800)
const dom = await ev("(() => { const pop=document.querySelector('[data-router-shell] .router-editor-popover'); const vis=(el)=>{ if(el===null) return false; const r=el.getBoundingClientRect(); return r.width>0&&r.height>0 }; return { popover: vis(pop), text: pop ? (pop.textContent||'').replace(/\\s+/g,' ').trim().slice(0,120) : null, closeGlyph: vis(document.querySelector('[data-router-shell] button[aria-label=\"Close editor\"]')) } })()")
const shot = await screenshot(join(outDir, "devtools-editor-1440.png"))
const closed = await call("dispatch", { session, instance: 0, messages: [{ _tag: "CloseEditor" }] })
await call("wait", { session, instance: 0, since: at1, timeout: 8000 })

const evidence = { session, app: target.app, instance: 0, at0, editor0, dispatch: dispatchResult, wait: waitedResult, updateSeq, at1, editor1, diff: diffResult, dom, crossCheck: dom?.popover === true && dom?.closeGlyph === true, closed: closed?.result ?? closed, screenshot: join(outDir, "devtools-editor-1440.png"), sessionsBefore: before, sessionsLive: live.map((s) => ({ session: s.session, app: s.app })), at: new Date().toISOString() }
writeFileSync(join(outDir, "devtools.json"), JSON.stringify(evidence, null, 2) + "\n")
console.log(JSON.stringify({ session, at0, at1, updateSeq, editor0, editor1, crossCheck: evidence.crossCheck, dom, diff: JSON.stringify(diffResult).slice(0, 400) }))
browser.close()
