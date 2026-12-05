// @dsh-local-router/plugin — host runtime (plain JS, zero external deps).
//
// This module is the single source of truth the DSH host tools reach. It is a
// faithful port of packages/plugin/host/policy-api.ts and ledger-store.ts,
// which remain the Effect-typed, unit-tested canonical implementation. Keeping
// this file dependency-free means the DSH host can load it without a TypeScript
// build and without `effect` in the profile node_modules.

import { GATES, LOAD_GATES, ROUTER_ROUTE_LIMITATION, TPS_SOURCES, roleOf } from "./routing.js"

export { LOAD_GATES }

export const SURFACES = ["pre-step", "router_route", "agent/status", "agent/inbox/claimed", "turn/start"]
export const DECISIONS = ["local", "remote"]
// Run 36 (R-36-03, DEC-36-05): the policy is scopeless. A new write may only
// name these fields; a legacy document that still carries a scope is stripped.
export const PATCH_KEYS = ["floorTps", "mainModel", "advisoryModel"]
// Rows already on disk may carry the removed scope gate. New rows may not.
// LOAD_GATES comes from routing.js so host and decision engine share one set.
// Role attribution (R-36-08): an unreadable delegation depth records "unknown"
// rather than a silent l1; the Advisor is a spawn role, not a depth.
export const ROW_ROLES = ["l1", "l2", "l3", "advisor", "unknown"]

/** The single writable policy, seeded with the M0 fixture values (rev 1). */
export const initialPolicy = () => ({
  floorTps: 50,
  mainModel: null,
  advisoryModel: null,
  rev: 1
})

const validFloor = (n) => Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n <= 100

/**
 * A mainModel is null (no model chosen) or a complete provider/model/label
 * reference. A partial object or a legacy bare string is invalid: the host must
 * not route on a guess.
 */
export const validMainModel = (value) =>
  value === null ||
  (typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof value.provider === "string" && value.provider.length > 0 &&
    typeof value.model === "string" && value.model.length > 0 &&
    typeof value.label === "string" && value.label.length > 0)

const sameMainModel = (a, b) => {
  if (a === null || b === null) return a === b
  return a.provider === b.provider && a.model === b.model && a.label === b.label
}

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

/**
 * Resolve a stored mainModel against the discovered remote catalogue.
 * A legacy bare-label string resolves when exactly one discovered model matches
 * by label or model id; otherwise the field reports that it needs a choice and
 * the host must not route on a guess.
 *
 * NOT WIRED in the shipped plugin (R-23-05 retired): the plugin has no persisted
 * policy store and the config seed is dropped, so a legacy value never reaches
 * this helper at boot. It remains as the tested, documented migration contract
 * for a future persisted store.
 */
export const resolveMainModel = (mainModel, discovered = []) => {
  if (mainModel === null || mainModel === undefined) return { ok: false, reason: "unknown", ref: null }
  if (validMainModel(mainModel)) return { ok: true, ref: { provider: mainModel.provider, model: mainModel.model, label: mainModel.label } }
  if (typeof mainModel !== "string" || mainModel.length === 0) return { ok: false, reason: "unknown", ref: null }
  const label = mainModel
  const list = Array.isArray(discovered) ? discovered : []
  const matches = list.filter((m) => isRecord(m) && (m.label === label || m.model === label))
  if (matches.length === 1) {
    const m = matches[0]
    return { ok: true, ref: { provider: m.provider, model: m.model, label: typeof m.label === "string" && m.label.length > 0 ? m.label : label } }
  }
  return { ok: false, reason: matches.length > 1 ? "ambiguous" : "unknown", ref: null }
}

/**
 * One in-memory policy + ledger runtime. apply() constructs exactly one per
 * host process; tests construct fresh instances. The policy is the only
 * writable object: writes are guarded by expectedRev (If-Match) and a
 * conflict returns the current policy so the caller can retry.
 */
export function createRouterRuntime(initial = initialPolicy()) {
  const seed = initialPolicy()
  const raw = initial != null && typeof initial === "object" && !Array.isArray(initial) ? { ...initial } : {}
  // Run 36 (R-36-03): a seed that still names the removed scope is stripped. It
  // is a dead transport fact, never a policy field.
  delete raw.subagentScope
  delete raw.mainScope
  // A profile-provided policy may omit rev; seed defaults rather than treating
  // the whole policy as invalid and silently routing every decision remote.
  let policy = {
    ...seed,
    ...raw,
    rev: Number.isInteger(raw.rev) ? raw.rev : seed.rev
  }
  // A non-applicable mainModel (a legacy bare string, a partial reference, or any
  // malformed value) is normalised to null at the boundary so no serialisation
  // path ever emits a non-applicable string. There is no legacy migration wiring:
  // the plugin has no persisted policy store and the config seed is dropped
  // (index.js), so a legacy value never reaches this boundary in the shipped host.
  if (!validMainModel(policy.mainModel)) policy.mainModel = null
  let rows = []
  // Routing is opt-in: it never selects a model until the user enables it.
  let enabled = true

  const get = () => policy
  const isEnabled = () => enabled
  const setEnabled = (value) => {
    enabled = value === true
    return { enabled }
  }

  const write = (patch, expectedRev) => {
    if (policy.rev !== expectedRev) return { conflict: true, current: policy }
    const source = patch != null && typeof patch === "object" && !Array.isArray(patch) ? patch : {}
    const unknown = Object.keys(source).find((key) => !PATCH_KEYS.includes(key))
    if (unknown !== undefined) return { invalid: true, field: unknown, value: source[unknown] }
    if (source.floorTps !== undefined && !validFloor(source.floorTps)) {
      return { invalid: true, field: "floorTps", value: source.floorTps }
    }
    if (source.mainModel !== undefined && !validMainModel(source.mainModel)) {
      return { invalid: true, field: "mainModel", value: source.mainModel }
    }
    if (source.advisoryModel !== undefined && source.advisoryModel !== null && typeof source.advisoryModel !== "string") {
      return { invalid: true, field: "advisoryModel", value: source.advisoryModel }
    }
    const changed = PATCH_KEYS.some((key) => {
      if (source[key] === undefined) return false
      if (key === "mainModel") return !sameMainModel(source[key], policy[key])
      return source[key] !== policy[key]
    })
    if (!changed) return { policy }
    policy = {
      floorTps: source.floorTps ?? policy.floorTps,
      mainModel: source.mainModel === undefined ? policy.mainModel : source.mainModel,
      advisoryModel: source.advisoryModel === undefined ? policy.advisoryModel : source.advisoryModel,
      rev: policy.rev + 1
    }
    return { policy }
  }

  const validateRow = (row, options = {}) => {
    if (row == null || typeof row !== "object" || Array.isArray(row)) return { field: "row", value: row }
    for (const key of ["id", "requestId", "model", "reason", "at"]) {
      if (typeof row[key] !== "string") return { field: key, value: row[key] }
    }
    for (const key of ["omlxRequestId", "agentId"]) {
      if (row[key] !== null && typeof row[key] !== "string") return { field: key, value: row[key] }
    }
    if (!DECISIONS.includes(row.decision)) return { field: "decision", value: row.decision }
    for (const key of ["contextTokens", "floorTps", "latencyMs"]) {
      if (typeof row[key] !== "number" || !Number.isFinite(row[key])) return { field: key, value: row[key] }
    }
    for (const key of ["gate", "scope", "surface", "limitation", "notAppliedReason", "appliedBy", "provider", "selectedModel", "role", "roleReason", "tpsSource"]) {
      if (row[key] !== undefined && typeof row[key] !== "string") return { field: key, value: row[key] }
    }
    // Run 25 T2 / Run 36 R-36-08: the role that governed the floor/model; an
    // unreadable depth is recorded as "unknown", never silently rewritten to l1.
    if (row.role !== undefined && !ROW_ROLES.includes(row.role)) return { field: "role", value: row.role }
    // F-36-V4: tpsSource is the advertised enum, enforced on record. A legacy
    // row written before the field existed (undefined) still loads.
    if (row.tpsSource !== undefined && !TPS_SOURCES.includes(row.tpsSource)) {
      return { field: "tpsSource", value: row.tpsSource }
    }
    // F-36-V2: the binding ceiling is a positive number or null (no ceiling).
    if (
      row.concurrencyCeiling !== undefined &&
      row.concurrencyCeiling !== null &&
      (typeof row.concurrencyCeiling !== "number" || !Number.isFinite(row.concurrencyCeiling))
    ) {
      return { field: "concurrencyCeiling", value: row.concurrencyCeiling }
    }
    for (const key of ["turn", "step", "policyRev"]) {
      if (row[key] !== undefined && (!Number.isInteger(row[key]) || row[key] < 0)) {
        return { field: key, value: row[key] }
      }
    }
    if (row.applied !== undefined && typeof row.applied !== "boolean") {
      return { field: "applied", value: row.applied }
    }
    // Run 36 DEC-36-05: a row read from disk may carry the removed scope gate.
    const gateLoad = options.load === true
    if (row.gate !== undefined && !(gateLoad ? LOAD_GATES : GATES).includes(row.gate)) {
      return { field: "gate", value: row.gate }
    }
    if (row.scope !== undefined && !["localAndRemote", "localOnly", "remoteOnly"].includes(row.scope)) {
      return { field: "scope", value: row.scope }
    }
    if (row.surface !== undefined && !SURFACES.includes(row.surface)) {
      return { field: "surface", value: row.surface }
    }
    return undefined
  }

  const record = (row, options = {}) => {
    const invalid = validateRow(row, options)
    if (invalid !== undefined) return { invalid: true, ...invalid }
    rows = [row, ...rows]
    return { row }
  }

  const list = () => ({ rows: rows.slice() })

  // Rows read from disk may carry the removed scope gate; new records may not.
  const load = (row) => record(row, { load: true })

  return { get, write, record, load, list, isEnabled, setEnabled }
}

const renderJson = (_args, value) => [{ type: "text", text: JSON.stringify(value, null, 2) }]

const badArgs = (value) => ({
  ok: false,
  invalid: true,
  field: "args",
  value,
  message: "arguments must be an object"
})

export function createToolDefinitions(runtime, options = {}) {
  const routing = options.routing

  const router_policy = {
    name: "router_policy",
    description:
      "Read or write the dsh-local-router routing policy (the single writable object). " +
      'action "get" returns the current policy. action "write" applies patch atomically guarded ' +
      "by expectedRev (If-Match): if the policy rev no longer equals expectedRev the write is " +
      "rejected and the current policy is returned so the caller can retry. patch may set " +
      "floorTps (integer 0..100), mainModel ({provider, model, label} | null), advisoryModel (string|null). Unknown fields are rejected.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["get", "write"],
          description: "get reads the current policy; write applies a patch guarded by expectedRev"
        },
        expectedRev: {
          type: "integer",
          description: "For write: the rev the patch is based on (If-Match). A mismatch rejects and returns the current policy."
        },
        patch: {
          type: "object",
          description: "For write: the policy fields to change (unknown fields are rejected).",
          properties: {
            floorTps: { type: "integer", minimum: 0, maximum: 100 },
            mainModel: {
              type: ["object", "null"],
              properties: {
                provider: { type: "string" },
                model: { type: "string" },
                label: { type: "string" }
              },
              required: ["provider", "model", "label"]
            },
            advisoryModel: { type: ["string", "null"] }
          }
        }
      },
      required: ["action"]
    },
    output: { schema: { type: "object" }, render: renderJson },
    async execute(args) {
      if (args == null || typeof args !== "object" || Array.isArray(args)) return badArgs(args)
      if (args.action === "get") return { policy: runtime.get() }
      if (args.action === "write") {
        if (typeof args.expectedRev !== "number" || !Number.isInteger(args.expectedRev)) {
          return {
            ok: false,
            invalid: true,
            field: "expectedRev",
            value: args.expectedRev,
            message: "expectedRev is required and must be an integer for write"
          }
        }
        const result = runtime.write(args.patch, args.expectedRev)
        if (result.conflict === true) {
          return {
            ok: false,
            conflict: true,
            message: "policy revision changed; retry against the returned current policy",
            current: result.current
          }
        }
        if (result.invalid === true) {
          return {
            ok: false,
            invalid: true,
            field: result.field,
            value: result.value,
            message: 'invalid policy field "' + result.field + '"'
          }
        }
        return { ok: true, policy: result.policy }
      }
      return {
        ok: false,
        invalid: true,
        field: "action",
        value: args.action,
        message: 'action must be "get" or "write"'
      }
    }
  }

  const router_ledger = {
    name: "router_ledger",
    description:
      "Record or list routing decisions in the dsh-local-router ledger. action \"record\" prepends " +
      "one routing decision row (newest first); action \"list\" returns every recorded row newest first. " +
      "A row requires id, requestId, omlxRequestId (string|null), agentId (string|null), " +
      "decision (local|remote), model, reason, contextTokens, floorTps, latencyMs (numbers) and " +
      "at (ISO timestamp string). Decision rows also carry gate (residency|headroom|floor|fallback), " +
      "policyRev, turn, step, applied, surface, role (l1|l2|l3|advisor|unknown) and optional notAppliedReason/appliedBy/provider/selectedModel/limitation/roleReason strings. " +
      "A legacy row read from disk may still carry a removed gate value; it loads and keeps its recorded gate.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["record", "list"],
          description: "record prepends a routing decision; list returns all rows newest first"
        },
        row: {
          type: "object",
          description: "For record: the routing decision to store.",
          properties: {
            id: { type: "string" },
            requestId: { type: "string" },
            omlxRequestId: { type: ["string", "null"] },
            agentId: { type: ["string", "null"] },
            decision: { type: "string", enum: ["local", "remote"] },
            model: { type: "string" },
            reason: { type: "string" },
            contextTokens: { type: "number" },
            floorTps: { type: "number" },
            latencyMs: { type: "number" },
            at: { type: "string" },
            gate: { type: "string", enum: GATES },
            policyRev: { type: "integer", minimum: 0 },
            turn: { type: "integer", minimum: 0 },
            step: { type: "integer", minimum: 0 },
            applied: { type: "boolean" },
            surface: { type: "string", enum: SURFACES },
            limitation: { type: "string" },
            notAppliedReason: { type: "string" },
            tpsSource: { type: "string", enum: TPS_SOURCES },
            observedTps: { type: "number" },
            concurrencyCeiling: { type: ["number", "null"] },
            skips: { type: "array", items: { type: "object" } },
            appliedBy: { type: "string" },
            provider: { type: "string" },
            selectedModel: { type: "string" },
            role: { type: "string", enum: ROW_ROLES },
            roleReason: { type: "string" }
          },
          required: ["id", "requestId", "omlxRequestId", "agentId", "decision", "model", "reason", "contextTokens", "floorTps", "latencyMs", "at"]
        }
      },
      required: ["action"]
    },
    output: { schema: { type: "object" }, render: renderJson },
    async execute(args) {
      if (args == null || typeof args !== "object" || Array.isArray(args)) return badArgs(args)
      if (args.action === "list") return runtime.list()
      if (args.action === "record") {
        const result = runtime.record(args.row)
        if (result.invalid === true) {
          return {
            ok: false,
            invalid: true,
            field: result.field,
            value: result.value,
            message: 'invalid ledger row field "' + result.field + '"'
          }
        }
        return { ok: true, row: result.row }
      }
      return {
        ok: false,
        invalid: true,
        field: "action",
        value: args.action,
        message: 'action must be "record" or "list"'
      }
    }
  }

  const router_route = {
    name: "router_route",
    description:
      "Compute the dsh-local-router decision for the current agent step and record exactly one ledger row. " +
      "Reads the policy, the role's configured chain and oMLX telemetry, applies residency -> headroom -> floor -> fallback, and " +
      "returns the decision, the written row, and any telemetry/policy/ledger error. " +
      "This tool reports the decision only: DSH fixes the step's provider/model before agent/pre-step, so it " +
      "cannot change the current step's model. It does not reroute.",
    parameters: {
      type: "object",
      properties: {
        requestId: {
          type: "string",
          description: "Optional join key for the decision row; defaults to the tool call id."
        },
        turn: { type: "integer", minimum: 0, description: "Optional turn number for the row." },
        step: { type: "integer", minimum: 0, description: "Optional step number for the row." },
        contextTokens: {
          type: "number",
          minimum: 0,
          description: "Optional context size for the row; the host cannot tokenize, so 0 means not captured."
        }
      },
      required: []
    },
    output: { schema: { type: "object" }, render: renderJson },
    async execute(args, exec) {
      if (args == null || typeof args !== "object" || Array.isArray(args)) return badArgs(args)
      if (routing === undefined) {
        return {
          ok: false,
          code: "ROUTING_UNAVAILABLE",
          message: "router_route is registered without a routing controller"
        }
      }
      if (args.requestId !== undefined && typeof args.requestId !== "string") {
        return { ok: false, invalid: true, field: "requestId", value: args.requestId, message: "requestId must be a string" }
      }
      for (const key of ["turn", "step"]) {
        if (args[key] !== undefined && (!Number.isInteger(args[key]) || args[key] < 0)) {
          return { ok: false, invalid: true, field: key, value: args[key], message: key + " must be a non-negative integer" }
        }
      }
      if (
        args.contextTokens !== undefined &&
        (typeof args.contextTokens !== "number" || !Number.isFinite(args.contextTokens) || args.contextTokens < 0)
      ) {
        return {
          ok: false,
          invalid: true,
          field: "contextTokens",
          value: args.contextTokens,
          message: "contextTokens must be a non-negative number"
        }
      }

      const agent = exec !== undefined && exec.agent !== undefined ? exec.agent : undefined
      const agentId = agent?.id ?? null
      const sessionId = agent?.session?.id ?? agent?.session?.header?.id ?? null
      const requestId =
        typeof args.requestId === "string" && args.requestId.length > 0
          ? args.requestId
          : exec?.callId !== undefined
            ? "tool:" + exec.callId
            : `${sessionId ?? agentId ?? "agent"}:${args.turn ?? "?"}:${args.step ?? "?"}`

      try {
        const result = await routing.route({
          requestId,
          agentId,
          // F-36-V1 (DEC-36-12): the role is the caller's delegation depth. An
          // unreadable depth is "unknown" on the decision and the row.
          role: roleOf(agent),
          scope: agent?.session?.header?.origin === "subagent" ? "subagent" : "main",
          turn: args.turn,
          step: args.step,
          contextTokens: args.contextTokens,
          surface: "router_route",
          applied: false,
          limitation: ROUTER_ROUTE_LIMITATION,
          signal: exec?.signal
        })
        return { ...result, tool: "router_route" }
      } catch (error) {
        return {
          ok: false,
          code: "ROUTE_FAILED",
          message: error instanceof Error ? error.message : String(error)
        }
      }
    }
  }

  const router_routing = {
    name: "router_routing",
    description:
      "Enable or disable dsh-local-router model routing. Routing defaults OFF: " +
      "until it is enabled the router never selects a model and leaves the " +
      "agent's existing model selection untouched. action \"enable\" turns routing on, " +
      '"disable" turns it off, and "status" reports whether it is on.',
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["enable", "disable", "status"],
          description: "enable turns routing on, disable turns it off, status reports the current state"
        }
      },
      required: ["action"]
    },
    output: { schema: { type: "object" }, render: renderJson },
    async execute(args) {
      if (args == null || typeof args !== "object" || Array.isArray(args)) return badArgs(args)
      if (args.action === "enable") {
        runtime.setEnabled(true)
        return { enabled: runtime.isEnabled() }
      }
      if (args.action === "disable") {
        runtime.setEnabled(false)
        return { enabled: runtime.isEnabled() }
      }
      if (args.action === "status") {
        return { enabled: runtime.isEnabled() }
      }
      return {
        ok: false,
        invalid: true,
        field: "action",
        value: args.action,
        message: 'action must be "enable", "disable" or "status"'
      }
    }
  }

  // R-37-02: discovery without schema injection. Returns the full tool-name
  // inventory (the global registry view), so a restricted child can still list
  // every tool the host knows without any of their schemas in its context.
  const list_tools = {
    name: "list_tools",
    description:
      "List every tool name this host knows (the full inventory, not just this agent's own restricted set). " +
      "Returns names only - no tool schemas are injected - so a subagent can discover tools without paying for their schemas in context. " +
      "Call tools with `await tools.<name>(args)` inside a run_code program.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    output: { schema: { type: "object" }, render: renderJson },
    async execute(_args, execCtx) {
      const names =
        typeof options.listTools === "function" ? options.listTools(execCtx !== null && typeof execCtx === "object" ? execCtx.agent : undefined) : null
      const list = names instanceof Set ? [...names] : Array.isArray(names) ? names : null
      if (list === null || list.length === 0) {
        return { ok: false, tools: [], message: "the tool inventory is not available to this host" }
      }
      return { ok: true, tools: [...list].sort() }
    }
  }

  // F-37-39: router_routing is defined below but never registered by the host, so it
  // is not returned - a dead definition must not look like a shipped tool.
  return { router_policy, router_ledger, router_route, list_tools }
}
