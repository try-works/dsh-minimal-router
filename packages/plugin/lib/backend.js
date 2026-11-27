// Backend boundary for the DSH host process. oMLX is the only adapter today;
// future mtplx / mlx-serve adapters return the same normalized snapshot.
import { createOmlxTelemetry } from "./telemetry.js"

export const createLocalBackend = (options = {}) => {
  const kind = options.kind ?? "omlx"
  if (kind !== "omlx") {
    throw new Error("unsupported local backend: " + kind)
  }
  return {
    kind,
    read: createOmlxTelemetry(options)
  }
}
