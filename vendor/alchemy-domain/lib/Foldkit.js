import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Command } from "foldkit";
import { defineMessageUnion } from "foldkit/message";
import * as Key from "./Key.js";
import * as Read from "./Read.js";
import { nameOf } from "./ReadRpcs.js";
import * as View from "./View.js";
/** Per-call headers, resolved at execution time and excluded from replayable args. */
export class CommandHeaders extends Context.Service()("@alchemy.run/domain/Foldkit/CommandHeaders") {
}
/** Page-local command id state. Give each page load a fresh session in Flags. */
export const CommandIds = Schema.Struct({ session: Schema.String, sent: Schema.Number });
/** Allocate an id without reading time or changing the supplied state. */
export const next = (ids) => ({
    commandId: `${ids.session}:${ids.sent}`,
    commandIds: CommandIds.make({ session: ids.session, sent: ids.sent + 1 }),
});
const Receipt = Schema.Struct({ stream: Schema.String, version: Schema.Number });
/** A query's `atLeast`: one receipt, or one per command. */
const Receipts = Schema.Union([Receipt, Schema.Array(Receipt)]);
function commandDefinitions(api) {
    const cases = {};
    for (const command of api.commands) {
        const rejection = Schema.Union(command.rejects);
        const denial = Schema.Union(command.middleware.map((middleware) => middleware.error));
        cases[`Succeeded${command.tag}`] = {
            commandId: Schema.String,
            reply: command.reply ?? Schema.Void,
            receipt: Receipt,
        };
        cases[`Failed${command.tag}`] = {
            commandId: Schema.String,
            failure: Schema.Union([
                Schema.TaggedStruct("Rejected", { rejection }),
                Schema.TaggedStruct("Denied", { error: denial }),
                Schema.TaggedStruct("Unknown", {}),
            ]),
        };
    }
    const queries = api.serves.filter((entry) => entry.kind === "Query");
    for (const query of queries) {
        const name = query.queryName;
        cases[`Succeeded${name}`] = {
            requestId: Schema.String,
            result: query.rpc.successSchema,
        };
        cases[`Failed${name}`] = {
            requestId: Schema.String,
            failure: Schema.Union([
                Schema.TaggedStruct("Rejected", {
                    rejection: Schema.Union(query.definition.rejects ?? []),
                }),
                Schema.TaggedStruct("Denied", {
                    error: Schema.Union(query.middleware.map((middleware) => middleware.error)),
                }),
                Schema.TaggedStruct("TimedOut", {}),
                Schema.TaggedStruct("Unknown", {}),
            ]),
        };
    }
    const Message = defineMessageUnion(cases);
    const definitions = { Message };
    for (const query of queries) {
        definitions[query.queryName] = queryDefinition(api, query, Message);
    }
    for (const command of api.commands) {
        const { payloadSchema } = command.rpc;
        definitions[command.tag] = Command.define(command.tag, {
            args: {
                target: Schema.toType(command.target),
                input: Schema.toType(payloadSchema.fields.input),
                commandId: Schema.String,
            },
            messages: [Message],
            execute: Effect.fn(function* ({ target, input, commandId }) {
                const client = (yield* Effect.service(api.Client));
                const headersService = yield* Effect.serviceOption(CommandHeaders);
                const headers = headersService._tag === "Some"
                    ? yield* headersService.value.get(command.tag)
                    : undefined;
                const { reply, stream, version } = yield* client[command.tag](target, input, {
                    commandId,
                    headers,
                });
                return {
                    _tag: `Succeeded${command.tag}`,
                    commandId,
                    reply,
                    receipt: { stream, version },
                };
            }, (effect, { commandId }) => effect.pipe(Effect.catchCauseIf((cause) => Cause.hasFails(cause) || Cause.hasDies(cause), (cause) => Effect.succeed({
                _tag: `Failed${command.tag}`,
                commandId,
                failure: Cause.hasDies(cause)
                    ? { _tag: "Unknown" }
                    : classifyFailure(command, cause.pipe(Cause.findErrorOption, Option.getOrUndefined)),
            })))),
        });
    }
    return definitions;
}
/** One Foldkit Command for one Api query; the reply Message carries the caller's `requestId`. */
const queryDefinition = (api, query, Message) => {
    const name = query.queryName;
    const { payloadSchema } = query.rpc;
    return Command.define(name, {
        args: {
            input: Schema.toType(payloadSchema.fields.input),
            requestId: Schema.String,
            atLeast: Schema.optional(Receipts),
            after: Schema.optional(Schema.String),
            take: Schema.optional(Schema.Number),
        },
        messages: [Message],
        execute: Effect.fn(function* ({ input, requestId, atLeast, after, take }) {
            const client = (yield* Effect.service(api.Client));
            const headersService = yield* Effect.serviceOption(CommandHeaders);
            const headers = headersService._tag === "Some" ? yield* headersService.value.get(name) : undefined;
            const result = yield* client[name](input, {
                headers,
                ...(atLeast === undefined ? {} : { atLeast }),
                ...(after === undefined ? {} : { after }),
                ...(take === undefined ? {} : { take }),
            });
            return { _tag: `Succeeded${name}`, requestId, result };
        }, (effect, { requestId }) => effect.pipe(Effect.catchCauseIf((cause) => Cause.hasFails(cause) || Cause.hasDies(cause), (cause) => Effect.succeed({
            _tag: `Failed${name}`,
            requestId,
            failure: Cause.hasDies(cause)
                ? { _tag: "Unknown" }
                : classifyQueryFailure(query, cause.pipe(Cause.findErrorOption, Option.getOrUndefined)),
        })))),
    });
};
const classifyQueryFailure = (query, error) => {
    if ((query.definition.rejects ?? []).some((rejection) => Schema.is(rejection)(error))) {
        return { _tag: "Rejected", rejection: error };
    }
    if (query.middleware.some((middleware) => Schema.is(middleware.error)(error))) {
        return { _tag: "Denied", error };
    }
    if (Schema.is(View.ConsistencyTimeout)(error))
        return { _tag: "TimedOut" };
    return { _tag: "Unknown" };
};
const classifyFailure = (command, error) => {
    if (command.rejects.some((rejection) => Schema.is(rejection)(error))) {
        return { _tag: "Rejected", rejection: error };
    }
    if (command.middleware.some((middleware) => Schema.is(middleware.error)(error))) {
        return { _tag: "Denied", error };
    }
    return { _tag: "Unknown" };
};
export function make(api) {
    // The signature rejects an Api with an entry named Message; the result union is assigned last.
    const definitions = commandDefinitions(api);
    const { Message } = definitions;
    for (const entry of api.serves) {
        if (entry.kind !== "View" && entry.kind !== "Stream") {
            continue;
        }
        const name = nameOf(entry);
        const flags = entry.kind === "View"
            ? snapshotFlags((entry.definition.state ?? Schema.Never))
            : undefined;
        definitions[name] = {
            watch: (options) => watchRead(api, entry, name, options),
            events: (options) => readEvents(api, entry, name, options),
            ...(flags === undefined
                ? {}
                : {
                    SnapshotFlags: flags,
                    decodeSnapshotFlags: Schema.decodeUnknownOption(flags),
                }),
        };
    }
    definitions.Message = Message;
    return definitions;
}
const keySchemaOf = (entry) => entry.definition.key.pipe(Key.idSchemaOf, Schema.toType);
/** Follow read state and cursor. Pass the result as an entry to Subscription.make. */
function watchRead(api, entry, name, options) {
    return {
        dependenciesSchema: Schema.Struct({
            key: keySchemaOf(entry),
            isEnabled: Schema.Boolean,
        }),
        modelToDependencies: (model) => ({
            key: options.key(model),
            isEnabled: options.isEnabled?.(model) ?? true,
        }),
        dependenciesToStream: ({ key, isEnabled }) => isEnabled
            ? Stream.unwrap(api.Client.pipe(Effect.map((client) => client[name].watch(key)))).pipe(Stream.map(({ state, cursor }) => options.toMessage({ state: Option.fromNullishOr(state), cursor })), Stream.catchCause((cause) => {
                if (Cause.hasDies(cause)) {
                    return Stream.succeed(options.onDefect(cause));
                }
                const error = Cause.findErrorOption(cause);
                return Option.isSome(error)
                    ? Stream.succeed(options.onFailure(error.value))
                    : Stream.failCause(cause);
            }))
            : Stream.empty,
    };
}
function readEvents(api, entry, name, options) {
    const keySchema = keySchemaOf(entry);
    const sameKey = Schema.toEquivalence(keySchema);
    return {
        dependenciesSchema: Schema.Struct({
            key: keySchema,
            cursor: Schema.Option(Schema.Number),
            restartKey: Schema.optional(Schema.Number),
            isEnabled: Schema.Boolean,
        }),
        modelToDependencies: (model) => ({
            key: options.key(model),
            cursor: options.cursor(model),
            restartKey: options.restartKey?.(model),
            isEnabled: options.isEnabled?.(model) ?? true,
        }),
        keepAliveEquivalence: (left, right) => sameKey(left.key, right.key) &&
            left.isEnabled === right.isEnabled &&
            left.restartKey === right.restartKey,
        dependenciesToStream: (_, readDependencies) => Stream.suspend(() => {
            const { key, cursor, isEnabled } = readDependencies();
            if (!isEnabled) {
                return Stream.empty;
            }
            let deliveredCursor = Option.getOrElse(cursor, () => 0);
            return Stream.unwrap(api.Client.pipe(Effect.map((client) => client[name].events(key, {
                after: Option.getOrUndefined(cursor),
            })))).pipe(Stream.filter((frame) => {
                if (Read.isCaughtUp(frame)) {
                    return true;
                }
                const appliedCursor = Option.getOrElse(readDependencies().cursor, () => 0);
                if (frame.envelope.seq <= Math.max(deliveredCursor, appliedCursor)) {
                    return false;
                }
                deliveredCursor = frame.envelope.seq;
                return true;
            }), Stream.map((frame) => Read.isCaughtUp(frame) ? options.onCaughtUp(frame.cursor) : options.onEntry(frame)), Stream.catchCause((cause) => {
                if (Cause.hasDies(cause)) {
                    return Stream.succeed(options.onDefect(cause));
                }
                const error = Cause.findErrorOption(cause);
                return Option.isSome(error)
                    ? Stream.succeed(options.onFailure(error.value))
                    : Stream.failCause(cause);
            }));
        }),
    };
}
/** Decode snapshot wire data in Flags, converting null state to Option.none. */
const snapshotFlags = (state) => Schema.Struct({
    state: Schema.OptionFromNullOr(state),
    cursor: Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
});
//# sourceMappingURL=Foldkit.js.map