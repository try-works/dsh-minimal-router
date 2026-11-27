import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import { HttpServerRequest } from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Option from "effect/Option";
import * as Rpc from "effect/rpc/Rpc";
import * as RpcSchema from "effect/rpc/RpcSchema";
import * as Schema from "effect/Schema";
import * as Socket from "effect/socket/Socket";
import * as Stream from "effect/Stream";
import { matches } from "./Filter.js";
import * as Key from "./Key.js";
import { readRpcs } from "./ReadRpcs.js";
import * as RequestContext from "./RequestContext.js";
const codecCache = new WeakMap();
/** The JSON codecs Effect RPC uses for a stream RPC's chunks and exit. */
const codecsOf = (rpc) => {
    const cached = codecCache.get(rpc);
    if (cached)
        return cached;
    const props = rpc;
    const success = RpcSchema.isStreamSchema(props.successSchema)
        ? props.successSchema.success
        : Schema.Any;
    const codecs = {
        chunk: Schema.encodeUnknownEffect(Schema.toCodecJson(Schema.NonEmptyArray(success))),
        exit: Schema.encodeUnknownEffect(Schema.toCodecJson(Rpc.exitSchema(rpc))),
    };
    codecCache.set(rpc, codecs);
    return codecs;
};
/** Encode a read's refusal (a middleware error) as the `Exit` that ends it. */
export const refuse = (rpc, error) => codecsOf(rpc).exit(Exit.fail(error));
/**
 * Judge each item in order and encode what passes: one `Chunk` of the kept
 * values, then, if `validate` rejected an item, the `Exit` that ends the read.
 */
const encode = (validate, entry, subscription, ref, items, cursor) => Effect.gen(function* () {
    const rpcs = readRpcs(entry);
    const rpc = subscription.mode === "watch" ? rpcs.watch : rpcs.events;
    const codecs = codecsOf(rpc);
    const context = yield* RequestContext.restore(subscription.context);
    const values = [];
    let rejection = Option.none();
    for (const item of items) {
        if (validate && !item.marker) {
            const judged = yield* validate({ mode: subscription.mode, key: ref }, item.state).pipe(Effect.provideContext(context), Effect.result);
            if (judged._tag === "Failure") {
                rejection = Option.some(judged.failure);
                break;
            }
        }
        if (Option.isSome(item.value))
            values.push(item.value.value);
    }
    const messages = [];
    if (values.length > 0) {
        messages.push({
            _tag: "Chunk",
            requestId: subscription.requestId,
            values: yield* codecs.chunk(values),
        });
    }
    if (Option.isSome(rejection)) {
        messages.push({
            _tag: "Exit",
            requestId: subscription.requestId,
            exit: yield* codecs.exit(Exit.fail(rejection.value)),
        });
    }
    return {
        messages,
        subscription: { ...subscription, cursor },
        done: Option.isSome(rejection),
    };
}).pipe(Effect.orDie);
/**
 * The first push of an `events` read is its history: mark its end once, with
 * a `CaughtUp` item after the history's items.
 */
const markCaughtUp = (subscription, items, cursor) => subscription.caughtUpSent
    ? { subscription, items }
    : {
        subscription: { ...subscription, caughtUpSent: true },
        items: [
            ...items,
            {
                state: null,
                value: Option.some({ _tag: "CaughtUp", cursor }),
                marker: true,
            },
        ],
    };
const where = (subscription) => subscription.where;
/** What a view key's subscriber receives after a commit (or when it connects). */
export const viewPush = (kernel, view, validatorOf) => (key, subscription, snapshot, entries) => Effect.gen(function* () {
    const ref = Key.refOf(view.definition.key, key);
    if (subscription.mode === "watch") {
        if (snapshot.version <= subscription.cursor) {
            return { messages: [], subscription, done: false };
        }
        const state = snapshot.state === null ? null : kernel.decodeViewState(view, snapshot.state);
        const visible = state !== null && matches(where(subscription), state) ? state : null;
        return yield* encode(validatorOf(view.viewName), view, subscription, ref, [{ state, value: Option.some({ state: visible, cursor: snapshot.seq }) }], snapshot.version);
    }
    const fresh = entries.filter((entry) => entry.seq > subscription.cursor);
    const items = yield* Effect.forEach(fresh, (stored) => Effect.map(kernel.decodeViewEntry(view, stored), (decoded) => ({
        state: decoded.state,
        value: matches(where(subscription), decoded.event) ? Option.some(decoded) : Option.none(),
    })));
    const cursor = fresh.length > 0 ? fresh[fresh.length - 1].seq : subscription.cursor;
    const marked = markCaughtUp(subscription, items, cursor);
    return yield* encode(validatorOf(view.viewName), view, marked.subscription, ref, marked.items, cursor);
});
/** What a stream key's subscriber receives after an append (or when it connects). */
export const streamPush = (kernel, stream, validatorOf) => (key, subscription, meta, entries, latest) => Effect.gen(function* () {
    const ref = Key.refOf(stream.definition.key, key);
    if (subscription.mode === "watch") {
        if (meta.seq <= subscription.cursor) {
            return { messages: [], subscription, done: false };
        }
        const decoded = latest ? yield* kernel.decodeStreamEntry(latest) : null;
        return yield* encode(validatorOf(stream.streamName), stream, subscription, ref, [{ state: decoded, value: Option.some({ state: decoded, cursor: meta.seq }) }], meta.seq);
    }
    const fresh = entries.filter((entry) => entry.seq > subscription.cursor);
    // Each entry is judged as the key's latest entry at that point.
    const items = yield* Effect.forEach(fresh, (stored) => Effect.map(kernel.decodeStreamEntry(stored), (decoded) => ({
        state: decoded,
        value: matches(where(subscription), decoded.event) ? Option.some(decoded) : Option.none(),
    })));
    const cursor = fresh.length > 0 ? fresh[fresh.length - 1].seq : subscription.cursor;
    const marked = markCaughtUp(subscription, items, cursor);
    return yield* encode(validatorOf(stream.streamName), stream, marked.subscription, ref, marked.items, cursor);
});
/**
 * Serve a live read's WebSocket (the current request) in this process: send
 * what it starts with, then push on every change to the key, until the read
 * ends or the client goes. For platforms whose keys live in the process that
 * serves the Api, so no object holds the socket.
 */
export const serveSocket = (subscription, push, changes) => Effect.gen(function* () {
    const request = yield* HttpServerRequest;
    const socket = yield* request.upgrade;
    const writer = yield* socket.writer;
    let current = subscription;
    const send = (message) => writer.write(JSON.stringify({ ...message, cursor: current.cursor }));
    if (subscription.refused !== undefined) {
        yield* send({
            _tag: "Exit",
            requestId: subscription.requestId,
            exit: subscription.refused,
        }).pipe(Effect.andThen(writer.write(new Socket.CloseEvent(1000, ""))), Effect.ignore);
        return HttpServerResponse.empty({ status: 101 });
    }
    // Deliver one push; whether the read ended.
    const deliver = Effect.gen(function* () {
        const pushed = yield* push(current);
        current = pushed.subscription;
        for (const message of pushed.messages)
            yield* send(message);
        return pushed.done;
    });
    const pushes = Effect.gen(function* () {
        if (yield* deliver)
            return;
        yield* changes.pipe(Stream.mapEffect(() => deliver), Stream.takeUntil((done) => done), Stream.runDrain);
    }).pipe(Effect.andThen(writer.write(new Socket.CloseEvent(1000, ""))), Effect.catchCause(() => writer.write(new Socket.CloseEvent(1011, "Domain could not push to this read"))), Effect.ignore);
    // The client closed: stop pushing.
    const closed = Effect.scoped(Effect.flatMap(socket.reader, ({ pull }) => Effect.forever(pull))).pipe(Effect.ignore);
    yield* Effect.raceFirst(pushes, closed);
    return HttpServerResponse.empty({ status: 101 });
}).pipe(Effect.scoped);
//# sourceMappingURL=Watch.js.map