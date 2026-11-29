// Run 29 verifier: the empty state on a FIRST boot with ZERO ledger rows.
// Captures Routing and Activity at 1440 and 390, asserts the shared empty card,
// the dynamic hint line and its mono style, and records the spacing.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { connect, sleep, openRouter, clickTab, snapshotTab, measureState } from "./cdp.mjs"

const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r29v/state.json", "utf8"))
const { port, cdpPort, token } = state
const log = (line) => console.log("[empty] " + line)
const result = { instance: { port, cdpPort, dataDir: state.dataDir }, ledgerRowsAtBoot: 0, captures: {}, checks: {}, at: null }

const browser = await connect(cdpPort)
const { ev, send, navigate, screenshot, metrics } = browser
await metrics(1440, 900)
await navigate("http://127.0.0.1:" + port + "/?token=" + token, 7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(8000)
const opened = await openRouter(ev)
log("router opened=" + opened)
await sleep(2500)

const health = await ev("fetch('/api/router/health').then(r=>r.json()).then(j=>({ledgerRows:j.ledgerRows, policyRev:j.policyRev})).catch(e=>({error:String(e)}))")
log("health=" + JSON.stringify(health))
result.health = health

const capture = async (label, width, height) => {
  await metrics(width, height)
  const clicked = await clickTab(ev, label)
  await sleep(800)
  const snap = await snapshotTab(ev)
  const measure = await measureState(ev)
  const file = join(outDir, "empty-" + label.toLowerCase() + "-" + width + ".png")
  await screenshot(file)
  const key = label + "-" + width
  result.captures[key] = { snap, measure, file }
  log(key + " state=" + JSON.stringify(snap?.state) + " frame=" + JSON.stringify(snap?.frame))
  return { snap, measure }
}

const routing1440 = await capture("Routing", 1440, 900)
const activity1440 = await capture("Activity", 1440, 900)
const routing390 = await capture("Routing", 390, 844)
const activity390 = await capture("Activity", 390, 844)

const hintRe = { routing: /^policy r[0-9]+ · 5 gates · ledger 0 rows$/, activity: /^last 24 h · 0 rows · policy r[0-9]+$/ }
const checkTab = (name, captureSet, width) => {
  const { snap, measure } = captureSet
  const stateInfo = snap?.state ?? {}
  const hint = stateInfo.hint ?? ""
  const mono = measure?.hint?.style?.fontFamily ?? ""
  const checks = {
    "shared empty card": stateInfo.evidenceState === "empty",
    "shared empty title": (stateInfo.title ?? "").startsWith("No " + name.toLowerCase() + " evidence yet"),
    "hint present": hint.length > 0,
    "hint matches the dynamic payload": hintRe[name.toLowerCase()].test(hint),
    "hint is the mono hint line": (measure?.hint?.rect?.height ?? 0) > 0 && /mono/i.test(mono),
    "hint mono 10/13": measure?.hint?.style?.fontSize === "10px" && measure?.hint?.style?.lineHeight === "13px",
    "state card inside a page frame": snap?.frame !== null && snap?.frame !== undefined,
    "tab row still rendered": (snap?.tabs ?? []).length === 5,
    "no horizontal page overflow": (measure?.body?.scrollWidth ?? 0) <= width + 0.5,
    "nothing clipped in the shell": (measure?.clipped ?? []).length === 0
  }
  result.checks[name + "-" + width] = checks
  const failed = Object.entries(checks).filter(([, ok]) => ok !== true).map(([k]) => k)
  if (failed.length > 0) log("FAIL " + name + "-" + width + ": " + failed.join(", "))
  return failed
}
const failures = [
  ...checkTab("Routing", routing1440, 1440),
  ...checkTab("Activity", activity1440, 1440),
  ...checkTab("Routing", routing390, 390),
  ...checkTab("Activity", activity390, 390)
].map((f) => f + " (see checks)")
result.failures = failures
result.at = new Date().toISOString()
writeFileSync(join(outDir, "empty.json"), JSON.stringify(result, null, 2) + "\n")
console.log(JSON.stringify({ failures, hints: { routing: routing1440.snap?.state?.hint, activity: activity1440.snap?.state?.hint }, frames: { routing: routing1440.snap?.frame, activity: activity1440.snap?.frame } }))
browser.close()
