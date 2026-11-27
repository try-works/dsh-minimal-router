import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
/**
 * A keyed, append-only log: one ordered list of entries per key, kept and
 * replayable. A projection writes it; clients read it through an Api, guarded
 * like a view: middleware and rejections on the declaration, `validate` on
 * its Layer. Its latest entry is its current
 * value, so a stream of snapshots serves both "what is it now?" (`peek`) and
 * "tell me every change" (`watch`, `events`).
 *
 * ### Declaring a stream
 * **Example:** An account card, one entry per change
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 * import { Account } from "./Account.ts";
 *
 * export class CardChanged extends Domain.Event("CardChanged", {
 *   owner: Schema.String,
 *   balance: Schema.Int,
 * }) {}
 *
 * export class AccountCard extends Domain.Stream("AccountCard", {
 *   key: Account,
 *   entries: [CardChanged],
 * }) {}
 * ```
 *
 * ### Writing it from a projection
 * A projection lists the streams it writes, then appends for the input it is
 * handling.
 *
 * **Example:** Append a card for every summary change
 * ```typescript
 * export class AccountCards extends Domain.Projection("AccountCards", {
 *   from: [AccountSummary],
 *   key: Account,
 *   on: [MoneyDeposited],
 *   writes: [AccountCard],
 * }) {}
 *
 * export const AccountCardsLive = AccountCards.toLayer(
 *   Effect.gen(function* () {
 *     const cards = yield* AccountCard;
 *     return Effect.fn(function* (batch) {
 *       for (const input of batch) {
 *         yield* cards.append(input, new CardChanged({ owner: input.state.owner, balance: input.state.balance }));
 *       }
 *     });
 *   }),
 * );
 * ```
 *
 * ### Validating reads
 * `validate` judges the key's latest entry, on its Layer. A stream that
 * declares `middleware` or `rejects` needs it.
 *
 * **Example:** Only the card's owner reads it
 * ```typescript
 * export const AccountCardLive = AccountCard.toLayer(
 *   Effect.succeed(
 *     Effect.fn(function* (_request, latest) {
 *       const actor = yield* CurrentActor;
 *       if (latest && latest.event.owner !== actor.customerId) return yield* new NotOwner();
 *     }),
 *   ),
 * );
 * ```
 *
 * ### Reading it
 * **Example:** Through an Api
 * ```typescript
 * const latest = yield* bank.AccountCard.peek(accountId);
 * yield* bank.AccountCard.watch(accountId).pipe(
 *   Stream.runForEach(({ state: card }) => Effect.log(card)),
 * );
 * ```
 *
 * ### Annotating streams
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * An Api's read tools, CLI help and OpenAPI document show its `description`
 * after the sentence for each call.
 *
 * **Example:** A description
 * ```typescript
 * export class AccountCard extends Domain.Stream(
 *   "AccountCard",
 *   { key: Account, entries: [CardChanged] },
 *   { description: "An account's card, with an entry each time it changes." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (name, definition, annotations = {}) => {
    const Tag = Context.Service()(`alchemy/Domain/Stream/${name}`);
    const Validator = Context.Service()(`alchemy/Domain/Stream/${name}/Validator`);
    return class extends Tag {
        static Validator = Validator;
        static toLayer(build) {
            return Layer.effect(Validator, Effect.map(build, (validate) => ({ validate })));
        }
        static kind = "Stream";
        static annotations = annotations;
        static streamName = name;
        static definition = definition;
    };
};
//# sourceMappingURL=Stream.js.map