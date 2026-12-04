#!/usr/bin/env node
// P7 parity capture: live page at 1440/390, block order + frame geometry vs content.
//   node runs/34-ui-audit-kit/phases/P7/capture.mjs [--tabs] [--widths]
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const session = JSON.parse(readFileSync("/tmp/devtools-session.json", "utf8"))
const outDir = import.meta.dirname
const TABS = ["Overview", "Models", "Routing", "Activity", "Engine", "Context", "Roles"]
const SIZES = [[1440, 900], [390, 844]]

const list = await (await fetch("http://127.0.0.1:" + session.cdpPort + "/json/list")).json()
const target = list.find((e) => e.type === "page")
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j) })
let seq = 0
const waiting = new Map()
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data)
  if (m.id !== undefined && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id) }
})
const send = (method, params) => new Promise((resolve) => { const id = ++seq; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
  if (r.result?.exceptionDetails) return { __err: JSON.stringify(r.result.exceptionDetails).slice(0, 300) }
  return r.result?.result?.value
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await send("Page.enable"); await send("Runtime.enable")

const probe = `(() => {
  const frame = [...document.querySelectorAll('.page-frame')].find((el) => el.offsetParent !== null) ?? document.querySelector('.page-frame')
  const frameRect = frame === null ? null : frame.getBoundingClientRect()
  const content = frame === null ? null : frame.querySelector('[data-page-frame], .page-body, .page-frame')
  const children = frame === null ? [] : [...frame.children].map((el) => ({
    cls: [...el.classList].slice(0, 2).join(' ') || el.tagName.toLowerCase(),
    tag: el.tagName.toLowerCase(),
    text: (el.textContent || '').trim().slice(0, 90).replace(/\s+/g, ' ')
  }))
  const contentHeight = frame === null ? null : frame.scrollHeight
  const viewH = window.innerHeight
  const contentCol = document.querySelector('[data-router-content]')
  const ccRect = contentCol === null ? null : contentCol.getBoundingClientRect()
  return {
    tab: (document.querySelector('.router-shell-tab[aria-selected=\"true\"],.router-shell-tab[data-selected=\"true\"]') || {}).textContent ? (document.querySelector('.router-shell-tab[aria-selected=\"true\"],.router-shell-tab[data-selected=\"true\"]').textContent).trim() : null,
    frameHeight: frameRect === null ? null : Math.round(frameRect.height * 10) / 10,
    frameTop: frameRect === null ? null : Math.round(frameRect.top * 10) / 10,
    frameBottom: frameRect === null ? null : Math.round(frameRect.bottom * 10) / 10,
    frameWidth: frameRect === null ? null : Math.round(frameRect.width * 10) / 10,
    contentHeight,
    viewH,
    groundBelow: frameRect === null ? null : ccRect !== null && Math.round(ccRect.bottom - frameRect.bottom) > 0,
    columnHeight: ccRect === null ? null : Math.round(ccRect.height * 10) / 10,
    columnScroll: contentCol === null ? null : contentCol.scrollHeight,
    children,
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 200)
  }
})()`

const results = {}
for (const [width, height] of SIZES) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false })
  for (const tab of TABS) {
    const clicked = await ev("(()=>{const el=[...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()===" + JSON.stringify(tab) + ");if(!el)return 0;el.click();return 1})()")
    await sleep(1800)
    const shot = await send("Page.captureScreenshot", { format: "png" })
    const buf = Buffer.from(shot.result.data, "base64")
    writeFileSync(join(outDir, tab.toLowerCase() + "-" + width + ".png"), buf)
    const probes = await ev(probe)
    results[tab + "@" + width] = { clicked, probes }
    console.log(tab + "@" + width, "clicked=" + clicked, "frameH=" + probes.frameHeight, "contentH=" + probes.contentHeight, "groundBelow=" + probes.groundBelow)
  }
}
writeFileSync(join(outDir, "capture-probes.json"), JSON.stringify(results, null, 2))
console.log("wrote", join(outDir, "capture-probes.json"))
