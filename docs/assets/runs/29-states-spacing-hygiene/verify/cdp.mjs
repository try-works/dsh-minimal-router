// Shared CDP helpers for the Run 29 verifier harness.
import { writeFileSync } from "node:fs"

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const connect = async (cdpPort) => {
  const list = await (await fetch("http://127.0.0.1:" + cdpPort + "/json/list")).json()
  const target = list.find((e) => e.type === "page")
  if (target === undefined) throw new Error("no page target on CDP " + cdpPort)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej) })
  let seq = 0
  const pending = new Map()
  const listeners = []
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return }
    for (const fn of listeners) fn(m)
  })
  const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })) })
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
    if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.text + " " + (r.result.exceptionDetails.exception?.description ?? "") }
    return r.result?.result?.value
  }
  const on = (fn) => listeners.push(fn)
  const navigate = async (url, settle = 2500) => { await send("Page.navigate", { url }); await sleep(settle) }
  const screenshot = async (file) => { const shot = await send("Page.captureScreenshot", { format: "png" }); if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, "base64")); return shot.result?.data !== undefined }
  const metrics = async (width, height) => { await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(400) }
  const close = () => ws.close()
  await send("Page.enable")
  await send("Runtime.enable")
  return { send, ev, on, navigate, screenshot, metrics, close }
}

export const openRouter = async (ev, options = {}) => {
  const tries = options.tries ?? 30
  for (let i = 0; i < tries; i++) {
    const opened = await ev("(() => { const els=[...document.querySelectorAll('button,a,li,[role=button],[role=tab]')]; const n=els.find(x=>(x.textContent||'').trim()==='Router'); if(n){n.click();return true} return false })()")
    if (opened === true) break
    await sleep(500)
  }
  for (let i = 0; i < tries; i++) {
    const ready = await ev("document.querySelectorAll('[data-router-shell] .router-shell-tab').length")
    if (typeof ready === "number" && ready >= 5) return true
    await sleep(400)
  }
  return false
}

export const clickTab = async (ev, label) => {
  const r = await ev("(() => { const bs=[...document.querySelectorAll('[data-router-shell] .router-shell-tab')]; const b=bs.find(x=>(x.textContent||'').trim()===" + JSON.stringify(label) + "); if(!b) return {clicked:false, labels:bs.map(x=>x.textContent.trim())}; b.click(); return {clicked:true} })()")
  await sleep(2200)
  return r
}

// A stable description of the rendered tab content: state card, notice, or page.
export const snapshotTab = (ev) => ev(String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  if (shell === null) return { mounted: false }
  const txt = (el) => el === null ? null : (el.textContent || '').replace(/\s+/g, ' ').trim()
  const visible = (el) => el !== null && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
  const pick = (sel) => [...shell.querySelectorAll(sel)].find(visible) ?? null
  const state = pick('.router-state')
  const notice = pick('.router-notice')
  const frame = pick('[data-page-frame]')
  const actions = [...shell.querySelectorAll('.router-state-actions button, .router-notice-actions button')].map((b) => ({ text: txt(b), reload: b.hasAttribute('data-router-reload'), retry: b.hasAttribute('data-router-retry') }))
  const stateInfo = state === null ? null : {
    evidenceState: state.getAttribute('data-evidence-state'),
    label: txt(state.querySelector('.router-state-label')),
    title: txt(state.querySelector('.router-state-title')),
    message: txt(state.querySelector('.router-state-message')),
    field: txt(state.querySelector('.router-state-field')),
    hint: txt(state.querySelector('.router-empty-hint')),
    boxHeight: (() => { const b = state.querySelector('.router-state-box'); return b === null ? null : +b.getBoundingClientRect().height.toFixed(1) })()
  }
  return {
    mounted: true,
    tabs: [...shell.querySelectorAll('.router-shell-tab')].map((x) => x.textContent.trim()),
    activeTab: [...shell.querySelectorAll('.router-shell-tab')].find((x) => x.getAttribute('data-active') === 'true')?.textContent?.trim() ?? null,
    frame: frame === null ? null : { variant: frame.getAttribute('data-variant'), footer: [...frame.querySelectorAll('.page-frame-footer-text')].map((x) => txt(x)) },
    state: stateInfo,
    notice: notice === null ? null : { state: notice.getAttribute('data-evidence-notice'), tag: txt(notice.querySelector('.router-notice-tag')), title: txt(notice.querySelector('.router-notice-title')), message: txt(notice.querySelector('.router-notice-message')) },
    actions,
    bodyText: (document.body.innerText || '').replace(/\s+/g, ' ').trim()
  }
})()`)

// Computed spacing of the state card + frame, plus clipping checks.
export const measureState = (ev) => ev(String.raw`(() => {
  const shell = document.querySelector('[data-router-shell]')
  const visible = (el) => el !== null && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
  const pick = (sel) => [...(shell?.querySelectorAll(sel) ?? [])].find(visible) ?? null
  const state = pick('.router-state')
  const frame = pick('[data-page-frame]')
  const px = (v) => v === null || v === undefined ? null : Math.round(parseFloat(v) * 10) / 10
  const styles = (el, names) => { if (el === null) return null; const s = getComputedStyle(el); const out = {}; for (const n of names) out[n] = s[n]; return out }
  const rect = (el) => { if (el === null) return null; const r = el.getBoundingClientRect(); return { x: px(r.x), y: px(r.y), width: px(r.width), height: px(r.height), right: px(r.right) } }
  const overflow = (el) => { if (el === null) return null; return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight } }
  const hint = state?.querySelector('.router-empty-hint') ?? null
  const box = state?.querySelector('.router-state-box') ?? null
  const actions = state?.querySelector('.router-state-actions') ?? null
  const clipped = [...(shell?.querySelectorAll('*') ?? [])].filter((el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.right > window.innerWidth + 0.75
  }).slice(0, 8).map((el) => ({ tag: el.tagName.toLowerCase(), className: typeof el.className === 'string' ? el.className : '', right: +el.getBoundingClientRect().right.toFixed(1) }))
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    state: state === null ? null : { rect: rect(state), style: styles(state, ['paddingTop','paddingRight','paddingBottom','paddingLeft','gap','maxWidth','minHeight','columnGap','rowGap']) },
    hint: hint === null ? null : { text: (hint.textContent || '').trim(), rect: rect(hint), style: styles(hint, ['fontFamily','fontSize','lineHeight','color','paddingTop']) },
    box: box === null ? null : { rect: rect(box), style: styles(box, ['height','minHeight']) },
    actions: actions === null ? null : { rect: rect(actions), style: styles(actions, ['gap','paddingTop']) },
    frame: frame === null ? null : { variant: frame.getAttribute('data-variant'), rect: rect(frame), style: styles(frame, ['paddingTop','paddingRight','paddingBottom','paddingLeft','gap','minHeight','maxWidth']) },
    body: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
    frameOverflow: overflow(frame),
    clipped
  }
})()`)
