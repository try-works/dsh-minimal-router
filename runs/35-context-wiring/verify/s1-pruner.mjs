// R-35-01 PRUNER: boot the shipped plugin with documents and observe rows.
import fs from "node:fs"
import path from "node:path"
import {
  bootHost, hookOf, settingsRoute, invokeRoute, tempDir, writeDocument, readOnDisk,
  subagentExec, mainExec, textResult, acceptingNext, bodyText, settle, defaultSettings
} from "./boot.mjs"
import { resolvePrunePlan } from "file:///Users/erik/DEV/dsh-local-router/packages/plugin/lib/settings-store.js"

const out = {}
const bigBody = "ID-9999 " + "x".repeat(30000)

const docWith = (mutate) => {
  const document = defaultSettings()
  mutate(document.context)
  return document
}

// --- A: document enabled/reference/auto vs config prune off ---
{
  const dir = tempDir("prune-ref")
  writeDocument(dir, docWith((c) => {
    c.prune = { enabled: true, mode: "reference", trigger: "auto", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true }
  }))
  const rows = []
  const host = bootHost(dir, { config: { prune: { enabled: false, mode: "off", trigger: "off" }, toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const hook = hookOf(host.hooks, "tools/post-execute")
  const decision = await hook.handler(subagentExec(), textResult(bigBody), acceptingNext)
  const text = bodyText(decision)
  const spill = rows[0]?.spillPath
  out.reference = {
    hookRegistered: hook !== undefined,
    decisionKind: decision.kind,
    replaced: text !== null,
    textStart: text === null ? null : text.slice(0, 160),
    rowCount: rows.length,
    row: rows[0] ?? null,
    spillExists: typeof spill === "string" && fs.existsSync(spill),
    spillBytes: typeof spill === "string" && fs.existsSync(spill) ? fs.statSync(spill).size : null,
    originalBytes: bigBody.length,
    warnings: host.warnings
  }
}

// --- B1: flip enabled:false through the real settings PUT (no restart) ---
{
  const dir = tempDir("prune-off-live")
  writeDocument(dir, docWith((c) => {
    c.prune = { enabled: true, mode: "reference", trigger: "auto", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true }
  }))
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const route = settingsRoute(host.routes)
  const loaded = await invokeRoute(route)
  const next = defaultSettings()
  next.context.prune = { ...next.context.prune, enabled: false }
  const saved = await invokeRoute(route, {
    method: "PUT",
    headers: { "if-match": String(loaded.payload.rev) },
    body: { expectedRev: loaded.payload.rev, context: next.context, roles: next.roles }
  })
  const hook = hookOf(host.hooks, "tools/post-execute")
  const decision = await hook.handler({ ...subagentExec("call-after-off") }, textResult(bigBody), acceptingNext)
  out.enabledFalseLive = {
    getStatus: loaded.status,
    putStatus: saved.status,
    putEffective: saved.payload?.effective ?? null,
    decisionKind: decision.kind,
    contentReplaced: decision.content !== undefined,
    rowCount: rows.length,
    onDiskPruneEnabled: readOnDisk(dir).context.prune.enabled
  }
}

// --- B2: boot with enabled:false on disk ---
{
  const dir = tempDir("prune-off-boot")
  writeDocument(dir, docWith((c) => {
    c.prune = { enabled: false, mode: "reference", trigger: "auto", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true }
  }))
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(subagentExec(), textResult(bigBody), acceptingNext)
  out.enabledFalseBoot = { contentReplaced: decision.content !== undefined, rowCount: rows.length, warnings: host.warnings }
}

// --- B3: mode off (enabled true) ---
{
  const dir = tempDir("prune-mode-off")
  writeDocument(dir, docWith((c) => {
    c.prune = { enabled: true, mode: "off", trigger: "auto", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true }
  }))
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(subagentExec(), textResult(bigBody), acceptingNext)
  const got = await invokeRoute(settingsRoute(host.routes))
  out.modeOff = {
    contentReplaced: decision.content !== undefined,
    rowCount: rows.length,
    effective: got.payload.effective,
    warnings: host.warnings
  }
}

// --- C1: unsupported at runtime: mode summary with the lazy-summary block off ---
{
  const dir = tempDir("prune-summary-off")
  writeDocument(dir, docWith((c) => {
    c.prune = { enabled: true, mode: "summary", trigger: "auto", trimAbove: 100, keepHead: 20, keepTail: 10, spill: true }
    c.lazySummary = { enabled: false, model: "agent", reserve: 4, perResult: 1, identifiers: "index" }
  }))
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const hook = hookOf(host.hooks, "tools/post-execute")
  const one = await hook.handler(subagentExec(), textResult("z".repeat(400)), acceptingNext)
  const two = await hook.handler({ ...subagentExec("call-2"), agent: { session: { id: "child-2", header: { origin: "subagent" } } } }, textResult("z".repeat(400)), acceptingNext)
  const got = await invokeRoute(settingsRoute(host.routes))
  out.summaryWithoutSummariser = {
    content1: one.content === undefined ? null : "replaced",
    content2: two.content === undefined ? null : "replaced",
    rowCount: rows.length,
    warnings: host.warnings,
    effective: got.payload.effective
  }
}

// --- C2: truly unknown mode in the file: what does the shipped boot do? ---
{
  const dir = tempDir("prune-bogus-file")
  const document = docWith((c) => {
    c.prune = { enabled: true, mode: "bogus-mode", trigger: "auto", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true }
  })
  document.rev = 7
  writeDocument(dir, document)
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const got = await invokeRoute(settingsRoute(host.routes))
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(subagentExec(), textResult(bigBody), acceptingNext)
  out.unknownModeInFile = {
    getStatus: got.status,
    servedRev: got.payload?.rev,
    servedPrune: got.payload?.context?.prune,
    servedEffective: got.payload?.effective ?? null,
    onDiskPruneMode: readOnDisk(dir).context.prune.mode,
    bootWarnings: host.warnings,
    contentReplaced: decision.content !== undefined,
    rowCount: rows.length,
    rowMode: rows[0]?.mode ?? null
  }
}

// --- C2b: unknown mode through the real PUT ---
{
  const dir = tempDir("prune-bogus-put")
  writeDocument(dir, docWith(() => {}))
  const host = bootHost(dir)
  await settle()
  const route = settingsRoute(host.routes)
  const loaded = await invokeRoute(route)
  const next = loaded.payload
  next.context.prune = { ...next.context.prune, mode: "bogus-mode" }
  const saved = await invokeRoute(route, {
    method: "PUT",
    headers: { "if-match": String(loaded.payload.rev) },
    body: { expectedRev: loaded.payload.rev, context: next.context, roles: next.roles }
  })
  out.unknownModePut = { status: saved.status, payload: saved.payload }
}

// --- C3: unknown config.prune.mode with a valid document ---
{
  const dir = tempDir("prune-bogus-config")
  writeDocument(dir, docWith(() => {}))
  const rows = []
  const host = bootHost(dir, { config: { prune: { enabled: true, mode: "bogus-config-mode", trigger: "auto" }, toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(subagentExec(), textResult(bigBody), acceptingNext)
  out.unknownConfigMode = {
    bootWarnings: host.warnings,
    contentReplaced: decision.content !== undefined,
    rowCount: rows.length,
    rowMode: rows[0]?.mode ?? null,
    modeSource: rows[0]?.modeSource ?? null
  }
  out.unitInvalidMode = resolvePrunePlan({ prune: { enabled: true, mode: "bogus-mode", trigger: "auto" } }, {}, {})
}

// --- C4: document missing trigger with config fallback: is the fallback reachable? ---
{
  const dir = tempDir("prune-missing-trigger")
  const document = docWith(() => {})
  delete document.context.prune.trigger
  document.rev = 9
  writeDocument(dir, document)
  const rows = []
  const host = bootHost(dir, { config: { prune: { enabled: true, mode: "off", trigger: "off" }, toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const got = await invokeRoute(settingsRoute(host.routes))
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(subagentExec(), textResult(bigBody), acceptingNext)
  out.configFallbackReachability = {
    servedRev: got.payload?.rev,
    servedTrigger: got.payload?.context?.prune?.trigger,
    servedMode: got.payload?.context?.prune?.mode,
    bootWarnings: host.warnings,
    contentReplaced: decision.content !== undefined,
    rowCount: rows.length,
    rowMode: rows[0]?.mode ?? null
  }
}

// --- D: trigger from the document (always prunes below the size gate; off disables) ---
{
  const dir = tempDir("prune-trigger-always")
  writeDocument(dir, docWith((c) => {
    c.prune = { enabled: true, mode: "reference", trigger: "always", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true }
  }))
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(subagentExec(), textResult("small-body"), acceptingNext)
  out.triggerAlways = { contentReplaced: decision.content !== undefined, rowCount: rows.length, row: rows[0] ?? null }

  const dir2 = tempDir("prune-trigger-off")
  writeDocument(dir2, docWith((c) => {
    c.prune = { enabled: true, mode: "reference", trigger: "off", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true }
  }))
  const rows2 = []
  const host2 = bootHost(dir2, { config: { toolResultsWriter: (r) => rows2.push(r) } })
  await settle()
  const d2 = await hookOf(host2.hooks, "tools/post-execute").handler(subagentExec(), textResult(bigBody), acceptingNext)
  out.triggerOff = { contentReplaced: d2.content !== undefined, rowCount: rows2.length }
}

// --- E: main-agent result is never pruned (subagent-only pruner) ---
{
  const dir = tempDir("prune-main")
  writeDocument(dir, docWith(() => {}))
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(mainExec(), textResult(bigBody), acceptingNext)
  out.mainAgent = { contentReplaced: decision.content !== undefined, rowCount: rows.length, rowMode: rows[0]?.mode ?? null }
}

console.log(JSON.stringify(out, null, 2))
