#!/usr/bin/env node
// P6 repair captures + computed-style probes (D1–D7). Evidence only.
//   node runs/34-ui-audit-kit/phases/P6/capture.mjs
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
  if (r.result?.exceptionDetails) return { __err: JSON.stringify(r.result.exceptionDetails).slice(0, 200) }
  return r.result?.result?.value
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await send("Page.enable"); await send("Runtime.enable")

const probe = `(() => {
  const cs = (el) => el === null ? null : getComputedStyle(el)
  const frame = [...document.querySelectorAll('.page-frame')].find((el) => el.offsetParent !== null) ?? document.querySelector('.page-frame')
  const fcs = cs(frame)
  const tokens = getComputedStyle(document.documentElement)
  const PANELS = '.router-detail,.router-record,.router-card,.router-notice,.router-settings-panel,.page-frame'
  const panels = [...(frame ?? document).querySelectorAll(PANELS)].map((el) => ({
    base: [...el.classList].find((c) => c !== 'router-panel' && c !== 'page-frame' && c.startsWith('router-')) ?? (el.classList.contains('page-frame') ? 'page-frame' : '?'),
    panel: el.classList.contains('router-panel'),
    surface: el.getAttribute('data-surface'),
    radius: cs(el).borderTopLeftRadius,
    border: cs(el).borderTopWidth + ' ' + cs(el).borderTopStyle
  }))
  const out = {
    D1: frame === null ? null : {
      frameBorder: fcs.borderTopWidth + ' ' + fcs.borderTopStyle + ' ' + fcs.borderTopColor,
      frameRadius: fcs.borderTopLeftRadius,
      frameBg: fcs.backgroundColor,
      expectedLine: tokens.getPropertyValue('--color-line-panel').trim(),
      expectedRadius: tokens.getPropertyValue('--radius-card').trim()
    },
    panels
  }
  const tab = (document.querySelector('.router-shell-tab[aria-selected=\\"true\\"],.router-shell-tab[data-selected=\\"true\\"]') || {}).textContent || null
  out.tab = tab === null ? null : tab.trim()
  if (out.tab !== null && out.tab.indexOf('Models') === 0) {
    const units = frame === null ? [] : [...frame.children].map((el) => el.className.split(' ')[0] + (el.getAttribute('data-surface') ? '[' + el.getAttribute('data-surface') + ']' : ''))
    out.D2 = {
      units,
      head: [...document.querySelectorAll('.router-table [role=row]:first-child > *, .router-table thead > *')].map((el) => el.textContent.trim()).slice(0, 6),
      detailFullWidth: (() => { const d = document.querySelector('.router-detail'); if (d === null) return null; return { detail: Math.round(d.getBoundingClientRect().width), frame: Math.round(frame.getBoundingClientRect().width - parseFloat(fcs.paddingLeft) - parseFloat(fcs.paddingRight)) } })(),
      notice: (() => { const n = document.querySelector('.router-notice'); return n === null ? null : n.textContent.slice(0, 60) })()
    }
  }
  if (out.tab !== null && out.tab.indexOf('Routing') === 0) {
    const gs = (frame ?? document).querySelector('.router-gate-source')
    const meta = (frame ?? document).querySelector('.router-decision-meta')
    const pinned = [...(frame ?? document).querySelectorAll('.router-card-label')].find((el) => el.textContent.trim() === 'Pinned')
    out.D4 = {
      gateCaptions: [...(frame ?? document).querySelectorAll('.router-gate-meaning')].map((el) => el.textContent.trim()),
      gateSource: gs === null ? null : { text: gs.textContent.trim(), transform: cs(gs).textTransform, rendered: gs.textContent.trim().toUpperCase() === gs.textContent.trim() || cs(gs).textTransform === 'uppercase' },
      metaUnderSubtitle: meta === null ? null : meta.parentElement.classList.contains('router-decision-left'),
      pinnedInMain: pinned === null ? null : pinned.closest('.router-main') !== null
    }
  }
  if (out.tab !== null && out.tab.indexOf('Activity') === 0) {
    const label = (frame ?? document).querySelector('.router-record-label')
    out.D5 = label === null ? null : { text: label.textContent.trim(), transform: cs(label).transformOf || cs(label).textTransform, color: cs(label).color }
  }
  if (out.tab !== null && out.tab.indexOf('Engine') === 0) {
    const footer = (frame ?? document).querySelector('.page-frame-footer, [data-frame-footer]')
    out.D6 = {
      footer: footer === null ? null : { buttons: footer.querySelectorAll('button').length, texts: [...footer.querySelectorAll('button')].map((b) => b.textContent.trim()) },
      eyebrow: document.body.innerText.indexOf('CURRENT · ') >= 0,
      testRow: (frame ?? document).querySelector('.router-test-row') !== null
    }
  }
  if (out.tab !== null && out.tab.indexOf('Context') === 0) {
    const t = document.body.innerText
    const cb = (frame ?? document).querySelector('[role=\\"checkbox\\"]')
    out.D3 = {
      toolSubset: t.indexOf('Can reduce context size at spawn time by >50%.') >= 0,
      prune: t.indexOf('Reduces the context size of tool results by >40%.') >= 0,
      lazy: t.indexOf('Let subagents summarize their own context. Takes only around 0.6 seconds as the model is already warm.') >= 0
    }
    out.kitCheckbox = cb === null ? null : { role: cb.getAttribute('role'), ariaChecked: cb.getAttribute('aria-checked'), dataChecked: cb.getAttribute('data-checked') }
  }
  if (out.tab !== null && out.tab.indexOf('Roles') === 0) {
    const btn = [...(frame ?? document).querySelectorAll('.router-settings-action-end')].find((b) => b.textContent.indexOf('add fallback') >= 0)
    out.D7 = btn === null ? null : (() => { const r = btn.getBoundingClientRect(); const host = btn.parentElement.getBoundingClientRect(); return { rightGap: Math.round(host.right - r.right), width: Math.round(r.width), hostWidth: Math.round(host.width) } })()
  }
  return out
})()`

const results = {}
for (const [width, height] of SIZES) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false })
  for (const tab of TABS) {
    const clicked = await ev("(()=>{const el=[...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()===" + JSON.stringify(tab) + ");if(!el)return 0;el.click();return 1})()")
    await sleep(1600)
    const ready = await ev("(()=>document.querySelector('.page-frame')!==null)()")
    const shot = await send("Page.captureScreenshot", { format: "png" })
    const buf = Buffer.from(shot.result.data, "base64")
    writeFileSync(join(outDir, tab.toLowerCase() + "-" + width + ".png"), buf)
    const probes = await ev(probe)
    results[tab + "@" + width] = { clicked, ready, probes }
    console.log(tab + "@" + width + " clicked=" + clicked + " ready=" + ready)
  }
}
writeFileSync(join(outDir, "probes.json"), JSON.stringify(results, null, 2))
const bad = []
for (const [key, v] of Object.entries(results)) {
  if (v.ready !== true) bad.push(key + " NOT READY")
  const p = v.probes
  if (p === null || p.__err !== undefined) { bad.push(key + " PROBE ERR " + JSON.stringify(p).slice(0, 120)); continue }
  if (p.D1 !== null && (p.D1.frameBorder.indexOf("1px solid") !== 0 || p.D1.frameRadius !== p.D1.expectedRadius)) bad.push(key + " D1 frame " + JSON.stringify(p.D1))
  for (const panel of p.panels) if (!panel.panel || (panel.surface !== "raised" && panel.surface !== "flush")) bad.push(key + " panel " + JSON.stringify(panel))
  if (p.D4 !== undefined && p.D4 !== null) {
    if (!p.D4.gateCaptions.every((c) => c.length > 0 && c[0] === c[0].toUpperCase())) bad.push(key + " D4 captions " + JSON.stringify(p.D4.gateCaptions))
    if (p.D4.gateSource !== null && p.D4.gateSource.transform !== "uppercase") bad.push(key + " D4 transform")
    if (p.D4.metaUnderSubtitle !== true) bad.push(key + " D4 meta")
    if (p.D4.pinnedInMain !== true) bad.push(key + " D4 pinned")
  }
  if (p.D6 !== undefined && p.D6 !== null && (p.D6.footer === null || p.D6.eyebrow || p.D6.testRow)) bad.push(key + " D6 " + JSON.stringify(p.D6))
  if (p.D3 !== undefined && p.D3 !== null && (!p.D3.toolSubset || !p.D3.prune || !p.D3.lazy)) bad.push(key + " D3 " + JSON.stringify(p.D3))
  if (p.D7 !== undefined && p.D7 !== null && (p.D7 === null || p.D7.rightGap > 2)) bad.push(key + " D7 " + JSON.stringify(p.D7))
}
console.log("PROBLEMS: " + (bad.length === 0 ? "none" : "\n" + bad.join("\n")))
ws.close()
process.exit(0)