import * as Schema from "effect/Schema";
/**
 * A fact your domain recorded, named in the past tense. Aggregates record
 * events; their state, every view and every policy follow from them.
 *
 * ### Declaring events
 * **Example:** An event with data
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 *
 * export class MoneyDeposited extends Domain.Event("MoneyDeposited", {
 *   amount: Schema.Int,
 *   balanceAfter: Schema.Int,
 * }) {}
 * ```
 *
 * **Example:** An event with no data
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 *
 * export class AccountClosed extends Domain.Event("AccountClosed") {}
 * ```
 *
 * ### Annotating events
 * The third argument is its annotations, which are the event Schema's
 * annotations too.
 *
 * **Example:** A description
 * ```typescript
 * export class MoneyDeposited extends Domain.Event("MoneyDeposited", {
 *   amount: Schema.Int,
 * }, {
 *   description: "Money arrived in an account. The amount is in cents.",
 * }) {}
 * ```
 *
 * @primitive
 */
export const make = (tag, fields = {}, annotations = {}) => {
    const schemaAnnotations = annotations;
    // The base type is conditional on `Self`, so it is not a constructor until `make` returns.
    const Base = Schema.TaggedClass(tag)(tag, fields, schemaAnnotations);
    return class extends Base {
        static kind = "Event";
        static annotations = schemaAnnotations;
        static tag = tag;
    };
};
//# sourceMappingURL=Event.js.map