import * as Context from "effect/Context";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { evolveView } from "./internal.js";
/**
 * Raised by `waitFor` when the predicate does not hold before the timeout.
 */
export class WaitTimeout extends Data.TaggedError("WaitTimeout") {
}
/**
 * Raised by a read `atLeast` a write when the view, stream or projection
 * (named in `view`) has not handled the write's events before the timeout. A
 * client receives it like a rejection.
 */
export class ConsistencyTimeout extends Schema.TaggedError()("ConsistencyTimeout", {
    view: Schema.String,
    key: Schema.String,
    stream: Schema.String,
    version: Schema.Number,
}) {
}
/**
 * A read model: events folded into state per key, kept up to date as new
 * events arrive. A view can emit events of its own, route one event to
 * several keys, and decide who may read it.
 *
 * ### Folding events into state
 * **Example:** An account's balance
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 * import { Account } from "./Account.ts";
 *
 * export class AccountSummary extends Domain.View("AccountSummary", {
 *   from: [Account],
 *   key: Account,
 *   state: Schema.Struct({ balance: Schema.Int }),
 *   initial: { balance: 0 },
 *   evolve: {
 *     MoneyDeposited: (v, e) => ({ ...v, balance: e.balanceAfter }),
 *     MoneyWithdrawn: (v, e) => ({ ...v, balance: e.balanceAfter }),
 *   },
 * }) {}
 * ```
 *
 * ### Emitting events
 * **Example:** One statement line per movement
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 * import { Account } from "./Account.ts";
 *
 * export class StatementLine extends Domain.Event("StatementLine", {
 *   kind: Schema.Literals(["deposit", "withdrawal"]),
 *   amount: Schema.Int,
 * }) {}
 *
 * export class Statement extends Domain.View("Statement", {
 *   from: [Account],
 *   key: Account,
 *   events: [StatementLine],
 *   emit: {
 *     MoneyDeposited: (e) => new StatementLine({ kind: "deposit", amount: e.amount }),
 *     MoneyWithdrawn: (e) => new StatementLine({ kind: "withdrawal", amount: e.amount }),
 *   },
 * }) {}
 * ```
 *
 * ### Routing one event to several keys
 * **Example:** A transfer appears on both accounts
 * ```typescript
 * keyOf: {
 *   TransferRequested: {
 *     out: ({ event }) => Account.ref(event.from),
 *     in: ({ event }) => Account.ref(event.to),
 *   },
 * },
 * ```
 *
 * ### Keying by a value
 * **Example:** One schedule per org, with no Org aggregate
 * ```typescript
 * key: OrgId, // a string Schema
 * keyOf: { Tour: ({ event }) => event.orgId },
 * ```
 *
 * ### Validating reads
 * The declaration lists the middleware that guards reads and the rejections
 * they may fail with. Its Layer, one `validate` function, judges each read: on every
 * `get`, `snapshot` and `list`, and on every change while a client watches.
 * A view that declares either needs its Layer.
 *
 * **Example:** Only the owner may read
 * ```typescript
 * export class AccountSummary extends Domain.View("AccountSummary", {
 *   from: [Account],
 *   key: Account,
 *   middleware: [Session],
 *   rejects: [NotOwner],
 *   state: Schema.Struct({ owner: Schema.NullOr(Schema.String), balance: Schema.Int }),
 *   initial: { owner: null, balance: 0 },
 *   evolve: { MoneyDeposited: (v, e) => ({ ...v, balance: e.balanceAfter }) },
 * }) {}
 *
 * export const AccountSummaryLive = AccountSummary.toLayer(
 *   Effect.succeed(
 *     Effect.fn(function* (_request, summary) {
 *       const actor = yield* CurrentActor;
 *       if (summary?.owner && summary.owner !== actor.customerId) return yield* new NotOwner();
 *     }),
 *   ),
 * );
 * ```
 *
 * ### Annotating views
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * An Api's read tools, CLI help and OpenAPI document show its `description`
 * after the sentence for each call.
 *
 * **Example:** A description
 * ```typescript
 * export class AccountSummary extends Domain.View(
 *   "AccountSummary",
 *   {
 *     from: [Account],
 *     key: Account,
 *     state: Schema.Struct({ balance: Schema.Int }),
 *     initial: { balance: 0 },
 *     evolve: { MoneyDeposited: (_, e) => ({ balance: e.balanceAfter }) },
 *   },
 *   { description: "An account's balance." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (name, definition, annotations = {}) => {
    const Tag = Context.Service()(`alchemy/Domain/View/${name}`);
    const Validator = Context.Service()(`alchemy/Domain/View/${name}/Validator`);
    return class extends Tag {
        static Validator = Validator;
        static toLayer(build) {
            return Layer.effect(Validator, Effect.map(build, (validate) => ({ validate })));
        }
        static kind = "View";
        static annotations = annotations;
        static viewName = name;
        static definition = definition;
        /** The view's state schema. */
        static State = definition.state;
        /** Derived values, computed from a state when read. */
        static computed = definition.computed ?? {};
        /** Apply one input to one key's state, as the server's view does. */
        static evolve(state, input) {
            return evolveView({ definition }, state, input);
        }
    };
};
//# sourceMappingURL=View.js.map