// Run 29 round 2: frame check on the zero-row empty state (DEC-29-06).
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { connect, sleep, openRouter, clickTab, snapshotTab } from "./cdp.mjs"
const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r29v/state.json", "utf8"))
const browser = await connect(state.cdpPort)
const { ev, send, navigate, sleep: s, screenshot, metrics } = browser
await metrics(1440, 900)
await navigate("http://127.0.0.1:" + state.port + "/?token=" + state.token, 7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(8000)
const opened = await openRouter(ev)
await sleep(1500)
await clickTab(ev, "Routing")
await sleep(800)
const empty = await snapshotTab(ev)
const file = join(outDir, "round2-empty-routing-1440.png")
await screenshot(file)
const checks = {
  "empty observed": empty?.state?.evidenceState === "empty",
  "variant split": empty?.frame?.variant === "split",
  "live footer": /^snapshot .+ · policy r\d+$/.test(empty?.frame?.footer?.[0] ?? "")
}
const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k)
console.log(JSON.stringify({ opened, state: empty?.state, frame: empty?.frame, checks, failed }))
writeFileSync(join(outDir, "round2-empty.json"), JSON.stringify({ opened, empty, checks, failed, file, at: new Date().toISOString() }, null, 2) + "\n")
browser.close()
