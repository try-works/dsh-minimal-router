import * as EffectContext from "effect/Context";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { DefinitionError, UnknownRequestContext } from "./DefinitionError.js";
const registry = new Map();
/**
 * A service middleware provides to a request, such as the current actor. It
 * belongs to the request: a command carries it to its aggregate's `decide`,
 * and a read carries it to `validate`. Both may run elsewhere, such as in a
 * Durable Object, so it has a schema. Policies provide it themselves when
 * they send commands.
 *
 * ### Declaring a request context
 * **Example:** The current actor
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 *
 * export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
 *   "Bank/CurrentActor",
 *   Schema.Struct({ customerId: Schema.String }),
 * ) {}
 * ```
 *
 * ### Providing it from middleware
 * **Example:** A session middleware that provides it
 * ```typescript
 * import * as RpcMiddleware from "effect/rpc/RpcMiddleware";
 * import * as Schema from "effect/Schema";
 * import { CurrentActor } from "./CurrentActor.ts";
 *
 * export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {}
 *
 * export class Session extends RpcMiddleware.Service<Session, { provides: CurrentActor }>()(
 *   "Bank/Session",
 *   { error: Unauthorized },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = () => (key, schema) => {
    const Tag = EffectContext.Service()(key);
    const codec = Schema.toCodecJson(schema);
    registry.set(key, {
        tag: Tag,
        // oxlint-disable-next-line effecttsgo/schema-sync -- context codecs are sync by contract
        encode: Schema.encodeUnknownSync(codec),
        // oxlint-disable-next-line effecttsgo/schema-sync -- context codecs are sync by contract
        decode: Schema.decodeUnknownSync(codec),
    });
    return class extends Tag {
        static schema = schema;
    };
};
/**
 * Encode every request context service present in the current fiber.
 *
 * @internal
 */
export const capture = Effect.gen(function* () {
    const captured = {};
    for (const [key, entry] of registry) {
        const value = yield* Effect.serviceOption(entry.tag);
        if (Option.isSome(value))
            captured[key] = entry.encode(value.value);
    }
    return captured;
});
/**
 * Decode a request's context back into services, for `decide` or `validate`.
 *
 * @internal
 */
export const restore = Effect.fn(function* (json) {
    let context = EffectContext.empty();
    for (const [key, value] of Object.entries(json)) {
        const entry = registry.get(key);
        if (!entry)
            return yield* Effect.die(new DefinitionError({ reason: new UnknownRequestContext({ key }) }));
        context = EffectContext.add(context, entry.tag, entry.decode(value));
    }
    return context;
});
//# sourceMappingURL=RequestContext.js.map