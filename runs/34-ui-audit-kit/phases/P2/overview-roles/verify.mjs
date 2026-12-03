#!/usr/bin/env node
// Run 34 P2 · overview-roles — the live DevTools + CDP proof that the Overview's
// role sentences and the Roles page's four blocks read and write ONE settings
// document (DEC-34-13).
//
// Preconditions: scripts/devtools-session.mjs booted with --tab Overview and
// wrote /tmp/devtools-session.json; the Effect UI DevTools MCP is on 4774 with
// --dispatch.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const session = JSON.parse(readFileSync("/tmp/devtools-session.json", "utf8"))
const DEVTOOLS = "http://127.0.0.1:4774/mcp"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// --- MCP --------------------------------------------------------------------
const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" }
const init = await fetch(DEVTOOLS, {
  method: "POST",
  headers,
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "run34-overview-roles", version: "1" } } })
})
const mcpSession = init.headers.get("mcp-session-id")
await init.text()
const withSession = mcpSession === null ? headers : { ...headers, "mcp-session-id": mcpSession }
await fetch(DEVTOOLS, { method: "POST", headers: withSession, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) })
const parseMcp = async (response) => {
  const type = response.headers.get("content-type") ?? ""
  if (type.includes("text/event-stream")) {
    const text = await response.text()
    const line = text.split("\n").find((l) => l.startsWith("data:"))
    return line === undefined ? { raw: text.slice(0, 200) } : JSON.parse(line.slice(5).trim())
  }
  return response.json()
}
let rpcId = 10
const mcp = async (tool, args = {}) => {
  const response = await fetch(DEVTOOLS, {
    method: "POST",
    headers: withSession,
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name: tool, arguments: args } })
  })
  const body = await parseMcp(response)
  const text = body?.result?.content?.[0]?.text
  if (body.error !== undefined) throw new Error(tool + ": " + JSON.stringify(body.error))
  if (text === undefined) throw new Error(tool + ": no content " + JSON.stringify(body).slice(0, 300))
  try { return JSON.parse(text) } catch { return { raw: text } }
}

// --- CDP --------------------------------------------------------------------
const target = (await (await fetch("http://127.0.0.1:" + session.cdpPort + "/json/list")).json()).find((e) => e.type === "page")
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.addEventListener("open", resolve); ws.addEventListener("error", reject) })
let cdpSeq = 0
const waiting = new Map()
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data)
  if (message.id !== undefined && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id) }
})
const send = (method, params) => new Promise((resolve) => { const id = ++cdpSeq; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => {
  const reply = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
  if (reply.result?.exceptionDetails) return { error: String(reply.result.exceptionDetails.text) }
  return reply.result?.result?.value
}
await send("Page.enable")
await send("Runtime.enable")

const clickByText = async (expression) => ev(expression)
const state = async (sessionId, instance = 0) => (await mcp("get_state", { session: sessionId, instance })).result
const newestSession = (sessions, app, exclude = []) =>
  sessions.result.filter((entry) => entry.app === app && entry.connected === true && !exclude.includes(entry.session)).at(-1)

const transcript = { at: new Date().toISOString(), port: session.port, cdpPort: session.cdpPort, steps: [] }
const record = (step, value) => { transcript.steps.push({ step, ...value }); console.log("· " + step + " " + JSON.stringify(value).slice(0, 600)) }

// 1 · the Overview as served --------------------------------------------------
let sessions = await mcp("list_sessions")
const overviewSession = newestSession(sessions, "Overview")
const before = await state(overviewSession.session)
record("overview:before", {
  session: overviewSession.session,
  rev: before.model.settings.rev,
  l3: before.model.settings.roles.l3,
  engine: before.model.engine
})

// 2 · forward: the Overview's Assistants chip writes roles.l3.enabled ---------
const dispatchAndWait = async (sessionId, messages, label) => {
  const dispatched = await mcp("dispatch", { session: sessionId, instance: 0, messages })
  record(label + ":dispatch", dispatched.result)
  const waited = await mcp("wait", { session: sessionId, timeoutMs: 10000 })
  record(label + ":wait", waited.result)
  const entries = await mcp("list_entries", { session: sessionId, limit: 20, filter: "messages" })
  const rows = entries.result.rows ?? []
  const update = rows.filter((row) => row.tag === "Update").at(-1)
  const chain = update === undefined ? null : (await mcp("get_chain", { session: sessionId, seq: update.seq })).result
  const after = await state(sessionId)
  return { update, chain, after }
}

const nextEnabled = before.model.settings.roles.l3.enabled ? "disabled" : "enabled"
const otherModel = before.model.settings.roles.l3.model === "deepseek-v4-pro" ? "deepseek-flash" : "deepseek-v4-pro"
const forwardOne = await dispatchAndWait(overviewSession.session, [{ _tag: "PickedRoleSetting", path: "roles.l3.enabled", value: nextEnabled }], "overview:toggle-assistants")
record("overview:disable-assistants", {
  update: forwardOne.update?.label ?? null,
  command: JSON.stringify(forwardOne.chain ?? {}).match(/"name":"[^"]+"/g)?.slice(0, 4) ?? [],
  rev: forwardOne.after.model.settings.rev,
  l3: forwardOne.after.model.settings.roles.l3,
  saveError: forwardOne.after.model.saveError
})

// 3 · forward: the Overview's Assistants model chip writes roles.l3.model -----
const forwardTwo = await dispatchAndWait(overviewSession.session, [{ _tag: "PickedRoleSetting", path: "roles.l3.model", value: otherModel }], "overview:assistants-model")
record("overview:assistants-model", {
  update: forwardTwo.update?.label ?? null,
  rev: forwardTwo.after.model.settings.rev,
  l3: forwardTwo.after.model.settings.roles.l3,
  saveError: forwardTwo.after.model.saveError
})

// 4 · the same document on the Roles page ------------------------------------
const clickedRoles = await clickByText("(()=>{const el=[...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()==='Roles');if(!el)return 'no-tab';el.click();return 'clicked'})()")
await sleep(3500)
sessions = await mcp("list_sessions")
const rolesSession = newestSession(sessions, "SettingsPage")
const rolesState = rolesSession === undefined ? null : await state(rolesSession.session)
record("roles:read-back", {
  clicked: clickedRoles,
  session: rolesSession?.session ?? null,
  docL3: rolesState?.model?.doc?.roles?.l3 ?? null,
  draftL3: rolesState?.model?.draft?.roles?.l3 ?? null,
  docRev: rolesState?.model?.doc?.rev ?? null
})

// 5 · reverse: the Roles page changes the same seat ---------------------------
let reverse = null
if (rolesSession !== undefined) {
  reverse = await dispatchAndWait(rolesSession.session, [
    { _tag: "PickedOption", path: "roles.l3.model", value: before.model.settings.roles.l3.model },
    { _tag: "RequestedSave" }
  ], "roles:save")
  record("roles:save", {
    rev: reverse.after.model.doc?.rev ?? null,
    docL3: reverse.after.model.doc?.roles?.l3 ?? null,
    status: reverse.after.model.status,
    message: reverse.after.model.message
  })
}

// 6 · read it back on the Overview (tab + Refresh = the shell's read path) ----
const clickedOverview = await clickByText("(()=>{const el=[...document.querySelectorAll('.router-shell-tab')].find((x)=>(x.textContent||'').trim()==='Overview');if(!el)return 'no-tab';el.click();return 'clicked'})()")
await sleep(800)
const clickedRefresh = await clickByText(`(()=>{const el=document.querySelector('button[aria-label="Refresh evidence"]');if(!el)return 'no-refresh';el.click();return 'clicked'})()`)
await sleep(3500)
sessions = await mcp("list_sessions")
const overviewAfter = newestSession(sessions, "Overview")
const readBack = overviewAfter === undefined ? null : await state(overviewAfter.session)
record("overview:read-back", {
  clickedOverview,
  clickedRefresh,
  session: overviewAfter?.session ?? null,
  rev: readBack?.model?.settings?.rev ?? null,
  l3: readBack?.model?.settings?.roles?.l3 ?? null
})

// 7 · CDP cross-check of the DOM ---------------------------------------------
const dom = await ev(`(()=>{
  const label = (element) => {
    const id = element.getAttribute('aria-labelledby')
    return id === null ? '' : (document.getElementById(id)?.textContent ?? '')
  }
  const combobox = (name) => [...document.querySelectorAll('[role=combobox]')].find((element) => label(element) === name)
  const chipText = (name) => (combobox(name)?.textContent ?? '').trim()
  const sentence = [...document.querySelectorAll('[data-sentence]')].map((node) =>
    [...node.querySelectorAll('.router-sentence-text')].map((part) => part.textContent ?? '').join('').replace(/\\s+/g, ' ').trim()
  )
  const chips = [...document.querySelectorAll('[data-sentence]')].map((node) =>
    [...node.querySelectorAll('.router-chip-value')].map((part) => (part.textContent ?? '').trim())
  )
  const switchEl = document.querySelector('[data-control=\\"roles.l3.enabled\\"]')
  return {
    sentence,
    chips,
    assistants: chipText('Assistants'),
    assistantsModel: chipText('Assistants model'),
    controller: chipText('Controller model'),
    rolesSwitch: switchEl === null ? null : switchEl.getAttribute('aria-checked'),
    rolesL3Model: (document.querySelector('[data-control=\\"roles.l3.model\\"]')?.textContent ?? '').trim()
  }
})()`)
record("dom:cross-check", dom)

// 8 · the roles page's DOM at the end (the Overview tab is active again) -----
const rolesDom = await ev(`(()=>{
  const label = (element) => {
    const id = element.getAttribute('aria-labelledby')
    return id === null ? '' : (document.getElementById(id)?.textContent ?? '')
  }
  const trigger = document.querySelector('[data-control=\\"roles.l3.enabled\\"]')
  return {
    switchChecked: trigger === null ? null : trigger.getAttribute('aria-checked'),
    modelValue: (document.querySelector('[data-control=\\"roles.l3.model\\"]')?.textContent ?? '').trim()
  }
})()`)
record("roles:dom", rolesDom)

writeFileSync(join(here, "devtools.json"), JSON.stringify(transcript, null, 2))
console.log("wrote devtools.json with " + transcript.steps.length + " steps")
process.exit(0)
