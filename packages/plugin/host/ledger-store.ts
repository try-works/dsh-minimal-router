import { Effect, Ref } from "effect"
import type { LedgerRow } from "../../domain/src/ledger.ts"

export interface LedgerStore {
  readonly record: (row: LedgerRow) => Effect.Effect<LedgerRow>
  readonly list: Effect.Effect<ReadonlyArray<LedgerRow>>
}

export const createLedgerStore = Effect.gen(function*() {
  const rows = yield* Ref.make<ReadonlyArray<LedgerRow>>([])
  return {
    record: (row: LedgerRow) =>
      Ref.update(rows, (current) => [row, ...current]).pipe(Effect.as(row)),
    list: Ref.get(rows)
  } satisfies LedgerStore
})
