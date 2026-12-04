// Independent Run 35 verification harness (v35-verify).
// Boots the SHIPPED plugin entry (packages/plugin/lib/index.js) with a stub
// cordis context. It reuses no test fixture: the ctx/hook/route shapes are
// written here from the DSH service contract cited in analysis.md.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"

const REPO = "/Users/erik/DEV/dsh-local-router"
export const { apply } = await import(pathToFileURL(path.join(REPO, "packages/plugin/lib/index.js")).href)
export const { defaultSettings, DEFAULT_TOOLS, PRUNE_MODES, PRUNE_TRIGGERS } = await import(
  pathToFileURL(path.join(REPO, "packages/plugin/lib/settings-store.js")).href
)

// The live global view this host advertises: the page's real ids plus a few
// unrelated global tools a DSH install also registers. code_run/list_tools are
// deliberately ABSENT: DSH registers neither (analysis.md 2).
export const LIVE_GLOBAL_NAMES = [
  ...DEFAULT_TOOLS,
  "mcp__paper__get_basic_info",
  "mcp__effect-ui-devtools__list_sessions",
  "team_task_create",
  "agent_teams"
]

export const snapshot = {
  fetchedAt: "2026-12-04T14:00:00.000Z",
  source: "http://127.0.0.1:11238",
  observedTps: 64.5,
  observedTpsSource: "live",
  headroomRatio: 0.6,
  pressureLevel: "ok",
  residentModels: ["Qwen4-35B-A3B-oQ4e-mtp"],
  preferredModel: "Qwen4-35B-A3B-oQ4e-mtp",
  stats: { avgGenerationTps: 42.5, avgPrefillTps: 120.5, totalRequests: 10, totalCachedTokens: 200, cacheEfficiency: 20, uptimeSeconds: 3600 },
  activity: { activeRequests: 0, waitingRequests: 0, memoryUsedBytes: 40, memoryMaxBytes: 100 },
  device: { chipName: "Apple M3 Ultra", memoryGb: 512, gpuCores: 80 }
}

/**
 * Boot the shipped plugin.
 * options.llmStream  async generator factory (request) => AsyncIterable
 * options.liveNames  restrictable global tool names (default LIVE_GLOBAL_NAMES)
 * options.config     extra plugin config merged last
 */
export const bootHost = (dataDir, options = {}) => {
  const hooks = []
  const routes = []
  const warnings = []
  const infos = []
  const tools = []
  const effects = []
  const restrictCalls = []
  const liveNames = new Set(options.liveNames ?? LIVE_GLOBAL_NAMES)
  const webCtx = {
    effect: (cb) => { try { cb() } catch {} },
    webServer: { register: (route) => routes.push(route) },
    get: () => undefined
  }
  const ctx = {
    tools: {
      register: (definition) => tools.push(definition),
      view: () => ({
        restrictableNames: new Set(liveNames),
        knownNames: new Set(liveNames),
        visible: new Map()
      })
    },
    agents: { get: () => undefined, turnBoundaryOf: () => ({ lastTurn: 1 }) },
    on: (event, handler) => hooks.push({ event, handler }),
    effect: (callback, label) => { effects.push({ label }); try { callback() } catch {} },
    logger: { warn: (m) => warnings.push(String(m)), info: (m) => infos.push(String(m)), error: (m) => warnings.push("ERROR: " + String(m)) },
    llm: {
      registerAdapter: () => {},
      listProviders: async () => (options.llmProviders ?? []),
      listModels: async () => (options.llmModels ?? []),
      ...(options.llmStream === null ? {} : { stream: options.llmStream ?? (async function* () { yield { type: "text-delta", text: "CONDENSED" } }) })
    },
    inject: (_names, callback) => callback(webCtx)
  }
  apply(ctx, {
    telemetry: async () => snapshot,
    telemetrySnapshot: snapshot,
    poll: false,
    now: () => new Date("2026-12-04T14:00:00.000Z"),
    dataDir,
    newId: () => "row-" + Math.random().toString(36).slice(2, 8),
    ...(options.config ?? {})
  })
  return { ctx, hooks, routes, warnings, infos, tools, effects, restrictCalls, liveNames }
}

export const hookOf = (hooks, event) => hooks.find((h) => h.event === event)

export const invokeRoute = async (route, request = {}) => {
  const req = {
    method: request.method ?? "GET",
    url: route.path,
    headers: request.headers ?? {},
    ...(request.body !== undefined ? { body: request.body } : {})
  }
  let status = 0
  let payload
  const res = {
    writeHead: (code, headers) => { status = code },
    end: (text) => { try { payload = text === undefined ? undefined : JSON.parse(text) } catch { payload = text } }
  }
  await route.handler(req, res)
  return { status, payload }
}

export const settingsRoute = (routes) => routes.find((r) => r.path === "/api/router/settings/pages")

export const tempDir = (label) => fs.mkdtempSync(path.join(os.tmpdir(), "v35-" + label + "-"))

export const writeDocument = (dir, document) => {
  fs.writeFileSync(path.join(dir, "settings-pages.json"), JSON.stringify(document, null, 2))
  return dir
}

export const readOnDisk = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "settings-pages.json"), "utf8"))

export const subagentExec = (body, callId = "call-v35") => ({
  name: "read",
  callId,
  agent: {
    session: { id: "child-session-v35", header: { origin: "subagent", parentSession: "main-session" } },
    model: { current: () => ({ provider: "deepseek-official", model: "child-v35-model" }) }
  }
})

export const mainExec = (body, callId = "call-main") => ({
  name: "read",
  callId,
  agent: { session: { id: "main-session-v35", header: { origin: "main" } } }
})

export const textResult = (text) => ({ content: [{ type: "text", text }] })

export const acceptingNext = async () => ({ kind: "accept" })

export const bodyText = (decision) =>
  decision?.content?.filter((b) => b && b.type === "text").map((b) => b.text).join("\n") ?? null

export const settle = (ms = 40) => new Promise((r) => setTimeout(r, ms))
