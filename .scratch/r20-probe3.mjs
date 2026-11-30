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
  const logs = [];
  const of = window.fetch.bind(window);
  window.fetch = async (...a) => { const u = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '?'; logs.push(u); return of(...a); };
  // open editor
  const chip = document.querySelector('button[aria-label="Edit floorTps"]');
  if (chip) chip.click();
  await new Promise(r => setTimeout(r, 700));
  const range = document.querySelector('input[aria-label="Edit floorTps"]');
  if (range) { range.value = "42"; range.dispatchEvent(new Event("input", { bubbles: true })); }
  await new Promise(r => setTimeout(r, 500));
  const pop = document.querySelector('.router-editor-popover');
  const page = document.querySelector('.router-overview');
  if (page) page.setAttribute('data-r20-probe','1');
  const before = { pop: !!pop, range: range ? range.value : null, floor: document.body.innerText.match(/\d+ TPS FLOOR/)?.[0] ?? null };
  // force real payload change
  const o = await (await of('/api/router/overview')).json();
  const rev = o.policy.rev; const cur = o.policy.floorTps; const nf = cur === 44 ? 30 : 44;
  await fetch('/api/router/policy', { method:'POST', credentials:'same-origin', headers:{'content-type':'application/json'}, body: JSON.stringify({expectedRev: rev, patch: {floorTps: nf}}) });
  // click Refresh
  const rb = document.querySelector('button[aria-label="Refresh evidence"]');
  if (rb) rb.click();
  await new Promise(r => setTimeout(r, 6000));
  const pop2 = document.querySelector('.router-editor-popover');
  const page2 = document.querySelector('.router-overview');
  const range2 = document.querySelector('input[aria-label="Edit floorTps"]');
  const after = {
    pop: !!pop2, range: range2 ? range2.value : null,
    pageMarkerKept: page2 ? page2.getAttribute('data-r20-probe') : null,
    floor: document.body.innerText.match(/\d+ TPS FLOOR/)?.[0] ?? null
  };
  return { before, after, logs, payload: { rev, cur, nf } };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close(); process.exit(0)
