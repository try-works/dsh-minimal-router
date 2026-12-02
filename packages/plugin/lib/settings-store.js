// @dsh-local-router/plugin — Router Settings document (Run 25, spec boards 13/14).
//
// Plain JS because the host runtime is plain JS (lib/*.js). The typed mirror of
// the contract lives in packages/domain/src/context-settings.ts and roles.ts.
//
// Run 25 repair (review B3/B6): the runtime is a *strict whole-document*
// validator, not a validator of the two rules it happened to carry. It refuses
// everything the typed schema refuses - unknown keys (closed structs), a missing
// role, an advisor parent other than l1, a fallback that is not a non-empty
// string, and a context fragment without prune - and returns the same
// { ok:false, invalid:true, field, message } shape the page marks. A document
// that reaches the store is therefore always loadable by the typed side.
//
// It also owns the two pure helpers the host needs:
//   loadSettingsOr(file, readFile) - boot persistence, defaults on absent,
//     corrupt or invalid bytes (review B2: nothing loaded the saved document).
//   budgetFromContext(context)     - the context.prune -> tool-result pruner
//     budget adapter, so the saved document is consumed rather than dead.

import { readFileSync } from "node:fs"

export const DEFAULT_TOOLS = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "code_run", "list_tools"
]

export const PRUNE_MODES = ["reference", "summary", "off"]
export const PRUNE_TRIGGERS = ["auto", "always", "off"]
export const IDENTIFIER_MODES = ["index", "drop"]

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

export const ROLE_IDS = ["l1", "l2", "l3", "advisor"]
const alwaysOn = (role) => role === "l1" || role === "l2"
const validFloor = (value) => Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= 100

// --- shape helpers ---
// Every helper pushes { field, message } with the field path the page marks, so
// callers never have to translate a nested path.

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)
const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0

const KEYS = {
  document: ["context", "roles", "rev"],
  context: ["toolSubset", "prune", "lazySummary"],
  toolSubset: ["enabled", "tools"],
  prune: ["enabled", "mode", "trigger", "trimAbove", "keepHead", "keepTail", "spill"],
  lazySummary: ["enabled", "model", "reserve", "perResult", "identifiers"],
  roles: ["l1", "l2", "l3", "advisor"],
  role: ["model", "fallbacks", "enabled", "floorTps"],
  advisor: ["model", "fallbacks", "enabled", "floorTps", "parent"]
}

const push = (issues, field, message) => {
  issues.push({ field, message })
}

/** A closed record: unknown keys are refused, not carried into the document. */
const closedRecord = (value, field, allowed, issues) => {
  if (!isRecord(value)) {
    if (field.length > 0) push(issues, field, "must be an object")
    else push(issues, "document", "must be an object")
    return null
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) push(issues, field.length > 0 ? field + "." + key : key, "unknown field")
  }
  return value
}

const booleanField = (value, field, issues) => {
  if (typeof value !== "boolean") push(issues, field, "must be true or false")
}

const numberField = (value, field, issues) => {
  if (typeof value !== "number" || !Number.isFinite(value)) push(issues, field, "must be a number")
}

const stringField = (value, field, issues) => {
  if (typeof value !== "string") push(issues, field, "must be a string")
}

const literalField = (value, field, allowed, issues) => {
  if (!allowed.includes(value)) push(issues, field, "must be one of " + allowed.join(", "))
}

const stringListField = (value, field, itemMessage, issues) => {
  if (!Array.isArray(value)) {
    push(issues, field, "must be a list")
    return
  }
  value.forEach((item, index) => {
    if (!isNonEmptyString(item)) push(issues, field + "." + index, itemMessage)
  })
}

export const validateContextShape = (context, issues = []) => {
  const section = closedRecord(context, "context", KEYS.context, issues)
  if (section === null) return issues
  const toolSubset = closedRecord(section.toolSubset, "context.toolSubset", KEYS.toolSubset, issues)
  if (toolSubset !== null) {
    booleanField(toolSubset.enabled, "context.toolSubset.enabled", issues)
    stringListField(toolSubset.tools, "context.toolSubset.tools", "must be a tool name", issues)
  }
  const prune = closedRecord(section.prune, "context.prune", KEYS.prune, issues)
  if (prune !== null) {
    booleanField(prune.enabled, "context.prune.enabled", issues)
    literalField(prune.mode, "context.prune.mode", PRUNE_MODES, issues)
    literalField(prune.trigger, "context.prune.trigger", PRUNE_TRIGGERS, issues)
    numberField(prune.trimAbove, "context.prune.trimAbove", issues)
    numberField(prune.keepHead, "context.prune.keepHead", issues)
    numberField(prune.keepTail, "context.prune.keepTail", issues)
    booleanField(prune.spill, "context.prune.spill", issues)
  }
  const lazySummary = closedRecord(section.lazySummary, "context.lazySummary", KEYS.lazySummary, issues)
  if (lazySummary !== null) {
    booleanField(lazySummary.enabled, "context.lazySummary.enabled", issues)
    stringField(lazySummary.model, "context.lazySummary.model", issues)
    numberField(lazySummary.reserve, "context.lazySummary.reserve", issues)
    numberField(lazySummary.perResult, "context.lazySummary.perResult", issues)
    literalField(lazySummary.identifiers, "context.lazySummary.identifiers", IDENTIFIER_MODES, issues)
  }
  return issues
}

export const validateRolesShape = (roles, issues = []) => {
  const section = closedRecord(roles, "roles", KEYS.roles, issues)
  if (section === null) return issues
  for (const role of ROLE_IDS) {
    if (section[role] === undefined) {
      push(issues, "roles." + role, "role is required")
      continue
    }
    const settings = closedRecord(section[role], "roles." + role, role === "advisor" ? KEYS.advisor : KEYS.role, issues)
    if (settings === null) continue
    stringField(settings.model, "roles." + role + ".model", issues)
    stringListField(settings.fallbacks, "roles." + role + ".fallbacks", "must be a model id", issues)
    booleanField(settings.enabled, "roles." + role + ".enabled", issues)
    numberField(settings.floorTps, "roles." + role + ".floorTps", issues)
    if (role === "advisor" && settings.parent !== "l1") {
      push(issues, "roles.advisor.parent", "advisor parent must be l1")
    }
  }
  return issues
}

/**
 * The whole document, shape first and rules second. A shape issue returns before
 * any semantic rule reads the fragment, so a missing prune is a named 400 and
 * never a TypeError. Issue fields are absolute (context./roles. prefixed).
 */
export const validateDocument = (document) => {
  const issues = []
  const root = closedRecord(document, "", KEYS.document, issues)
  if (root === null) return issues
  validateContextShape(root.context, issues)
  validateRolesShape(root.roles, issues)
  if (!Number.isInteger(root.rev) || root.rev < 1) push(issues, "rev", "must be a whole number")
  if (issues.length > 0) return issues
  for (const issue of validateContext(root.context)) issues.push({ field: "context." + issue.field, message: issue.message })
  for (const issue of validateRoles(root.roles)) issues.push({ field: "roles." + issue.field, message: issue.message })
  return issues
}

// --- semantic rules (unchanged; callers reach them through validateDocument) --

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

// --- boot persistence --------------------------------------------------------

/**
 * The document on disk, or the defaults. A stored document that the schema
 * refuses is treated exactly like corrupt bytes: this release never boots on a
 * document the page could not load. The reader is injected so the fallbacks are
 * unit-testable without touching the filesystem.
 */
export const loadSettingsOr = (file, readFile = (target) => readFileSync(target, "utf8")) => {
  try {
    const parsed = JSON.parse(readFile(file))
    return validateDocument(parsed).length === 0 ? parsed : defaultSettings()
  } catch {
    return defaultSettings()
  }
}

// --- context fragment -> pruner budget --------------------------------------

/**
 * Map context.prune to the fields resolveBudget() consumes. Returns null when
 * the fragment cannot supply a whole budget, and the host then keeps its
 * config.prune path. spill is carried through because it decides whether
 * reference mode can honestly retain a body.
 */
export const budgetFromContext = (context) => {
  if (!isRecord(context) || !isRecord(context.prune)) return null
  const { trimAbove, keepHead, keepTail, spill } = context.prune
  if (!Number.isInteger(trimAbove) || trimAbove <= 0) return null
  if (!Number.isInteger(keepHead) || keepHead < 0) return null
  if (!Number.isInteger(keepTail) || keepTail < 0) return null
  if (typeof spill !== "boolean") return null
  return { maxChars: trimAbove, headChars: keepHead, tailChars: keepTail, spill }
}

// --- store -------------------------------------------------------------------

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export const createSettingsStore = (initial) => {
  let state = initial
  return {
    get: () => state,
    write: (patch, expectedRev) => {
      if (state.rev !== expectedRev) return { ok: false, conflict: true, current: state }
      if (!isRecord(patch)) {
        return { ok: false, invalid: true, field: "body", message: "body must be an object" }
      }
      const unknown = Object.keys(patch).find((key) => key !== "context" && key !== "roles")
      if (unknown !== undefined) {
        return { ok: false, invalid: true, field: unknown, message: "unknown field" }
      }
      const next = {
        context: patch.context !== undefined ? patch.context : state.context,
        roles: patch.roles !== undefined ? patch.roles : state.roles
      }
      const issue = validateDocument({ context: next.context, roles: next.roles, rev: state.rev })[0]
      if (issue !== undefined) {
        return { ok: false, invalid: true, field: issue.field, message: issue.message }
      }
      if (same(next.context, state.context) && same(next.roles, state.roles)) return { ok: true, settings: state }
      state = { context: next.context, roles: next.roles, rev: state.rev + 1 }
      return { ok: true, settings: state }
    }
  }
}
