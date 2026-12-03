#!/usr/bin/env node
// Run 34 P2 · overview-roles — visual captures of the Overview and Roles pages at
// 1440 and 390, in the same live session, with the DevTools overlay off (it is
// tooling, not the page). State: the store after the DevTools proof (rev 4:
// Assistants off, L3 model the Roles page set back to deepseek-flash).
import { readFileSync, writeFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const session = JSON.parse(readFileSync("/tmp/devtools-session.json", "utf8"))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const target = (await (await fetch("http://127.0.0.1:" + session.cdpPort + "/json/list")).json()).find((e) => e.type === "page")
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.addEventListener("open", resolve); ws.addEventListener("error", reject) })
let seq = 0
const waiting = new Map()
ws.addEventListener("message", (event) => { const m = JSON.parse(event.data); if (m.id !== undefined && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id) } })
const send = (method, params) => new Promise((resolve) => { const id = ++seq; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? { error: String(r.result.exceptionDetails.text) } : r.result?.result?.value }
await send("Page.enable")
await send("Runtime.enable")

const clickTab = (name) => ev("(()=>{const el=[...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()===" + JSON.stringify(name) + ");if(!el)return 'no-tab';el.click();return 'clicked'})()")

// DevTools off, then reload: the page a person sees, no overlay.
await ev("localStorage.removeItem('routerDevtools')")
await send("Page.reload", {})
await sleep(7000)
const openRouter = await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(n){n.click();return 'opened'}return 'not-found'})()")
await sleep(4000)
const overviewTab = await clickTab("Overview")
await sleep(2500)

const capture = async (name, width, height) => {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 })
  await sleep(700)
  const metrics = await send("Page.getLayoutMetrics")
  const content = metrics.result?.cssContentSize ?? { width, height }
  const shot = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: Math.ceil(Math.min(content.width, width)), height: Math.ceil(Math.max(content.height, height)), scale: 1 }
  })
  const bytes = Buffer.from(shot.result.data, "base64")
  writeFileSync(join(here, name), bytes)
  return { name, width, height, bytes: bytes.length }
}

const captures = []
for (const viewport of [[1440, 900], [390, 844]]) {
  await clickTab("Overview")
  await sleep(800)
  captures.push(await capture("overview-" + viewport[0] + ".png", ...viewport))
  await clickTab("Roles")
  await sleep(1800)
  captures.push(await capture("roles-" + viewport[0] + ".png", ...viewport))
}

// The sentence the captures show, from the live DOM (text + chips).
const shown = await ev(`(()=>{
  const tab = [...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()==='Overview')
  if (tab) tab.click()
  return [...document.querySelectorAll('[data-sentence]')].map((node) =>
    [...node.querySelectorAll('.router-sentence-text,.router-sentence-value,.router-chip-value')].map((part) => (part.textContent ?? '')).join('').replace(/\\s+/g, ' ').trim()
  )
})()`)
const record = {
  at: new Date().toISOString(),
  port: session.port,
  devtools: "off",
  openRouter,
  overviewTab,
  sentence: shown,
  captures
}
writeFileSync(join(here, "captures.json"), JSON.stringify(record, null, 2))
console.log(JSON.stringify(record, null, 2))
process.exit(0)
