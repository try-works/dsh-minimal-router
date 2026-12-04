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
    advisor: { ...roleModels("deepseek-v4-pro", [], true, 30), parent: "l1" }
  },
  rev: 1,
  // Host-derived, read-only: the model window the Settings page may rely on.
  // null means the host does not know it, so the reserve cap cannot be applied.
  windowTokens: null,
  // Host-derived, read-only: the engine's model catalogue. null means the host
  // does not know it (engine unreachable), so the membership rule is skipped
  // and the page shows the catalogue-stale state instead of a stale list.
  catalogue: null
})

export const ROLE_IDS = ["l1", "l2", "l3", "advisor"]
const alwaysOn = (role) => role === "l1" || role === "l2" || role === "advisor"

// Erik (2026-12-03): L1, L2 and the Advisor cannot be off, and the page has no
// switch to say so. An older document that stored "enabled: false" is repaired
// on read and on write instead of being refused, which would leave the page
// permanently unsaveable with no control to fix it.
export const normaliseAlwaysOnRoles = (roles) => {
  if (roles === null || typeof roles !== "object" || Array.isArray(roles)) return roles
  const next = { ...roles }
  for (const role of ["l1", "l2", "advisor"]) {
    const entry = next[role]
    if (entry !== null && typeof entry === "object" && !Array.isArray(entry) && entry.enabled !== true) {
      next[role] = { ...entry, enabled: true }
    }
  }
  return next
}
const validFloor = (value) => Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= 100

// Run 36 (R-36-09, DEC-36-13): DSH's subagent.maxDepth is the source of truth
// for the Assistants switch. depth >= 2 allows the depth-2 child (L3); 1 does
// not. roles.l3.enabled is a mirror kept in step on read and on write.
export const l3EnabledFromMaxDepth = (maxDepth) => Number.isInteger(maxDepth) && maxDepth >= 2
export const maxDepthFromL3Enabled = (enabled) => (enabled === true ? 2 : 1)

// --- shape helpers ---
// Every helper pushes { field, message } with the field path the page marks, so
// callers never have to translate a nested path.

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)
const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0

const KEYS = {
  document: ["context", "roles", "rev", "windowTokens", "catalogue"],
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
export const validateDocument = (document, windowTokens, catalogue) => {
  const issues = []
  const root = closedRecord(document, "", KEYS.document, issues)
  if (root === null) return issues
  validateContextShape(root.context, issues)
  validateRolesShape(root.roles, issues)
  if (!Number.isInteger(root.rev) || root.rev < 1) push(issues, "rev", "must be a whole number")
  // windowTokens is the only host-derived field: it must be absent or null, or a
  // positive whole number. A stored number is never trusted (the loader nulls it).
  if (root.windowTokens !== undefined && root.windowTokens !== null && (!Number.isInteger(root.windowTokens) || root.windowTokens <= 0)) {
    push(issues, "windowTokens", "must be null or a positive whole number")
  }
  if (root.catalogue !== undefined && root.catalogue !== null) {
    if (!Array.isArray(root.catalogue)) {
      push(issues, "catalogue", "must be null or a list of model ids")
    } else {
      root.catalogue.forEach((id, index) => {
        if (!isNonEmptyString(id)) push(issues, "catalogue." + index, "must be a model id")
      })
    }
  }
  if (issues.length > 0) return issues
  // Both host-derived facts are only trusted when the caller supplies them; a
  // value carried in the document itself is never used to judge the document.
  const knownWindow = typeof windowTokens === "number" ? windowTokens : undefined
  const knownCatalogue = Array.isArray(catalogue) ? catalogue : undefined
  for (const issue of validateContext(root.context, knownWindow)) issues.push({ field: "context." + issue.field, message: issue.message })
  for (const issue of validateRoles(root.roles, knownCatalogue)) issues.push({ field: "roles." + issue.field, message: issue.message })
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
      issues.push({ field: role + ".enabled", message: role === "advisor" ? "the Advisor is always on" : "L1 and L2 are always on" })
    }
    if (Array.isArray(catalogue)) {
      // Run 25 verifier fix: name the entry that is actually missing. The chain
      // is [primary, ...fallbacks]; the primary is roles.<role>.model and a
      // fallback is roles.<role>.fallbacks.<index> (the page marks that row).
      const chain = [settings.model, ...settings.fallbacks]
      for (let index = 0; index < chain.length; index += 1) {
        if (!catalogue.includes(chain[index])) {
          issues.push({
            field: index === 0 ? role + ".model" : role + ".fallbacks." + String(index - 1),
            message: "not in the catalogue"
          })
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
export const loadSettingsWithSource = (file, readFile = (target) => readFileSync(target, "utf8")) => {
  try {
    const parsed = JSON.parse(readFile(file))
    // windowTokens and catalogue are host-derived and read-only: a stored value
    // (from an older host or a hand-edited file) loads as null so the current
    // telemetry / engine wins and a stale list can never be judged against.
    const normalized = { ...parsed, windowTokens: null, catalogue: null, roles: normaliseAlwaysOnRoles(parsed.roles) }
    if (validateDocument(normalized).length === 0) return { document: normalized, source: "file" }
  } catch {}
  // No usable document: the store may still derive its role chain from the live
  // catalogue once it is known (run 25 verifier root cause).
  return { document: defaultSettings(), source: "default" }
}

export const loadSettingsOr = (file, readFile) => loadSettingsWithSource(file, readFile).document

/**
 * Run 25 verifier root cause: the default role chain must derive from the LIVE
 * catalogue, never from hard-coded ids a host may not advertise. Rules:
 * l1.model is the policy main model when the catalogue has it, else the first
 * catalogue id; l2.model and l3.model are the first engine/configured-local id
 * (a child runs locally when a local model exists), else the first catalogue id;
 * the remaining ids become ordered fallbacks, two for l1 and one for l2,
 * skipping ids already used in that chain. Floors keep the designed
 * 35/45/40/30. Without a catalogue the fixed defaults are all the host has.
 */
export const defaultSettingsFor = (catalogue, options = {}) => {
  const ids = Array.isArray(catalogue) ? [...new Set(catalogue.filter((id) => isNonEmptyString(id)))] : []
  if (ids.length === 0) return defaultSettings()
  const localIds = Array.isArray(options.localIds)
    ? new Set(options.localIds.filter((id) => isNonEmptyString(id)))
    : null
  const mainModel = isNonEmptyString(options.mainModel) ? options.mainModel : null
  const l1Model = mainModel !== null && ids.includes(mainModel) ? mainModel : ids[0]
  const localModel = localIds === null ? ids[0] : ids.find((id) => localIds.has(id)) ?? ids[0]
  const nextIds = (used, count) => ids.filter((id) => !used.includes(id)).slice(0, count)
  return {
    context: defaultSettings().context,
    roles: {
      l1: roleModels(l1Model, nextIds([l1Model], 2), true, 35),
      l2: roleModels(localModel, nextIds([localModel], 1), true, 45),
      l3: roleModels(localModel, [], true, 40),
      advisor: { ...roleModels(l1Model, [], true, 30), parent: "l1" }
    },
    rev: 1,
    windowTokens: null,
    catalogue: null
  }
}

/**
 * The model window the host can honestly report: the largest context length
 * among the snapshot's resident models (the oMLX snapshot carries it as
 * model.contextLength; an engine-shaped contextWindow is accepted too). Null
 * when there is no snapshot or none of its models reports a window, because a
 * guessed window would make the reserve cap lie.
 */
export const windowTokensFromSnapshot = (snapshot) => {
  if (!isRecord(snapshot) || !Array.isArray(snapshot.models)) return null
  let window = null
  for (const model of snapshot.models) {
    if (!isRecord(model)) continue
    const candidate = Number.isInteger(model.contextLength) && model.contextLength > 0
      ? model.contextLength
      : Number.isInteger(model.contextWindow) && model.contextWindow > 0
        ? model.contextWindow
        : null
    if (candidate !== null && (window === null || candidate > window)) window = candidate
  }
  return window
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

const resolveWindowTokens = (source) => {
  const value = typeof source === "function" ? source() : source
  return Number.isInteger(value) && value > 0 ? value : null
}

const resolveCatalogue = (source) => {
  const value = typeof source === "function" ? source() : source
  if (!Array.isArray(value)) return null
  const ids = value.filter((id) => isNonEmptyString(id))
  return ids.length > 0 ? [...new Set(ids)] : null
}

export const createSettingsStore = (initial, options = {}) => {
  // Only the persisted fragments are state; windowTokens and catalogue are read
  // from the host on every read/write so a refreshed snapshot or engine catalog
  // is picked up without a restart.
  let state = { context: initial.context, roles: initial.roles, rev: initial.rev }
  // Run 25 T5: a write is committed only after the injected persist succeeded,
  // so a disk failure can never answer "Saved" (the handler used to swallow it).
  const persist = typeof options.persist === "function" ? options.persist : null
  // Run 25 verifier root cause: a fresh store (no persisted document) replaces
  // its fixed role chain with a catalogue-derived one as soon as the live
  // catalogue is known. A stored document is never re-derived.
  const deriveDefaults = typeof options.deriveDefaults === "function" ? options.deriveDefaults : null
  let pendingDerivedDefaults = options.useDerivedDefaults === true && deriveDefaults !== null
  const ensureDefaults = () => {
    if (!pendingDerivedDefaults) return
    let derived
    try {
      derived = deriveDefaults()
    } catch {
      return
    }
    // No catalogue yet: keep the fixed document and try again on the next read.
    if (derived === null || derived === undefined) return
    pendingDerivedDefaults = false
    const candidate = {
      context: derived.context,
      roles: derived.roles,
      rev: Number.isInteger(derived.rev) ? derived.rev : state.rev
    }
    if (validateDocument({ ...candidate, windowTokens: null, catalogue: null }).length > 0) return
    state = candidate
  }
  const windowTokens = () => resolveWindowTokens(options.windowTokens)
  const catalogue = () => resolveCatalogue(options.catalogue)
  const document = () => ({
    context: state.context,
    roles: normaliseAlwaysOnRoles(state.roles),
    rev: state.rev,
    windowTokens: windowTokens(),
    catalogue: catalogue()
  })
  return {
    get: () => {
      ensureDefaults()
      return document()
    },
    /**
     * Run 36 (R-36-09): write a DSH-derived switch value into the routing
     * document. It is a mirror, not an authored edit, so the rev does not move;
     * routing reads it immediately and the next save persists it as part of the
     * document. Returns whether the value changed.
     */
    mirrorL3Enabled: (enabled) => {
      ensureDefaults()
      if (typeof enabled !== "boolean") return false
      if (state.roles?.l3?.enabled === enabled) return false
      state = { ...state, roles: { ...state.roles, l3: { ...state.roles.l3, enabled } } }
      return true
    },
    write: (patch, expectedRev) => {
      ensureDefaults()
      if (state.rev !== expectedRev) return { ok: false, conflict: true, current: document() }
      if (!isRecord(patch)) {
        return { ok: false, invalid: true, field: "body", message: "body must be an object" }
      }
      const unknown = Object.keys(patch).find((key) => key !== "context" && key !== "roles")
      if (unknown !== undefined) {
        return { ok: false, invalid: true, field: unknown, message: "unknown field" }
      }
      const next = {
        context: patch.context !== undefined ? patch.context : state.context,
        // The always-on roles are repaired on write too: a page that still holds
        // an older draft must not be stuck behind a rule it cannot control.
        roles: normaliseAlwaysOnRoles(patch.roles !== undefined ? patch.roles : state.roles)
      }
      const issue = validateDocument(
        { context: next.context, roles: next.roles, rev: state.rev, windowTokens: null, catalogue: null },
        windowTokens(),
        catalogue()
      )[0]
      if (issue !== undefined) {
        return { ok: false, invalid: true, field: issue.field, message: issue.message }
      }
      if (same(next.context, state.context) && same(next.roles, state.roles)) return { ok: true, settings: document() }
      const committed = { context: next.context, roles: next.roles, rev: state.rev + 1 }
      if (persist !== null) {
        try {
          persist(committed)
        } catch (error) {
          // A failed write is a field the page can mark and a dirty document it
          // can retry: the in-memory rev must not advance past what is on disk.
          return {
            ok: false,
            invalid: true,
            storage: true,
            field: "storage",
            message: "settings could not be written: " + (error instanceof Error ? error.message : String(error))
          }
        }
      }
      state = committed
      return { ok: true, settings: document() }
    }
  }
}
