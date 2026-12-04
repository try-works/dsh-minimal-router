// R-35-02 TOOL SUBSET: call the agent/created hook directly.
import {
  bootHost, hookOf, settingsRoute, invokeRoute, tempDir, writeDocument, readOnDisk, subagentExec, settle, defaultSettings
} from "./boot.mjs"

const out = {}

const docWithSubset = (tools, enabled = true) => {
  const document = defaultSettings()
  document.context.toolSubset = { enabled, tools }
  return document
}

const makeChild = (knownNames, options = {}) => {
  const calls = []
  const agent = {
    session: { id: "child-session-v35", header: options.header ?? { origin: "subagent", parentSession: "main-session" } },
    ctx: {
      tools: {
        view: typeof options.view === "function"
          ? options.view
          : (scope) => ({ restrictableNames: new Set(knownNames), knownNames: new Set(knownNames), visible: new Map() }),
        restrict: (filter) => {
          if (typeof options.restrict === "function") return options.restrict(filter)
          calls.push(filter)
          return () => {}
        }
      }
    }
  }
  return { agent, calls, described: false }
}

// --- A: one real id + one id absent from the child's restrictable view ---
{
  const dir = tempDir("subset-real-bogus")
  writeDocument(dir, docWithSubset(["read", "bash"]))
  const host = bootHost(dir)
  await settle()
  const hook = hookOf(host.hooks, "agent/created")
  const child = makeChild(["read"])
  const result = hook.handler({ agent: child.agent, source: "create" })
  const settled = await result
  await hook.handler({ agent: child.agent, source: "create" })
  out.oneRealOneBogus = {
    handlerReturn: settled === undefined ? "undefined" : String(settled),
    restrictCalls: child.calls,
    warnings: host.warnings.filter((w) => /tool subset/.test(w))
  }
}

// --- B: the literal retired-id document (code_run) is cleaned at boot before spawn ---
{
  const dir = tempDir("subset-retired")
  writeDocument(dir, docWithSubset(["read", "code_run"]))
  const host = bootHost(dir)
  await settle()
  const child = makeChild(["read"])
  await hookOf(host.hooks, "agent/created").handler({ agent: child.agent, source: "create" })
  out.retiredId = {
    bootWarnings: host.warnings,
    restrictCalls: child.calls,
    onDiskSubset: readOnDisk(dir).context.toolSubset
  }
}

// --- C: main agent is never restricted (even with a throwing scoped service) ---
{
  const dir = tempDir("subset-main")
  writeDocument(dir, docWithSubset(["read"]))
  const host = bootHost(dir)
  await settle()
  const hook = hookOf(host.hooks, "agent/created")
  const main = makeChild(["read"], { header: { origin: "main" }, restrict: () => { throw new Error("must not be called") } })
  const ret1 = await hook.handler({ agent: main.agent, source: "create" })
  const noHeader = makeChild(["read"], { header: {}, restrict: () => { throw new Error("must not be called") } })
  const ret2 = await hook.handler({ agent: noHeader.agent, source: "create" })
  out.mainAgent = { restrictCalls: main.calls.length, noHeaderCalls: noHeader.calls.length, returns: [ret1 === undefined, ret2 === undefined], warnings: host.warnings }
}

// --- D: all ids absent from the child's view: no restrict call, one warning ---
{
  const dir = tempDir("subset-all-bogus")
  writeDocument(dir, docWithSubset(["bash"]))
  const host = bootHost(dir)
  await settle()
  const child = makeChild(["read"])
  await hookOf(host.hooks, "agent/created").handler({ agent: child.agent, source: "create" })
  await hookOf(host.hooks, "agent/created").handler({ agent: { ...child.agent, session: { id: "child-2", header: { origin: "subagent" } } }, source: "create" })
  out.allBogus = { restrictCalls: child.calls, warnings: host.warnings.filter((w) => /tool subset/.test(w)) }
}

// --- E: throwing restrict does not reject creation ---
{
  const dir = tempDir("subset-throw")
  writeDocument(dir, docWithSubset(["read"]))
  const host = bootHost(dir)
  await settle()
  const child = makeChild(["read"], { restrict: () => { throw new Error("scope exploded") } })
  let threw = false
  let returned
  try {
    returned = await hookOf(host.hooks, "agent/created").handler({ agent: child.agent, source: "create" })
  } catch (error) {
    threw = true
    returned = "threw: " + error.message
  }
  out.throwingRestrict = { threw, returned: returned === undefined ? "undefined" : String(returned), warnings: host.warnings }
}

// --- F: no scoped tools service and a throwing view both warn, never reject ---
{
  const dir = tempDir("subset-no-service")
  writeDocument(dir, docWithSubset(["read"]))
  const host = bootHost(dir)
  await settle()
  const noService = { session: { id: "child-x", header: { origin: "subagent" } }, ctx: {} }
  const r1 = await hookOf(host.hooks, "agent/created").handler({ agent: noService, source: "create" })
  const brokenView = makeChild(["read"], { view: () => { throw new Error("view exploded") } })
  const r2 = await hookOf(host.hooks, "agent/created").handler({ agent: brokenView.agent, source: "create" })
  out.serviceFailures = { returns: [r1 === undefined, r2 === undefined], warnings: host.warnings.filter((w) => /tool subset/.test(w)) }
}

// --- G: subset disabled => no call; a live PUT starts enforcing without a restart ---
{
  const dir = tempDir("subset-live-put")
  writeDocument(dir, docWithSubset(["read"], false))
  const host = bootHost(dir)
  await settle()
  const hook = hookOf(host.hooks, "agent/created")
  const before = makeChild(["read"])
  await hook.handler({ agent: before.agent, source: "create" })
  const loaded = await invokeRoute(settingsRoute(host.routes))
  const next = defaultSettings()
  next.context.toolSubset = { enabled: true, tools: ["read"] }
  const saved = await invokeRoute(settingsRoute(host.routes), {
    method: "PUT",
    headers: { "if-match": String(loaded.payload.rev) },
    body: { expectedRev: loaded.payload.rev, context: next.context, roles: next.roles }
  })
  const after = makeChild(["read"])
  await hook.handler({ agent: after.agent, source: "create" })
  out.livePut = { putStatus: saved.status, beforeCalls: before.calls.length, afterCalls: after.calls, warnings: host.warnings }
}
console.log(JSON.stringify(out, null, 2))
