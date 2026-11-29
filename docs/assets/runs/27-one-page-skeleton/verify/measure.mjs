// Verifier harness (Run 27): measure the live frame with CDP at 1440 and 390.
// Usage: node measure.mjs   (expects boot.mjs to have started the instance)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { join } from "node:path"

const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r27v/state.json", "utf8"))
const { port, cdpPort, token } = state
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (line) => console.log("[measure] " + line)
const results = { instance: { port, cdpPort, dataDir: state.dataDir }, seededRows: state.seededRows, tabs: {}, mobile: {}, consoleErrors: [], pageErrors: [], report: {} }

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

// open the Router page in the DSH shell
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

const TABS = ["Overview", "Models", "Routing", "Activity", "Engine"]
const clickTab = async (label) => {
  const r = await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()===" + JSON.stringify(label) + "); if(!b) return {clicked:false, labels:bs.map(x=>x.textContent.trim())}; b.click(); return {clicked:true} })()")
  await sleep(2600)
  return r
}
const MEASURE = `(() => {
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' }
  const frames = [...document.querySelectorAll('[data-page-frame]')]
  const frame = frames.find(visible) ?? null
  const rect = (el) => el === null ? null : (() => { const r = el.getBoundingClientRect(); return { left: +r.left.toFixed(2), right: +r.right.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2) } })()
  const css = (el, prop) => el === null ? null : getComputedStyle(el).getPropertyValue(prop)
  const footer = frame === null ? null : frame.querySelector('.page-frame-footer')
  const rail = frame === null ? null : frame.querySelector('.router-rail')
  const detail = frame === null ? null : frame.querySelector('.router-detail')
  const main = frame === null ? null : frame.querySelector('.router-main, .router-table, .router-engine-grid')
  const body = document.body
  const doc = document.documentElement
  const active = [...document.querySelectorAll('[data-router-shell] .router-shell-tab')].find((x) => x.getAttribute('data-active') === 'true')
  return {
    visibleFrames: frames.filter(visible).length,
    totalFrames: frames.length,
    variant: frame === null ? null : frame.getAttribute('data-variant'),
    activeTab: active === undefined ? null : active.textContent.trim(),
    paddingLeft: css(frame, 'padding-left'),
    paddingRight: css(frame, 'padding-right'),
    paddingTop: css(frame, 'padding-top'),
    maxWidth: css(frame, 'max-width'),
    frame: rect(frame),
    footer: rect(footer),
    footerRight: footer === null ? null : +footer.getBoundingClientRect().right.toFixed(2),
    rail: rect(rail),
    railExists: rail !== null,
    detail: rect(detail),
    detailExists: detail !== null,
    main: rect(main),
    pageBody: frame === null ? null : (() => { const pb = frame.querySelector('.page-body'); return pb === null ? null : { rect: rect(pb), gridTemplateColumns: getComputedStyle(pb).gridTemplateColumns, gap: getComputedStyle(pb).gap } })(),
    overflow: { bodyScrollW: body.scrollWidth, bodyClientW: body.clientWidth, docScrollW: doc.scrollWidth, docClientW: doc.clientWidth, innerW: window.innerWidth, overflows: body.scrollWidth > body.clientWidth + 1 },
    frameOverflow: frame === null ? null : { scrollW: frame.scrollWidth, clientW: frame.clientWidth, overflows: frame.scrollWidth > frame.clientWidth + 1 },
    text: (frame?.innerText ?? body.innerText ?? '')
  }
})()`

// 1440 pass
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(800)
for (const tab of TABS) {
  const clicked = await clickTab(tab)
  const m = await ev(MEASURE)
  const shot = await send("Page.captureScreenshot", { format: "png" })
  const file = join(outDir, tab.toLowerCase() + "-1440.png")
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
  results.tabs[tab] = { clicked: clicked?.clicked === true, file, ...(m ?? {}), text: (m?.text ?? '').replace(/\s+/g, ' ').slice(0, 700) }
  log("1440 " + tab + " padding-left=" + m?.paddingLeft + " rail=" + m?.railExists + " overflow=" + m?.overflow?.overflows + " active=" + m?.activeTab)
}

// 390 pass
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await sleep(1200)
for (const tab of TABS) {
  const clicked = await clickTab(tab)
  const m = await ev(MEASURE)
  const shot = await send("Page.captureScreenshot", { format: "png" })
  const file = join(outDir, tab.toLowerCase() + "-390.png")
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64"))
  results.mobile[tab] = { clicked: clicked?.clicked === true, file, ...(m ?? {}), text: (m?.text ?? '').replace(/\s+/g, ' ').slice(0, 400) }
  log("390  " + tab + " padding-left=" + m?.paddingLeft + " grid=" + m?.pageBody?.gridTemplateColumns + " overflow=" + m?.overflow?.overflows)
}


// proof the seeded rows reached the server model (same-origin fetch from the page)
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await sleep(600)
const activityProbe = await ev(`(async () => { try { const r = await fetch('/api/router/activity', { credentials:'same-origin', headers:{accept:'application/json'}, cache:'no-store' }); const j = await r.json(); return { status:r.status, rows: (j.rows ?? j.evidence?.ledger?.rows ?? []).length, kpis: j.kpis ?? null } } catch (e) { return { error: String(e) } } })()`)
const routingProbe = await ev(`(async () => { try { const r = await fetch('/api/router/routing', { credentials:'same-origin', headers:{accept:'application/json'}, cache:'no-store' }); const j = await r.json(); return { status:r.status, total: j.evidence?.ledger?.rows?.length ?? j.view?.counts?.total ?? null, current: j.view?.current?.id ?? null, policyRev: j.evidence?.policy?.rev ?? null } } catch (e) { return { error: String(e) } } })()`)
results.probes = { activityProbe, routingProbe }
log("activity probe " + JSON.stringify(activityProbe))
log("routing probe " + JSON.stringify(routingProbe))

writeFileSync(join(outDir, "report.json"), JSON.stringify(results, null, 2) + "\n")
ws.close()
const problems = []
for (const tab of TABS) {
  const m = results.tabs[tab]
  if (m?.paddingLeft !== "32px") problems.push("1440 " + tab + " padding-left=" + m?.paddingLeft)
  if (m?.overflow?.overflows === true) problems.push("1440 " + tab + " overflow")
  const d = results.mobile[tab]
  if (d?.paddingLeft !== "20px") problems.push("390 " + tab + " padding-left=" + d?.paddingLeft)
  if (d?.overflow?.overflows === true) problems.push("390 " + tab + " overflow")
}
const railOk = results.tabs.Routing?.railExists === true && results.tabs.Routing?.footer !== null && Math.abs((results.tabs.Routing?.rail?.right ?? -1) - (results.tabs.Routing?.footerRight ?? -2)) <= 1
if (!railOk) problems.push("rail not aligned with footer on Routing")
if (results.tabs.Routing?.railExists !== true) problems.push("Routing rail missing: rows did not render")
console.log(JSON.stringify({ problems, railOk, routingText: results.tabs.Routing?.text?.slice(0, 200) }))
