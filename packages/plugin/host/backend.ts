import type { Effect } from "effect"
import {
  createTelemetryClient,
  type TelemetryClientOptions,
  type TelemetryError,
  type TelemetrySnapshot
} from "./telemetry.ts"

/**
 * Backend boundary for the local model pool.
 *
 * Routing consumes the normalized TelemetrySnapshot only. oMLX is the current
 * adapter; mtplx / mlx-serve adapters implement this interface without changing
 * the decision engine, ledger or host routing.
 */
export type LocalBackendKind = "omlx"

export interface LocalBackend {
  readonly kind: LocalBackendKind
  readonly read: Effect.Effect<TelemetrySnapshot, TelemetryError>
}

export interface OmlxBackendOptions extends TelemetryClientOptions {
  readonly kind?: "omlx"
}

export const createLocalBackend = (options: OmlxBackendOptions): LocalBackend => {
  const kind = options.kind ?? "omlx"
  if (kind !== "omlx") throw new Error("unsupported local backend: " + kind)
  return { kind, read: createTelemetryClient(options).read }
}
