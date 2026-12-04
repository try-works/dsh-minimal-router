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
// It also owns the pure helpers the host needs:
//   loadSettingsOr(file, readFile) - boot persistence, defaults on absent,
//     corrupt or invalid bytes (review B2: nothing loaded the saved document).
//   budgetFromContext(context)     - the context.prune -> tool-result pruner
//     budget adapter, so the saved document is consumed rather than dead.
//   resolvePrunePlan(context, configPrune, options) - Run 35: the saved document
//     decides prune enabled/mode/trigger; config.prune is only the fallback.
//   resolveToolSubset(context, inheritedNames) - Run 35 (DEC-35-07): the saved
//     tool subset as a subtraction over the page vocabulary, against the names
//     this agent can actually be restricted to.

import { readFileSync } from "node:fs"
// The pruner vocabulary is the runtime truth; the page's "summary" maps into it.
import { MODES as PRUNER_MODES } from "./tool-result-pruner.js"

// Run 35 (DEC-35-02): real DSH global tool names, and since DEC-35-07 the page
// VOCABULARY P the tool subset is a subtraction over: the page can only show and
// toggle these 11 ids, so only these can ever be removed from a child. Every
// other inherited tool (mcp_*, the agent-team tools, any tool a future plugin
// adds) is outside P and can never be masked. run_code is deliberately absent: it
// is the PTC transport and tools.restrict() refuses to name it, so a saved id
// outside P is ignored with one warning at spawn time, never thrown.
// DEC-35-09: because the vocabulary GROWS (skill/ask_user_question were added
// after the first saved lists), a saved subset that predates it is detected by a
// RETIRED PAGE TOOL and widened to all of P on migration - an id absent from an
// old list is not evidence of a deselection.
// DEC-35-10: only a RETIRED PAGE TOOL widens. Any other unknown id (a hand-edit
// typo, or a tool a plugin registered after the boot view) is dropped without
// widening, so an intentional narrowing survives exactly.
export const DEFAULT_TOOLS = [
  "read", "write", "edit", "bash", "grep", "glob",
  "todo_write", "working_directory", "subagent", "skill", "ask_user_question"
]

// DEC-35-10: the ids the Context page USED to offer and no longer does. Only one
// of these proves a saved list predates the current page vocabulary (the list was
// written by an older page, so its absent ids are not deselections). Extend this
// set only when a page tool is retired - never for a typo, a not-yet-registered
// tool, or any other id the boot view happens not to know.
export const RETIRED_PAGE_TOOLS = new Set(["code_run", "list_tools"])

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
 * refuses is treated exactly like corrupt bytes, with ONE exception (Run 35
 * repair, FIX 2): an unknown prune mode keeps the document as loaded, because
 * replacing it with defaults both discards the user's settings and silently
 * re-enables pruning. The reader is injected so the fallbacks are unit-testable
 * without touching the filesystem. `unknownPruneMode` names the value the host
 * must warn about; the pruner resolves off with reason "unknown mode <x>".
 */
export const loadSettingsWithSource = (file, readFile = (target) => readFileSync(target, "utf8")) => {
  try {
    const parsed = JSON.parse(readFile(file))
    // windowTokens and catalogue are host-derived and read-only: a stored value
    // (from an older host or a hand-edited file) loads as null so the current
    // telemetry / engine wins and a stale list can never be judged against.
    const normalized = { ...parsed, windowTokens: null, catalogue: null, roles: normaliseAlwaysOnRoles(parsed.roles) }
    const issues = validateDocument(normalized)
    if (issues.length === 0) return { document: normalized, source: "file" }
    // Run 35 repair (FIX 2, verifier finding A): one unknown prune mode is a
    // typo, not a corrupt document. Refusing the whole document used to replace
    // rev, roles, subset and prune with the defaults - and the default reference
    // pruner then ran with no warning, pruning behind the user's back. Keep the
    // document as loaded instead: resolvePrunePlan disables pruning with reason
    // "unknown mode <x>" and the host warns once. Any other invalid field still
    // falls back to the defaults.
    const storedMode = normalized?.context?.prune?.mode
    const unknownModeOnly =
      issues.length === 1 &&
      issues[0].field === "context.prune.mode" &&
      typeof storedMode === "string" &&
      !PRUNE_MODES.includes(storedMode)
    if (unknownModeOnly) return { document: normalized, source: "file", unknownPruneMode: storedMode }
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

// --- Run 35 (R-35-01/R-35-02): the saved Context document is the runtime truth -
//
// The document wins, config.prune is only a fallback for a value the document
// does not carry. Two rules are load-bearing:
//   * an unsupported mode DISABLES the pruner with one visible warning; it is
//     never coerced silently to off (the page would show an inert switch);
//   * the returned mode is the pruner vocabulary, so the audit row records the
//     effect (reference/summarise/headTail) instead of a hardcoded "off".
// The page's "summary" is only real when the inline summariser exists: the mode
// list may offer it, but the runtime refuses it without the lazy-summary block.

const PAGE_SUMMARY = "summary"

const prunerModeFor = (requested, summariseAvailable) => {
  if (requested === PAGE_SUMMARY) return summariseAvailable ? "summarise" : null
  return PRUNER_MODES.includes(requested) ? requested : null
}

/**
 * Resolve the effective pruning plan for one result.
 * @param context      the saved context fragment (settingsStore.get().context)
 * @param configPrune  the bundled config.prune fallback
 * @param options.summariseAvailable whether the inline summariser can run
 * @returns { enabled, mode, requestedMode, modeSource, trigger, invalidMode, warning }
 */
export const resolvePrunePlan = (context, configPrune = {}, options = {}) => {
  const config = isRecord(configPrune) ? configPrune : {}
  const prune = isRecord(context) && isRecord(context.prune) ? context.prune : null
  const summariseAvailable = options.summariseAvailable === true
  const documentMode = prune !== null && typeof prune.mode === "string" ? prune.mode : null
  const configMode = typeof config.mode === "string" ? config.mode : null
  const requestedMode = documentMode ?? configMode ?? "off"
  const modeSource = documentMode !== null ? "document" : configMode !== null ? "config" : "default"
  const mode = prunerModeFor(requestedMode, summariseAvailable)
  const invalidMode = mode === null
  let warning = null
  if (invalidMode) {
    warning =
      requestedMode === PAGE_SUMMARY
        ? 'router: prune mode "summary" needs the inline summariser; enable the lazy-summary block or choose reference - the tool-result pruner is OFF'
        : "router: unknown prune mode " + JSON.stringify(requestedMode) + " - the tool-result pruner is OFF"
  }
  // enabled/trigger are read from the document first, then config; enabled only
  // participates when it is explicitly a boolean.
  const enabledValue =
    prune !== null && typeof prune.enabled === "boolean"
      ? prune.enabled
      : typeof config.enabled === "boolean"
        ? config.enabled
        : true
  const trigger =
    prune !== null && PRUNE_TRIGGERS.includes(prune.trigger)
      ? prune.trigger
      : PRUNE_TRIGGERS.includes(config.trigger)
        ? config.trigger
        : "auto"
  const enabled = enabledValue && !invalidMode && mode !== "off" && trigger !== "off"
  // enabledValue is the authored switch (document/config), distinct from the
  // effective enabled: the effective block reports WHY it resolved off.
  return { enabled, enabledValue, mode: mode ?? "off", requestedMode, modeSource, trigger, invalidMode, warning }
}

/**
 * DEC-35-07: resolve the saved tool subset as a SUBTRACTION over the page's own
 * vocabulary, never as an allow-list over every inherited tool.
 *
 * P is the page vocabulary (DEFAULT_TOOLS: the ids the Context tab can show) and
 * S is the saved selection over P. The mask the host applies is
 *
 *     allow = inheritedGlobals.filter((t) => !(P.has(t) && !S.has(t)))
 *
 * so the saved list removes only the PAGE tools the user deselected. A tool the
 * page never lists - every mcp_* server (Paper included), the devtools MCP, the
 * agent-team tools, any other inherited global - can never be removed, which is
 * what makes the feature safe with the shipped default. Ids in S that are not in
 * P cannot select anything: they are returned in ignored so the host warns once,
 * and they remove nothing. A selection with no page id at all therefore resolves
 * to no mask (allow null), never to an empty allow list.
 *
 * @param context       the saved context fragment
 * @param inheritedNames Set/array of the child's inherited global names
 *                      (tools.view(agent).restrictableNames)
 * @param pageTools     the page vocabulary P; DEFAULT_TOOLS unless a caller knows
 *                      a different page vocabulary
 * @returns { allow: string[] | null, removed: string[], ignored: string[] } or
 *          null when there is no enabled subset (or no selection) to apply
 */
export const resolveToolSubset = (context, inheritedNames, pageTools = DEFAULT_TOOLS) => {
  const subset = isRecord(context) && isRecord(context.toolSubset) ? context.toolSubset : null
  if (subset === null || subset.enabled !== true || !Array.isArray(subset.tools)) return null
  const inherited =
    inheritedNames instanceof Set
      ? inheritedNames
      : new Set(Array.isArray(inheritedNames) ? inheritedNames : [])
  const page = new Set(Array.isArray(pageTools) ? pageTools : DEFAULT_TOOLS)
  const selected = new Set(subset.tools.filter(isNonEmptyString))
  if (selected.size === 0) return null
  const ignored = [...selected].filter((name) => !page.has(name))
  const selectedPage = new Set([...selected].filter((name) => page.has(name)))
  if (selectedPage.size === 0) return { allow: null, removed: [], ignored }
  // Walk the inherited view in its own order: allow is that view minus the page
  // tools the user deselected. A page tool the child does not inherit cannot be
  // removed, so it is never named in removed.
  const allow = []
  const removed = []
  for (const name of inherited) {
    if (page.has(name) && !selectedPage.has(name)) removed.push(name)
    else allow.push(name)
  }
  return { allow, removed, ignored }
}


// --- Run 35 R-35-04: the served effective block ------------------------------
//
// The page renders what the runtime resolved, not a client mirror. The block is
// derived with the same helpers the runtime uses (resolvePrunePlan and
// resolveToolSubset) plus the summariser's availability, so the page and the
// pruner/subset/summariser can never disagree. mode is the RUNTIME vocabulary
// (off/reference/summarise/headTail), matching the page's effective line.

export const SUBSET_LIMITATION = "inherited global tools only; scoped tools stay visible; run_code cannot be named"
export const SUBSET_UNSUPPORTED = "this host cannot restrict a child's tools"
const SUMMARY_UNAVAILABLE_REASON = "summary needs the inline summariser — enable the lazy-summary block or choose reference"

/**
 * Project the effective runtime state the Context page reports.
 * @param context saved context fragment (settingsStore.get().context)
 * @param options.configPrune         fallback config (passed to resolvePrunePlan)
 * @param options.summariseAvailable  whether the inline summariser can run
 * @param options.knownNames          restrictable global tool names, or null
 * @returns { prune: {enabled,mode,trigger,reason}, subset: {supported,limitation,applied}, summary: {supported,model} }
 */
export const effectiveFromDocument = (context, options = {}) => {
  const summariseAvailable = options.summariseAvailable === true
  const plan = resolvePrunePlan(context, options.configPrune ?? {}, { summariseAvailable })
  const invalidSummary = plan.requestedMode === "summary" && !summariseAvailable
  const reason = invalidSummary
    ? SUMMARY_UNAVAILABLE_REASON
    : plan.invalidMode
      ? "unknown mode " + plan.requestedMode
      : plan.enabledValue === false
        ? "the switch is off"
        : plan.trigger === "off" && plan.mode !== "off"
          ? "trigger is off"
          : ""
  const knownNames = options.knownNames
  const known =
    knownNames instanceof Set
      ? knownNames
      : Array.isArray(knownNames)
        ? new Set(knownNames)
        : null
  const subsetSupported = known !== null && known.size > 0
  const subset = subsetSupported ? resolveToolSubset(context, known) : null
  // DEC-35-07: applied means the enabled selection is IN FORCE (it names at least
  // one page id the host can act on). It no longer promises a non-empty allow
  // list: a selection that deselects nothing removes nothing, which is the safe
  // shipped default, and the page must not call that "not applied".
  const block = isRecord(context) && isRecord(context.lazySummary) ? context.lazySummary : null
  return {
    prune: { enabled: plan.enabled, mode: plan.mode, trigger: plan.trigger, reason },
    subset: {
      supported: subsetSupported,
      limitation: subsetSupported ? SUBSET_LIMITATION : SUBSET_UNSUPPORTED,
      applied: subset !== null && subset.allow !== null
    },
    summary: {
      supported: summariseAvailable,
      model: block !== null && typeof block.model === "string" ? block.model : ""
    }
  }
}

/**
 * DEC-35-07: a stored subset that names ids this host does not have (a retired
 * page id, a hand-edit typo, any other non-DSH id) is migrated by dropping
 * exactly those ids and KEEPING the rest, still enabled. The old DEC-35-04 rule
 * disabled the whole subset because, with allow-list semantics, the surviving ids
 * would have masked every tool the page never lists; with subtraction a stale id
 * selects nothing, so the remaining selection keeps exactly the effect the user
 * chose (dropping an unknown id does not switch the feature off).
 *
 * DEC-35-09: dropping a RETIRED PAGE TOOL is also evidence that the saved list
 * PREDATES the current page vocabulary - a list that names every tool of its day
 * names no tool of today that did not exist then. Reading the missing ids as
 * "deselected" would silently remove tools the author never saw
 * (skill/ask_user_question when they appeared). So a migration that drops a
 * RETIRED PAGE TOOL widens the kept selection with the page tools it does not
 * name: tools = unique(kept + DEFAULT_TOOLS).
 *
 * DEC-35-10: the widen is keyed on RETIRED_PAGE_TOOLS alone, never on "any id the
 * boot view does not know". A ghost id (a typo, or a tool registered after the
 * router applied) is not evidence of an old page: it is dropped and the rest of
 * the selection is kept EXACTLY, so an intentional read+bash narrowing survives
 * with one warning naming the dropped id. A mix follows the retired rule - one
 * retired id is enough to widen. Only when no selectable id remains is the subset
 * switched off (enabled:false, tools:[]), because an enabled empty list is not a
 * document the schema accepts. A subset that is already valid is returned
 * unchanged, and no live tool view means no knowledge means no edit.
 * Pure: the caller persists the returned document (rev unchanged - a migration
 * is not a document edit) and warns once about removed.
 * @returns { document, removed, disabled, widened } - the same document
 *          reference when nothing changes; widened says whether the kept
 *          selection actually gained a page tool
 */
export const migrateToolSubset = (document, knownNames) => {
  const unchanged = { document, removed: [], disabled: false, widened: false }
  const known =
    knownNames instanceof Set
      ? knownNames
      : Array.isArray(knownNames)
        ? new Set(knownNames)
        : null
  if (known === null || known.size === 0) return unchanged
  if (!isRecord(document) || !isRecord(document.context) || !isRecord(document.context.toolSubset)) return unchanged
  const subset = document.context.toolSubset
  if (!Array.isArray(subset.tools)) return unchanged
  const tools = subset.tools.filter(isNonEmptyString)
  const removed = tools.filter((name) => !known.has(name))
  if (removed.length === 0) return unchanged
  const kept = [...new Set(tools.filter((name) => known.has(name)))]
  const nextContext = (nextSubset) => ({ ...document, context: { ...document.context, toolSubset: nextSubset } })
  if (kept.length === 0) {
    // Nothing selectable is left: an enabled empty list would be refused by the
    // schema and by the page, so the subset is switched off and the host says so.
    // Nothing is widened: a disabled subset masks nothing either way.
    return { document: nextContext({ ...subset, enabled: false, tools: [] }), removed, disabled: true, widened: false }
  }
  // DEC-35-10: only a RETIRED PAGE TOOL proves the list predates the vocabulary.
  // Any other unknown id (a typo, or a tool registered after the boot view) is
  // dropped and the rest of the selection is kept exactly, so an intentional
  // narrowing is not silently widened to every page tool.
  if (!removed.some((name) => RETIRED_PAGE_TOOLS.has(name))) {
    return { document: nextContext({ ...subset, tools: kept }), removed, disabled: false, widened: false }
  }
  // DEC-35-09: the list predates the current page vocabulary, so every page tool
  // it does not name may be a tool the author never saw. Widen instead of
  // reading "absent" as "deselected": the result selects every page tool, so the
  // runtime applies no mask and a child loses nothing. Kept ids keep their saved
  // order; the page tools that are missing are appended.
  const widenedTools = [...new Set([...kept, ...DEFAULT_TOOLS])]
  return {
    document: nextContext({ ...subset, tools: widenedTools }),
    removed,
    disabled: false,
    widened: widenedTools.length > kept.length
  }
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
