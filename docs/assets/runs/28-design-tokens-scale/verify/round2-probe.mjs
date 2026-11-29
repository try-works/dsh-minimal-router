// Verifier harness (Run 28 round 2): popover radius, statement, and Overview
// label line-heights on the repaired tree.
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
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text + ' ' + (r.result.exceptionDetails.exception?.description ?? '') }; return r.result?.result?.value }
const clickAt = async (x, y) => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }) }
const pressEscape = async () => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }) }
await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(700)

// close the Settings view if it is open
await pressEscape()
await sleep(900)
let closed = await ev("document.querySelectorAll('[data-router-shell] .router-shell-tab').length >= 5")
if (closed !== true) { await pressEscape(); await sleep(900); closed = await ev("document.querySelectorAll('[data-router-shell] .router-shell-tab').length >= 5") }
console.log("[r2] router tabs visible:", closed)

// Overview active
await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()==='Overview'); if(b) b.click(); return true })()")
await sleep(1500)

const STATEMENT = String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  const s = shell === null ? null : shell.querySelector('.router-statement')
  const read = (el) => { if (el === null) return null; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { fontSize: cs.fontSize, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing, height: +r.height.toFixed(1) } }
  const labels = {}
  if (shell !== null) {
    for (const [key, text] of [['live', 'LIVE'], ['floor', '30 TPS FLOOR'], ['above', null], ['at', null]]) {
      const el = [...shell.querySelectorAll('div,span')].find((x) => {
        const t = (x.textContent || '').trim()
        if (key === 'live') return t === 'LIVE'
        if (key === 'floor') return t === '30 TPS FLOOR'
        if (key === 'above') return t.startsWith('above ') && t.includes('tps')
        return t.startsWith('at ') && t.includes('longer context')
      })
      labels[key] = read(el ?? null)
    }
  }
  return { statement: read(s), labels, viewport: window.innerWidth }
})()`

const out = { at1440: await ev(STATEMENT) }

// settings gear -> popover class + computed radius
const gear = await ev("(() => { const g=document.querySelector('[data-router-shell] .router-shell-gear'); if(!g) return null; const r=g.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()")
if (gear !== null) {
  await clickAt(gear.x, gear.y)
  await sleep(1000)
  out.popover = await ev(String.raw`(() => {
    const panel = document.querySelector('[data-router-settings-panel]')
    if (panel === null) return { found: false }
    const s = getComputedStyle(panel)
    const r = panel.getBoundingClientRect()
    return { found: true, classAttr: panel.getAttribute('class'), classNameProp: panel.className, radius: s.borderRadius, borderColor: s.borderTopColor, display: s.display, width: +r.width.toFixed(1), height: +r.height.toFixed(1) }
  })()`)
  const shot = await send("Page.captureScreenshot", { format: "png" })
  if (shot.result?.data) writeFileSync(join(outDir, "settings-popover-1440.png"), Buffer.from(shot.result.data, "base64"))
  await clickAt(gear.x, gear.y)
  await sleep(500)
}
console.log("[r2] 1440", JSON.stringify(out.at1440, null, 1))
console.log("[r2] popover", JSON.stringify(out.popover, null, 1))

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(1600)
out.at390 = await ev(STATEMENT)
console.log("[r2] 390", JSON.stringify(out.at390, null, 1))
out.at = new Date().toISOString()
writeFileSync(join(outDir, "round2-probe.json"), JSON.stringify(out, null, 2))
ws.close()
