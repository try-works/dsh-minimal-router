import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { apply } from "./index.js"
import { defaultSettings } from "./settings-store.js"

// DEC-25-18 (Erik, 2026-12-03): the Overview's main-model selector and the
// Roles page's L1 model row are the SAME slot. policy.mainModel is the single
// source: the settings document's roles.l1.model mirrors it on every read, and a
// save on Roles writes it through to the policy.

const engineIds = ["inkling-2-mini", "dory-1", "qwen-3", "tensorfold-a"]

const engineFetch = (models) => async () => ({
  ok: true,
  status: 200,
  json: async () => ({ data: models }),
  text: async () => JSON.stringify({ data: models })
})

const bootPlugin = (dataDir, options = {}) => {
  const hooks = []
  const routes = []
  const warnings = []
  const webCtx = {
    effect: (callback) => { try { callback() } catch {} },
    webServer: { register: (route) => routes.push(route) },
    get: () => undefined
  }
  const ctx = {
    tools: { register: () => {} },
    agents: { get: () => undefined },
    on: (event, handler) => hooks.push({ event, handler }),
    settings: { update: async () => ({}), describe: async () => [] },
    logger: { warn: (message) => warnings.push(message) },
    llm: { registerAdapter: () => {}, listProviders: async () => [], listModels: async () => [], ...(options.llm ?? {}) },
    inject: (_names, callback) => callback(webCtx)
  }
  apply(ctx, {
    telemetry: async () => ({}),
    telemetrySnapshot: null,
    poll: false,
    now: () => new Date("2026-12-03T08:00:00.000Z"),
    dataDir,
    newId: () => "row-" + Math.random().toString(36).slice(2, 8),
    ...options
  })
  return { hooks, routes, warnings }
}

const callRoute = async (route, request = {}) => {
  const req = { method: request.method ?? "GET", url: route.path, headers: request.headers ?? {}, ...(request.body !== undefined ? { body: request.body } : {}) }
  let status = 0
  let payload
  const res = {
    writeHead: (code) => { status = code },
    end: (text) => {
      try { payload = text === undefined ? undefined : JSON.parse(text) } catch { payload = text }
    }
  }
  await route.handler(req, res)
  return { status, payload }
}

const routeOf = (booted, suffix) => booted.routes.find((entry) => entry.path === suffix)

const until = async (read, done) => {
  let last = null
  for (let i = 0; i < 60; i++) {
    last = await read()
    if (done(last)) return last
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  return last
}

test("l1 model: the settings document mirrors policy.mainModel on read", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-l1-policy-"))
  const booted = bootPlugin(dataDir, { fetchImpl: engineFetch(engineIds.map((id) => ({ id, contextWindow: 262144 }))) })
  const settings = routeOf(booted, "/api/router/settings/pages")
  const policy = routeOf(booted, "/api/router/policy")
  const loaded = await until(() => callRoute(settings), (result) => Array.isArray(result.payload.catalogue))
  assert.equal(loaded.payload.roles.l1.model, engineIds[0], "with no main model the L1 row leads with the first catalogue id")

  const written = await callRoute(policy, {
    method: "POST",
    body: { expectedRev: loaded.payload.catalogue === null ? 1 : (await callRoute(policy)).payload.policy.rev, patch: { mainModel: { provider: "deepseek-official", model: "deepseek-v4-pro", label: "DeepSeek 4.1 Pro" } } }
  })
  assert.equal(written.status, 200, JSON.stringify(written.payload))

  const after = await callRoute(settings)
  assert.equal(after.payload.roles.l1.model, "deepseek-v4-pro", "the Roles L1 row shows the policy main model")
})

test("l1 model: saving the Roles page writes policy.mainModel", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-l1-policy-put-"))
  const booted = bootPlugin(dataDir, { fetchImpl: engineFetch(engineIds.map((id) => ({ id, contextWindow: 262144 }))) })
  const settings = routeOf(booted, "/api/router/settings/pages")
  const policy = routeOf(booted, "/api/router/policy")
  const loaded = await until(() => callRoute(settings), (result) => Array.isArray(result.payload.catalogue))
  const doc = loaded.payload
  const changed = { ...doc.roles.l1, model: engineIds[3] }

  const saved = await callRoute(settings, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { context: doc.context, roles: { ...doc.roles, l1: changed } }
  })
  assert.equal(saved.status, 200, JSON.stringify(saved.payload))
  assert.equal(saved.payload.roles.l1.model, engineIds[3], "the response carries the policy's model")

  const policyNow = (await callRoute(policy)).payload.policy
  assert.equal(policyNow.mainModel?.model, engineIds[3], "the policy main model is the L1 model")
  assert.ok(typeof policyNow.mainModel?.provider === "string" && policyNow.mainModel.provider.length > 0, "an engine id resolves to the local provider")
  assert.ok(typeof policyNow.mainModel?.label === "string" && policyNow.mainModel.label.length > 0, "the policy needs a label")

  const reread = await callRoute(settings)
  assert.equal(reread.payload.roles.l1.model, engineIds[3], "the document keeps mirroring the policy")
})

// DEC-34-13: the Overview's role sentence and the Roles page's L1 block read
// the SAME document through two routes. The Overview's read path is the overview
// projection, so it must carry the same (mirrored) document the Roles route
// serves, and a save from the Overview's payload must move the policy too.
test("l1 model: the Overview's projection carries the same document the Roles page serves", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-l1-overview-"))
  const booted = bootPlugin(dataDir, { fetchImpl: engineFetch(engineIds.map((id) => ({ id, contextWindow: 262144 }))) })
  const settings = routeOf(booted, "/api/router/settings/pages")
  const policy = routeOf(booted, "/api/router/policy")
  const overview = routeOf(booted, "/api/router/overview")
  const loaded = await until(() => callRoute(settings), (result) => Array.isArray(result.payload.catalogue))
  const doc = loaded.payload

  // The exact body the Overview's role chip sends: the document it loaded, with
  // roles.l1.model changed and the loaded rev in If-Match.
  const saved = await callRoute(settings, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: {
      expectedRev: doc.rev,
      context: doc.context,
      roles: { ...doc.roles, l1: { ...doc.roles.l1, model: engineIds[3] } }
    }
  })
  assert.equal(saved.status, 200, JSON.stringify(saved.payload))
  assert.equal(saved.payload.roles.l1.model, engineIds[3])

  const policyNow = (await callRoute(policy)).payload.policy
  assert.equal(policyNow.mainModel?.model, engineIds[3], "the host mirrors roles.l1.model to policy.mainModel")

  const shown = (await callRoute(overview)).payload
  assert.ok(shown.settings !== null, "the Overview projection carries the settings document")
  assert.equal(shown.settings.roles.l1.model, engineIds[3], "the Overview shows the same L1 model")
  const reread = (await callRoute(settings)).payload
  assert.deepEqual(shown.settings.roles, reread.roles, "byte-identical roles to the Roles page's read")
  assert.equal(shown.engine.label, "oMLX", "the local-engine line names the running adapter")
})

test("l1 model: an id no catalogue knows is refused and the policy is untouched", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-l1-policy-bad-"))
  const booted = bootPlugin(dataDir, { fetchImpl: engineFetch(engineIds.map((id) => ({ id, contextWindow: 262144 }))) })
  const settings = routeOf(booted, "/api/router/settings/pages")
  const policy = routeOf(booted, "/api/router/policy")
  const loaded = await until(() => callRoute(settings), (result) => Array.isArray(result.payload.catalogue))
  const doc = loaded.payload
  // The store's catalogue rule refuses the id before it can reach the policy;
  // either way the policy must never take an unresolvable model.
  const saved = await callRoute(settings, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { context: doc.context, roles: { ...doc.roles, l1: { ...doc.roles.l1, model: "no-such-model" } } }
  })
  assert.equal(saved.status, 400, JSON.stringify(saved.payload))
  assert.equal(saved.payload.error?.field, "roles.l1.model")
  const policyNow = (await callRoute(policy)).payload.policy
  assert.equal(policyNow.mainModel, null, "the policy never takes an unresolvable id")
  const reread = await callRoute(settings)
  assert.equal(reread.payload.roles.l1.model, engineIds[0], "the document is untouched")
})

test("l1 model: a 409 hands the page a current document that already mirrors the policy", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-l1-policy-409-"))
  const booted = bootPlugin(dataDir, { fetchImpl: engineFetch(engineIds.map((id) => ({ id, contextWindow: 262144 }))) })
  const settings = routeOf(booted, "/api/router/settings/pages")
  const policy = routeOf(booted, "/api/router/policy")
  const loaded = await until(() => callRoute(settings), (result) => Array.isArray(result.payload.catalogue))
  const doc = loaded.payload
  // The Overview sets the main model, another tab saves (rev 1 -> 2), and this
  // page still holds rev 1.
  const setMain = await callRoute(policy, {
    method: "POST",
    body: { expectedRev: (await callRoute(policy)).payload.policy.rev, patch: { mainModel: { provider: "deepseek-official", model: "deepseek-v4-pro", label: "DeepSeek 4.1 Pro" } } }
  })
  assert.equal(setMain.status, 200)
  const first = await callRoute(settings, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { context: doc.context, roles: { ...doc.roles, l2: { ...doc.roles.l2, floorTps: 46 } } }
  })
  assert.equal(first.status, 200, JSON.stringify(first.payload))
  const stale = await callRoute(settings, {
    method: "PUT",
    headers: { "if-match": String(doc.rev) },
    body: { context: doc.context, roles: doc.roles }
  })
  assert.equal(stale.status, 409, JSON.stringify(stale.payload))
  assert.equal(stale.payload.current.roles.l1.model, "deepseek-v4-pro", "the adopted document must already show the policy model")
})
