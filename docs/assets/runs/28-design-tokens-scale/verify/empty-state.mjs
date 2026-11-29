// Verifier harness (Run 28, S6): empty-state probe.
// The seeded instance renders tables on Routing/Activity, so the empty-title
// (font-weight 600, the only 600 in the app) never mounts there. This boots a
// SECOND fresh instance with an EMPTY ledger on 52347 and measures
// .router-empty-title at 1440 and 390 on the live page.
import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, readFileSync, existsSync, openSync, rmSync } from "node:fs"
import { join } from "node:path"

const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r28v/state.json", "utf8"))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[empty] " + line)
const port = 52347
const dataDir = "/tmp/r28v-empty"

rmSync(dataDir, { recursive: true, force: true })
mkdirSync(join(dataDir, "ledger"), { recursive: true })
const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }
for (const key of Object.keys(env)) if (key.startsWith("OMLX_") || key.startsWith("DSH_ROUTER_OMLX_")) delete env[key]
const logPath = join(dataDir, "dsh.log")
const fd = openSync(logPath, "w")
const dsh2 = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(port)], { detached: true, stdio: ["ignore", fd, fd], env })
dsh2.unref()
let token = null
for (let i = 0; i < 120; i++) { await sleep(500); const text = existsSync(logPath) ? readFileSync(logPath, "utf8") : ""; const m = text.match(/token=([A-Za-z0-9_-]+)/); if (m !== null) { token = m[1]; break } }
if (token === null) { console.error("[empty] dsh2 did not print a token; see " + logPath); process.exit(1) }
log("dsh2 up on " + port + " (empty ledger)")

// reuse the primary Chrome
const targets = await (await fetch("http://127.0.0.1:" + state.cdpPort + "/json/list")).json()
const target = targets.find((e) => e.type === "page")
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let seq = 0; const pending = new Map()
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text }; return r.result?.result?.value }

await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: "http://127.0.0.1:" + port + "/?token=" + token })
await sleep(7500)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(8000)
for (let i = 0; i < 20; i++) {
  const opened = await ev("(() => { const els=[...document.querySelectorAll('button,a,li,[role=button]')]; const n=els.find(x=>(x.textContent||'').trim()==='Router'); if(n){n.click();return true} return false })()")
  if (opened === true) break
  await sleep(500)
}
for (let i = 0; i < 40; i++) { const n = await ev("document.querySelectorAll('[data-router-shell] .router-shell-tab').length"); if (typeof n === "number" && n >= 5) break; await sleep(500) }
await sleep(3000)

const clickTab = async (label) => { const r = await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()===" + JSON.stringify(label) + "); if(!b) return {clicked:false}; b.click(); return {clicked:true} })()"); await sleep(2400); return r }
const PROBE = String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  if (shell === null) return { found: false, reason: 'no shell' }
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 4 && r.height > 4 && s.display !== 'none' && s.visibility !== 'hidden' }
  const el = [...shell.querySelectorAll('.router-empty-title')].find(vis) ?? null
  if (el === null) return { found: false, all: [...shell.querySelectorAll('.router-empty-title')].map((e) => ({ text: (e.textContent || '').trim(), h: e.getBoundingClientRect().height })) }
  const s = getComputedStyle(el)
  const r = el.getBoundingClientRect()
  return { found: true, text: (el.textContent || '').trim(), fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight, letterSpacing: s.letterSpacing, color: s.color, height: +r.height.toFixed(1), scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }
})()`

const out = { port, dataDir, ledgerRows: 0, at1440: {}, at390: {} }
for (const [name, width, height] of [["at1440", 1440, 900], ["at390", 390, 844]]) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 })
  await sleep(1200)
  for (const tab of ["Routing", "Activity"]) {
    await clickTab(tab)
    let probe = null
    for (let i = 0; i < 20; i++) { probe = await ev(PROBE); if (probe !== null && probe.found === true) break; await sleep(400) }
    const shot = await send("Page.captureScreenshot", { format: "png" })
    const file = join(outDir, "empty-" + tab.toLowerCase() + "-" + width + ".png")
    if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
    out[name][tab] = { ...(probe ?? { found: false }), file }
    log(name + " " + tab + " " + JSON.stringify(probe))
  }
}
writeFileSync(join(outDir, "empty-state.json"), JSON.stringify(out, null, 2) + "\n")
ws.close()
