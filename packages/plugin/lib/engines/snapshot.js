/**
 * Run 39 (slice 3, DEC-39-01/02/03): the snapshot the host reads, built ONLY
 * from the ACTIVE engine source's contract reads.
 *
 * Exports:
 *   snapshotFromSource(source, { now })   one-shot build (backend.js uses it)
 *   createSnapshotReader(source, { now }) the host reader factory:
 *                                         read({ signal }) => snapshot, the
 *                                         same reader shape telemetry exposes
 *   checkSnapshot(snapshot)               shape/typing audit; [] when complete
 *
 * The snapshot keeps the exact key set of the telemetry snapshot
 * (packages/plugin/lib/telemetry.js buildSnapshot) so existing consumers -
 * routing gates, evidence pages, the ledger - do not change shape. The VALUES
 * differ where the contract is honest:
 *
 *   - Reads go through source.catalogue()/contract()/activity()/memory()
 *     only. An engine HTTP path is never addressed here, so an mlx-serve
 *     install can never call oMLX's /admin/api (which 404s there) and never
 *     shows a broken snapshot. Speed and observation evidence belongs to
 *     source.speedOf()/observationOf() and the speed store, never to this
 *     snapshot (observedTps stays null; index.js overrides it downstream).
 *   - A field the source cannot report is null, never 0 and never fabricated
 *     (DEC-39-03). A reported null stays null: number coercion must not turn
 *     "no queue" (null) into a measured 0, nor "no memory reading" into 0
 *     bytes. The reason a read is unavailable lives in the source's own
 *     result (memory().unavailable); this shape has no place for a reason, so
 *     the pages read the reason from the source, not from the snapshot.
 *   - headroomRatio is null when the memory ceiling is unknown - NOT 1.
 *     Telemetry's builder defaults to 1 there ("plenty of headroom"); an
 *     unknown must not read as plenty, so the routing gate (routing.js blocks
 *     on a non-finite headroomRatio) sees "unknown" and blocks instead.
 *   - pressureLevel is "ok"|"soft"|"hard" or null - never a guess.
 *   - observedTps/observedTpsSource are always null: the speed sample store
 *     owns speed evidence (DEC-37-09/10) and the host merges a fresh probe
 *     reading into these fields downstream (index.js). Filling them here
 *     would reintroduce the lifetime-average feed that was removed.
 *   - stats and device are all null: the source contract has no stats or
 *     device read. An mlx-serve install has neither; an oMLX install gets
 *     them from telemetry, not from this snapshot.
 *
 * A failed read never throws: its fields become null (list fields become [])
 * and the returned object still carries every key.
 */

/** Strict number|null. Number(null), Number(""), Number(false) and Number([])
 *  are all 0 - a coercion that would fabricate a measurement from "unknown".
 *  Finite numbers pass; non-empty numeric strings (wire data) parse; anything
 *  else is honestly null. */
const numberOrNull = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const PRESSURE_LEVELS = Object.freeze(["ok", "soft", "hard"])

const clamp01 = (value) => Math.min(1, Math.max(0, value))

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

/** One contract read. A missing member or a throw is null - never a crash. */
const readOf = async (source, member) => {
  if (!isRecord(source) || typeof source[member] !== "function") return null
  try {
    return await source[member]()
  } catch {
    return null
  }
}

/**
 * Build the snapshot from one active engine source.
 * @param {object} source an Engine source implementing contract.js SOURCE_MEMBERS
 * @param {{now?: () => number | Date}} [options] clock for fetchedAt
 */
export const snapshotFromSource = async (source, { now = Date.now } = {}) => {
  const [catalogue, contract, activity, memory] = await Promise.all([
    readOf(source, "catalogue"),
    readOf(source, "contract"),
    readOf(source, "activity"),
    readOf(source, "memory")
  ])

  // Catalogue ids are the residents, de-duplicated and in catalogue order.
  const entries = Array.isArray(catalogue)
    ? catalogue.filter((entry) => isRecord(entry) && typeof entry.id === "string" && entry.id.length > 0)
    : []
  const residentModels = [...new Set(entries.map((entry) => entry.id))]

  // The engine names the preferred model through its contract, else null.
  const preferredModel =
    isRecord(contract) && typeof contract.modelAlias === "string" && contract.modelAlias.length > 0
      ? contract.modelAlias
      : null

  // Per-model evidence with the same keys as the telemetry snapshot.
  const models = residentModels.map((id) => {
    const entry = entries.find((candidate) => candidate.id === id)
    return {
      id,
      preferred: id === preferredModel,
      // No engine source reports pinning through the contract (DEC-39-03).
      // Null is honest; false would claim "measured, not pinned".
      pinned: null,
      contextLength: isRecord(entry) ? numberOrNull(entry.contextWindow) : null,
      // Neither engine's catalogue read carries a size, and speed belongs to
      // the speed store (DEC-37-09/10): both stay null here.
      sizeBytes: null,
      tps: null
    }
  })

  // The scheduler ceiling from the contract; a non-positive value is not a
  // measurement, it is unknown.
  const engineMaxRaw = isRecord(contract) ? numberOrNull(contract.concurrency) : null
  const engineMax = engineMaxRaw !== null && engineMaxRaw > 0 ? engineMaxRaw : null

  const activeRequests = isRecord(activity) ? numberOrNull(activity.processing) : null
  const waitingRequests = isRecord(activity) ? numberOrNull(activity.waiting) : null

  const memoryUsedBytes = isRecord(memory) ? numberOrNull(memory.usedBytes) : null
  const memoryMaxBytes = isRecord(memory) ? numberOrNull(memory.maxBytes) : null
  const pressure = isRecord(memory) && typeof memory.pressure === "string" ? memory.pressure : null
  const pressureLevel = PRESSURE_LEVELS.includes(pressure) ? pressure : null

  // Unknown headroom is null, never 1: "unknown" must not read as "plenty of
  // headroom". Both ends known and a positive ceiling give the real ratio.
  const headroomRatio =
    memoryUsedBytes !== null && memoryMaxBytes !== null && memoryMaxBytes > 0
      ? clamp01((memoryMaxBytes - memoryUsedBytes) / memoryMaxBytes)
      : null

  let fetchedAt = null
  try {
    const stamp = new Date(now())
    fetchedAt = Number.isNaN(stamp.getTime()) ? null : stamp.toISOString()
  } catch {
    fetchedAt = null
  }

  // Telemetry records the base URL here; the source contract exposes kind and
  // label, never a URL. The kind names the active engine honestly.
  const sourceKind = isRecord(source) && typeof source.kind === "string" && source.kind.length > 0 ? source.kind : null

  return {
    fetchedAt,
    source: sourceKind,
    // The speed store owns speed evidence (DEC-37-09/10); the host merges a
    // fresh probe reading downstream (index.js). Never filled from a source
    // read - source.speedOf()/observationOf() are the only speed reads.
    observedTps: null,
    observedTpsSource: null,
    headroomRatio,
    engineMax,
    pressureLevel,
    residentModels,
    models,
    preferredModel,
    // The source contract has no stats or device read; an mlx-serve install
    // has neither. Null everywhere, never zero.
    stats: {
      avgGenerationTps: null,
      avgPrefillTps: null,
      totalRequests: null,
      totalCachedTokens: null,
      cacheEfficiency: null,
      uptimeSeconds: null
    },
    activity: {
      activeRequests,
      waitingRequests,
      memoryUsedBytes,
      memoryMaxBytes,
      // No source read carries the soft limit; the shape keeps the key, the
      // value stays null (never invented).
      memorySoftBytes: null
    },
    device: {
      chipName: null,
      memoryGb: null,
      gpuCores: null
    }
  }
}

/**
 * The host reader factory: read({ signal }) => snapshot, the same reader shape
 * createOmlxTelemetry exposes, so backend.js can swap readers without touching
 * call sites. Contract reads take no arguments today, so the signal is accepted
 * for reader-shape parity and not threaded through.
 */
export const createSnapshotReader = (source, { now = Date.now } = {}) =>
  async ({ signal } = {}) => {
    void signal
    return snapshotFromSource(source, { now })
  }

// ---------------------------------------------------------------------------
// checkSnapshot: a shape/typing audit for the snapshot. Returns the missing or
// wrongly typed keys as readable strings; an empty array means the snapshot is
// complete. Tests use it on both engine kinds; consumers can log a non-empty
// result instead of crashing on a half-built snapshot.
// ---------------------------------------------------------------------------

const TOP_KEYS = Object.freeze([
  "fetchedAt",
  "source",
  "observedTps",
  "observedTpsSource",
  "headroomRatio",
  "engineMax",
  "pressureLevel",
  "residentModels",
  "models",
  "preferredModel",
  "stats",
  "activity",
  "device"
])
const STATS_KEYS = Object.freeze([
  "avgGenerationTps",
  "avgPrefillTps",
  "totalRequests",
  "totalCachedTokens",
  "cacheEfficiency",
  "uptimeSeconds"
])
const ACTIVITY_KEYS = Object.freeze([
  "activeRequests",
  "waitingRequests",
  "memoryUsedBytes",
  "memoryMaxBytes",
  "memorySoftBytes"
])
const DEVICE_KEYS = Object.freeze(["chipName", "memoryGb", "gpuCores"])
const MODEL_KEYS = Object.freeze(["id", "preferred", "pinned", "contextLength", "sizeBytes", "tps"])

const typeName = (value) => {
  if (value === null) return "null"
  if (value === undefined) return "undefined"
  if (Array.isArray(value)) return "array"
  return typeof value
}

const isNumericOrNull = (value) => value === null || (typeof value === "number" && Number.isFinite(value))
const isStringOrNull = (value) => value === null || typeof value === "string"

/** Record key-set audit: every expected key present, nothing unexpected. */
const checkKeys = (problems, path, block, keys) => {
  for (const key of keys) if (!Object.hasOwn(block, key)) problems.push(path + "." + key + ": missing key")
  for (const key of Object.keys(block)) if (!keys.includes(key)) problems.push(path + "." + key + ": unexpected key")
}

/** All-or-nothing numeric block with the exact key set. */
const checkNumericBlock = (problems, path, block, keys) => {
  if (!isRecord(block)) {
    problems.push(path + ": expected an object, got " + typeName(block))
    return
  }
  checkKeys(problems, path, block, keys)
  for (const key of keys) {
    if (Object.hasOwn(block, key) && !isNumericOrNull(block[key])) {
      problems.push(path + "." + key + ": expected number|null, got " + typeName(block[key]))
    }
  }
}

/**
 * Audit one snapshot. Returns the list of shape problems ("missing key",
 * "unexpected key", wrong type); [] when the snapshot is complete and typed.
 */
export const checkSnapshot = (snapshot) => {
  const problems = []
  if (!isRecord(snapshot)) return ["snapshot: expected an object, got " + typeName(snapshot)]
  checkKeys(problems, "snapshot", snapshot, TOP_KEYS)

  if (!isStringOrNull(snapshot.fetchedAt)) problems.push("fetchedAt: expected string|null, got " + typeName(snapshot.fetchedAt))
  if (!isStringOrNull(snapshot.source)) problems.push("source: expected string|null, got " + typeName(snapshot.source))
  // observedTps/observedTpsSource are owned by the speed store, never the
  // snapshot (DEC-37-09/10): a value here means the shape drifted.
  if (snapshot.observedTps !== null) problems.push("observedTps: expected null (the speed store owns it), got " + typeName(snapshot.observedTps))
  if (snapshot.observedTpsSource !== null) problems.push("observedTpsSource: expected null, got " + typeName(snapshot.observedTpsSource))
  if (!isNumericOrNull(snapshot.headroomRatio)) problems.push("headroomRatio: expected number|null, got " + typeName(snapshot.headroomRatio))
  if (!isNumericOrNull(snapshot.engineMax)) problems.push("engineMax: expected number|null, got " + typeName(snapshot.engineMax))
  if (snapshot.pressureLevel !== null && !PRESSURE_LEVELS.includes(snapshot.pressureLevel)) {
    problems.push("pressureLevel: expected 'ok'|'soft'|'hard'|null, got " + typeName(snapshot.pressureLevel))
  }
  if (!isStringOrNull(snapshot.preferredModel)) problems.push("preferredModel: expected string|null, got " + typeName(snapshot.preferredModel))

  if (!Array.isArray(snapshot.residentModels)) problems.push("residentModels: expected array, got " + typeName(snapshot.residentModels))
  else {
    snapshot.residentModels.forEach((id, index) => {
      if (typeof id !== "string" || id.length === 0) problems.push("residentModels[" + index + "]: expected a non-empty string, got " + typeName(id))
    })
  }

  if (!Array.isArray(snapshot.models)) problems.push("models: expected array, got " + typeName(snapshot.models))
  else {
    snapshot.models.forEach((model, index) => {
      const path = "models[" + index + "]"
      if (!isRecord(model)) {
        problems.push(path + ": expected an object, got " + typeName(model))
        return
      }
      checkKeys(problems, path, model, MODEL_KEYS)
      if (Object.hasOwn(model, "id") && (typeof model.id !== "string" || model.id.length === 0)) {
        problems.push(path + ".id: expected a non-empty string, got " + typeName(model.id))
      }
      if (Object.hasOwn(model, "preferred") && typeof model.preferred !== "boolean") {
        problems.push(path + ".preferred: expected boolean, got " + typeName(model.preferred))
      }
      if (Object.hasOwn(model, "pinned") && model.pinned !== null && typeof model.pinned !== "boolean") {
        problems.push(path + ".pinned: expected boolean|null, got " + typeName(model.pinned))
      }
      for (const key of ["contextLength", "sizeBytes", "tps"]) {
        if (Object.hasOwn(model, key) && !isNumericOrNull(model[key])) {
          problems.push(path + "." + key + ": expected number|null, got " + typeName(model[key]))
        }
      }
    })
  }

  checkNumericBlock(problems, "stats", snapshot.stats, STATS_KEYS)
  checkNumericBlock(problems, "activity", snapshot.activity, ACTIVITY_KEYS)

  const device = snapshot.device
  if (!isRecord(device)) problems.push("device: expected an object, got " + typeName(device))
  else {
    checkKeys(problems, "device", device, DEVICE_KEYS)
    if (Object.hasOwn(device, "chipName") && !isStringOrNull(device.chipName)) {
      problems.push("device.chipName: expected string|null, got " + typeName(device.chipName))
    }
    for (const key of ["memoryGb", "gpuCores"]) {
      if (Object.hasOwn(device, key) && !isNumericOrNull(device[key])) {
        problems.push("device." + key + ": expected number|null, got " + typeName(device[key]))
      }
    }
  }

  return problems
}
