#!/usr/bin/env node
// P6 follow-up probes: Models content order, catalogue header, full-width detail,
// kit Checkbox root attributes (editor opened), Roles action alignment vs padding.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
const session = JSON.parse(readFileSync("/tmp/devtools-session.json", "utf8"))
const list = await (await fetch("http://127.0.0.1:" + session.cdpPort + "/json/list")).json()
const target = list.find((e) => e.type === "page")
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j) })
let seq = 0
const waiting = new Map()
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id !== undefined && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id) } })
const send = (method, params) => new Promise((resolve) => { const id = ++seq; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: JSON.stringify(r.result.exceptionDetails).slice(0, 150) }; return r.result?.result?.value }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await send("Page.enable"); await send("Runtime.enable")
const clickTab = async (tab) => { await ev("(()=>{const el=[...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()===" + JSON.stringify(tab) + ");if(el){el.click();return 1}return 0})()"); await sleep(1600) }
const results = {}
for (const [width, height] of [[1440, 900], [390, 844]]) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false })
  await clickTab("Models")
  results["models@" + width] = await ev(`(() => {
    const frame = [...document.querySelectorAll('.page-frame')].find((el) => el.offsetParent !== null) ?? document.querySelector('.page-frame')
    const body = frame.querySelector('.router-overview') ?? frame.querySelector('.page-body') ?? frame
    const units = [...body.children].map((el) => ({
      cls: el.className.split(' ').slice(0, 2).join(' '),
      surface: el.getAttribute('data-surface'),
      label: (el.querySelector('.router-card-label') || el.querySelector('p') || el).textContent.trim().slice(0, 28)
    }))
    const heads = [...frame.querySelectorAll('.router-table > *')][0]
    const detail = frame.querySelector('.router-detail')
    const catalogue = frame.querySelector('.router-card .router-table')
    const r = (el) => el === null ? null : Math.round(el.getBoundingClientRect().width)
    return { units, head: heads === undefined ? null : [...heads.children].map((c) => c.textContent.trim()), detailW: r(detail), catalogueW: r(catalogue === null ? null : catalogue.closest('.router-card')), bodyW: r(body) }
  })()`)
  await clickTab("Context")
  await ev("(()=>{const b=document.querySelector('[data-control=\"context.toolSubset.tools\"]');if(b){b.click();return 1}return 0})()")
  await sleep(1200)
  results["context-editor@" + width] = await ev(`(() => {
    const roots = [...document.querySelectorAll('[data-control^=\"subset-\"]')].map((el) => ({ tag: el.tagName.toLowerCase(), role: el.getAttribute('role'), ariaChecked: el.getAttribute('aria-checked'), key: el.getAttribute('data-control') }))
    const check = document.querySelector('[role=\"checkbox\"]')
    return { subsetButtons: roots.slice(0, 3), totalCheckboxes: document.querySelectorAll('[role=\"checkbox\"]').length, firstClass: check === null ? null : check.className, firstAriaChecked: check === null ? null : check.getAttribute('aria-checked'), firstDataChecked: check === null ? null : check.getAttribute('data-checked'), checkedCount: (document.querySelectorAll('[role=' + String.fromCharCode(92) + String.fromCharCode(34) + 'checkbox' + String.fromCharCode(92) + String.fromCharCode(34) + '][aria-checked]')).length }
  })()`)
  await clickTab("Roles")
  results["roles-align@" + width] = await ev(`(() => {
    const frame = [...document.querySelectorAll('.page-frame')].find((el) => el.offsetParent !== null) ?? document
    const btn = [...(frame ?? document).querySelectorAll('.router-settings-action-end')].find((b) => b.textContent.indexOf('add fallback') >= 0)
    if (btn === null) return null
    const host = btn.parentElement
    const hcs = getComputedStyle(host)
    const hr = host.getBoundingClientRect(); const br = btn.getBoundingClientRect()
    const contentRight = hr.right - parseFloat(hcs.paddingRight)
    const head = host.parentElement.querySelector('h3,h2,[class*=label]')
    return { gapToContentRight: Math.round(contentRight - br.right), hostPadRight: hcs.paddingRight, hostTag: host.tagName + '.' + host.className.split(' ')[0] }
  })()`)
}
writeFileSync(join(import.meta.dirname, "probes-2.json"), JSON.stringify(results, null, 2))
console.log(JSON.stringify(results, null, 1))
ws.close()
process.exit(0)