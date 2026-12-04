// R-35-04 EFFECTIVE BLOCK: the served payload's effective fragment is the
// document-derived truth and follows a PUT.
import {
  bootHost, hookOf, settingsRoute, invokeRoute, tempDir, writeDocument, subagentExec, textResult,
  acceptingNext, settle, defaultSettings
} from "./boot.mjs"

const out = {}
const LIMIT = "inherited global tools only; scoped tools stay visible; run_code cannot be named"

const mount = async (document, options = {}) => {
  const dir = tempDir(options.label ?? "effective")
  writeDocument(dir, document)
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) }, ...(options.boot ?? {}) })
  await settle()
  return { dir, host, rows, route: settingsRoute(host.routes) }
}

const put = async (route, payload, mutate) => {
  const next = JSON.parse(JSON.stringify(payload))
  mutate(next)
  return invokeRoute(route, {
    method: "PUT",
    headers: { "if-match": String(payload.rev) },
    body: { expectedRev: payload.rev, context: next.context, roles: next.roles }
  })
}

// --- A: defaults, document-derived truth ---
{
  const m = await mount(defaultSettings(), { label: "eff-default" })
  const got = await invokeRoute(m.route)
  const doc = got.payload.context
  out.defaults = {
    status: got.status,
    rev: got.payload.rev,
    documentPrune: doc.prune,
    effective: got.payload.effective,
    expected: {
      prune: { enabled: doc.prune.enabled && doc.prune.mode !== "off" && doc.prune.trigger !== "off", mode: doc.prune.mode, trigger: doc.prune.trigger, reason: "" },
      subset: { supported: true, limitation: LIMIT, applied: doc.toolSubset.enabled === true && doc.toolSubset.tools.length > 0 },
      summary: { supported: true, model: doc.lazySummary.model }
    }
  }
}

// --- B: PUT enabled:false -> reason changes and runtime obeys ---
{
  const m = await mount(defaultSettings(), { label: "eff-off" })
  const got = await invokeRoute(m.route)
  const saved = await put(m.route, got.payload, (p) => { p.context.prune.enabled = false })
  const reloaded = await invokeRoute(m.route)
  const before = m.rows.length
  const decision = await hookOf(m.host.hooks, "tools/post-execute").handler(subagentExec(), textResult("x".repeat(30000)), acceptingNext)
  out.switchOff = {
    putStatus: saved.status,
    putEffective: saved.payload.effective,
    getAfterPut: reloaded.payload.effective,
    same: JSON.stringify(saved.payload.effective) === JSON.stringify(reloaded.payload.effective),
    runtimeReplaced: decision.content !== undefined,
    newRows: m.rows.length - before,
    rev: reloaded.payload.rev
  }
}

// --- C: PUT mode summary (block on) -> runtime vocabulary 'summarise' ---
{
  const m = await mount(defaultSettings(), { label: "eff-summary" })
  const got = await invokeRoute(m.route)
  const saved = await put(m.route, got.payload, (p) => {
    p.context.prune = { ...p.context.prune, mode: "summary", trimAbove: 100, keepHead: 20, keepTail: 10 }
    p.context.lazySummary = { ...p.context.lazySummary, enabled: true, reserve: 4 }
  })
  const before = m.rows.length
  const exec = subagentExec()
  exec.agent.model = { current: () => ({ provider: "deepseek-official", model: "child-v35-model" }) }
  const decision = await hookOf(m.host.hooks, "tools/post-execute").handler(exec, textResult("ID-1234 " + "x".repeat(400)), acceptingNext)
  out.summaryMode = {
    putStatus: saved.status,
    effective: saved.payload.effective,
    runtimeReplaced: decision.content !== undefined,
    row: m.rows[m.rows.length - 1] ?? null,
    newRows: m.rows.length - before
  }
}

// --- D: PUT mode summary with the block off -> effective says why ---
{
  const m = await mount(defaultSettings(), { label: "eff-summary-off" })
  const got = await invokeRoute(m.route)
  const saved = await put(m.route, got.payload, (p) => {
    p.context.prune = { ...p.context.prune, mode: "summary" }
    p.context.lazySummary = { ...p.context.lazySummary, enabled: false }
  })
  out.summaryUnsupported = { putStatus: saved.status, effective: saved.payload.effective }
}

// --- E: PUT subset off / on / with a retired id ---
{
  const m = await mount(defaultSettings(), { label: "eff-subset" })
  const got = await invokeRoute(m.route)
  const off = await put(m.route, got.payload, (p) => { p.context.toolSubset.enabled = false })
  const on = await put(m.route, off.payload, (p) => { p.context.toolSubset = { enabled: true, tools: ["read"] } })
  const retired = await put(m.route, on.payload, (p) => { p.context.toolSubset = { enabled: true, tools: ["read", "code_run"] } })
  const reloaded = await invokeRoute(m.route)
  out.subset = {
    off: { status: off.status, effective: off.payload.effective.subset },
    on: { status: on.status, effective: on.payload.effective.subset },
    retiredIdAccepted: { status: retired.status, effective: retired.payload.effective.subset, storedTools: reloaded.payload.context.toolSubset.tools },
    limitationExact: reloaded.payload.effective.subset.limitation === LIMIT
  }
}

// --- F: PUT trigger off -> reason 'trigger is off' ---
{
  const m = await mount(defaultSettings(), { label: "eff-trigger" })
  const got = await invokeRoute(m.route)
  const saved = await put(m.route, got.payload, (p) => { p.context.prune = { ...p.context.prune, trigger: "off" } })
  out.triggerOff = { putStatus: saved.status, effective: saved.payload.effective.prune }
}

console.log(JSON.stringify(out, null, 2))
