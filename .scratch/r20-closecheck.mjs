const CDP = "http://127.0.0.1:9350"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target = null
for (let i = 0; i < 50; i += 1) { try { const l = await (await fetch(CDP + "/json/list")).json(); target = l.find((e) => e.type === "page"); if (target) break } catch {} await sleep(200) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
let id = 0; const pending = new Map()
ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id !== undefined && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const evl = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { __ex: r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text }; return r.result?.result?.value }

await send("Page.enable"); await send("Runtime.enable")

const out = await evl(`(async () => {
  // ensure Router open
  if (!document.querySelector('.router-overview')) {
    const n = [...document.querySelectorAll("button,[role='button'],a,li")].find((x) => (x.textContent||"").trim()==="Router");
    if (n) n.click();
    await new Promise(r => setTimeout(r, 5000));
  }
  const open = !!document.querySelector('.router-overview');
  // open editor
  const chip = document.querySelector('button[aria-label="Edit floorTps"]');
  if (chip) chip.click();
  await new Promise(r => setTimeout(r, 700));
  const popBefore = !!document.querySelector('.router-editor-popover');
  // count router:close-editor dispatches
  let closeEvents = 0;
  document.addEventListener('router:close-editor', () => { closeEvents += 1; });
  // click Refresh
  const rb = document.querySelector('button[aria-label="Refresh evidence"]');
  if (rb) rb.click();
  await new Promise(r => setTimeout(r, 1500));
  const popAfter = !!document.querySelector('.router-editor-popover');
  const rangeAfter = document.querySelector('input[aria-label="Edit floorTps"]');
  return { open, popBefore, rbPresent: !!rb, closeEvents, popAfter, rangeAfter: rangeAfter ? rangeAfter.value : null };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close(); process.exit(0)
