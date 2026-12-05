/**
 * Run 39 (slice 3, DEC-39-01/02/03): the snapshot the host reads, built ONLY
 * from the ACTIVE engine source's contract reads.
 *
 * The snapshot keeps the exact key set of the telemetry snapshot
 * (packages/plugin/lib/telemetry.js buildSnapshot) so existing consumers -
 * routing gates, evidence pages, the ledger - do not change shape. The VALUES
 * differ where the contract is honest:
 *
 *   - Reads go through source.catalogue()/contract()/activity()/memory()
 *     only. An engine HTTP path is never addressed here, so an mlx-serve
 *     install can never call oMLX's /admin/api (which 404s there) and never
 *     shows a broken snapshot.
 *   - A field the source cannot report is null, never 0 and never fabricated
 *     (DEC-39-03). The reason a read is unavailable lives in the source's own
 *     result (memory().unavailable); this shape has no place for a reason, so
 *     the pages read the reason from the source, not from the snapshot.
 *   - headroomRatio is null when the memory ceiling is unknown - NOT 1.
 *     Telemetry's builder defaults to 1 there ("plenty of headroom"); an
 *     unknown must not read as plenty, so the routing gate (routing.js blocks
 *     on a non-finite headroomRatio) sees "unknown" and blocks instead.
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

import { finiteOrNull } from "./contract.js"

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
      contextLength: isRecord(entry) ? finiteOrNull(entry.contextWindow) : null,
      // Neither engine's catalogue read carries a size, and speed belongs to
      // the speed store (DEC-37-09/10): both stay null here.
      sizeBytes: null,
      tps: null
    }
  })

  // The scheduler ceiling from the contract; a non-positive value is not a
  // measurement, it is unknown.
  const engineMaxRaw = isRecord(contract) ? finiteOrNull(contract.concurrency) : null
  const engineMax = engineMaxRaw !== null && engineMaxRaw > 0 ? engineMaxRaw : null

  const activeRequests = isRecord(activity) ? finiteOrNull(activity.processing) : null
  const waitingRequests = isRecord(activity) ? finiteOrNull(activity.waiting) : null

  const memoryUsedBytes = isRecord(memory) ? finiteOrNull(memory.usedBytes) : null
  const memoryMaxBytes = isRecord(memory) ? finiteOrNull(memory.maxBytes) : null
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
    // fresh probe reading downstream. Never filled from a source read.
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
