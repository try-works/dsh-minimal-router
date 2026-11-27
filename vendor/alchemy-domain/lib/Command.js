import * as Rpc from "effect/rpc/Rpc";
import * as Schema from "effect/Schema";
import { inputSchema } from "./internal.js";
import * as Middleware from "./Middleware.js";
const build = (tag, options, rpc, annotations) => {
    // The base type is conditional on `Self`, so it is not a constructor until `make` returns.
    const Base = Schema.TaggedClass(tag)(tag, options.input ?? {});
    return class extends Base {
        static kind = "Command";
        static annotations = annotations;
        static tag = tag;
        static target = options.target;
        static events = options.events ?? [];
        static rejects = options.rejects ?? [];
        static reply = options.reply ? Schema.Struct(options.reply) : undefined;
        static middleware = options.middleware ?? [];
        static rpc = rpc;
    };
};
/**
 * A request to change one aggregate instance. It names the instance it
 * targets, its input, the events it may record, the rejections it may return,
 * the middleware that guards it, and the reply its caller receives.
 *
 * ### Declaring a command
 * **Example:** A command with its event and rejection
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
 * ```
 *
 * ### Guarding it with middleware
 * `middleware` runs in order before the command reaches its aggregate. What
 * it provides, such as the current actor, is what `decide` may read.
 *
 * **Example:** Requiring a session and a second factor
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 * import { AccountId, MoneyWithdrawn } from "./Account.ts";
 * import { MfaChallenge } from "./MfaChallenge.ts";
 * import { Session } from "./Session.ts";
 *
 * export class WithdrawMoney extends Domain.Command("WithdrawMoney", {
 *   target: AccountId,
 *   middleware: [Session, MfaChallenge],
 *   input: { amount: Schema.Int },
 *   events: [MoneyWithdrawn],
 *   reply: { balance: Schema.Int },
 * }) {}
 * ```
 *
 * ### Sending it once
 * Pass a `commandId`, and a resend with the same id returns the first
 * receipt instead of applying the command again.
 *
 * **Example:** An idempotent send through an Api
 * ```typescript
 * const receipt = yield* bank.WithdrawMoney(accountId, { amount: 2_000 }, { commandId: requestId });
 * ```
 *
 * ### Annotating commands
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * An Api's MCP tools, CLI help and OpenAPI document show its `description`,
 * in place of the sentence they would generate.
 *
 * **Example:** A description
 * ```typescript
 * export class WithdrawMoney extends Domain.Command(
 *   "WithdrawMoney",
 *   { target: AccountId, input: { amount: Schema.Int }, events: [MoneyWithdrawn] },
 *   { description: "Take money out of an account. The amount is in cents." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (tag, options, annotations = {}) => {
    const rejects = options.rejects ?? [];
    const rpc = Rpc.make(tag, {
        payload: {
            target: options.target,
            commandId: Schema.optional(Schema.String),
            input: inputSchema(options.input),
        },
        success: Schema.Struct({
            reply: options.reply ? Schema.Struct(options.reply) : Schema.Void,
            stream: Schema.String,
            version: Schema.Number,
        }),
        error: rejects.length === 0 ? Schema.Never : Schema.Union(rejects),
    });
    return build(tag, options, Middleware.apply(rpc, options.middleware ?? []), annotations);
};
//# sourceMappingURL=Command.js.map