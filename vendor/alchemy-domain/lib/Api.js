import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Deferred from "effect/Deferred";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Effectable from "effect/Effectable";
import * as Exit from "effect/Exit";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import { HttpServerRequest } from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Rpc from "effect/rpc/Rpc";
import * as RpcClient from "effect/rpc/RpcClient";
import * as RpcClientError from "effect/rpc/RpcClientError";
import * as RpcGroup from "effect/rpc/RpcGroup";
import * as RpcMessage from "effect/rpc/RpcMessage";
import * as RpcSerialization from "effect/rpc/RpcSerialization";
import * as RpcServer from "effect/rpc/RpcServer";
import * as Schema from "effect/Schema";
import * as Socket from "effect/socket/Socket";
import * as Stream from "effect/Stream";
import * as Tracer from "effect/Tracer";
import * as Command from "./Command.js";
import { DefinitionError, NotInModel, UnroutedCommand } from "./DefinitionError.js";
import { matches } from "./Filter.js";
import * as Key from "./Key.js";
import * as Middleware from "./Middleware.js";
import * as Model from "./Model.js";
import { captureContext } from "./Platform.js";
import { nameOf, readRpcs } from "./ReadRpcs.js";
import * as RequestContext from "./RequestContext.js";
import * as Watch from "./Watch.js";
const rpcsOf = (entry) => entry.kind === "Command" || entry.kind === "Query" ? [entry.rpc] : Object.values(readRpcs(entry));
// ---------------------------------------------------------------- handlers
/**
 * Only an entry's declared errors are public. Anything else (an
 * infrastructure error, an undeclared rejection) becomes a defect, so it
 * never leaks as a typed error the client cannot decode.
 */
const declaredOnly = (rpc) => {
    const props = rpc;
    const isDeclared = Schema.is(props.errorSchema);
    const success = props.successSchema;
    const isDeclaredInStream = success.error ? Schema.is(success.error) : isDeclared;
    return {
        effect: (effect) => Effect.catchIf(effect, (e) => !isDeclared(e), (e) => Effect.die(e)),
        stream: (stream) => Stream.catchIf(stream, (e) => !isDeclaredInStream(e), (e) => Stream.die(e)),
    };
};
const caughtUpAt = (seq) => ({ _tag: "CaughtUp", cursor: seq });
/**
 * A key's events from `start`, with a `CaughtUp` frame after its history: the
 * events up to `end`, the key's `seq` when the read began. `keep` judges and
 * filters each event after the end is found, so a filtered-out last event
 * still ends the history.
 */
const withCaughtUp = (start, end, events, seqOf, keep) => {
    let sent = start >= end;
    const rest = events.pipe(Stream.mapEffect((event) => keep(event).pipe(Effect.map((out) => {
        if (sent || seqOf(event) < end)
            return out;
        sent = true;
        return [...out, caughtUpAt(seqOf(event))];
    }))), Stream.flatMap((out) => Stream.fromIterable(out)));
    return start >= end ? Stream.concat(Stream.succeed(caughtUpAt(start)), rest) : rest;
};
const notInModel = (_apiModel, unresolved) => unresolved.length === 0 ? undefined : new DefinitionError({ reason: unresolved[0] });
const handlersOf = (apiModel, entries, unresolved) => Effect.gen(function* () {
    const problem = notInModel(apiModel, unresolved);
    if (problem)
        return yield* Effect.die(problem);
    const internals = yield* Model.Internals;
    const handlers = {};
    for (const entry of entries) {
        if (entry.kind === "Command") {
            const aggregate = internals.commands.get(entry.tag);
            if (!aggregate) {
                return yield* Effect.die(new DefinitionError({ reason: new UnroutedCommand({ command: entry.tag }) }));
            }
            const declared = declaredOnly(entry.rpc);
            // Runs inside the command's middleware, so the context it provides
            // (the session's actor) travels with the command to its aggregate.
            handlers[entry.tag] = ({ target, commandId, input }) => declared.effect(
            // oxlint-disable-next-line effecttsgo/new-schema-class -- `make` on a generic command class loses its instance type
            aggregate.send(target, new entry(input), { commandId }).pipe(Effect.map((receipt) => ({
                reply: receipt.reply,
                stream: receipt.stream,
                version: receipt.version,
            }))));
            continue;
        }
        if (entry.kind === "Query") {
            const query = internals.queries.get(entry.queryName);
            if (!query) {
                return yield* Effect.die(new DefinitionError({
                    reason: new NotInModel({ entity: entry.queryName, model: apiModel.modelName }),
                }));
            }
            const declared = declaredOnly(entry.rpc);
            // Runs inside the query's middleware, so the handler reads the context it provides.
            handlers[entry.queryName] = ({ input, after, take, atLeast }) => declared.effect(query.run(input, { after, take, atLeast }));
            continue;
        }
        const name = nameOf(entry);
        const rpcs = readRpcs(entry);
        const validate = internals.validators.get(name);
        const check = (mode, key) => (state) => validate ? validate({ mode, key }, state) : Effect.void;
        const effect = (rpc, handle) => (payload) => declaredOnly(rpc).effect(handle(payload));
        const stream = (rpc, handle) => (payload) => declaredOnly(rpc).stream(handle(payload));
        if (entry.kind === "Stream") {
            const host = internals.streamHosts.get(name);
            const key = entry.definition.key;
            const refOf = (id) => Key.refOf(key, id);
            const latest = (id) => host.peek(refOf(id)).pipe(Effect.orDie, Effect.map(Option.getOrNull));
            handlers[`${name}.peek`] = effect(rpcs.get, ({ key: id, atLeast }) => host.peek(refOf(id), { atLeast }).pipe(Effect.flatMap((found) => {
                const entry = Option.getOrNull(found);
                return check("get", refOf(id))(entry).pipe(Effect.as(entry));
            })));
            handlers[`${name}.watch`] = stream(rpcs.watch, ({ key: id }) => host.watch(refOf(id)).pipe(Stream.mapEffect((found) => {
                const entry = Option.getOrNull(found);
                return check("watch", refOf(id))(entry).pipe(Effect.as({ state: entry, cursor: entry?.envelope.seq ?? 0 }));
            })));
            handlers[`${name}.events`] = stream(rpcs.events, ({ key: id, after, where }) => {
                const start = after ?? 0;
                return Stream.unwrap(latest(id).pipe(Effect.map((last) => withCaughtUp(start, last?.envelope.seq ?? 0, host.events(refOf(id), { after: start }), (entry) => entry.envelope.seq, 
                // Each entry is judged as the key's latest entry at that point.
                (entry) => matches(where, entry.event)
                    ? check("events", refOf(id))(entry).pipe(Effect.as([entry]))
                    : Effect.succeed([])))));
            });
            handlers[`${name}.list`] = effect(rpcs.list, ({ key: id, where, order, take, after }) => latest(id).pipe(Effect.flatMap((entry) => check("list", refOf(id))(entry)), Effect.andThen(host.list(refOf(id), {
                where: where,
                order,
                take,
                after,
            }))));
            continue;
        }
        if (entry.kind === "View") {
            const host = internals.viewHosts.get(name);
            const key = entry.definition.key;
            const refOf = (id) => Key.refOf(key, id);
            const visible = (state, where) => state !== null && matches(where, state) ? state : null;
            handlers[`${name}.get`] = effect(rpcs.get, ({ key: id, atLeast, where }) => host.get(refOf(id), { atLeast }).pipe(Effect.flatMap((found) => {
                const state = Option.getOrNull(found);
                return check("get", refOf(id))(state).pipe(Effect.as(visible(state, where)));
            })));
            const viewStore = internals.views.get(name);
            // From the stored snapshots, so each state comes with the seq it is valid at.
            handlers[`${name}.watch`] = stream(rpcs.watch, ({ key: id, where }) => viewStore.changes(id).pipe(Stream.mapEffect((snapshot) => {
                const state = snapshot.state === null
                    ? null
                    : internals.kernel.decodeViewState(entry, snapshot.state);
                return check("watch", refOf(id))(state).pipe(Effect.as({ state: visible(state, where), cursor: snapshot.seq }));
            })));
            handlers[`${name}.events`] = stream(rpcs.events, ({ key: id, after, where }) => {
                const start = after ?? 0;
                return Stream.unwrap(viewStore.read(id).pipe(Effect.map((snapshot) => withCaughtUp(start, snapshot.seq, host.events(refOf(id), { after: start }), (entry) => entry.envelope.seq, (entry) => matches(where, entry.event)
                    ? check("events", refOf(id))(entry.state).pipe(Effect.as([entry]))
                    : Effect.succeed([])))));
            });
            handlers[`${name}.snapshot`] = effect(rpcs.snapshot, ({ key: id, atLeast, where }) => host
                .snapshot(refOf(id), { atLeast })
                .pipe(Effect.flatMap(({ state, cursor }) => check("get", refOf(id))(state).pipe(Effect.as({ state: visible(state, where), cursor })))));
            handlers[`${name}.list`] = effect(rpcs.list, ({ key: id, atLeast, where, order, take, after }) => host.get(refOf(id), { atLeast }).pipe(Effect.flatMap((found) => found.pipe(Option.getOrNull, check("list", refOf(id)))), Effect.andThen(host.list(refOf(id), {
                where: where,
                order,
                take,
                after,
            }))));
        }
    }
    return handlers;
});
// ---------------------------------------------------------------- live reads
/** The query parameter carrying a live read's request (a WebSocket upgrade cannot carry a body). */
const LIVE_PARAM = "read";
/**
 * A live read as the client sends it: the Effect RPC request's id, tag and
 * payload, plus the cursor to resume from after a reconnect. Never headers:
 * a URL ends up in logs, so a live read authenticates with what its upgrade
 * request carries (in a browser, its cookies).
 */
const LiveRequest = Schema.Struct({
    id: Schema.Union([Schema.String, Schema.Number]),
    tag: Schema.String,
    payload: Schema.Unknown,
    cursor: Schema.optional(Schema.Number),
    /** The client's span, as the RPC protocol carries it, so the read joins the caller's trace. */
    traceId: Schema.optional(Schema.String),
    spanId: Schema.optional(Schema.String),
    sampled: Schema.optional(Schema.Boolean),
});
const decodeLiveRequest = Schema.decodeUnknownOption(Schema.fromJsonString(LiveRequest));
/** The live read the current request asks for, if its query parameter decodes. */
const liveRequestOf = (request) => {
    const raw = new URL(request.url, "http://localhost").searchParams.get(LIVE_PARAM);
    return raw === null ? undefined : Option.getOrUndefined(decodeLiveRequest(raw));
};
/**
 * Serve live reads (`watch` and `events`) as WebSockets. The read's
 * middleware runs here, in the Worker, against the upgrade request's own
 * headers (cookies, in a browser); the context it provides travels with
 * the subscription to the object that owns the key, which pushes to the
 * socket on every commit. A refused read still connects, to deliver its
 * typed rejection.
 */
const liveReads = (entries, internals, middleware) => {
    const reads = new Map();
    for (const entry of entries) {
        if (entry.kind === "Command" || entry.kind === "Query")
            continue;
        const name = nameOf(entry);
        const store = entry.kind === "View" ? internals.views.get(name) : internals.streams.get(name);
        const rpcs = readRpcs(entry);
        reads.set(`${name}.watch`, { rpc: rpcs.watch, mode: "watch", store });
        reads.set(`${name}.events`, { rpc: rpcs.events, mode: "events", store });
    }
    return Effect.gen(function* () {
        const request = yield* HttpServerRequest;
        const live = liveRequestOf(request);
        const read = live && reads.get(live.tag);
        if (!live || !read)
            return HttpServerResponse.text("Unknown live read", { status: 400 });
        if (!read.store?.connect) {
            return HttpServerResponse.text("This platform streams live reads as responses", {
                status: 501,
            });
        }
        const payload = yield* Schema.decodeUnknownEffect(Schema.toCodecJson(read.rpc.payloadSchema))(live.payload).pipe(Effect.option);
        if (Option.isNone(payload))
            return HttpServerResponse.text("Invalid live read", { status: 400 });
        const { key, where, after } = payload.value;
        yield* Effect.annotateCurrentSpan({ "domain.read": live.tag, "domain.key": String(key) });
        // Run the read's middleware, as the RPC server would, around capturing what it provides.
        let authorized = RequestContext.capture;
        for (const service of read.rpc.middlewares) {
            const run = Context.getUnsafe(middleware, service);
            authorized = run(authorized, {
                rpc: read.rpc,
                client: new Rpc.ServerClient(0),
                requestId: RpcMessage.RequestId(live.id),
                headers: request.headers,
                payload: payload.value,
            });
        }
        const subscription = {
            requestId: live.id,
            mode: read.mode,
            where: where,
            context: {},
            cursor: live.cursor ?? (read.mode === "watch" ? -1 : (after ?? 0)),
        };
        const judged = yield* authorized.pipe(Effect.map((context) => ({ ...subscription, context })), Effect.catch((error) => Watch.refuse(read.rpc, error).pipe(Effect.orDie, Effect.map((refused) => ({ ...subscription, refused })))));
        return yield* read.store.connect(String(key), judged);
    }).pipe(
    // A live read continues the trace of the client that opened it, like an RPC call.
    (effect) => Effect.flatMap(HttpServerRequest, (request) => {
        const live = liveRequestOf(request);
        return effect.pipe(Effect.withSpan(`Domain.read ${live?.tag ?? "unknown"}`, {
            kind: "server",
            ...(live?.traceId && live.spanId
                ? {
                    parent: Tracer.externalSpan({
                        traceId: live.traceId,
                        spanId: live.spanId,
                        sampled: live.sampled ?? true,
                    }),
                }
                : {}),
        }));
    }));
};
/** Shape the flat Effect RPC client into commands and queries, plus view and stream namespaces. */
const nest = (entries, flat) => {
    const client = {};
    for (const entry of entries) {
        if (entry.kind === "Command") {
            const send = flat[entry.tag];
            client[entry.tag] = (target, input = {}, { commandId, ...options } = {}) => send({ target, commandId, input }, options);
            continue;
        }
        if (entry.kind === "Query") {
            const name = entry.queryName;
            const ask = (input, options = {}) => {
                const { headers, ...rest } = options;
                return flat[name]({ input, ...rest }, { headers });
            };
            if (!entry.definition.paged) {
                client[name] = ask;
                continue;
            }
            const pages = (input, { after, atLeast, ...options } = {}) => Stream.unfold({ after, atLeast, done: false }, (state) => state.done
                ? Effect.succeed(undefined)
                : Effect.map(ask(input, { ...options, after: state.after, atLeast: state.atLeast }), (result) => {
                    const page = result;
                    // The first page already waited for `atLeast`; later pages read the same store.
                    const next = {
                        after: page.cursor ?? undefined,
                        atLeast: undefined,
                        done: page.cursor === null,
                    };
                    return [page, next];
                }));
            client[name] = Object.assign(ask, {
                pages,
                entries: (input, options) => Stream.flatMap(pages(input, options), (page) => Stream.fromIterable(page.entries)),
            });
            continue;
        }
        const name = nameOf(entry);
        const call = (method) => (key, options = {}) => {
            const { headers, ...rest } = options;
            return flat[`${name}.${method}`]({ key, ...rest }, { headers });
        };
        client[name] =
            entry.kind === "View"
                ? {
                    get: call("get"),
                    watch: call("watch"),
                    events: call("events"),
                    list: call("list"),
                    snapshot: call("snapshot"),
                }
                : { peek: call("peek"), watch: call("watch"), events: call("events"), list: call("list") };
    }
    return client;
};
/**
 * Serves an Api in the caller's process and connects a client to it. Messages
 * are encoded as on the wire but never leave memory.
 */
const makeProtocolInProcess = (model, entries, unresolved, group) => Layer.effect(RpcClient.Protocol, Effect.gen(function* () {
    const codecFor = Schema.toCodecJson;
    const disconnects = yield* Queue.unbounded();
    const clientIds = new Set();
    let toServer = (_, __) => Effect.void;
    let toClient = (_, __) => Effect.void;
    const server = yield* RpcServer.Protocol.make((write) => {
        toServer = write;
        return Effect.succeed({
            disconnects,
            send: (clientId, response) => toClient(clientId, response),
            end: () => Effect.void,
            clientIds: Effect.sync(() => new Set(clientIds)),
            initialMessage: Effect.succeedNone,
            supportsAck: true,
            supportsTransferables: false,
            supportsSpanPropagation: true,
            supportsNotifications: false,
            codecFor,
        });
    });
    const protocol = yield* RpcClient.Protocol.make((write) => {
        toClient = write;
        return Effect.succeed({
            send: (clientId, request) => toServer(clientId, request),
            supportsAck: true,
            supportsTransferables: false,
            codecFor,
        });
    });
    const handlers = yield* handlersOf(model, entries, unresolved);
    // The middleware services in the caller's scope run for every request.
    yield* RpcServer.make(group).pipe(Effect.provide(Layer.mergeAll(Layer.succeed(RpcServer.Protocol, server), group.toLayer(handlers))), Effect.forkScoped);
    return RpcClient.Protocol.of({
        ...protocol,
        run: (clientId, write) => Effect.suspend(() => {
            clientIds.add(clientId);
            return protocol.run(clientId, write);
        }).pipe(Effect.onExit(() => {
            clientIds.delete(clientId);
            return Queue.offer(disconnects, clientId);
        })),
    });
}));
// The names an Api lists that its model does not hold.
const Unresolved = Symbol.for("alchemy/Domain/Api/Unresolved");
// A class so `class BankApi extends Domain.Api(...) {}` works.
const build = (name, model, entries, unresolved, group, annotations) => {
    const client = RpcClient.make(group).pipe(Effect.map((flat) => nest(entries, flat)));
    const Client = Context.Service()(`alchemy/Domain/Api/${name}/Client`);
    const commands = entries.filter((entry) => entry.kind === "Command");
    const rejectionClasses = [...new Set(commands.flatMap((command) => command.rejects))];
    const rejections = rejectionClasses.length === 0 ? Schema.Never : Schema.Union(rejectionClasses);
    // Serve the Api over HTTP (Effect RPC, NDJSON), with live reads over WebSockets.
    const serve = Effect.gen(function* () {
        const handlers = yield* handlersOf(model, entries, unresolved);
        // The middleware services (declared in the Api's requirements), for every request.
        const middleware = yield* captureContext();
        const layer = Layer.mergeAll(group.toLayer(handlers), RpcSerialization.layerNdjson, Layer.succeedContext(middleware));
        // One server per request: Workers forbid sharing I/O objects across requests.
        const rpc = RpcServer.toHttpEffect(group).pipe(Effect.flatten, Effect.provide(layer));
        const live = liveReads(entries, yield* Model.Internals, middleware);
        const fetch = Effect.gen(function* () {
            const request = yield* HttpServerRequest;
            return request.headers.upgrade?.toLowerCase() === "websocket" ? yield* live : yield* rpc;
        });
        return { fetch };
    });
    // The client for the life of the caller's scope, over the given protocol.
    const clientOver = (protocol) => Effect.flatMap(Layer.build(protocol), (context) => Effect.provide(client, context));
    const layerClient = Layer.effect(Client, client);
    const inProcess = makeProtocolInProcess(model, entries, unresolved, group);
    return Object.assign(class {
    }, 
    // The class is an Effect: `yield* MyApi` serves it.
    Effectable.Prototype({ label: `alchemy/Domain/Api<${name}>`, evaluate: () => serve }), {
        kind: "Api",
        annotations,
        apiName: name,
        model,
        serves: entries,
        [Unresolved]: unresolved,
        commands,
        rejections,
        group,
        client,
        Client,
        layerClient,
        clientHttp: (url) => clientOver(protocolHttp(url)),
        layerClientHttp: (url) => layerClient.pipe(Layer.provide(protocolHttp(url))),
        clientWebSocket: (url) => clientOver(protocolWebSocket(url)),
        layerClientWebSocket: (url) => layerClient.pipe(Layer.provide(protocolWebSocket(url))),
        clientInProcess: clientOver(inProcess),
        layerClientInProcess: layerClient.pipe(Layer.provide(inProcess)),
    });
};
/**
 * The public surface of a domain for one kind of client: the commands it may
 * send, the views and streams it may read, and the queries it may ask. Nothing in an Api needs a handler. The class is an Effect: `yield* MyApi`
 * gives a Worker its `fetch`. Call it with a typed client over
 * `Domain.protocolHttp`, `Domain.protocolWebSocket` or
 * `Domain.protocolInProcess`, or with `clientHttp`, `clientWebSocket` or
 * `clientInProcess`, which provide them.
 *
 * ### Declaring an Api
 * **Example:** What customers may reach
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import { Account, DepositMoney, WithdrawMoney } from "./Account.ts";
 * import { AccountSummary } from "./AccountSummary.ts";
 * import { Bank } from "./Bank.ts";
 *
 * // Serving something Bank does not hold is a type error; nothing unlisted is served.
 * export class CustomerApi extends Domain.Api("CustomerApi", {
 *   model: Bank,
 *   commands: ["DepositMoney", "WithdrawMoney"],
 *   views: ["AccountSummary"],
 * }) {}
 * ```
 *
 * ### Serving it from a Worker
 * **Example:** The Api as a Worker's fetch
 * ```typescript
 * import * as Cloudflare from "@alchemy.run/cloudflare";
 * import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
 * import * as Effect from "effect/Effect";
 * import * as Layer from "effect/Layer";
 * import { Bank, BankPolicies } from "./Bank.ts";
 * import { CustomerApi } from "./CustomerApi.ts";
 * import { SessionLive } from "./Session.ts";
 *
 * const BankLive = SessionLive.pipe(
 *   Layer.provideMerge(Bank.layer(BankPolicies)),
 *   Layer.provide(DomainCloudflare.layerDurableObjects()),
 * );
 *
 * export default class BankWorker extends Cloudflare.Worker<BankWorker>()(
 *   "BankWorker",
 *   { main: import.meta.url },
 *   Effect.gen(function* () {
 *     const api = yield* CustomerApi;
 *     return { fetch: api.fetch };
 *   }).pipe(Effect.provide(BankLive)),
 * ) {}
 * ```
 *
 * ### Calling it
 * `Domain.protocolWebSocket` sends commands, `get` and `list` over HTTP, and
 * opens a WebSocket for each `watch` and `events`, pushed by the object that
 * owns the key. `Domain.protocolHttp` sends everything over HTTP.
 *
 * **Example:** A typed client
 * ```typescript
 * const bank = yield* CustomerApi.client;
 * const { reply } = yield* bank.DepositMoney(accountId, { amount: 1_000 });
 * const summary = yield* bank.AccountSummary.get(accountId);
 * yield* bank.AccountSummary.watch(accountId).pipe(
 *   Stream.runForEach(({ state }) => Effect.log(state?.balance)),
 * );
 * ```
 *
 * ### Calling it in process
 * `clientInProcess` serves the Api in the caller's process, through the
 * middleware of everything it serves, with nothing sent over a network. Code that has
 * already authenticated its caller provides a middleware Layer that trusts it.
 *
 * **Example:** A webhook that deposits as the system
 * ```typescript
 * const asSystem = Layer.succeed(Session, (effect) =>
 *   Effect.provideService(effect, CurrentActor, system("payments-webhook")),
 * );
 * const bank = yield* CustomerApi.clientInProcess.pipe(Effect.provide(asSystem));
 * yield* bank.DepositMoney(accountId, { amount: 1_000 });
 * ```
 *
 * ### Annotating Apis
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * Its `description` heads the CLI's root help and is the OpenAPI document's
 * `info.description`.
 *
 * **Example:** A description
 * ```typescript
 * export class CustomerApi extends Domain.Api(
 *   "CustomerApi",
 *   { model: Bank, commands: ["DepositMoney"], views: ["AccountSummary"] },
 *   { description: "The bank, as a customer reaches it." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (name, options, annotations = {}) => {
    const { model } = options;
    // What the Api lists but cannot serve, as the message it dies with when served.
    const unresolved = [];
    const pick = (all, names, nameOfT) => names === undefined
        ? all
        : names.flatMap((n) => {
            const found = all.find((t) => nameOfT(t) === n);
            if (found === undefined)
                unresolved.push(new NotInModel({ entity: n, model: model.modelName }));
            return found === undefined ? [] : [found];
        });
    const serves = [
        ...pick(model.commands, options.commands, (c) => c.tag),
        ...pick(model.views, options.views, (v) => v.viewName),
        ...pick(model.streams, options.streams, (s) => s.streamName),
        ...pick(model.queries, options.queries, (q) => q.queryName),
    ];
    return build(name, model, serves, unresolved, RpcGroup.make(...serves.flatMap(rpcsOf)), annotations);
};
/**
 * The HTTP protocol for an Api client (NDJSON, so streams work). Live reads
 * are streamed responses, which the platform feeds by polling the key; use
 * {@link protocolWebSocket} to have them pushed instead. Requires an
 * `HttpClient`, e.g. `FetchHttpClient.layer`.
 */
export const protocolHttp = (url) => RpcClient.layerProtocolHttp({ url }).pipe(Layer.provide(RpcSerialization.layerNdjson));
/**
 * The protocol for a client in the same process as the model. It serves the
 * Api right there: the middleware of everything it serves runs, from the Layers
 * in scope, and nothing leaves memory. Requires the hosted Domain, like
 * serving the Api.
 * In a Worker, build it per request.
 */
export const protocolInProcess = (api) => makeProtocolInProcess(api.model, api.serves, api[Unresolved], api.group);
/** A frame of a live read: an Effect RPC message, plus the cursor to resume from. */
const LiveFrame = Schema.StructWithRest(Schema.Struct({ _tag: Schema.String, cursor: Schema.optional(Schema.Number) }), [Schema.Record(Schema.String, Schema.Unknown)]);
const decodeLiveFrame = Schema.decodeUnknownEffect(Schema.fromJsonString(LiveFrame));
/** The RPCs served as live reads. */
const isLiveRead = (tag) => tag.endsWith(".watch") || tag.endsWith(".events");
/** Attempts in a row a live read may fail to (re)connect before it fails. */
const RECONNECTS = 8;
/**
 * The WebSocket protocol for an Api client. Calls (commands, `get`, `list`)
 * go over HTTP like {@link protocolHttp}; every live read (`watch`,
 * `events`) opens its own WebSocket, which the Api hands to the object that
 * owns the key (on Cloudflare, its Durable Object). Each commit is pushed
 * down the socket, so nothing polls and the object hibernates in between. A
 * dropped socket reconnects and resumes after the last value it delivered.
 *
 * A browser cannot set headers on a WebSocket, and a URL ends up in logs,
 * so headers client middleware attaches apply to calls only. A live read
 * authenticates with what its upgrade request carries: in a browser, the
 * cookies of the Api's origin, so serve the app and the Api from one origin
 * and keep sessions in an `HttpOnly`, `SameSite` cookie. Requires an
 * `HttpClient` and a `Socket.WebSocketConstructor`
 * (`Socket.layerWebSocketConstructorGlobal` in browsers and Workers).
 *
 * **Example:** Watching a view over a WebSocket
 * ```typescript
 * const BankConnection = CustomerApi.layerClient.pipe(
 *   Layer.provide(Domain.protocolWebSocket("https://bank.example.com/api")),
 *   Layer.provide(Layer.mergeAll(FetchHttpClient.layer, Socket.layerWebSocketConstructorGlobal)),
 * );
 * ```
 */
export const protocolWebSocket = (url) => Layer.effect(RpcClient.Protocol, Effect.gen(function* () {
    const client = HttpClient.mapRequest(yield* HttpClient.HttpClient, HttpClientRequest.prependUrl(url));
    const http = yield* RpcClient.makeProtocolHttp(client).pipe(Effect.provide(RpcSerialization.layerNdjson));
    const constructor = yield* Socket.WebSocketConstructor;
    const socketUrl = url.replace(/^http/, "ws");
    const writers = new Map();
    const stops = new Map();
    const liveRead = (clientId, request) => Effect.gen(function* () {
        let cursor;
        let ended = false;
        let failures = 0;
        const connect = Effect.gen(function* () {
            const live = {
                id: request.id,
                tag: request.tag,
                payload: request.payload,
                cursor,
                ...(request.traceId && request.spanId
                    ? { traceId: request.traceId, spanId: request.spanId, sampled: request.sampled }
                    : {}),
            };
            const socket = yield* Socket.makeWebSocket(`${socketUrl}?${LIVE_PARAM}=${encodeURIComponent(JSON.stringify(live))}`);
            const pull = yield* Socket.readerString(socket);
            while (!ended) {
                for (const text of yield* pull) {
                    const { cursor: next, ...message } = yield* decodeLiveFrame(text);
                    failures = 0;
                    if (next !== undefined)
                        cursor = next;
                    if (message._tag === "Exit")
                        ended = true;
                    yield* Effect.suspend(() => writers.get(clientId)?.(message) ?? Effect.void);
                }
            }
        }).pipe(Effect.scoped, Effect.provideService(Socket.WebSocketConstructor, constructor));
        while (!ended) {
            const exit = yield* Effect.exit(connect);
            if (ended)
                return;
            // A close without an `Exit` (a deploy, an evicted object) reconnects and resumes.
            if (++failures > RECONNECTS) {
                return yield* RpcClientError.RpcClientError.make({
                    reason: RpcClientError.RpcClientDefect.make({
                        message: `Live read ${request.tag} lost its connection`,
                        cause: Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined,
                    }),
                });
            }
            yield* Effect.sleep(Duration.millis(Math.min(5_000, 100 * 2 ** failures)));
        }
    });
    return RpcClient.Protocol.of({
        run: (clientId, write) => Effect.suspend(() => {
            writers.set(clientId, write);
            return http.run(clientId, write);
        }).pipe(Effect.ensuring(Effect.sync(() => writers.delete(clientId)))),
        send: (clientId, request, transferables) => {
            if (request._tag === "Request" && isLiveRead(request.tag)) {
                return Effect.gen(function* () {
                    const stop = yield* Deferred.make();
                    stops.set(String(request.id), stop);
                    yield* Effect.raceFirst(liveRead(clientId, request), Deferred.await(stop)).pipe(Effect.ensuring(Effect.sync(() => stops.delete(String(request.id)))));
                });
            }
            if (request._tag === "Interrupt") {
                const stop = stops.get(String(request.requestId));
                if (stop)
                    return Deferred.succeed(stop, undefined).pipe(Effect.asVoid);
            }
            return http.send(clientId, request, transferables);
        },
        supportsAck: false,
        supportsTransferables: false,
        codecFor: http.codecFor,
    });
}));
//# sourceMappingURL=Api.js.map