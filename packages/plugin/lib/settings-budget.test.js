import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { apply } from "./index.js"
import { budgetFromContext, defaultSettings } from "./settings-store.js"
import { resolveBudget } from "./tool-result-pruner.js"

// Run 25 repair, defects 3 and 4 (review B2): the saved document was a dead end
// - nothing loaded it at boot and nothing consumed it. These tests pin the two
// halves of the fix: the pure context.prune -> pruner budget adapter, and a real
// host boot that prunes with the saved budget and keeps its document across a
// restart.

test("settings budget: context.prune maps to the budget shape the pruner expects", () => {
  const budget = budgetFromContext(defaultSettings().context)
  assert.deepEqual(budget, { maxChars: 20000, headChars: 10000, tailChars: 4000, spill: true })
  const resolved = resolveBudget(budget)
  assert.deepEqual([resolved.maxChars, resolved.headChars, resolved.tailChars], [20000, 10000, 4000])
})

test("settings budget: a changed prune budget reaches resolveBudget", () => {
  const context = defaultSettings().context
  context.prune = { ...context.prune, trimAbove: 12000, keepHead: 6000, keepTail: 2000 }
  const resolved = resolveBudget(budgetFromContext(context))
  assert.deepEqual([resolved.maxChars, resolved.headChars, resolved.tailChars], [12000, 6000, 2000])
})

test("settings budget: no usable context returns null so config.prune stays the fallback", () => {
  assert.equal(budgetFromContext(undefined), null)
  assert.equal(budgetFromContext({}), null)
  assert.equal(budgetFromContext({ prune: { trimAbove: 0 } }), null)
  assert.equal(budgetFromContext({ prune: { trimAbove: "20000", keepHead: 10000, keepTail: 4000, spill: true } }), null)
})

test("settings budget: give-up spill is carried so the host can wire no spiller", () => {
  const context = defaultSettings().context
  context.prune.spill = false
  assert.equal(budgetFromContext(context).spill, false)
})

const snapshot = {
  fetchedAt: "2026-11-27T09:00:00.000Z",
  source: "http://127.0.0.1:8000",
  observedTps: 64.5,
  observedTpsSource: "live",
  headroomRatio: 0.6,
  pressureLevel: "ok",
  residentModels: [],
  preferredModel: null,
  stats: {
    avgGenerationTps: 42.5,
    avgPrefillTps: 120.5,
    totalRequests: 0,
    totalCachedTokens: 0,
    cacheEfficiency: 0,
    uptimeSeconds: 1
  },
  activity: { activeRequests: 0, waitingRequests: 0, memoryUsedBytes: 0, memoryMaxBytes: 1 },
  device: { chipName: "test", memoryGb: 1, gpuCores: 1 }
}

const bootPlugin = (dataDir, options = {}) => {
  const hooks = []
  const routes = []
  const warnings = []
  const webCtx = {
    effect: (callback) => {
      try {
        callback()
      } catch {}
    },
    webServer: { register: (route) => routes.push(route) },
    get: () => undefined
  }
  const ctx = {
    tools: { register: () => {} },
    agents: { get: () => undefined },
    on: (event, handler) => hooks.push({ event, handler }),
    ...(options.settingsService === undefined ? {} : { settings: options.settingsService }),
    logger: { warn: (message) => warnings.push(message) },
    llm: {
      registerAdapter: () => {},
      listProviders: async () => [],
      listModels: async () => [],
      ...(options.llm ?? {})
    },
    inject: (_names, callback) => callback(webCtx)
  }
  apply(ctx, {
    telemetry: async () => snapshot,
    telemetrySnapshot: snapshot,
    poll: false,
    now: () => new Date("2026-11-27T09:00:00.000Z"),
    dataDir,
    newId: () => "row-" + Math.random().toString(36).slice(2, 8),
    ...options
  })
  return { hooks, routes, warnings }
}

const callRoute = async (route, request = {}) => {
  const req = {
    method: request.method ?? "GET",
    url: route.path,
    headers: request.headers ?? {},
    ...(request.body !== undefined ? { body: request.body } : {})
  }
  let status = 0
  let payload
  const res = {
    writeHead: (code) => {
      status = code
    },
    end: (text) => {
      try {
        payload = text === undefined ? undefined : JSON.parse(text)
      } catch {
        payload = text
      }
    }
  }
  await route.handler(req, res)
  return { status, payload }
}

// Run 35: the saved document now decides enabled/mode/trigger as well as the
// budget. This test used to ask config.prune for mode headTail (not a page mode)
// and read the retained head. It now proves the same thing through the trigger:
// the document's trimAbove (14000) is what decides, and config.prune's 1000-char
// budget is dead. A result between the two is kept; one above is pruned.
test("settings budget: a booted host prunes with the saved context budget, not config.prune", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-budget-"))
  const stored = defaultSettings()
  stored.context.prune = { ...stored.context.prune, trimAbove: 14000, keepHead: 6000, keepTail: 2000 }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))

  const rows = []
  const booted = bootPlugin(dataDir, {
    prune: { mode: "reference", maxChars: 1000, headChars: 500, tailChars: 200 },
    toolResultsWriter: (row) => rows.push(row)
  })
  assert.deepEqual(booted.warnings, [], "the saved document boots without a warning")
  const hook = booted.hooks.find((entry) => entry.event === "tools/post-execute")
  assert.ok(hook, "registers the tools/post-execute hook")
  const exec = { name: "read", callId: "call-1", agent: { session: { id: "session-child-1", header: { origin: "subagent" } } } }

  const underSavedBudget = await hook.handler(exec, { content: [{ type: "text", text: "x".repeat(12000) }] }, async () => ({ kind: "accept" }))
  assert.equal(underSavedBudget.content, undefined, "the saved 14,000-char trigger keeps a 12,000-char result")
  assert.equal(rows[0].mode, "below-threshold")
  assert.equal(rows[0].effectiveMode, "reference")

  const overSavedBudget = await hook.handler(exec, { content: [{ type: "text", text: "x".repeat(15000) }] }, async () => ({ kind: "accept" }))
  const text = overSavedBudget.content.find((block) => block.type === "text").text
  assert.match(text, /\[tool result pruned: reference\]/, "above the saved trigger the document's mode prunes")
  assert.equal(rows[1].mode, "reference")
})

test("settings boot: a saved document survives a host restart", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-boot-"))
  const first = bootPlugin(dataDir)
  const routeOf = (booted) => booted.routes.find((entry) => entry.path === "/api/router/settings/pages")
  const route = routeOf(first)
  assert.ok(route, "registers /api/router/settings/pages")

  const initial = await callRoute(route)
  assert.equal(initial.status, 200)
  assert.equal(initial.payload.rev, 1, "a fresh dataDir starts from the defaults")

  const edited = defaultSettings()
  edited.context.prune = { ...edited.context.prune, keepTail: 2500 }
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: edited.context, roles: edited.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, 2)
  assert.ok(fs.existsSync(path.join(dataDir, "settings-pages.json")), "persists the document")

  const second = bootPlugin(dataDir)
  const restarted = await callRoute(routeOf(second))
  assert.equal(restarted.status, 200)
  assert.equal(restarted.payload.rev, 2, "a restart keeps the saved rev")
  assert.equal(restarted.payload.context.prune.keepTail, 2500, "a restart keeps the saved document")
})

test("settings boot: absent or corrupt persistence falls back to the defaults", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-corrupt-"))
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), '{"context":')
  const booted = bootPlugin(dataDir)
  const result = await callRoute(booted.routes.find((entry) => entry.path === "/api/router/settings/pages"))
  assert.equal(result.status, 200)
  // Run 35: the served payload also carries the effective runtime block; the
  // document itself still falls back to the defaults.
  const { effective, ...document } = result.payload
  assert.deepEqual(document, defaultSettings())
  assert.ok(effective !== null && typeof effective === "object", "the runtime truth is reported even on defaults")
})
// Run 25 wave 2 (R-25-03): the GET reports the model window the host knows, so
// the page can leave the no-telemetry state and the reserve cap can fire.

const snapshotWithWindows = (windows) => ({
  ...snapshot,
  models: windows.map((contextLength, index) => ({
    id: "local-" + index,
    preferred: index === 0,
    pinned: false,
    contextLength,
    sizeBytes: 1,
    tps: null
  }))
})

const bootWithWindows = (dataDir, windows) => {
  const telemetrySnapshot = snapshotWithWindows(windows)
  return bootPlugin(dataDir, { telemetry: async () => telemetrySnapshot, telemetrySnapshot })
}

const settingsRouteOf = (booted) => booted.routes.find((entry) => entry.path === "/api/router/settings/pages")

test("settings window: GET reports the window from the telemetry snapshot", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-window-"))
  const booted = bootWithWindows(dataDir, [262144, 1048576])
  const result = await callRoute(settingsRouteOf(booted))
  assert.equal(result.status, 200)
  assert.equal(result.payload.windowTokens, 1048576)
})

test("settings window: GET reports null when the snapshot has no window", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-nowindow-"))
  const booted = bootPlugin(dataDir)
  const result = await callRoute(settingsRouteOf(booted))
  assert.equal(result.status, 200)
  assert.equal(result.payload.windowTokens, null)
})

test("settings window: a reserve above a quarter of the served window is refused; the same write passes without a window", async () => {
  const doc = defaultSettings()
  const body = {
    expectedRev: 1,
    // 5000 is above a quarter of 8192 (2048) and differs from the default 4096,
    // so the null-window case is a real write rather than a no-op.
    context: { ...doc.context, lazySummary: { ...doc.context.lazySummary, reserve: 5000 } },
    roles: doc.roles
  }
  const windowDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-reserve-"))
  const withWindow = bootWithWindows(windowDir, [8192])
  const refused = await callRoute(settingsRouteOf(withWindow), {
    method: "PUT",
    headers: { "if-match": "1" },
    body
  })
  assert.equal(refused.status, 400)
  assert.deepEqual(refused.payload, {
    ok: false,
    error: { field: "context.lazySummary.reserve", message: "reserve exceeds a quarter of the window" }
  })

  const noWindowDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-reserve-null-"))
  const open = bootPlugin(noWindowDir)
  const accepted = await callRoute(settingsRouteOf(open), {
    method: "PUT",
    headers: { "if-match": "1" },
    body
  })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.payload.rev, 2)
  assert.equal(accepted.payload.windowTokens, null)
})
// Run 25 wave 2 (BLK-2): the engine catalogue reaches the Settings document
// from the same source /api/router/engine-provider serves, and a model outside
// a known catalogue is refused; an unreachable engine is null, not stale.

const engineFetch = (models) => async (url) => {
  const target = String(url)
  if (target.includes("/admin/api/models")) {
    return { ok: true, json: async () => ({ models: models.map((model) => ({ id: model.id, model_context_length: model.contextWindow ?? 262144 })) }) }
  }
  return {
    ok: true,
    json: async () => ({
      data: models.map((model) => ({ id: model.id, name: model.id, model_type: "text", max_model_len: model.contextWindow ?? 262144 }))
    })
  }
}

const until = async (read, predicate, timeoutMs = 3000) => {
  const started = Date.now()
  let value = await read()
  while (!predicate(value) && Date.now() - started < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 10))
    value = await read()
  }
  return value
}

test("settings catalogue: GET reports the engine catalogue and refuses a model outside it", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-catalogue-"))
  const booted = bootPlugin(dataDir, {
    fetchImpl: engineFetch([
      { id: "local-a", contextWindow: 262144 },
      { id: "local-b", contextWindow: 1048576 }
    ])
  })
  const route = settingsRouteOf(booted)
  const loaded = await until(() => callRoute(route), (result) => Array.isArray(result.payload.catalogue))
  assert.deepEqual([...loaded.payload.catalogue].sort(), ["local-a", "local-b"])
  assert.equal(loaded.payload.rev, 1)

  const doc = defaultSettings()
  const unknownRoles = {
    l1: { ...doc.roles.l1, model: "local-a", fallbacks: [] },
    l2: { ...doc.roles.l2, model: "local-a", fallbacks: [] },
    l3: { ...doc.roles.l3, model: "ghost-model", fallbacks: [] },
    advisor: { ...doc.roles.advisor, model: "local-a", fallbacks: [] }
  }
  const refused = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: unknownRoles }
  })
  assert.equal(refused.status, 400)
  assert.deepEqual(refused.payload, { ok: false, error: { field: "roles.l3.model", message: "not in the catalogue" } })

  const knownRoles = {
    l1: { ...doc.roles.l1, model: "local-a", fallbacks: [] },
    l2: { ...doc.roles.l2, model: "local-a", fallbacks: [] },
    l3: { ...doc.roles.l3, model: "local-b", fallbacks: [] },
    advisor: { ...doc.roles.advisor, model: "local-a", fallbacks: [] }
  }
  const accepted = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: knownRoles }
  })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.payload.rev, 2)
})

test("settings catalogue: GET reports null when the engine is unreachable", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-catalogue-null-"))
  const booted = bootPlugin(dataDir, {
    fetchImpl: async () => {
      throw new Error("connect ECONNREFUSED")
    }
  })
  const result = await callRoute(settingsRouteOf(booted))
  assert.equal(result.status, 200)
  assert.equal(result.payload.catalogue, null)
})
// Run 25 profile-write plan, T5: a successful PUT is persisted, a failed disk
// write is not reported as Saved, and the in-memory document stays consistent.

test("settings boot: a successful PUT writes the document to disk and answers 200", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-persist-"))
  const booted = bootPlugin(dataDir)
  const route = settingsRouteOf(booted)
  const doc = defaultSettings()
  doc.context.prune.keepTail = 2000
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: doc.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, 2)
  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.deepEqual(Object.keys(onDisk).sort(), ["context", "rev", "roles"])
  assert.equal(onDisk.rev, 2)
  assert.equal(onDisk.context.prune.keepTail, 2000)
})

test("settings boot: a failed disk write is a 500 with field storage, not a Saved 200", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-persist-fail-"))
  const booted = bootPlugin(dataDir, {
    persistSettings: () => {
      throw new Error("ENOSPC: no space left on device")
    }
  })
  const route = settingsRouteOf(booted)
  const doc = defaultSettings()
  doc.context.prune.keepTail = 2000
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: doc.roles }
  })
  assert.equal(saved.status, 500)
  assert.deepEqual(saved.payload, {
    ok: false,
    error: { field: "storage", message: "settings could not be written: ENOSPC: no space left on device" }
  })
  const after = await callRoute(route)
  assert.equal(after.payload.rev, 1, "the in-memory document did not advance")
  assert.equal(after.payload.context.prune.keepTail, 4000)
})

// Run 25 T3 (DEC-25-10): the Roles page model reaches a child agent through the
// host, resolved against the engine catalogue the settings document carries.

test("settings role model: a depth-1 child selects the Roles page model through the host", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-role-model-"))
  const routedSnapshot = { ...snapshot, observedTps: 64.5, residentModels: ["local-a"], preferredModel: "local-a" }
  const booted = bootPlugin(dataDir, {
    fetchImpl: engineFetch([
      { id: "flash-next", contextWindow: 262144 },
      { id: "local-a", contextWindow: 262144 }
    ]),
    telemetry: async () => routedSnapshot,
    telemetrySnapshot: routedSnapshot,
    routedSessions: ["child-1"]
  })
  const route = settingsRouteOf(booted)
  const loaded = await until(() => callRoute(route), (result) => Array.isArray(result.payload.catalogue))
  assert.ok(loaded.payload.catalogue.includes("flash-next"), "the engine catalogue is known")

  const calls = []
  const agent = {
    id: "child-1",
    session: { id: "child-1", header: { origin: "subagent", delegationDepth: 1 } },
    model: {
      current: () => ({ provider: "deepseek-official", model: "deepseek-v4-pro" }),
      select: (selection) => calls.push(selection)
    }
  }
  const status = booted.hooks.find((hook) => hook.event === "agent/status")
  assert.ok(status, "registers agent/status")
  status.handler({ agent, status: "running" })
  // DEC-37-11: the l2 child is served through the engine-l2 route, whose adapter
  // resolveModel returns the l2 context window (and prices its compaction).
  assert.deepEqual(calls, [{ provider: "engine-l2", model: "flash-next" }], "roles.l2.model wins for the child, through the l2 route")
})
// Run 25 verifier regression: the catalogue the store validates against must be
// the router's full model universe - engine local ids plus the remote provider
// ids the host already knows - not just the engine list. Otherwise a fresh
// default document (deepseek-flash / flash-next / deepseek-v4-pro) can never be
// saved, because every PUT carries the roles fragment.

test("settings catalogue: a fresh default document is saveable with a live engine and a remote provider", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-union-"))
  const remoteIds = ["deepseek-flash", "deepseek-v4-pro", "flash-next"]
  const booted = bootPlugin(dataDir, {
    fetchImpl: engineFetch([
      { id: "inkling-2-mini", contextWindow: 1048576 },
      { id: "qwen-3", contextWindow: 262144 }
    ]),
    llm: {
      listProviders: async () => [{ id: "deepseek-official", name: "DeepSeek" }],
      listModels: async (provider) =>
        provider === "deepseek-official" ? remoteIds.map((id) => ({ id, name: id })) : []
    }
  })
  const route = settingsRouteOf(booted)
  const loaded = await until(
    () => callRoute(route),
    (result) => Array.isArray(result.payload.catalogue) && result.payload.catalogue.includes("deepseek-flash")
  )
  assert.deepEqual(loaded.payload.catalogue, [
    "inkling-2-mini",
    "qwen-3",
    "deepseek-flash",
    "deepseek-v4-pro",
    "flash-next"
  ], "engine ids first, then the remote provider ids, de-duplicated")

  // The served default document must save: the blocker was 400 roles.l1.model.
  const doc = loaded.payload
  const unchanged = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { expectedRev: doc.rev, context: doc.context, roles: doc.roles }
  })
  assert.equal(unchanged.status, 200, "no 400 roles.<role>.model for a default document")
  assert.equal(unchanged.payload.ok, undefined)

  // A real edit still applies and bumps the rev.
  const edited = JSON.parse(JSON.stringify(doc))
  edited.context.prune.keepTail = 2000
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { expectedRev: doc.rev, context: edited.context, roles: edited.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, doc.rev + 1)
  assert.equal(saved.payload.context.prune.keepTail, 2000)

  // A genuinely unknown model is still refused with the field the page marks.
  const unknown = JSON.parse(JSON.stringify(edited))
  unknown.roles.l3.model = "ghost-model"
  const refused = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": String(saved.payload.rev) },
    body: { expectedRev: saved.payload.rev, context: unknown.context, roles: unknown.roles }
  })
  assert.equal(refused.status, 400)
  assert.deepEqual(refused.payload, { ok: false, error: { field: "roles.l3.model", message: "not in the catalogue" } })
})

test("settings catalogue: the union keeps serving when only the remote source answers", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-remote-only-"))
  const booted = bootPlugin(dataDir, {
    fetchImpl: async () => {
      throw new Error("engine down")
    },
    llm: {
      listProviders: async () => [{ id: "deepseek-official" }],
      listModels: async () => [{ id: "deepseek-flash" }, { id: "flash-next" }]
    }
  })
  const route = settingsRouteOf(booted)
  const loaded = await until(() => callRoute(route), (result) => Array.isArray(result.payload.catalogue))
  assert.deepEqual(loaded.payload.catalogue, ["deepseek-flash", "flash-next"], "one live source is enough")
})

test("settings catalogue: null only when every source fails", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-no-source-"))
  const booted = bootPlugin(dataDir, {
    fetchImpl: async () => {
      throw new Error("engine down")
    },
    llm: {
      listProviders: async () => {
        throw new Error("llm offline")
      }
    }
  })
  const result = await callRoute(settingsRouteOf(booted))
  assert.equal(result.status, 200)
  assert.equal(result.payload.catalogue, null, "the catalogue-stale state")
})
// Run 25 DEC-25-13: the L3 "active" switch must really remove L3 from spawning.
// The router writes subagent.maxDepth through ctx.settings.update (volatile
// path), tolerates an absent service, and never fails an otherwise valid save.

const fakeSettings = (options = {}) => {
  const updates = []
  const descriptors = [{ ns: "subagent", revision: 4 }]
  return {
    updates,
    describe: () => descriptors,
    update: async (ns, patch, revision) => {
      updates.push({ ns, patch: { ...patch }, revision })
      if (options.conflict === true) {
        const error = new Error('settings namespace "subagent" changed since it was read (expected revision 4, now 7)')
        error.code = "SETTINGS_CONFLICT"
        error.expected = 4
        error.actual = 7
        throw error
      }
      if (options.fail === true) throw new Error('Config field "maxDepth" is not volatile')
    }
  }
}

// dsh-subagent/src/child-agent.ts resolveChildDepth: childDepth = delegationDepthOf(parent) + 1,
// refused when childDepth > maxDepth. Levels: L1 depth 0, L2 depth 1, L3 depth 2, so
// L3 is possible only at maxDepth >= 2 and is refused at maxDepth <= 1 (the row defaults to 1).
const delegationAllowed = (parentDepth, maxDepth) => parentDepth + 1 <= maxDepth

test("settings boot: disabling L3 writes a maxDepth that refuses the depth-2 child (exactly once)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-l3-off-"))
  const settingsService = fakeSettings()
  const booted = bootPlugin(dataDir, { settingsService })
  const route = settingsRouteOf(booted)
  const doc = defaultSettings()
  doc.roles.l3.enabled = false
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: doc.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, 2)
  assert.equal(saved.payload.issue, undefined, "the depth write succeeded")
  assert.equal(settingsService.updates.length, 1, "exactly one maxDepth update")
  assert.equal(settingsService.updates[0].ns, "subagent")
  assert.equal(settingsService.updates[0].revision, 4)
  const maxDepth = settingsService.updates[0].patch.maxDepth
  assert.equal(delegationAllowed(0, maxDepth), true, "L2 (depth 1) can still be spawned")
  assert.equal(delegationAllowed(1, maxDepth), false, "an L2 at depth 1 cannot spawn an L3 depth-2 child")
  assert.equal(delegationAllowed(2, maxDepth), false, "and no deeper level is possible")
})

test("settings boot: enabling L3 writes a maxDepth that allows the depth-2 child but not depth 3", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-l3-on-"))
  const settingsService = fakeSettings()
  const booted = bootPlugin(dataDir, { settingsService })
  const route = settingsRouteOf(booted)

  const off = defaultSettings()
  off.roles.l3.enabled = false
  const disabled = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: off.context, roles: off.roles }
  })
  assert.equal(disabled.status, 200)

  const on = JSON.parse(JSON.stringify(disabled.payload))
  on.roles.l3.enabled = true
  const enabled = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": String(disabled.payload.rev) },
    body: { expectedRev: disabled.payload.rev, context: on.context, roles: on.roles }
  })
  assert.equal(enabled.status, 200)
  assert.equal(settingsService.updates.length, 2)
  assert.equal(settingsService.updates[1].ns, "subagent")
  assert.equal(settingsService.updates[1].revision, 4)
  const maxDepth = settingsService.updates[1].patch.maxDepth
  assert.equal(delegationAllowed(1, maxDepth), true, "an L2 at depth 1 can spawn an L3 depth-2 child")
  assert.equal(delegationAllowed(2, maxDepth), false, "an L3 at depth 2 cannot spawn a fourth level")
})

test("settings boot: a conflicting settings revision surfaces roles.l3.enabled and keeps the document", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-l3-conflict-"))
  const settingsService = fakeSettings({ conflict: true })
  const booted = bootPlugin(dataDir, { settingsService })
  const route = settingsRouteOf(booted)
  const doc = defaultSettings()
  doc.roles.l3.enabled = false
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: doc.roles }
  })
  // The document save is valid, so it is not failed; the depth write is reported.
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, 2)
  assert.equal(saved.payload.roles.l3.enabled, false)
  assert.deepEqual(Object.keys(saved.payload.issue).sort(), ["field", "message"])
  assert.equal(saved.payload.issue.field, "roles.l3.enabled")
  assert.match(saved.payload.issue.message, /conflict/)
  // The document is consistent: persisted and readable with the new value.
  const after = await callRoute(route)
  assert.equal(after.payload.rev, 2)
  assert.equal(after.payload.roles.l3.enabled, false)
  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "settings-pages.json"), "utf8"))
  assert.equal(onDisk.rev, 2)
})

test("settings boot: a missing settings service surfaces roles.l3.enabled instead of ignoring it", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-l3-missing-"))
  const booted = bootPlugin(dataDir)
  const route = settingsRouteOf(booted)
  const doc = defaultSettings()
  doc.roles.l3.enabled = false
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: doc.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, 2)
  assert.equal(saved.payload.issue.field, "roles.l3.enabled")
  assert.match(saved.payload.issue.message, /settings service is unavailable/)
  const after = await callRoute(route)
  assert.equal(after.payload.roles.l3.enabled, false, "the document still saves")
})

test("settings boot: a settings write failure is a field error on roles.l3.enabled", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-l3-fail-"))
  const settingsService = fakeSettings({ fail: true })
  const booted = bootPlugin(dataDir, { settingsService })
  const route = settingsRouteOf(booted)
  const doc = defaultSettings()
  doc.roles.l3.enabled = false
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: doc.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, 2)
  assert.equal(saved.payload.issue.field, "roles.l3.enabled")
  assert.match(saved.payload.issue.message, /maxDepth/)
})
// Run 25 verifier root cause (final): on a real host the union is 9 ids - 7
// engine ids plus deepseek-flash and deepseek-v4-pro - and NOTHING advertises
// flash-next. The defaults must therefore derive from that catalogue; a mocked
// source that invents flash-next hides the bug. This fixture mirrors the live
// shape exactly and asserts every default id is a catalogue member.

test("settings catalogue: the served default document is born saveable on the live shape (no flash-next anywhere)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-live-shape-"))
  const engineIds = ["inkling-2-mini", "dory-1", "qwen-3", "tensorfold-a", "tensorfold-b", "lamq-1", "omlx-a"]
  const deepseekIds = ["deepseek-flash", "deepseek-v4-pro"]
  const booted = bootPlugin(dataDir, {
    fetchImpl: engineFetch(engineIds.map((id) => ({ id, contextWindow: 262144 }))),
    llm: {
      listProviders: async () => [{ id: "deepseek-official", name: "DeepSeek" }],
      // On the live host the configured-local source returned the same two ids.
      listModels: async () => deepseekIds.map((id) => ({ id, name: id }))
    }
  })
  const route = settingsRouteOf(booted)
  const loaded = await until(
    () => callRoute(route),
    (result) =>
      Array.isArray(result.payload.catalogue) && result.payload.catalogue.length === engineIds.length + deepseekIds.length
  )
  const catalogue = loaded.payload.catalogue
  assert.deepEqual(catalogue, [...engineIds, ...deepseekIds], "the live union: 7 engine ids then the two deepseek ids")
  assert.ok(!catalogue.includes("flash-next"), "the live shape has no flash-next")

  const doc = loaded.payload
  const chainIds = [
    doc.roles.l1.model, ...doc.roles.l1.fallbacks,
    doc.roles.l2.model, ...doc.roles.l2.fallbacks,
    doc.roles.l3.model, ...doc.roles.l3.fallbacks,
    doc.roles.advisor.model
  ]
  for (const id of chainIds) {
    assert.ok(catalogue.includes(id), "every default model/fallback must come from the served catalogue: " + id)
  }
  // The derived chain: no policy main model, so the first catalogue id leads and
  // the children run the first local (engine) id.
  assert.equal(doc.roles.l1.model, engineIds[0])
  assert.deepEqual(doc.roles.l1.fallbacks, [engineIds[1], engineIds[2]])
  assert.equal(doc.roles.l2.model, engineIds[0])
  assert.deepEqual(doc.roles.l2.fallbacks, [engineIds[1]])
  assert.equal(doc.roles.l3.model, engineIds[0])
  assert.equal(doc.roles.advisor.model, engineIds[0])

  // The decisive regression: PUT of the served default document unchanged -> 200.
  const unchanged = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { expectedRev: doc.rev, context: doc.context, roles: doc.roles }
  })
  assert.equal(unchanged.status, 200, "the served default document is born saveable")
  assert.equal(unchanged.payload.rev, doc.rev, "an unchanged save does not bump the rev")

  // An offending entry is still named exactly.
  const badFallback = JSON.parse(JSON.stringify(doc))
  badFallback.roles.l1.fallbacks = [doc.roles.l1.fallbacks[0], "ghost-model"]
  const refused = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { expectedRev: doc.rev, context: badFallback.context, roles: badFallback.roles }
  })
  assert.equal(refused.status, 400)
  assert.deepEqual(refused.payload, {
    ok: false,
    error: { field: "roles.l1.fallbacks.1", message: "not in the catalogue" }
  })
})
test("settings boot: a save that does not change the L3 switch issues no settings update", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-l3-unrelated-"))
  const settingsService = fakeSettings()
  const booted = bootPlugin(dataDir, { settingsService })
  const route = settingsRouteOf(booted)
  const doc = defaultSettings()
  doc.context.prune.keepTail = 2000
  const saved = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "1" },
    body: { expectedRev: 1, context: doc.context, roles: doc.roles }
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.payload.rev, 2)
  assert.equal(settingsService.updates.length, 0, "a Context-only save must not overwrite a tuned maxDepth")

  const toggled = JSON.parse(JSON.stringify(saved.payload))
  toggled.roles.l3.enabled = false
  const changed = await callRoute(route, {
    method: "PUT",
    headers: { "if-match": "2" },
    body: { expectedRev: 2, context: toggled.context, roles: toggled.roles }
  })
  assert.equal(changed.status, 200)
  assert.equal(settingsService.updates.length, 1, "the value-changing save issues exactly one update")
  assert.equal(settingsService.updates[0].patch.maxDepth, 1)
})