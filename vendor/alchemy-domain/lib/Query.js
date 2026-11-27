import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Rpc from "effect/rpc/Rpc";
import * as Schema from "effect/Schema";
import { inputSchema } from "./internal.js";
import * as Middleware from "./Middleware.js";
import * as Telemetry from "./Telemetry.js";
import * as View from "./View.js";
/** A receipt on the wire. */
const Receipt = Schema.Struct({ stream: Schema.String, version: Schema.Number });
/** The receipts a client passed as `atLeast`, as a list. @internal */
export const receiptsOf = (atLeast) => atLeast === undefined ? [] : Array.isArray(atLeast) ? atLeast : [atLeast];
/**
 * A question a client asks across keys, answered from a store you own: the
 * table, index or warehouse a {@link Projection} writes. Where a view is one
 * key's read model, a query is a message, like a command: it declares its
 * input, its result, the middleware that guards it, and the rejections it
 * may return. Its Layer is one handler: it checks who may ask, then reads
 * the store, scoped to what the caller may see. List it in the model's
 * `queries`, and in an Api to give clients a typed method.
 *
 * ### Declaring a query
 * **Example:** An account's ledger, a page at a time
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 * import { AccountId } from "./Account.ts";
 * import { Ledger } from "./Ledger.ts";
 * import { NotOwner } from "./NotOwner.ts";
 * import { Session } from "./Session.ts";
 *
 * export const LedgerEntry = Schema.Struct({ id: Schema.String, kind: Schema.String, amount: Schema.Int });
 *
 * export class AccountLedger extends Domain.Query("AccountLedger", {
 *   input: { account: AccountId },
 *   success: LedgerEntry,
 *   paged: true,
 *   waitsFor: [Ledger],
 *   middleware: [Session],
 *   rejects: [NotOwner],
 * }) {}
 * ```
 *
 * ### Implementing it
 * The construction Effect runs once and resolves the store and any model
 * member the handler reads. The handler gets the input and, for a paged
 * query, the page asked for. It refuses a caller by failing with one of the
 * query's rejections, and returns the entries and the cursor of the next
 * page (`null` on the last, never a short page).
 *
 * **Example:** Checking the caller, then reading the projection's store
 * ```typescript
 * export const AccountLedgerLive = AccountLedger.toLayer(
 *   Effect.gen(function* () {
 *     const store = yield* LedgerStore;
 *     const summaries = yield* AccountSummary;
 *     return Effect.fn(function* ({ account }, page) {
 *       const actor = yield* CurrentActor;
 *       const summary = yield* summaries.get(Account.ref(account)).pipe(Effect.orDie);
 *       const owner = Option.getOrNull(summary)?.customerId;
 *       if (owner && owner !== actor.customerId) return yield* new NotOwner();
 *       return yield* store.forAccount(account, page);
 *     });
 *   }),
 * );
 * ```
 *
 * ### Asking it
 * Most calls are plain reads and get what the store holds now.
 *
 * **Example:** A page at a time
 * ```typescript
 * const page = yield* bank.AccountLedger({ account: accountId }, { take: 20 });
 * if (page.cursor) yield* bank.AccountLedger({ account: accountId }, { after: page.cursor });
 * ```
 *
 * **Example:** Every entry, as a Stream
 * ```typescript
 * const entries = yield* bank.AccountLedger.entries({ account: accountId }).pipe(Stream.runCollect);
 * ```
 *
 * Right after its own command, a client passes the command's receipt as
 * `atLeast`. The query finds the keys to wait on in that command's events,
 * waits until every read in `waitsFor` has handled them, then runs the handler.
 * The caller passes receipts, never projections or keys: one, or one per
 * command when it wrote to several aggregate instances.
 *
 * **Example:** Reading your own write
 * ```typescript
 * const receipt = yield* bank.DepositMoney(accountId, { amount: 100 });
 * const page = yield* bank.AccountLedger({ account: accountId }, { atLeast: receipt });
 * ```
 *
 * ### Annotating queries
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * An Api's MCP tools, CLI help and OpenAPI document show its `description`.
 *
 * **Example:** A description
 * ```typescript
 * export class AccountLedger extends Domain.Query(
 *   "AccountLedger",
 *   { input: { account: AccountId }, success: LedgerRow, paged: true },
 *   { description: "One account's ledger, a page at a time." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (name, definition, annotations = {}) => {
    const rejects = definition.rejects ?? [];
    const errors = [
        ...rejects,
        ...((definition.waitsFor ?? []).length > 0 ? [View.ConsistencyTimeout] : []),
    ];
    const middleware = definition.middleware ?? [];
    const rpc = Rpc.make(name, {
        payload: {
            input: inputSchema(definition.input),
            atLeast: Schema.optional(Schema.Union([Receipt, Schema.Array(Receipt)])),
            ...(definition.paged
                ? { after: Schema.optional(Schema.String), take: Schema.optional(Schema.Number) }
                : {}),
        },
        success: definition.paged
            ? Schema.Struct({
                entries: Schema.Array(definition.success ?? Schema.Void),
                cursor: Schema.NullOr(Schema.String),
            })
            : (definition.success ?? Schema.Void),
        error: errors.length === 0 ? Schema.Never : Schema.Union(errors),
    });
    const Tag = Context.Service()(`alchemy/Domain/Query/${name}`);
    return class extends Tag {
        static kind = "Query";
        static annotations = annotations;
        static queryName = name;
        static definition = definition;
        static middleware = middleware;
        static rpc = Middleware.apply(rpc, middleware);
        static toLayer(build, options = {}) {
            return Layer.effect(Tag, Effect.map(build, (handle) => ({ handle, options })));
        }
    };
};
const nameOfWaitable = (read) => read.kind === "Projection"
    ? read.projectionName
    : read.kind === "View"
        ? read.viewName
        : read.streamName;
/**
 * Host a query: wait for the caller's writes, run its handler, traced as
 * `Domain.query <Name>` and counted by outcome.
 *
 * @internal
 */
export const host = (query, implementation, model, caughtUpOf) => {
    const def = query.definition;
    const name = query.queryName;
    const take = implementation.options.take;
    const max = Math.max(1, Math.floor(take?.max ?? 500));
    const fallback = Math.min(max, Math.max(1, Math.floor(take?.default ?? 50)));
    return {
        run: (input, { after, take, atLeast }) => Effect.gen(function* () {
            const receipts = receiptsOf(atLeast);
            // Every receipt, through every projection: each command's events name its own keys.
            for (const receipt of receipts) {
                for (const read of def.waitsFor ?? []) {
                    yield* caughtUpOf(read)(receipt).pipe(Effect.withSpan(`Domain.caughtUp ${nameOfWaitable(read)}`, {
                        attributes: {
                            "domain.stream": receipt.stream,
                            "domain.version": receipt.version,
                        },
                    }));
                }
            }
            if (!def.paged)
                return yield* implementation.handle(input, undefined);
            const size = take === undefined ? fallback : Math.min(max, Math.max(1, Math.floor(take)));
            const page = (yield* implementation.handle(input, {
                after,
                take: size,
            }));
            yield* Effect.annotateCurrentSpan("domain.query.rows", page.entries.length);
            return page;
        }).pipe(
        // The model's members fill in under the request's own services.
        Effect.updateContext((context) => Context.merge(model, context)), Effect.onExit((exit) => {
            const outcome = Exit.isSuccess(exit)
                ? "ok"
                : Option.match(Cause.findErrorOption(exit.cause), {
                    onNone: () => "defect",
                    onSome: Telemetry.outcomeOf,
                });
            return Effect.andThen(Effect.annotateCurrentSpan("domain.outcome", outcome), Telemetry.record(Telemetry.queries, {
                "domain.query": name,
                "domain.outcome": outcome,
            }));
        }), Effect.withSpan(`Domain.query ${name}`, { attributes: { "domain.query": name } })),
    };
};
//# sourceMappingURL=Query.js.map