// Run 29 verifier: forced failures over CDP Fetch interception.
// (a) network reject, (b) HTTP 401, (c) 200 with a wrong body on Routing, then
// the Overview read failure (paused -> failed) with loading -> error -> Retry.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { connect, sleep, openRouter, clickTab, snapshotTab, measureState } from "./cdp.mjs"

const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r29v/state.json", "utf8"))
const { port, cdpPort, token } = state
const log = (line) => console.log("[forced] " + line)
const result = { instance: { port, cdpPort, dataDir: state.dataDir }, scenarios: {}, overview: {}, at: null, failures: [] }

const browser = await connect(cdpPort)
const { ev, send, navigate, screenshot, metrics, on } = browser
await metrics(1440, 900)
await navigate("http://127.0.0.1:" + port + "/?token=" + token, 7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(8000)
log("router opened=" + (await openRouter(ev)))
await sleep(2000)
await clickTab(ev, "Routing")
await sleep(1500)

// A real valid routing payload to mutate; fetched before interception.
const validText = await ev("fetch('/api/router/routing',{cache:'no-store'}).then(r=>r.text())")
const valid = JSON.parse(validText)
log("valid payload kind=" + valid.kind + " mainModel=" + JSON.stringify(valid.evidence?.policy?.mainModel))
const mutated = JSON.parse(validText)
mutated.evidence.policy.mainModel = 42 // Schema.String? no: PolicySchema.mainModel is {provider,model,label}|null
const b64 = (value) => Buffer.from(value, "utf8").toString("base64")

let plan = null
let pausedRequests = []
on((m) => {
  if (m.method !== "Fetch.requestPaused") return
  const { requestId, request } = m.params
  pausedRequests.push({ requestId, url: request?.url })
  if (plan === null) return
  if (plan.mode === "pause") return
  if (plan.mode === "fail") void send("Fetch.failRequest", { requestId, errorReason: "Failed" })
  if (plan.mode === "fulfill") void send("Fetch.fulfillRequest", { requestId, responseCode: plan.status, responseHeaders: [{ name: "content-type", value: "application/json" }], body: b64(plan.body) })
})

const clickRefresh = () => ev("(() => { const b=[...document.querySelectorAll('[data-router-shell] .router-shell-actions .router-shell-action, [data-router-shell] button')].find(x=>(x.textContent||'').trim()==='Refresh'); if(!b) return 0; b.click(); return 1 })()")

const runScenario = async (id, pattern, scenarioPlan, fileSuffix = "1440") => {
  pausedRequests = []
  plan = scenarioPlan
  await send("Fetch.enable", { patterns: [{ urlPattern: pattern }] })
  const clicked = await clickRefresh()
  await sleep(2800)
  const snap = await snapshotTab(ev)
  const measure = await measureState(ev)
  const file = join(outDir, "forced-" + id + "-" + fileSuffix + ".png")
  await screenshot(file)
  plan = null
  await send("Fetch.disable", {})
  await sleep(400)
  result.scenarios[id] = { clicked, paused: pausedRequests, snap, measure, file }
  log(id + " clicked=" + clicked + " paused=" + pausedRequests.length + " state=" + JSON.stringify(snap?.state) + " notice=" + JSON.stringify(snap?.notice) + " actions=" + JSON.stringify(snap?.actions))
  return { snap, measure, paused: pausedRequests }
}

// (a) network reject
const network = await runScenario("network", "*api/router/routing*", { mode: "fail" })
// (b) HTTP 401
const unauthorized = await runScenario("http401", "*api/router/routing*", { mode: "fulfill", status: 401, body: "{}" })
// (c) 200 with a wrong body (only evidence.policy.mainModel diverges)
const decode = await runScenario("decode", "*api/router/routing*", { mode: "fulfill", status: 200, body: JSON.stringify(mutated) })
// decode at 390 for clipping/spacing
await metrics(390, 844)
plan = { mode: "fulfill", status: 200, body: JSON.stringify(mutated) }
await send("Fetch.enable", { patterns: [{ urlPattern: "*api/router/routing*" }] })
await clickRefresh()
await sleep(3000)
const decode390 = await snapshotTab(ev)
const decode390measure = await measureState(ev)
await screenshot(join(outDir, "forced-decode-390.png"))
result.scenarios["decode-390"] = { snap: decode390, measure: decode390measure, file: join(outDir, "forced-decode-390.png") }
plan = null
await send("Fetch.disable", {})
await sleep(400)
log("decode-390 state=" + JSON.stringify(decode390?.state) + " clipped=" + JSON.stringify(decode390measure?.clipped))
await metrics(1440, 900)

// ---- Overview: loading -> error -> Retry recovery -------------------------
// Interception is enabled BEFORE the reload so the first overview read is paused.
plan = { mode: "pause" }
pausedRequests = []
await send("Fetch.enable", { patterns: [{ urlPattern: "*api/router/overview*" }] })
await send("Page.reload", {})
await sleep(7000)
const routerOpened = await openRouter(ev)
await clickTab(ev, "Overview")
await sleep(1500)
const loading = await snapshotTab(ev)
const loadingMeasure = await measureState(ev)
await screenshot(join(outDir, "overview-loading-1440.png"))
log("overview loading state=" + JSON.stringify(loading?.state) + " paused=" + pausedRequests.length)
// fail every paused overview read
for (const entry of pausedRequests) await send("Fetch.failRequest", { requestId: entry.requestId, errorReason: "Failed" })
await sleep(3000)
const errorSnap = await snapshotTab(ev)
const errorMeasure = await measureState(ev)
await screenshot(join(outDir, "overview-error-1440.png"))
log("overview error state=" + JSON.stringify(errorSnap?.state) + " actions=" + JSON.stringify(errorSnap?.actions))
plan = null
await send("Fetch.disable", {})
// Retry must re-read and recover to the real Overview page
const retried = await ev("(() => { const card=[...document.querySelectorAll('[data-router-shell] .router-state')].find(el=>el.getBoundingClientRect().width>0); const b=card?.querySelector('[data-router-retry]'); if(!b) return 0; b.click(); return 1 })()")
await sleep(3500)
const recovered = await snapshotTab(ev)
const recoveredMeasure = await measureState(ev)
await screenshot(join(outDir, "overview-recovered-1440.png"))
log("overview recovered retried=" + retried + " state=" + JSON.stringify(recovered?.state) + " bodyTail=" + (recovered?.bodyText ?? "").slice(-160))

result.overview = { routerOpened, loading: { snap: loading, measure: loadingMeasure, paused: pausedRequests.length, file: join(outDir, "overview-loading-1440.png") }, error: { snap: errorSnap, measure: errorMeasure, file: join(outDir, "overview-error-1440.png") }, retried, recovered: { snap: recovered, measure: recoveredMeasure, file: join(outDir, "overview-recovered-1440.png") } }

// ---- assertions ----------------------------------------------------------
const has = (snap, text) => (snap?.bodyText ?? "").includes(text)
const actions = (snap) => (snap?.actions ?? []).map((a) => a.text)
const addCheck = (name, ok) => { if (ok !== true) result.failures.push(name) }
// (a) network reject -> the shell's offline state with Retry (status null maps to SM3 offline)
addCheck("network: offline state rendered", network.snap?.notice?.state === "offline")
addCheck("network: Retry shown", actions(network.snap).includes("Retry"))
addCheck("network: reads differently from a decode error", !has(network.snap, "did not match the shared schema"))
// (b) 401 -> error card, Unauthorized, Retry
addCheck("401: error card", unauthorized.snap?.state?.evidenceState === "error")
addCheck("401: Unauthorized message", (unauthorized.snap?.state?.message ?? "").startsWith("Unauthorized"))
addCheck("401: Retry shown", actions(unauthorized.snap).includes("Retry"))
addCheck("401: no Reload DSH", !actions(unauthorized.snap).includes("Reload DSH"))
// (c) decode -> authored copy + non-empty field + Reload DSH, no Retry
addCheck("decode: error card", decode.snap?.state?.evidenceState === "error")
addCheck("decode: authored copy", (decode.snap?.state?.message ?? "").includes("did not match the shared schema"))
addCheck("decode: field line present", (decode.snap?.state?.field ?? "").length > 0)
addCheck("decode: field names evidence.policy.mainModel", decode.snap?.state?.field === "evidence.policy.mainModel")
addCheck("decode: Reload DSH shown", actions(decode.snap).includes("Reload DSH"))
addCheck("decode: no Retry", !actions(decode.snap).includes("Retry"))
addCheck("decode: state replaced tab content, tab row intact", (decode.snap?.tabs ?? []).length === 5)
addCheck("decode-390: no page overflow", (decode390measure?.body?.scrollWidth ?? 0) <= 391)
addCheck("decode-390: nothing clipped", (decode390measure?.clipped ?? []).length === 0)
// overview
addCheck("overview: loading state observed", loading?.state?.evidenceState === "loading")
addCheck("overview: loading title", (loading?.state?.title ?? "") === "Reading overview evidence")
addCheck("overview: error state after failure", errorSnap?.state?.evidenceState === "error")
addCheck("overview: unavailable title", (errorSnap?.state?.title ?? "") === "Overview evidence is unavailable")
addCheck("overview: Retry shown", actions(errorSnap).includes("Retry"))
addCheck("overview: Retry recovers", retried === 1 && (recovered?.state ?? null) === null && has(recovered, "Subagents start on the local pool"))

result.at = new Date().toISOString()
writeFileSync(join(outDir, "forced.json"), JSON.stringify(result, null, 2) + "\n")
console.log(JSON.stringify({ failures: result.failures, network: network.snap?.notice, unauthorized: unauthorized.snap?.state, decode: decode.snap?.state, decode390: decode390?.state, overviewLoading: loading?.state, overviewError: errorSnap?.state, overviewRecoveredState: recovered?.state ?? null }))
browser.close()
