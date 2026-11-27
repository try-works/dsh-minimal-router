import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
/**
 * Consumes events into a store you own: a database, a search index, a
 * warehouse, or a `Domain.Stream`. Inputs are routed to keys and handled in
 * order per key, at least once, and batched if its Layer says so. A projection
 * never sends commands: replaying it must never act on the world again.
 *
 * The declaration holds what it means (sources, partitioning, events, the
 * streams it writes). Its Layer holds how it runs: the handler, and options
 * such as batching.
 *
 * ### Writing to a database
 * **Example:** A ledger table, one row per movement
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Effect from "effect/Effect";
 * import { Account } from "./Account.ts";
 * import { MoneyDeposited } from "./DepositMoney.ts";
 * import { LedgerStore } from "./LedgerStore.ts";
 *
 * export class Ledger extends Domain.Projection("Ledger", {
 *   from: [Account],
 *   key: Account,
 *   on: [MoneyDeposited],
 * }) {}
 *
 * export const LedgerLive = Ledger.toLayer(
 *   Effect.gen(function* () {
 *     const store = yield* LedgerStore;
 *     return Effect.fn(function* (batch) {
 *       yield* store.upsert(
 *         batch.map(({ key, event, envelope }) => ({
 *           id: `${envelope.stream}:${envelope.seq}`,
 *           account: key.id,
 *           amount: event.amount,
 *         })),
 *       );
 *     });
 *   }),
 *   { batch: { size: 500, wait: "2 seconds" } },
 * );
 * ```
 *
 * ### Reading your own write
 * **Example:** Wait for the projection before querying the store
 * ```typescript
 * const receipt = yield* accounts.send(accountId, new DepositMoney({ amount: 100 }));
 * yield* Ledger.caughtUp(receipt);
 * ```
 *
 * ### Annotating projections
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * Nothing a client calls shows it; it is for the people and the tools that
 * read the model, as `X.annotations`.
 *
 * **Example:** A description
 * ```typescript
 * export class Ledger extends Domain.Projection(
 *   "Ledger",
 *   { from: [Account], key: Account, on: [MoneyDeposited, MoneyWithdrawn] },
 *   { description: "Every money movement on an account, oldest first." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (name, definition, annotations = {}) => {
    const Tag = Context.Service()(`alchemy/Domain/Projection/${name}`);
    const Progress = Context.Service()(`alchemy/Domain/Projection/${name}/Progress`);
    return class extends Tag {
        static kind = "Projection";
        static annotations = annotations;
        static projectionName = name;
        static definition = definition;
        static Progress = Progress;
        static caughtUp(receipt, options) {
            return Effect.gen(function* () {
                const progress = yield* Progress;
                return yield* progress.caughtUp(receipt, options);
            });
        }
        static toLayer(build, options = {}) {
            return Layer.effect(Tag, Effect.map(build, (handle) => ({ handle, options })));
        }
    };
};
/** @internal */
export const batchMillis = (options) => options.batch
    ? {
        size: Math.max(1, options.batch.size),
        waitMillis: options.batch.wait
            ? Duration.toMillis(Duration.fromInputUnsafe(options.batch.wait))
            : 0,
    }
    : undefined;
//# sourceMappingURL=Projection.js.map