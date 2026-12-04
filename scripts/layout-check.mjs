#!/usr/bin/env node
// Layout-integrity harness (Run 32, R-32-03).
//
//   node scripts/layout-check.mjs --run runs/<slug>/run.json [--devtools 4774]
//
// Boots a NEW DSH instance (own data dir and port) with the Router page, then for
// every tab at 1440/1180/1024/929/390 reads ONLY inside the clicked tab's wrapper
// ([data-router-tab]) and fails when:
//   - the clicked tab did not become the single visible wrapper,
//   - its expected root is missing (a state is showing, not a page),
//   - any element inside it overflows horizontally (ellipsis excepted),
//   - a table needs more than 2px of horizontal scroll at >=1024,
//   - a row is taller than 48px at >=760 (a collapsed or stacked cell),
//   - the Activity request column is narrower than 140px.
// Writes <outDir>/layout.json and one capture per tab at 1440 and 929.
//
// Exit 0 only when every assertion passes. The reviewer's round-2 finding (R2-B1)
// is why the probe is wrapper-scoped: a document-level query measured a hidden
// tab's body and reported it as the visible one.
import { spawn } from "node:child_process"
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { evaluateProbes, WIDTHS } from "./layout-rules.mjs"

const argOf = (name) => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
const runPath = argOf("--run")
if (runPath === undefined) {
  console.error("usage: layout-check.mjs --run runs/<slug>/run.json")
  process.exit(2)
}
const run = JSON.parse(readFileSync(runPath, "utf8"))
const outDir = join(dirname(runPath), "evidence", "layout")
mkdirSync(outDir, { recursive: true })

const dsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const port = 52420 + Math.floor(Math.random() * 40)
const cdpPort = 9440 + Math.floor(Math.random() * 40)
const dataDir = join("/tmp", "layout-check-" + Date.now())
mkdirSync(join(dataDir, "ledger"), { recursive: true })
// Every seeded row is a NEW Run-36 write: four gates only, plus the role it
// governed, the skipped candidates, the speed sample's provenance and the
// applied/not-applied reason. No legacy scope row here: this harness checks page
// geometry, and verify-ui owns the one deliberate migration fixture.
const row = (i) => {
  const local = i % 2 === 1
  const model = local ? "mtplx-inkling-2-mini" : "deepseek-flash"
  const gate = local ? "floor" : ["residency", "headroom", "fallback"][Math.floor(i / 2) % 3]
  const skipReason = gate === "residency" ? "no local model is resident" : "local memory headroom 9.0% is below 15.0%"
  return JSON.stringify({
    id: "l" + i, requestId: "layout-" + i + ".deepseek-flash", omlxRequestId: null, agentId: null,
    surface: "router_route", at: new Date(Date.now() - (8 - i) * 60000).toISOString(), turn: 1, step: 1,
    decision: local ? "local" : "remote", gate, policyRev: 3,
    model, provider: local ? "omlx" : "deepseek-official", selectedModel: model,
    role: ["l1", "l2", "l3", "advisor", "unknown"][i % 5],
    skips: local || gate === "fallback" ? [] : [{ model: "mtplx-inkling-2-mini", reason: skipReason }],
    tpsSource: local ? "measured" : "unknown",
    reason: local ? "local " + model + " 42.0 tps meets floor 40.0 tps" : gate === "fallback" ? "remote deepseek-flash is the l1 primary" : skipReason,
    contextTokens: 12000 + i * 900, floorTps: 40,
    latencyMs: 180 + i * 20, applied: i !== 8, ...(i === 8 ? { notAppliedReason: "step fixed" } : { appliedBy: "mapper" })
  })
}
writeFileSync(join(dataDir, "ledger", "ledger.jsonl"), Array.from({ length: 9 }, (_, i) => row(i)).join("\n") + "\n")

const env = { ...process.env, DSH_ROUTER_DATA_DIR: dataDir }
delete env.OMLX_API_KEY
delete env.DSH_ROUTER_OMLX_API_KEY
const logFd = openSync(join(dataDir, "dsh.log"), "w")
const dshProc = spawn(dsh, ["--profile", "router-test", "--no-open", "--port", String(port)], { detached: true, stdio: ["ignore", logFd, logFd], env })
dshProc.unref()
const cleanup = () => { try { process.kill(-dshProc.pid, "SIGTERM") } catch {} }
process.on("exit", cleanup)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let token = null
for (let i = 0; i < 120 && token === null; i++) {
  await sleep(500)
  const log = existsSync(join(dataDir, "dsh.log")) ? readFileSync(join(dataDir, "dsh.log"), "utf8") : ""
  const match = log.match(/token=([A-Za-z0-9_-]+)/)
  if (match !== null) token = match[1]
}
if (token === null) {
  console.error("instance did not report a token")
  process.exit(2)
}

const chromeDir = join(dataDir, "chrome")
const chromeProc = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=" + cdpPort, "--user-data-dir=" + chromeDir, "--no-first-run", "about:blank"], { stdio: "ignore", detached: true })
chromeProc.unref()
process.on("exit", () => { try { process.kill(-chromeProc.pid, "SIGTERM") } catch {} })
let target = null
for (let i = 0; i < 80 && target === null; i++) {
  try {
    const list = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json()
    target = list.find((entry) => entry.type === "page") ?? null
  } catch {}
  if (target === null) await sleep(300)
}
if (target === null) {
  console.error("chrome did not expose a page target")
  process.exit(2)
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve)
  ws.addEventListener("error", reject)
})
let seq = 0
const pending = new Map()
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data)
  if (message.id !== undefined && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
  }
})
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++seq
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
const ev = async (expression) => {
  const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
  if (response.result?.exceptionDetails !== undefined) return null
  return response.result?.result?.value
}

await send("Page.enable")
await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: "http://127.0.0.1:" + port + "/?token=" + token })
await sleep(7000)
// The Router sidebar entry can register after the first paint on a cold client.
// A single click at a fixed sleep missed it once and reported 0/100 tab wrappers
// (2026-12-04); wait for the entry, then for the wrapper, so a slow start is a
// clear timeout instead of 100 empty probes.
let routerOpened = false
for (let i = 0; i < 60 && !routerOpened; i++) {
  routerOpened = (await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(n){n.click();return 1}return 0})()")) === 1
  if (!routerOpened) await sleep(500)
}
if (!routerOpened) {
  console.error("the Router sidebar entry never appeared (the client did not register its slot)")
  process.exit(2)
}
for (let i = 0; i < 30; i++) {
  if ((await ev("(()=>document.querySelectorAll('[data-router-tab]').length)()")) > 0) break
  await sleep(500)
}

const PROBE =
  "(tabName) => {" +
  "const all=[...document.querySelectorAll('[data-router-tab]')].map((el)=>({name:el.getAttribute('data-router-tab'),el:el}));" +
  "const visible=all.filter((w)=>!w.el.hidden&&getComputedStyle(w.el).display!=='none');" +
  "const wanted=String(tabName).toLowerCase();" +
  "const active=visible.length===1&&visible[0].name===wanted?visible[0]:null;" +
  "const root=active===null?null:active.el;" +
  "const expected=wanted==='overview'?'.router-overview':wanted==='engine'?'.router-engine-grid':'.page-body';" +
  "const hasRoot=root!==null&&root.querySelector(expected)!==null;" +
  "const clips=(el)=>{const cs=getComputedStyle(el);return cs.overflowX==='hidden'||cs.overflowX==='clip';};" +
  "const isEllipsis=(el)=>getComputedStyle(el).textOverflow==='ellipsis'&&clips(el);" +
  "const formish=['INPUT','SELECT','TEXTAREA','SVG','CANVAS'];" +
  "const vendor=(el)=>el.tagName.toLowerCase().startsWith('ui-');" +
  // Kit headless components ship a visually-hidden value-text span (the a11y
  // clip pattern: absolute, 1x1 box, overflow hidden). Its scrollWidth exceeds
  // the 1px box by design; it is not a layout overflow (Run 34 P6, kit Progress).
  "const srOnly=(el)=>{const cs=getComputedStyle(el);if(cs.position!=='absolute')return false;const r=el.getBoundingClientRect();return r.width<=2&&r.height<=2&&cs.overflowX==='hidden';};" +
  "const nodes=root===null?[]:[...root.querySelectorAll('*')];" +
  "const skipped=nodes.filter((el)=>vendor(el)||formish.includes(el.tagName)).map((el)=>el.tagName.toLowerCase()+'.'+String(el.className).slice(0,20));" +
  "const over=nodes.filter((el)=>!formish.includes(el.tagName)&&!vendor(el)&&el.tagName!=='STYLE'&&el.scrollWidth>el.clientWidth+2&&!isEllipsis(el)&&!srOnly(el)).map((el)=>(el.tagName+'.'+String(el.className)).slice(0,44));" +
  "const table=root===null?null:root.querySelector('.router-table');" +
  "const tableScroll=table===null?null:Math.max(0,table.scrollWidth-table.clientWidth);" +
  "const rows=root===null?[]:[...root.querySelectorAll('.router-activity-row, .router-row')].map((el)=>Math.round(el.getBoundingClientRect().height));" +
  "const request=root===null?null:root.querySelector('.router-request');" +
  "const firstRow=root===null?null:root.querySelector('.router-row, .router-activity-row');" +
  "const cells=firstRow===null?[]:[...firstRow.children].map((el)=>({c:String(el.className).slice(0,28),w:Math.round(el.getBoundingClientRect().width)}));" +
  "const state=root===null?null:root.querySelector('.router-empty, .router-state, [data-evidence-state]');" +
  "return JSON.stringify({activeTab:active===null?null:active.name,visibleTabs:visible.map((w)=>w.name),hasRoot:hasRoot,expectedRoot:expected," +
  "stateText:root!==null&&!hasRoot&&state!==null?(state.textContent||'').trim().slice(0,80):null," +
  "overflowing:over.slice(0,6),overflowCount:over.length,tableScroll:tableScroll," +
  "maxRow:rows.length>0?Math.max.apply(null,rows):0," +
  "requestWidth:request?Math.round(request.getBoundingClientRect().width):null," +
  "cells:cells,skippedCustom:skipped.slice(0,20),skippedCount:skipped.length});" +
  "}"

// WIDTHS lives in layout-rules.mjs so a unit test can prove it covers every breakpoint.
const probes = []
for (const width of WIDTHS) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 1100, deviceScaleFactor: 1, mobile: width < 600 })
  await sleep(700)
  for (const tabName of ["Overview", "Models", "Routing", "Activity", "Engine"]) {
    await ev("(()=>{const t=[...document.querySelectorAll('button,[role=tab],a')].find(x=>(x.textContent||'').trim()===" + JSON.stringify(tabName) + ");if(t){t.click();return 1}return 0})()")
    await sleep(1300)
    const raw = await ev("(" + PROBE + ")(" + JSON.stringify(tabName) + ")")
    const parsed = typeof raw === "string" ? JSON.parse(raw) : { activeTab: null, hasRoot: false, stateText: "probe failed", overflowCount: 1, overflowing: ["probe failed"] }
    probes.push({ width, tab: tabName, ...parsed })
    if (width === 1440 || width === 1280 || width === 929) {
      const shot = await send("Page.captureScreenshot", { format: "png" })
      if (shot.result?.data !== undefined) writeFileSync(join(outDir, tabName.toLowerCase() + "-" + width + ".png"), Buffer.from(shot.result.data, "base64"))
    }
  }
}

const failures = evaluateProbes(probes)

const servedBuildId = await ev("(()=>{const m=document.querySelector('[data-router-build-mismatch]');const srcs=[...document.scripts].map((n)=>n.src).filter(Boolean);return {banner:m?m.textContent.trim():null,scripts:srcs.slice(0,6),client:srcs.find((x)=>x.includes('client'))||srcs[0]||null}})()")
writeFileSync(join(outDir, "layout.json"), JSON.stringify({ run: run.run, instance: { port, cdpPort, dataDir }, servedBuildId, probes, failures, at: new Date().toISOString() }, null, 2) + "\n")
if (failures.length === 0) {
  console.log("layout PASS — " + probes.length + " probes in the active tab wrapper at " + WIDTHS.join("/") + " · report: " + join(outDir, "layout.json"))
  process.exit(0)
}
for (const failure of failures) console.error("layout FAIL — " + failure)
process.exit(1)
