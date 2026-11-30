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
  let editorState = []; let refreshed = [];
  document.addEventListener('router:editor-state', (e) => editorState.push(e.detail?.open));
  document.addEventListener('router:overview-refreshed', (e) => refreshed.push(e.detail?.overview?.policy?.floorTps));
  // open editor
  const chip = document.querySelector('button[aria-label="Edit floorTps"]');
  if (chip) chip.click();
  await new Promise(r => setTimeout(r, 900));
  // POST toggle
  const o = await (await fetch('/api/router/overview')).json();
  const rev = o.policy.rev, cur = o.policy.floorTps; const nf = cur === 44 ? 30 : 44;
  await fetch('/api/router/policy',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({expectedRev:rev,patch:{floorTps:nf}})});
  // refresh
  const rb = document.querySelector('button[aria-label="Refresh evidence"]');
  if (rb) rb.click();
  await new Promise(r => setTimeout(r, 5000));
  const floors = [...document.querySelectorAll('.router-overview *')].filter(e => e.children.length === 0 && /TPS FLOOR/.test(e.textContent||'')).map(e => e.textContent.trim());
  const pop = !!document.querySelector('.router-editor-popover');
  return { editorState, refreshed, floors, pop, cur, nf };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close(); process.exit(0)
