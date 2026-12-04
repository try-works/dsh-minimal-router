// Run 35 FINAL independent confirmation harness (v35-final).
//
// Boots the SHIPPED host entry (packages/plugin/lib/index.js) in-process through
// a stub cordis context. Two rules:
//   - every settings document under test is a COPY in a fresh temp dataDir;
//   - the real ~/.dsh/storages/dsh-local-router/settings-pages.json is only read
//     (sha256 before/after), never written.
// I did not write any code under review; this harness was written for this pass.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createHash } from "node:crypto"
import { pathToFileURL } from "node:url"

export const REPO = "/Users/erik/DEV/dsh-local-router"
export const REAL = path.join(os.homedir(), ".dsh", "storages", "dsh-local-router", "settings-pages.json")
export const OUT = path.join(REPO, "runs", "35-context-wiring", "recheck", "out-final")

const entry = await import(pathToFileURL(path.join(REPO, "packages/plugin/lib/index.js")).href)
export const apply = entry.apply

// The inherited-global view a child of this profile sees today: the 11 page ids,
// skill/ask_user_question, the Paper and Effect UI DevTools MCP servers, and the
// agent-team tools. run_code is PTC transport and is not restrictable.
export const INHERITED = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "skill", "ask_user_question",
  "mcp__paper__get_basic_info", "mcp__paper__create_artboard", "mcp__paper__write_html",
  "mcp__effect-ui-devtools__list_sessions", "mcp__effect-ui-devtools__get_state",
  "team_task_create", "team_task_update", "team_task_list", "agent_teams"
]

export const DEFAULT_TOOLS = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "skill", "ask_user_question"
]

export const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex")
export const fileOf = (dir) => path.join(dir, "settings-pages.json")
export const readOnDisk = (dir) => JSON.parse(fs.readFileSync(fileOf(dir), "utf8"))
export const putCopy = (dir, document) => fs.writeFileSync(fileOf(dir), JSON.stringify(document, null, 2))
export const freshDir = (label) => fs.mkdtempSync(path.join(os.tmpdir(), "v35-final-" + label + "-"))
export const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Boot the shipped plugin against one temp dataDir. */
export const boot = (dataDir, options = {}) => {
  const hooks = []
  const routes = []
  const warnings = []
  const restrictCalls = []
  const registered = []
  const inherited = new Set(options.inherited ?? INHERITED)

  const webCtx = {
    effect: (cb) => { try { cb() } catch {} },
    webServer: { register: (route) => routes.push(route) },
    get: () => undefined
  }
  const ctx = {
    tools: {
      register: (definition) => registered.push(definition),
      view: () => ({
        restrictableNames: new Set(inherited),
        knownNames: new Set(inherited),
        visible: new Map()
      })
    },
    agents: { get: () => undefined, turnBoundaryOf: () => ({ lastTurn: 3 }) },
    on: (event, handler) => hooks.push({ event, handler }),
    effect: (cb) => { try { cb() } catch {} },
    logger: {
      warn: (message) => warnings.push(String(message)),
      info: () => {},
      error: (message) => warnings.push("ERROR: " + String(message))
    },
    llm: {
      registerAdapter: () => {},
      listProviders: async () => [],
      listModels: async () => [],
      ...(options.llm ?? {})
    },
    inject: (_names, callback) => callback(webCtx)
  }
  apply(ctx, {
    poll: false,
    telemetry: async () => null,
    telemetrySnapshot: null,
    now: () => new Date("2026-12-04T16:45:00.000Z"),
    dataDir,
    newId: () => "row-final",
    toolResultsWriter: () => {},
    ...(options.config ?? {})
  })
  return { hooks, routes, warnings, restrictCalls, registered, inherited }
}

/** Fire the real agent/created handler for a synthetic subagent child. */
export const spawnChild = async (host) => {
  const agent = {
    session: { id: "final-child", header: { origin: "subagent", parentSession: "final-parent" } },
    ctx: {
      tools: {
        restrict: (argument) => host.restrictCalls.push(argument?.allow ?? null),
        view: () => ({ restrictableNames: new Set(host.inherited) })
      }
    }
  }
  const hook = host.hooks.find((entry) => entry.event === "agent/created")
  if (hook === undefined) throw new Error("agent/created hook missing")
  await hook.handler({ agent })
  return host.restrictCalls
}

/** GET the real settings route, exactly as the host mounts it. */
export const getSettings = async (host) => {
  const route = host.routes.find((entry) => entry.path === "/api/router/settings/pages")
  if (route === undefined) throw new Error("settings route missing")
  let status = 0
  let payload
  await route.handler(
    { method: "GET", url: route.path, headers: {} },
    {
      writeHead: (code) => { status = code },
      end: (text) => {
        try { payload = text === undefined ? undefined : JSON.parse(text) } catch { payload = text }
      }
    }
  )
  return { status, payload }
}

export const save = (name, value) => {
  fs.mkdirSync(OUT, { recursive: true })
  const file = path.join(OUT, name)
  fs.writeFileSync(file, JSON.stringify(value, null, 2))
  return file
}
