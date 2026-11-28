#!/usr/bin/env node
/**
 * Live UI SDK check for the Router Overview. Usage:
 *   node scripts/verify-ui-sdk-select.mjs <dsh url with token> [outDir]
 * Requires Chrome with --remote-debugging-port=9333.
 * Prints select count/labels, open state, Escape dismissal and aria-expanded.
 */
import fs from "node:fs"

const BASE = "http://127.0.0.1:9333"
const URL = process.argv[2]
const OUT = process.argv[3] ?? "."
if (URL === undefined) { console.error("usage: node scripts/verify-ui-sdk-select.mjs <url> [outDir]"); process.exit(2) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let target = null
for (let i = 0; i < 100; i += 1) {
  try { const list = await (await fetch(BASE + "/json/list")).json(); target = list.find((e) => e.type === "page"); if (target) break } catch {}
  await sleep(200)
}
if (!target) { console.error("no Chrome target on 9333"); process.exit(1) }

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let id = 0
const pending = new Map()
ws.addEventListener("message", (event) => { const msg = JSON.parse(event.data); if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) } })
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value

await send("Page.enable")
await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: URL })
await sleep(7000)
await evaluate('(() => { const n = [...document.querySelectorAll("button,[role=\'button\'],a,li")].find((x) => (x.textContent||"").trim()==="Router"); if (n) { n.click(); return "router" } return "missing" })()')
await sleep(4500)

const selects = await evaluate("document.querySelectorAll('ui-select').length")
const labels = await evaluate("[...document.querySelectorAll('ui-select')].map((e) => e.getAttribute('aria-label')).join('|')")
const opened = await evaluate(`(() => { const t = document.querySelector('ui-select[aria-label="Subagent scope"] button'); t?.click(); return t !== null })()`)
await sleep(800)
const optionsOpen = await evaluate("document.body.innerText.includes('Remote models only')")
const openShot = await send("Page.captureScreenshot", { format: "png" })
fs.writeFileSync(OUT + "/ui-sdk-select-open-1440.png", Buffer.from(openShot.result.data, "base64"))
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
await sleep(800)
const optionsClosed = await evaluate("document.body.innerText.includes('Remote models only')")
const expanded = await evaluate(`document.querySelector('ui-select[aria-label="Subagent scope"] button')?.getAttribute("aria-expanded")`)
const closedShot = await send("Page.captureScreenshot", { format: "png" })
fs.writeFileSync(OUT + "/ui-sdk-select-escape-1440.png", Buffer.from(closedShot.result.data, "base64"))

console.log(JSON.stringify({ selects, labels, opened, optionsOpen, optionsClosed, expanded }, null, 2))
const ok = selects === 3 && /Subagent scope\|Main scope\|Main model/.test(labels) && opened === true && optionsOpen === true && optionsClosed === false && expanded === "false"
console.log(ok ? "PASS: UI SDK selects open, close on Escape, aria-expanded false" : "FAIL: see values above")
ws.close()
process.exit(ok ? 0 : 1)
