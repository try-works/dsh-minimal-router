// Verifier harness (Run 28, S6): the disabled dashed chip.
// The rule .router-segment-button[aria-disabled="true"] { border: 1px dashed
// var(--disabled) } exists in EvidencePages.ts, but no production element in the
// five tabs renders that class in the aria-disabled state - the Engine adapter
// row uses .router-segment-chip[data-future="true"] (dashed, --line). We record
// that, then FORCE the state on the live Engine page (inject one node in the
// Engine .router-segment group), read and CAPTURE its computed border, then
// remove it again so the page is left as found.
import { writeFileSync, readFileSync } from "node:fs"
import { join } from "node:path"
const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r28v/state.json", "utf8"))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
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
await sleep(600)

await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()==='Engine'); if(b) b.click(); return true })()")
await sleep(2600)

const findExisting = await ev(String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  if (shell === null) return { shell: false }
  const nodes = [...shell.querySelectorAll('[aria-disabled="true"]')]
  return { shell: true, count: nodes.length, labels: nodes.map((n) => (n.className || '') + ' ' + (n.textContent || '').trim().slice(0, 30)) }
})()`)
console.log("[disabled] existing aria-disabled nodes on Engine: " + JSON.stringify(findExisting))

const probe = await ev(String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  const group = shell === null ? null : shell.querySelector('.router-segment')
  if (group === null) return { error: 'no .router-segment on Engine' }
  const future = group.querySelector('.router-segment-chip[data-future="true"]')
  const read = (el) => {
    const s = getComputedStyle(el)
    return { tag: el.tagName.toLowerCase(), className: el.className, text: (el.textContent || '').trim(), borderTopColor: s.borderTopColor, borderTopStyle: s.borderTopStyle, borderTopWidth: s.borderTopWidth, borderRadius: s.borderRadius, color: s.color, background: s.backgroundColor }
  }
  const futureRead = future === null ? null : read(future)
  const forced = document.createElement('button')
  forced.className = 'router-segment-button'
  forced.setAttribute('aria-disabled', 'true')
  forced.setAttribute('type', 'button')
  forced.setAttribute('data-verifier-forced', '')
  forced.textContent = 'future adapter · disabled'
  group.appendChild(forced)
  const forcedRead = read(forced)
  return { futureChip: futureRead, forcedDisabledChip: forcedRead }
})()`)
console.log("[disabled] probe=" + JSON.stringify(probe, null, 1))
const shot = await send("Page.captureScreenshot", { format: "png" })
const file = join(outDir, "engine-disabled-chip-1440.png")
if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
const cleanup = await ev("(() => { const n=document.querySelector('[data-verifier-forced]'); if(n) n.remove(); return { removed: document.querySelectorAll('[data-verifier-forced]').length === 0 } })()")
writeFileSync(join(outDir, "disabled-chip.json"), JSON.stringify({ engineExisting: findExisting, probe, cleanup, screenshot: file, at: new Date().toISOString() }, null, 2))
ws.close()
