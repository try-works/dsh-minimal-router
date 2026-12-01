// @dsh-local-router/plugin — Router Settings document (Run 25, spec boards 13/14).
//
// Plain JS because the host runtime is plain JS (lib/*.js). The typed mirror of
// these rules lives in packages/domain/src/context-settings.ts and roles.ts; the
// tests on both sides assert the same numbers so the two cannot drift apart
// silently: defaults 20000/10000/4000, eleven tools, floors 35/45/40/30.

export const DEFAULT_TOOLS = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "code_run", "list_tools"
]

const roleModels = (model, fallbacks, enabled, floorTps) => ({ model, fallbacks: [...fallbacks], enabled, floorTps })

export const defaultSettings = () => ({
  context: {
    toolSubset: { enabled: true, tools: [...DEFAULT_TOOLS] },
    prune: { enabled: true, mode: "reference", trigger: "auto", trimAbove: 20000, keepHead: 10000, keepTail: 4000, spill: true },
    lazySummary: { enabled: true, model: "agent", reserve: 4096, perResult: 1, identifiers: "index" }
  },
  roles: {
    l1: roleModels("deepseek-flash", ["deepseek-v4-pro", "flash-next"], true, 35),
    l2: roleModels("flash-next", ["deepseek-flash"], true, 45),
    l3: roleModels("flash-next", [], true, 40),
    advisor: { ...roleModels("deepseek-v4-pro", [], false, 30), parent: "l1" }
  },
  rev: 1
})

const ROLE_IDS = ["l1", "l2", "l3", "advisor"]
const alwaysOn = (role) => role === "l1" || role === "l2"
const validFloor = (value) => Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= 100

export const validateContext = (context, windowTokens) => {
  const issues = []
  const { prune, toolSubset, lazySummary } = context
  if (prune.keepHead + prune.keepTail > prune.trimAbove) {
    issues.push({ field: "prune.keepTail", message: "head + tail exceed trim above" })
  }
  if (toolSubset.enabled && toolSubset.tools.length === 0) {
    issues.push({ field: "toolSubset.tools", message: "choose at least one tool" })
  }
  if (typeof windowTokens === "number" && lazySummary.reserve > windowTokens / 4) {
    issues.push({ field: "lazySummary.reserve", message: "reserve exceeds a quarter of the window" })
  }
  if (lazySummary.perResult < 1) {
    issues.push({ field: "lazySummary.perResult", message: "at least one per turn" })
  }
  return issues
}

export const validateRoles = (roles, catalogue) => {
  const issues = []
  for (const role of ROLE_IDS) {
    const settings = roles[role]
    if (settings === undefined) continue
    const seen = new Set([settings.model])
    settings.fallbacks.forEach((model, index) => {
      if (seen.has(model)) {
        issues.push({ field: role + ".fallbacks." + String(index), message: "already in this chain" })
        return
      }
      seen.add(model)
    })
    if (!validFloor(settings.floorTps)) {
      issues.push({ field: role + ".floorTps", message: "floor must be 0-100 tps" })
    }
    if (alwaysOn(role) && settings.enabled !== true) {
      issues.push({ field: role + ".enabled", message: "L1 and L2 are always on" })
    }
    if (Array.isArray(catalogue)) {
      for (const model of [settings.model, ...settings.fallbacks]) {
        if (!catalogue.includes(model)) {
          issues.push({ field: role + ".model", message: "not in the catalogue" })
          break
        }
      }
    }
  }
  return issues
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export const createSettingsStore = (initial) => {
  let state = initial
  return {
    get: () => state,
    write: (patch, expectedRev) => {
      if (state.rev !== expectedRev) return { ok: false, conflict: true, current: state }
      const next = {
        context: patch !== null && typeof patch === "object" && patch.context !== undefined ? patch.context : state.context,
        roles: patch !== null && typeof patch === "object" && patch.roles !== undefined ? patch.roles : state.roles
      }
      const contextIssue = validateContext(next.context)[0]
      if (contextIssue !== undefined) {
        return { ok: false, invalid: true, field: "context." + contextIssue.field, message: contextIssue.message }
      }
      const roleIssue = validateRoles(next.roles)[0]
      if (roleIssue !== undefined) {
        return { ok: false, invalid: true, field: "roles." + roleIssue.field, message: roleIssue.message }
      }
      if (same(next.context, state.context) && same(next.roles, state.roles)) return { ok: true, settings: state }
      state = { context: next.context, roles: next.roles, rev: state.rev + 1 }
      return { ok: true, settings: state }
    }
  }
}
