// Run 29 round 2: rendered row heights vs the F-22-05 correction.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { connect, sleep, openRouter, clickTab } from "./cdp.mjs"
const outDir = new URL(".", import.meta.url).pathname
const state = JSON.parse(readFileSync("/tmp/r29v/state.json", "utf8"))
const browser = await connect(state.cdpPort)
const { ev, send, navigate, metrics } = browser
await metrics(1440, 900)
await navigate("http://127.0.0.1:" + state.port + "/?token=" + state.token, 7000)
await ev("localStorage.setItem('routerDevtools','1')")
await send("Page.reload", {})
await sleep(8000)
const opened = await openRouter(ev)
await sleep(1500)
const measure = async (selector) => ev("(() => { const els=[...document.querySelectorAll('" + selector + "')].filter((el)=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0}); return els.map((el)=>{const s=getComputedStyle(el);const r=el.getBoundingClientRect();return {h:+r.height.toFixed(1), minHeight:s.minHeight, height:s.height, text:(el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,50)}}) })()")
const out = { instance: { port: state.port, cdpPort: state.cdpPort }, opened }
await clickTab(ev, "Models"); await sleep(1500)
out.models = { rows: await measure(".router-row"), css: await ev("(() => { const el=document.querySelector('.router-row'); const s=getComputedStyle(el); return { minHeight:s.minHeight, height:s.height } })()"), count: await ev("document.querySelectorAll('[data-router-shell] .router-row').length") }
await clickTab(ev, "Activity"); await sleep(1500)
out.activity = { rows: await measure(".router-activity-row"), css: await ev("(() => { const el=document.querySelector('.router-activity-row'); const s=getComputedStyle(el); return { minHeight:s.minHeight, height:s.height } })()"), count: await ev("document.querySelectorAll('[data-router-shell] .router-activity-row').length") }
await clickTab(ev, "Routing"); await sleep(1500)
out.routing = { gates: await measure(".router-gate"), css: await ev("(() => { const el=document.querySelector('.router-gate'); const s=getComputedStyle(el); return { minHeight:s.minHeight, height:s.height } })()") }
await clickTab(ev, "Overview"); await sleep(1500)
out.overview = await ev("(() => { const rows=[...document.querySelectorAll('[data-page-frame] div')].filter((el)=>{const s=getComputedStyle(el);const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&s.display==='flex'&&s.paddingTop==='8px'&&s.paddingBottom==='8px'&&s.borderTopWidth==='1px'&&/^\\d{2}:\\d{2}/.test((el.textContent||'').trim())}); return rows.map((el)=>({h:+el.getBoundingClientRect().height.toFixed(1), text:(el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40)})) })()")
await metrics(390, 844)
await clickTab(ev, "Routing"); await sleep(1200)
out.routing390 = { css: await ev("(() => { const el=[...document.querySelectorAll('.router-gate')].find(e=>e.getBoundingClientRect().width>0); const s=getComputedStyle(el); return { height:s.height, minHeight:s.minHeight, rendered:+el.getBoundingClientRect().height.toFixed(1) } })()") }
writeFileSync(join(outDir, "round2-rows.json"), JSON.stringify(out, null, 2) + "\n")
console.log(JSON.stringify(out, null, 1))
browser.close()
