// Verifier harness (Run 28, S6): computed-style table for the five tabs at
// 1440 and 390. Walks every visible element in the router shell, reads
// getComputedStyle, and records the distinct font-size / line-height /
// font-weight / letter-spacing / border-radius / border-color sets per tab.
// Usage: node measure.mjs   (expects boot.mjs to have started the instance)
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r28v/state.json", "utf8"))
const { port, cdpPort, token } = state
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[measure] " + line)
const results = { instance: { port, cdpPort, dataDir: state.dataDir, seededRows: state.seededRows }, devtoolsFlag: null, tabs: {}, mobile: {}, consoleErrors: [], pageErrors: [] }

const list = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json()
const target = list.find((e) => e.type === "page")
if (target === undefined) { console.error("[measure] no page target"); process.exit(1) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let seq = 0
const pending = new Map()
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") results.consoleErrors.push((m.params.args ?? []).map((a) => a.value ?? a.description).join(" "))
  if (m.method === "Runtime.exceptionThrown") results.pageErrors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text ?? "exception")
})
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text + " " + (r.result.exceptionDetails.exception?.description ?? "") }; return r.result?.result?.value }
const navigate = async (url) => { await send("Page.navigate", { url }); await sleep(1500) }

await send("Page.enable"); await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await navigate("http://127.0.0.1:" + port + "/?token=" + token)
await sleep(7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(8000)
results.devtoolsFlag = await ev("localStorage.getItem('routerDevtools')")

for (let i = 0; i < 20; i++) {
  const opened = await ev("(() => { const els=[...document.querySelectorAll('button,a,li,[role=button]')]; const n=els.find(x=>(x.textContent||'').trim()==='Router'); if(n){n.click();return true} return false })()")
  if (opened === true) break
  await sleep(500)
}
for (let i = 0; i < 40; i++) {
  const ready = await ev("document.querySelectorAll('[data-router-shell] .router-shell-tab').length")
  if (typeof ready === "number" && ready >= 5) break
  await sleep(500)
}
// give the evidence fetches a moment
await sleep(3000)

const TABS = ["Overview", "Models", "Routing", "Activity", "Engine"]
const clickTab = async (label) => {
  const r = await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()===" + JSON.stringify(label) + "); if(!b) return {clicked:false, labels:bs.map(x=>x.textContent.trim())}; b.click(); return {clicked:true} })()")
  await sleep(2400)
  return r
}

const MEASURE = String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  if (shell === null) return { error: 'no [data-router-shell]' }
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0'
  }
  const hasDirectText = (el) => {
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim().length > 0) return true
    return false
  }
  const label = (el) => {
    const cls = (typeof el.className === 'string' && el.className.trim().length > 0) ? '.' + el.className.trim().split(/\s+/).join('.') : ''
    return el.tagName.toLowerCase() + cls
  }
  const snippet = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 42)
  const els = [...shell.querySelectorAll('*')].filter(visible)
  const textEls = els.filter(hasDirectText)
  const fs = new Map(), lh = new Map(), fw = new Map(), ls = new Map(), radius = new Map(), border = new Map(), borderStyle = new Map()
  const add = (map, key, sample) => {
    const k = String(key)
    if (!map.has(k)) map.set(k, { value: k, count: 0, samples: [] })
    const entry = map.get(k)
    entry.count += 1
    if (entry.samples.length < 3) entry.samples.push(sample)
  }
  for (const el of textEls) {
    const s = getComputedStyle(el)
    const tag = label(el)
    const text = snippet(el)
    const sample = tag + ' "' + text + '"'
    add(fs, s.fontSize, sample)
    add(lh, s.lineHeight, sample)
    add(fw, s.fontWeight, sample)
    const lsRaw = s.letterSpacing === 'normal' ? '0' : s.letterSpacing
    const lsEm = s.letterSpacing === 'normal' ? '0' : (parseFloat(s.letterSpacing) / parseFloat(s.fontSize)).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
    add(ls, lsRaw + 'px|' + lsEm + 'em', sample)
  }
  for (const el of els) {
    const s = getComputedStyle(el)
    const tag = label(el)
    const text = snippet(el)
    const sample = tag + (text.length > 0 ? ' "' + text + '"' : '')
    if (s.borderRadius !== '0px' && s.borderRadius !== '') {
      for (const corner of s.borderRadius.split(/\s+/)) add(radius, corner, sample)
    }
    const sides = ['Top', 'Right', 'Bottom', 'Left']
    const drawn = []
    for (const side of sides) {
      const w = parseFloat(s['border' + side + 'Width'] || '0')
      const st = s['border' + side + 'Style']
      if (w > 0 && st !== 'none' && st !== 'hidden') drawn.push({ side, width: s['border' + side + 'Width'], style: st, color: s['border' + side + 'Color'] })
    }
    if (drawn.length > 0) {
      for (const side of drawn) add(border, side.color, sample + ' [' + side.width + ' ' + side.style + ']')
      for (const side of drawn) add(borderStyle, side.style, sample)
    }
  }
  const sorted = (map) => [...map.values()].sort((a, b) => {
    const na = parseFloat(a.value), nb = parseFloat(b.value)
    return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : String(a.value).localeCompare(String(b.value))
  })
  const one = (sel) => {
    const el = [...shell.querySelectorAll(sel)].find(visible)
    if (el === undefined) return null
    const s = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return {
      selector: sel, tag: label(el), text: snippet(el),
      fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight, letterSpacing: s.letterSpacing,
      borderRadius: s.borderRadius, borderColor: s.borderTopColor, borderStyle: s.borderTopStyle,
      height: +r.height.toFixed(1), width: +r.width.toFixed(1),
      scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth,
      color: s.color
    }
  }
  const all = (sel) => {
    const out = []
    for (const el of [...shell.querySelectorAll(sel)].filter(visible)) {
      const s = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      out.push({ tag: label(el), text: snippet(el), fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight, letterSpacing: s.letterSpacing, height: +r.height.toFixed(1), scrollHeight: el.scrollHeight, clientHeight: el.clientHeight })
    }
    return out
  }
  const active = [...shell.querySelectorAll('.router-shell-tab')].find((x) => x.getAttribute('data-active') === 'true')
  return {
    activeTab: active === undefined ? null : active.textContent.trim(),
    counts: { visible: els.length, text: textEls.length },
    fontSizes: sorted(fs), lineHeights: sorted(lh), fontWeights: sorted(fw), letterSpacings: sorted(ls),
    radii: sorted(radius), borderColors: sorted(border), borderStyles: sorted(borderStyle),
    probes: {
      scopeChip: one('.router-scope-chip'),
      scopeValue: one('.router-scope-chip ui-select-value'),
      tabLabel: one('.router-shell-tab[data-active="true"]'),
      tabLabels: all('.router-shell-tab'),
      gear: one('.router-shell-gear'),
      gateSource: one('.router-gate-source'),
      emptyTitle: one('.router-empty-title'),
      emptyCopy: one('.router-empty-copy'),
      closeGlyph: one('button[aria-label="Close editor"]'),
      futureChip: one('.router-segment-chip[data-future="true"]'),
      settingsPanel: one('.router-shell-settings')
    },
    shellText: (shell.innerText || '').replace(/\s+/g, ' ').slice(0, 500)
  }
})()`

const row = async (tab) => {
  const clicked = await clickTab(tab)
  const m = await ev(MEASURE)
  return { clicked: clicked?.clicked === true, ...(m ?? {}) }
}

// Warm-up: each page emits its CSS string into the document and those <style>
// tags stay mounted while the tab is hidden, so the shared class names are only
// in their steady state after every tab has been visited once. Measure the
// steady state at both widths (the first-visit Overview is kept separately in
// report-firstmount.json, where .router-chip has no global rule yet).
for (const tab of TABS) await clickTab(tab)
await clickTab("Overview")
await sleep(1000)

// 1440 pass
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(1000)
for (const tab of TABS) {
  const m = await row(tab)
  const shot = await send("Page.captureScreenshot", { format: "png" })
  const file = join(outDir, tab.toLowerCase() + "-1440.png")
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
  results.tabs[tab] = { clicked: m.clicked, file, ...m }
  log("1440 " + tab + " fonts=" + JSON.stringify((m.fontSizes ?? []).map((x) => x.value)) + " lh=" + JSON.stringify((m.lineHeights ?? []).map((x) => x.value)))
}

// 390 pass
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(1400)
for (const tab of TABS) {
  const m = await row(tab)
  const shot = await send("Page.captureScreenshot", { format: "png" })
  const file = join(outDir, tab.toLowerCase() + "-390.png")
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
  results.mobile[tab] = { clicked: m.clicked, file, ...m }
  log("390  " + tab + " fonts=" + JSON.stringify((m.fontSizes ?? []).map((x) => x.value)) + " lh=" + JSON.stringify((m.lineHeights ?? []).map((x) => x.value)))
}

// radius-popover probe: open the shell settings panel (production affordance)
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(700)
await clickTab("Overview")
const gearClick = await ev("(() => { const g=document.querySelector('[data-router-shell] .router-shell-gear'); if(!g) return {clicked:false}; g.click(); return {clicked:true} })()")
await sleep(800)
const settingsProbe = await ev(MEASURE)
results.settings = { clicked: gearClick?.clicked === true, probe: settingsProbe?.probes?.settingsPanel ?? null, radii: (settingsProbe?.radii ?? []).map((x) => x.value) }
log("settings panel radius=" + JSON.stringify(results.settings.probe?.borderRadius) + " radii now=" + JSON.stringify(results.settings.radii))
await ev("(() => { const g=document.querySelector('[data-router-shell] .router-shell-gear'); if(g) g.click(); return true })()")
await sleep(400)

// proof the seeded rows reached the server model, not just the file
const activityProbe = await ev(`(async () => { try { const r = await fetch('/api/router/activity', { credentials:'same-origin', headers:{accept:'application/json'}, cache:'no-store' }); const j = await r.json(); return { status:r.status, rows: (j.rows ?? j.evidence?.ledger?.rows ?? []).length } } catch (e) { return { error: String(e) } } })()`)
const routingProbe = await ev(`(async () => { try { const r = await fetch('/api/router/routing', { credentials:'same-origin', headers:{accept:'application/json'}, cache:'no-store' }); const j = await r.json(); return { status:r.status, total: j.evidence?.ledger?.rows?.length ?? j.view?.counts?.total ?? null, current: j.view?.current?.id ?? null, policyRev: j.evidence?.policy?.rev ?? null } } catch (e) { return { error: String(e) } } })()`)
results.probes = { activityProbe, routingProbe }
log("activity probe " + JSON.stringify(activityProbe))
log("routing probe " + JSON.stringify(routingProbe))

// union across tabs/viewports
const union = (key) => {
  const set = new Set()
  for (const group of [results.tabs, results.mobile]) for (const tab of Object.keys(group)) for (const entry of group[tab][key] ?? []) set.add(entry.value)
  return [...set]
}
results.union = { fontSizes: union("fontSizes"), lineHeights: union("lineHeights"), fontWeights: union("fontWeights"), letterSpacings: union("letterSpacings"), radii: union("radii"), borderColors: union("borderColors") }

writeFileSync(join(outDir, "report.json"), JSON.stringify(results, null, 2) + "\n")
ws.close()

const problems = []
const CLOSED = [9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 17, 18, 19, 20, 22, 30]
const RADII = ["4px", "6px", "8px", "10px", "12px", "50%"]
for (const size of results.union.fontSizes) if (!CLOSED.includes(parseFloat(size))) problems.push("font-size outside closed set: " + size)
for (const radius of results.union.radii) if (!RADII.includes(radius)) problems.push("radius outside set: " + radius)
for (const color of results.union.borderColors) if (["rgb(227, 227, 225)", "rgb(240, 240, 238)"].includes(color.toLowerCase())) problems.push("forbidden border colour: " + color)
console.log(JSON.stringify({ problems, union: results.union }, null, 1))
