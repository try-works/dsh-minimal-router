// Run 35 SECOND independent verification harness (v35-recheck).
//
// Boots the SHIPPED plugin entry (packages/plugin/lib/index.js) through a stub
// cordis context so the real apply()/hooks/routes run. The ctx shape is written
// from the plugin's own boot contract (ctx.tools.register/view, ctx.on,
// ctx.inject(["webServer"]), ctx.llm, ctx.agents, ctx.logger) - not from the
// author's tests and not from the first verifier's scripts. No network.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createHash } from "node:crypto"
import { pathToFileURL } from "node:url"

export const REPO = "/Users/erik/DEV/dsh-local-router"
export const REAL_SETTINGS = path.join(os.homedir(), ".dsh", "storages", "dsh-local-router", "settings-pages.json")
export const OUT = path.join(REPO, "runs", "35-context-wiring", "recheck", "out")

const mod = await import(pathToFileURL(path.join(REPO, "packages/plugin/lib/index.js")).href)
export const apply = mod.apply

// A realistic inherited-global view: the page's real ids, the skill/ask tools
// the repair says a child must keep, MCP tools (Paper + DevTools as installed in
// this profile) and the agent-team tools. run_code is the PTC transport and is
// NOT a restrictable inherited global (the plugin's own comment, index.js:1596).
export const DEFAULT_GLOBAL_NAMES = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "skill", "ask_user_question",
  "mcp__paper__get_basic_info", "mcp__paper__create_artboard", "mcp__paper__write_html",
  "mcp__effect-ui-devtools__list_sessions", "mcp__effect-ui-devtools__get_state",
  "team_task_create", "team_task_update", "team_task_list", "agent_teams"
]

export const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex")
export const statMtime = (file) => fs.statSync(file).mtime.toISOString()
export const tempDir = (label) => fs.mkdtempSync(path.join(os.tmpdir(), "v35-recheck-" + label + "-"))
export const readOnDisk = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "settings-pages.json"), "utf8"))
export const writeDocument = (dir, document) => {
  fs.writeFileSync(path.join(dir, "settings-pages.json"), JSON.stringify(document, null, 2))
  return dir
}
export const deepEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Boot the shipped plugin.
 * options.globalNames  restrictable names of the host's global view
 * options.childNames   restrictable names of the created child's view (default: global)
 * options.llm          overrides for ctx.llm (a "stream" makes the summariser available)
 */
export const bootHost = (dataDir, options = {}) => {
  const hooks = []
  const routes = []
  const warnings = []
  const infos = []
  const registeredTools = []
  const restrictCalls = []
  const auditRows = []
  const globalNames = new Set(options.globalNames ?? DEFAULT_GLOBAL_NAMES)
  const childNames = new Set(options.childNames ?? globalNames)
  const webCtx = {
    effect: (cb) => { try { cb() } catch {} },
    webServer: { register: (route) => routes.push(route) },
    get: () => undefined
  }
  const ctx = {
    tools: {
      register: (definition) => registeredTools.push(definition),
      view: () => ({ restrictableNames: new Set(globalNames), knownNames: new Set(globalNames), visible: new Map() })
    },
    agents: { get: () => undefined, turnBoundaryOf: () => ({ lastTurn: 7 }) },
    on: (event, handler) => hooks.push({ event, handler }),
    effect: (cb) => { try { cb() } catch {} },
    logger: {
      warn: (m) => warnings.push(String(m)),
      info: (m) => infos.push(String(m)),
      error: (m) => warnings.push("ERROR: " + String(m))
    },
    llm: {
      registerAdapter: () => {},
      listProviders: async () => [],
      listModels: async () => [],
      ...(options.llm ?? {})
    },
    inject: (_names, cb) => cb(webCtx)
  }
  apply(ctx, {
    telemetry: async () => null,
    telemetrySnapshot: null,
    poll: false,
    now: () => new Date("2026-12-04T16:00:00.000Z"),
    dataDir,
    newId: () => "row-" + Math.random().toString(36).slice(2, 10),
    toolResultsWriter: (row) => auditRows.push(row),
    ...(options.config ?? {})
  })
  return { hooks, routes, warnings, infos, registeredTools, restrictCalls, auditRows, globalNames, childNames }
}

export const hookOf = (host, event) => host.hooks.find((h) => h.event === event)

/** Fire the real agent/created handler for a subagent; returns its restrict calls. */
export const createSubagent = async (host, viewNames = host.childNames, sessionId = "child-session-recheck") => {
  const before = host.restrictCalls.length
  const agent = {
    session: { id: sessionId, header: { origin: "subagent", parentSession: "main-session" } },
    ctx: {
      tools: {
        restrict: (argument) => host.restrictCalls.push({ sessionId, allow: argument?.allow }),
        view: () => ({ restrictableNames: new Set(viewNames) })
      }
    }
  }
  const handler = hookOf(host, "agent/created")
  const returned = await handler.handler({ agent })
  return { returned, calls: host.restrictCalls.slice(before) }
}

/** Run one subagent tool result through the real tools/post-execute handler. */
export const runSubagentResult = async (host, body, options = {}) => {
  const handler = hookOf(host, "tools/post-execute")
  const exec = {
    name: options.tool ?? "read",
    callId: options.callId ?? "call-recheck",
    agent: {
      session: { id: options.sessionId ?? "child-session-recheck", header: { origin: "subagent", parentSession: "main-session" } },
      model: { current: () => ({ provider: "deepseek-official", model: "child-recheck-model" }) }
    }
  }
  const result = { content: [{ type: "text", text: body }] }
  const decision = await handler.handler(exec, result, async () => ({ kind: "accept" }))
  const seen = Array.isArray(decision?.content)
    ? decision.content.filter((b) => b && b.type === "text").map((b) => b.text).join("\n")
    : null
  return { decision, seen, replaced: seen !== null }
}

/** GET the real /api/router/settings/pages route (connection service absent). */
export const getSettings = async (host) => {
  const route = host.routes.find((r) => r.path === "/api/router/settings/pages")
  if (route === undefined) throw new Error("settings route not mounted")
  let status = 0
  let payload
  const req = { method: "GET", url: route.path, headers: {} }
  const res = {
    writeHead: (code) => { status = code },
    end: (text) => { try { payload = text === undefined ? undefined : JSON.parse(text) } catch { payload = text } }
  }
  await route.handler(req, res)
  return { status, payload }
}

export const saveJson = (name, value) => {
  fs.mkdirSync(OUT, { recursive: true })
  const file = path.join(OUT, name)
  fs.writeFileSync(file, JSON.stringify(value, null, 2))
  return file
}

export const report = (section, checks) => {
  const rows = checks.map((c) => ({ ...c, pass: c.pass === true }))
  const allPass = rows.every((r) => r.pass)
  return { section, allPass, rows }
}
