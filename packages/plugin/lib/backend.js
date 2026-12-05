// Backend boundary for the DSH host process (run 39, DEC-39-01/02).
//
// The connection's kind selects exactly ONE engine source through
// selectEngineSource; the host only ever sees read({signal}) => snapshot, so the
// routing core never learns about an engine's wire shape. An unknown kind is an
// error, not a fallback to another engine.
import { createOmlxTelemetry } from "./telemetry.js"
import { createOmlxSource } from "./engines/omlx.js"
import { createMlxServeSource } from "./engines/mlx-serve.js"
import { selectEngineSource, engineKindOf } from "./engines/select.js"
import { createSnapshotReader } from "./engines/snapshot.js"

/** True when the selected engine has the oMLX admin surface (memory, queue). */
export const hasAdminSurface = (kind) => kind === "omlx"

export const createLocalBackend = (options = {}) => {
  const kind = engineKindOf({ kind: options.kind ?? "omlx" })
  if (kind === null) throw new Error("unsupported local backend: " + String(options.kind))
  const selected = selectEngineSource(
    { kind, endpoint: options.baseUrl, apiKey: options.apiKey },
    {
      getConnection: () => ({ kind, endpoint: options.baseUrl, apiKey: options.apiKey }),
      fetchImpl: options.fetchImpl,
      now: options.now
    }
  )
  if (selected.error !== null || selected.source === null) {
    throw new Error("unsupported local backend: " + String(options.kind))
  }
  const source = selected.source
  // oMLX keeps its existing telemetry reader byte-for-byte (its tests lock the
  // snapshot contract); the source-based reader is used for the others and is
  // exercised for oMLX by the contract suite. This keeps run 39 from silently
  // changing oMLX numbers while the seam lands.
  // The reader is a FUNCTION, not a promise: r39-wire caught this integration bug
  // (snapshotFromSource is async, so calling it eagerly made backend.read a Promise
  // and index.js then treated the backend itself as the reader).
  const read =
    kind === "omlx" && options.useSourceReader !== true
      ? createOmlxTelemetry(options)
      : createSnapshotReader(source, { now: options.now })
  return { kind, source, read }
}

export { createOmlxSource, createMlxServeSource }
