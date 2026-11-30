// S2A measurement driver for Run 20 (20-refresh-keeps-draft).
// Boots the router-test instance, opens Router, opens the floor editor, sets a
// draft, forces a REAL payload change (policy POST), clicks Refresh, and records
// whether the popover/draft survive and whether the wrapper nodes remount.
import fs from "node:fs"
import path from "node:path"

const CDP = process.env.CDP ?? "http://127.0.0.1:9350"
const URL = process.argv[2]
const OUTDIR = process.argv[3] ?? ".scratch"
if (!URL) { console.error("usage: node r20-drive.mjs <token-url> [outDir]"); process.exit(2) }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// find the page target
let target = null
for (let i = 0; i < 100; i += 1) {
  try { const list = await (await fetch(CDP + "/json/list")).json(); target = list.find((e) => e.type === "page"); if (target) break } catch {}
  await sleep(200)
}
if (!target) { console.error("no page target"); process.exit(1) }

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let id = 0
const pending = new Map()
ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id !== undefined && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
  if (r.result?.exceptionDetails) return { __exception: r.result.exceptionDetails.text + " :: " + (r.result.exceptionDetails.exception?.description ?? "") }
  return r.result?.result?.value
}

await send("Page.enable")
await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send("Page.navigate", { url: URL })
await sleep(7000)

const result = {}

// open Router from the sidebar
result.routerOpened = await evaluate(`(() => { const n = [...document.querySelectorAll("button,[role='button'],a,li")].find((x) => (x.textContent||"").trim()==="Router"); if (n) { n.click(); return true } return false })()`)
await sleep(5000)

// open the floor editor
result.editorOpened = await evaluate(`(() => { const c = document.querySelector('button[aria-label="Edit floorTps"]'); if (!c) return false; c.click(); return true })()`)
await sleep(900)

// set the draft to 42 via the range input's 'input' event
result.draftSet = await evaluate(`(() => { const r = document.querySelector('input[aria-label="Edit floorTps"]'); if (!r) return false; r.value = "42"; r.dispatchEvent(new Event("input", { bubbles: true })); return true })()`)
await sleep(700)

result.before = await evaluate(`(() => {
  const pop = document.querySelector('.router-editor-popover');
  const range = document.querySelector('input[aria-label="Edit floorTps"]');
  const wrapper = document.querySelector('[data-router-tab="overview"]');
  const page = document.querySelector('.router-overview');
  if (wrapper) wrapper.setAttribute('data-r20-marker','1');
  if (page) page.setAttribute('data-r20-marker','1');
  if (pop) pop.setAttribute('data-r20-marker','1');
  return {
    popoverPresent: pop !== null,
    rangeValue: range ? range.value : null,
    label: pop ? (pop.innerText || '').split(String.fromCharCode(10)).map(s=>s.trim()).filter(Boolean).join(' | ') : null,
    wrapperMarker: wrapper ? wrapper.getAttribute('data-r20-marker') : null,
    pageMarker: page ? page.getAttribute('data-r20-marker') : null,
    popoverMarker: pop ? pop.getAttribute('data-r20-marker') : null
  };
})()`)

await send("Page.captureScreenshot", { format: "png" }).then(async (r) => {
  fs.mkdirSync(OUTDIR, { recursive: true })
  fs.writeFileSync(path.join(OUTDIR, "s2a-before-refresh.png"), Buffer.from(r.result.data, "base64"))
})

// force a REAL payload change: POST a policy change (same origin, bumps rev + floorTps)
result.payloadChange = await evaluate(`(async () => {
  const o = await (await fetch('/api/router/overview', { credentials: 'same-origin' })).json();
  const rev = (o && o.policy && typeof o.policy.rev === 'number') ? o.policy.rev : 1;
  const cur = (o && o.policy && typeof o.policy.floorTps === 'number') ? o.policy.floorTps : 30;
  const newFloor = cur === 44 ? 30 : 44;
  const resp = await fetch('/api/router/policy', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedRev: rev, patch: { floorTps: newFloor } })
  });
  const body = await resp.json().catch(() => null);
  return { status: resp.status, ok: resp.ok, rev, newFloor, body };
})()`)
await sleep(600)

// click Refresh
result.refreshClicked = await evaluate(`(() => { const b = document.querySelector('button[aria-label="Refresh evidence"]'); if (!b) return false; b.click(); return true })()`)
await sleep(4000)

result.after = await evaluate(`(() => {
  const pop = document.querySelector('.router-editor-popover');
  const range = document.querySelector('input[aria-label="Edit floorTps"]');
  const wrapper = document.querySelector('[data-router-tab="overview"]');
  const page = document.querySelector('.router-overview');
  const anyMarker = document.querySelector('[data-r20-marker]');
  return {
    popoverPresent: pop !== null,
    rangeValue: range ? range.value : null,
    label: pop ? (pop.innerText || '').split(String.fromCharCode(10)).map(s=>s.trim()).filter(Boolean).join(' | ') : null,
    wrapperMarkerKept: wrapper ? wrapper.getAttribute('data-r20-marker') : null,
    pageMarkerKept: page ? page.getAttribute('data-r20-marker') : null,
    popoverMarkerKept: pop ? pop.getAttribute('data-r20-marker') : null,
    anyMarkerKept: anyMarker !== null
  };
})()`)

await send("Page.captureScreenshot", { format: "png" }).then(async (r) => {
  fs.writeFileSync(path.join(OUTDIR, "s2a-after-refresh.png"), Buffer.from(r.result.data, "base64"))
})

console.log(JSON.stringify(result, null, 2))
ws.close()
process.exit(0)
