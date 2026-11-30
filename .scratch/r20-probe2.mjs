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

// Monkeypatch fetch to log overview/policy calls, then click Refresh, wait, report.
const out = await evl(`(async () => {
  const logs = [];
  const of = window.fetch.bind(window);
  window.fetch = async (...a) => {
    const url = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '?';
    logs.push('fetch:' + url);
    const r = await of(...a);
    return r;
  };
  const b = document.querySelector('button[aria-label="Refresh evidence"]');
  const clicked = !!b;
  if (b) b.click();
  await new Promise(r => setTimeout(r, 4500));
  const o = await (await of('/api/router/overview')).json();
  const floors = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /TPS FLOOR/.test(e.textContent||'')).map(e=>e.textContent.trim());
  return { clicked, logs, apiRev: o?.policy?.rev, apiFloor: o?.policy?.floorTps, floors };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close(); process.exit(0)
