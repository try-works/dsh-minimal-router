// Run 29 verifier: Overview loading and error at 390 (spacing + clipping).
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { connect, sleep, openRouter, clickTab, snapshotTab, measureState } from "./cdp.mjs"

const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r29v/state.json", "utf8"))
const { port, cdpPort, token } = state
const browser = await connect(cdpPort)
const { ev, send, navigate, screenshot, metrics, on } = browser
await metrics(390, 844)
await navigate("http://127.0.0.1:" + port + "/?token=" + token, 7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(7000)

let pause = true
const paused = []
on((m) => {
  if (m.method === "Fetch.requestPaused" && pause) paused.push(m.params.requestId)
})
await send("Fetch.enable", { patterns: [{ urlPattern: "*api/router/overview*" }] })
await send("Page.reload", {})
await sleep(6500)
const opened = await openRouter(ev)
await clickTab(ev, "Overview")
await sleep(1500)
const loading = await snapshotTab(ev)
const loadingMeasure = await measureState(ev)
await screenshot(join(outDir, "overview-loading-390.png"))
for (const id of paused) await send("Fetch.failRequest", { requestId: id, errorReason: "Failed" })
await sleep(3000)
const error = await snapshotTab(ev)
const errorMeasure = await measureState(ev)
await screenshot(join(outDir, "overview-error-390.png"))
pause = false
await send("Fetch.disable", {})
const checks = {
  "loading observed": loading?.state?.evidenceState === "loading",
  "error observed": error?.state?.evidenceState === "error",
  "Retry shown": (error?.actions ?? []).some((a) => a.text === "Retry"),
  "no page overflow": (errorMeasure?.body?.scrollWidth ?? 0) <= 391,
  "nothing clipped": (errorMeasure?.clipped ?? []).length === 0
}
const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k)
console.log(JSON.stringify({ opened, checks, failed, loading: loading?.state, error: error?.state, loadingSpacing: loadingMeasure?.state?.style, errorSpacing: errorMeasure?.state?.style, errorRect: errorMeasure?.state?.rect, errorFrame: errorMeasure?.frame }))
await sleep(500)
writeFileSync(join(outDir, "overview-390.json"), JSON.stringify({ loading, loadingMeasure, error, errorMeasure, checks, at: new Date().toISOString() }, null, 2) + "\n")
browser.close()
