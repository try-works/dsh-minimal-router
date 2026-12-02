import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { apply } from "./index.js"
import { budgetFromContext, defaultSettings } from "./settings-store.js"
import { resolveBudget, TRIM_MARKER } from "./tool-result-pruner.js"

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
    logger: { warn: (message) => warnings.push(message) },
    llm: {
      registerAdapter: () => {},
      listProviders: async () => [],
      listModels: async () => []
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

test("settings budget: a booted host prunes with the saved context budget, not config.prune", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-settings-budget-"))
  const stored = defaultSettings()
  stored.context.prune = { ...stored.context.prune, trimAbove: 14000, keepHead: 6000, keepTail: 2000 }
  fs.writeFileSync(path.join(dataDir, "settings-pages.json"), JSON.stringify(stored))

  const booted = bootPlugin(dataDir, { prune: { mode: "headTail" } })
  assert.deepEqual(booted.warnings, [], "the saved document boots without a warning")
  const hook = booted.hooks.find((entry) => entry.event === "tools/post-execute")
  assert.ok(hook, "registers the tools/post-execute hook")
  const decision = await hook.handler(
    { name: "read", callId: "call-1", agent: { session: { id: "session-child-1", header: { origin: "subagent" } } } },
    { content: [{ type: "text", text: "x".repeat(30000) }] },
    async () => ({ kind: "accept" })
  )
  const text = decision.content.find((block) => block.type === "text").text
  const head = text.split(TRIM_MARKER)[0]
  assert.equal(head.length, 6000, "keeps the head the saved document asks for")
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
  assert.deepEqual(result.payload, defaultSettings())
})
