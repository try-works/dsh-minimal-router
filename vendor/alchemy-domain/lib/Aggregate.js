import { CurrentActivity } from "alchemy/WorkflowEncoding";
import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { DefinitionError, UnhandledCommand } from "./DefinitionError.js";
import { judge, settle, targetId as internalTargetId } from "./internal.js";
import * as RequestContext from "./RequestContext.js";
/**
 * Metadata recorded with every committed event. Its schema is what Api clients
 * decode, so the wire carries every field.
 */
export const Envelope = Schema.Struct({
    /** The id of the aggregate instance that committed the event. */
    id: Schema.String,
    /** The stream the event belongs to, e.g. `Account/a-1`. */
    stream: Schema.String,
    /** The event's sequence number within its stream, starting at 1. */
    seq: Schema.Number,
    /** The commit time. */
    at: Schema.DateTimeUtc,
    /** The id of the command that produced the event. */
    commandId: Schema.String,
    /**
     * The id of the first command in the chain that led here: the same for a
     * command, the events it records, and every reaction and command they cause.
     */
    correlationId: Schema.String,
});
/**
 * The command scheduled with this id already ran, so it can no longer be
 * cancelled: a deadline that fired before it was cancelled.
 */
export class AlreadyExecuted extends Data.TaggedError("AlreadyExecuted") {
}
/** The scheduled command with this id was already cancelled. */
export class AlreadyCancelled extends Data.TaggedError("AlreadyCancelled") {
}
/** No command was ever scheduled with this id on the instance. */
export class NotScheduled extends Data.TaggedError("NotScheduled") {
}
/**
 * Run an aggregate's own `decide` and `evolve` for one command, without a
 * platform: the same events and state, or the same rejection, as the server
 * for the same state, id and time. Use it to show a command's outcome before
 * the server answers.
 *
 * An effectful decision runs here synchronously, as the kernel runs it: a
 * rejection fails with itself, and a `decide` that suspends or dies gives
 * `Unpredictable`. `predict` never throws.
 */
/**
 * One decision for one command, as the kernel and `predict` run it: the
 * command's handler, given the instance's state. `undefined` when `decide`
 * has no handler for the command.
 *
 * @internal
 */
export const decisionOf = (aggregate, state, command, ctx) => {
    const handler = aggregate.definition.decide[command._tag];
    return handler ? handler(state, command, ctx) : undefined;
};
export const predict = (aggregate, state, command, options) => {
    const def = aggregate.definition;
    const cls = def.commands.find((c) => c.tag === command._tag);
    const version = options.version ?? 0;
    const commandId = options.commandId ?? "";
    const stream = `${aggregate.aggregateName}/${String(options.id)}`;
    let decision = cls
        ? decisionOf(aggregate, state, command, {
            id: options.id,
            now: options.now,
            commandId,
            stream,
            version,
        })
        : undefined;
    if (!cls || decision === undefined) {
        return {
            _tag: "Unpredictable",
            cause: Cause.die(new DefinitionError({
                reason: new UnhandledCommand({
                    aggregate: aggregate.aggregateName,
                    command: command._tag,
                }),
            })),
        };
    }
    if (Effect.isEffect(decision)) {
        const settled = decision.pipe(Effect.provideContext((options.context ?? Context.empty())), Effect.runSyncExit, settle);
        if (settled._tag === "Failed")
            return { _tag: "Unpredictable", cause: settled.cause };
        decision = settled.decision;
    }
    const judged = judge(aggregate.aggregateName, cls, decision);
    if (judged._tag === "Undeclared")
        return { _tag: "Unpredictable", cause: Cause.die(judged.error) };
    if (judged._tag === "Rejected")
        return judged;
    const envelopes = [];
    let next = state;
    judged.events.forEach((event, index) => {
        const envelope = {
            id: options.id,
            stream,
            seq: version + index + 1,
            at: options.now,
            commandId,
            correlationId: options.correlationId ?? commandId,
        };
        envelopes.push(envelope);
        next = def.evolve[event._tag](next, event, envelope);
    });
    return { _tag: "Accepted", events: judged.events, envelopes, state: next };
};
const RefClass = Symbol.for("alchemy/Domain/Ref.class");
/** @internal */
export const refClass = (ref) => ref[RefClass];
/**
 * One entity that decides, such as a bank account: a consistency boundary.
 * It takes a command, checks it against its current state, and records events
 * or returns a rejection. Each instance handles one command at a time, and
 * its events, new state and reply commit together.
 *
 * ### Deciding and evolving
 * **Example:** An account that refuses overdrafts
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 *
 * export const AccountId = Schema.String.pipe(Schema.brand("AccountId"));
 *
 * export class MoneyWithdrawn extends Domain.Event("MoneyWithdrawn", {
 *   amount: Schema.Int,
 *   balanceAfter: Schema.Int,
 * }) {}
 *
 * export class InsufficientFunds extends Domain.Rejection("InsufficientFunds", {
 *   balance: Schema.Int,
 *   requested: Schema.Int,
 * }) {}
 *
 * export class WithdrawMoney extends Domain.Command("WithdrawMoney", {
 *   target: AccountId,
 *   input: { amount: Schema.Int },
 *   events: [MoneyWithdrawn],
 *   rejects: [InsufficientFunds],
 *   reply: { balance: Schema.Int },
 * }) {}
 *
 * export class Account extends Domain.Aggregate("Account", {
 *   id: AccountId,
 *   state: Schema.Struct({ balance: Schema.Int }),
 *   initial: { balance: 0 },
 *   commands: [WithdrawMoney],
 *   decide: {
 *     WithdrawMoney: (account, cmd) =>
 *       cmd.amount > account.balance
 *         ? new InsufficientFunds({ balance: account.balance, requested: cmd.amount })
 *         : [new MoneyWithdrawn({ amount: cmd.amount, balanceAfter: account.balance - cmd.amount })],
 *   },
 *   evolve: {
 *     MoneyWithdrawn: (_, e) => ({ balance: e.balanceAfter }),
 *   },
 *   reply: {
 *     WithdrawMoney: (s) => ({ balance: s.balance }),
 *   },
 * }) {}
 * ```
 *
 * ### Authorizing in decide
 * A handler can be an `Effect.fn` that reads what its command's middleware
 * provides.
 *
 * **Example:** Only the owner may withdraw
 * ```typescript
 * decide: {
 *   WithdrawMoney: Effect.fn(function* (account, cmd) {
 *     const actor = yield* CurrentActor;
 *     if (actor.customerId !== account.owner) return yield* new NotOwner();
 *     return [new MoneyWithdrawn({ amount: cmd.amount, balanceAfter: account.balance - cmd.amount })];
 *   }),
 * },
 * ```
 *
 * ### Sending and scheduling
 * **Example:** From a policy or your own code
 * ```typescript
 * const accounts = yield* Account;
 * const { reply } = yield* accounts.send(accountId, new WithdrawMoney({ amount: 30 }));
 * yield* accounts.schedule(accountId, new SendStatement(), { after: "30 days", commandId: "statement" });
 * yield* accounts.unschedule(accountId, "statement"); // cancel it while it is pending
 * ```
 *
 * ### Annotating aggregates
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * **Example:** A description
 * ```typescript
 * export class Account extends Domain.Aggregate(
 *   "Account",
 *   {
 *     id: AccountId,
 *     state: Schema.Struct({ balance: Schema.Int }),
 *     initial: { balance: 0 },
 *     commands: [DepositMoney],
 *     decide: { DepositMoney: (account, cmd) => [new MoneyDeposited({ balanceAfter: account.balance + cmd.amount })] },
 *     evolve: { MoneyDeposited: (_, e) => ({ balance: e.balanceAfter }) },
 *   },
 *   { description: "A bank account, which keeps its own balance." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const makeRef = (aggregate, id) => {
    const ref = { aggregate: aggregate.aggregateName, id };
    Object.defineProperty(ref, RefClass, { value: aggregate, enumerable: false });
    return ref;
};
/** The stream id of a ref, e.g. `Account/a-1`. */
export const streamOf = (ref) => `${ref.aggregate}/${ref.id}`;
/** The id addressed by a {@link Target}. @internal */
export const targetId = internalTargetId;
/**
 * Deterministic command ids for sends made while a policy handles a trigger,
 * so a re-run of the same trigger is deduplicated by the target aggregate.
 *
 * @internal
 */
export class PolicyRun extends Context.Service()("alchemy/Domain/PolicyRun") {
}
/**
 * The command id for a send: the caller's; inside a saga step, the step's
 * next id, so a step that runs again sends the same commands; the policy
 * run's next deterministic id; or a fresh one.
 *
 * @internal
 */
export const commandIdFor = (options, random) => options?.commandId !== undefined
    ? Effect.succeed(options.commandId)
    : Effect.gen(function* () {
        // A step is the narrower scope: a saga started by a policy runs inside it.
        const step = yield* Effect.serviceOption(CurrentActivity);
        if (Option.isSome(step))
            return step.value.next();
        const policy = yield* Effect.serviceOption(PolicyRun);
        if (Option.isSome(policy))
            return policy.value.next();
        return yield* random.uuidV4();
    });
/**
 * Declare an aggregate: a consistency boundary keyed by id that decides
 * commands against its current state and records events.
 *
 * The class is also a service tag: `yield* Customer` gives its {@link Client}
 * (`send`, `state`), provided by the Domain's Layer.
 *
 * **Example:** Declaring an aggregate
 * ```typescript
 * export class Customer extends Domain.Aggregate("Customer", {
 *   id: CustomerId,
 *   state: CustomerState,
 *   initial: { _tag: "New" },
 *   commands: [Register], // declares events: [CustomerRegistered]
 *   decide: {
 *     Register: (account, customer, cmd) =>
 *       customer._tag === "Registered" ? new AlreadyRegistered() : [new CustomerRegistered({ name: cmd.name })],
 *   },
 *   evolve: {
 *     CustomerRegistered: (account, _, e) => ({ _tag: "Registered", name: e.name }),
 *   },
 * }) {}
 *
 * const customers = yield* Customer;
 * yield* customers.send("c-1", new Register({ name: "sam" }));
 * ```
 */
export const make = (name, definition, annotations = {}) => {
    const Tag = Context.Service()(`alchemy/Domain/Aggregate/${name}`);
    // oxlint-disable-next-line effecttsgo/schema-sync -- ids decode synchronously when building refs
    const decodeId = Schema.decodeUnknownSync(definition.id);
    return class extends Tag {
        static kind = "Aggregate";
        static annotations = annotations;
        static aggregateName = name;
        static definition = {
            ...definition,
            events: [...new Set(definition.commands.flatMap((command) => command.events))],
        };
        /** Address one instance of this aggregate. */
        static ref(id) {
            return makeRef(this, decodeId(id));
        }
        /** Decide a command locally. See {@link predict}. */
        static predict(state, command, options) {
            return predict(this, state, command, options);
        }
    };
};
//# sourceMappingURL=Aggregate.js.map