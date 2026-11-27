import { Entity, PlatformDeclaration, } from "@alchemy.run/effect-cluster/Entity";
import { HasNoPool, InstanceStorage, makeNamespace, RunnerHost, } from "@alchemy.run/effect-cluster/Host";
/**
 * Host a domain model (`@alchemy.run/domain`) on Effect Cluster entities.
 *
 * @module
 */
import { PgClient } from "@effect/sql-pg";
import { entrypointLayer, entrypointTag } from "alchemy/Runtime/Bootstrap";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { makeInputGate } from "alchemy/Workers/InputGate";
import { decodeResult, encodeResult, payloadCodec } from "alchemy/WorkflowEncoding";
import { ClusterSchema, DeliverAt, Entity as EffectEntity } from "effect/cluster";
import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Data from "effect/Data";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as ServerRequest from "effect/http/HttpServerRequest";
import { HttpServerRequest } from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as PrimaryKey from "effect/PrimaryKey";
import * as Queue from "effect/Queue";
import * as Random from "effect/Random";
import * as Ref from "effect/Ref";
import { Rpc } from "effect/rpc";
import * as Schema from "effect/Schema";
import * as Scope from "effect/Scope";
import * as Socket from "effect/socket/Socket";
import { SqlClient } from "effect/sql/SqlClient";
import * as Stream from "effect/Stream";
import { DurableDeferred, Workflow, WorkflowEngine } from "effect/workflow";
import { alarmCallbacks, className, makePlatform, ObjectState, parseMultiplexedName, SUBSCRIPTION_HEADER, } from "../DurableObjects.js";
/**
 * Wake an instance at `at`: a persisted message delivered when it is due,
 * so it survives restarts and moves with the instance.
 */
class Wake extends Schema.Class("alchemy/Domain/Cluster/Wake")({
    at: Schema.Number,
    id: Schema.String,
}) {
    [DeliverAt.symbol]() {
        return DateTime.makeUnsafe(this.at);
    }
    [PrimaryKey.symbol]() {
        return `${this.at}/${this.id}`;
    }
}
/** What a live read's socket sends, crossing from the object to the caller that holds the socket. */
const LiveFrame = Schema.Union([
    Schema.TaggedStruct("Frame", { text: Schema.String }),
    Schema.TaggedStruct("Close", { code: Schema.Number, reason: Schema.String }),
]);
/** The method a stub reaches a live read with, instead of a call. */
const LIVE_METHOD = "~live";
/**
 * The live read the current `Live` call serves: `accept` hands its socket
 * to the object, which pushes into the call's frames.
 */
const LiveCall = Context.Reference("alchemy/Domain/Cluster/LiveCall", { defaultValue: () => undefined });
/** A socket whose frames are the `Live` call's, kept by the instance while it is open. */
const liveSocket = (queue, open) => {
    let attachment = null;
    const socket = {
        send: (text) => Effect.asVoid(Queue.offer(queue, { _tag: "Frame", text })),
        close: (code, reason) => Effect.gen(function* () {
            open.delete(socket);
            yield* Queue.offer(queue, { _tag: "Close", code, reason });
            yield* Queue.end(queue);
        }),
        serializeAttachment: (value) => {
            attachment = value === undefined ? null : structuredClone(value);
        },
        deserializeAttachment: () => (attachment === null ? null : structuredClone(attachment)),
    };
    open.set(socket, queue);
    return socket;
};
/**
 * Serve a live read's WebSocket (the current request) here, in the caller,
 * pushed from the object that owns `key`: the object accepts the read over
 * a `Live` call, and each frame it sends is written to the socket.
 */
const connectTo = (namespace, key, subscription) => Effect.gen(function* () {
    const request = yield* HttpServerRequest;
    const stub = namespace.getByName(key);
    const frames = stub[LIVE_METHOD](JSON.stringify({ key, subscription }));
    const socket = yield* request.upgrade;
    const writer = yield* socket.writer;
    // The client closed: stop the read.
    const closed = Effect.scoped(Effect.flatMap(socket.reader, ({ pull }) => Effect.forever(pull))).pipe(Effect.ignore);
    yield* Effect.raceFirst(frames.pipe(Stream.runForEach((frame) => writer.write(frame._tag === "Frame" ? frame.text : new Socket.CloseEvent(frame.code, frame.reason))), Effect.catchCause(() => writer.write(new Socket.CloseEvent(1011, "The live read failed")).pipe(Effect.ignore))), closed);
    return HttpServerResponse.empty({ status: 101 });
}).pipe(Effect.scoped, Effect.orDie);
const rpcs = [
    Rpc.make("Call", {
        // Arguments and results cross runners as JSON text, as fetch-RPC sends them.
        payload: { method: Schema.String, args: Schema.String },
        success: Schema.String,
    }),
    Rpc.make("Wake", { payload: Wake }).annotate(ClusterSchema.Persisted, true),
    // A live read: the object pushes each frame its socket sends, and ends
    // with how the socket closed.
    Rpc.make("Live", {
        payload: { attachment: Schema.String },
        success: LiveFrame,
        stream: true,
    }),
];
/**
 * The entity a domain model runs on: every aggregate instance, view key,
 * policy and projection key is one entity id of it
 * (`Bank.AccountAggregate/a-1`).
 */
const entity = (type) => EffectEntity.make(type, rpcs);
/** Where every instance keeps its storage: one row per key, in the cluster's database. */
const TABLE = "alchemy_domain_objects";
const encode = (value) => JSON.stringify(value ?? null);
const decode = (text) => JSON.parse(text);
/**
 * Domain's storage for one entity id over the cluster's Postgres. Every
 * operation goes through the instance's input gate, as on Cloudflare.
 */
const objectStorage = (sql, object, gate) => {
    const run = (effect) => gate.storage(Effect.orDie(effect));
    const putOne = (key, value) => sql `INSERT INTO ${sql(TABLE)} (object, key, value) VALUES (${object}, ${key}, ${encode(value)})
        ON CONFLICT (object, key) DO UPDATE SET value = excluded.value`;
    return {
        get: (key) => run(sql `SELECT value FROM ${sql(TABLE)} WHERE object = ${object} AND key = ${key}`.pipe(Effect.map((rows) => (rows[0] === undefined ? undefined : decode(rows[0].value))))),
        put: ((keyOrEntries, value) => run(typeof keyOrEntries === "string"
            ? Effect.asVoid(putOne(keyOrEntries, value))
            : Effect.forEach(Object.entries(keyOrEntries), ([key, entry]) => putOne(key, entry), {
                discard: true,
            }))),
        delete: ((keyOrKeys) => {
            const keys = typeof keyOrKeys === "string" ? [keyOrKeys] : keyOrKeys;
            const deleted = keys.length === 0
                ? Effect.succeed(0)
                : sql `DELETE FROM ${sql(TABLE)} WHERE object = ${object} AND ${sql.in("key", keys)} RETURNING key`.pipe(Effect.map((rows) => rows.length));
            return run(typeof keyOrKeys === "string" ? Effect.map(deleted, (n) => n > 0) : deleted);
        }),
        list: ({ prefix, start, startAfter, end, limit, reverse } = {}) => run(sql `SELECT key, value FROM ${sql(TABLE)}
          WHERE object = ${object}
          ${prefix ? sql `AND starts_with(key, ${prefix})` : sql ``}
          ${start !== undefined ? sql `AND key >= ${start}` : sql ``}
          ${startAfter !== undefined ? sql `AND key > ${startAfter}` : sql ``}
          ${end !== undefined ? sql `AND key < ${end}` : sql ``}
          ${reverse ? sql `ORDER BY key DESC` : sql `ORDER BY key`}
          ${limit !== undefined ? sql `LIMIT ${Math.max(0, limit | 0)}` : sql ``}`.pipe(Effect.map((rows) => new Map(rows.map((row) => [row.key, decode(row.value)]))))),
        // Held across the whole transaction, as Cloudflare's gate is.
        transaction: (effect) => gate.exclusive(sql.withTransaction(effect).pipe(Effect.orDie)),
    };
};
/** Create the storage table, once per runner. */
const migrate = (sql) => sql `CREATE TABLE IF NOT EXISTS ${sql(TABLE)} (
    object TEXT COLLATE "C" NOT NULL,
    key TEXT COLLATE "C" NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (object, key)
  )`.pipe(Effect.orDie);
/** A Domain host entity was asked for an object of a class it doesn't host. */
export class DomainClassNotHosted extends Data.TaggedError("Cluster.DomainClassNotHosted") {
}
/** A saga's workflow engine was used before the runner joined the cluster. */
export class DomainEngineNotStarted extends Data.TaggedError("Cluster.DomainEngineNotStarted") {
}
/** The class names each host entity claims, by type. */
const claims = new Map();
const claimOf = (type) => {
    let claim = claims.get(type);
    if (claim === undefined)
        claims.set(type, (claim = {}));
    return claim;
};
/** The object of every saga's runs, reached from outside the cluster. */
const WORKFLOWS = "~workflows";
/** Calls to one entity id's object, as Domain's stubs. */
const remote = (namespace) => (cls) => ({
    getByName: (key) => new Proxy({}, {
        get: (_, method) => method === LIVE_METHOD
            ? (attachment) => Stream.unwrap(Effect.map(namespace.getByName(`${cls}/${key}`), (client) => client.Live({ attachment })))
            : (...args) => Effect.flatMap(namespace.getByName(`${cls}/${key}`), (client) => client
                .Call({ method: String(method), args: JSON.stringify(args) })
                .pipe(Effect.map((result) => JSON.parse(result)))),
    }),
});
/**
 * The workflow engine a model's sagas run on, for code outside the
 * cluster: runs start, are read and are signalled through the host entity,
 * which runs them on Effect Cluster's own engine.
 */
const remoteEngine = (workflows) => {
    const stub = (workflow) => workflows.getByName(workflow._tag);
    const call = (effect) => effect.pipe(Effect.orDie);
    const outside = (what) => Effect.die(new DomainEngineNotStarted({
        message: `A saga's ${what} runs only inside the cluster that hosts its model.`,
    }));
    return WorkflowEngine.WorkflowEngine.of({
        register: () => Effect.void,
        execute: ((workflow, options) => Effect.gen(function* () {
            const any = workflow;
            const payload = yield* Schema.encodeEffect(payloadCodec(any))(options.payload).pipe(Effect.orDie);
            const result = yield* call(stub(workflow).wfExecute(options.executionId, JSON.stringify(payload), !!options.discard));
            if (options.discard)
                return options.executionId;
            if (result === null)
                return yield* Effect.die(new Error("suspended"));
            const complete = yield* decodeResult(any, result);
            return yield* complete.exit;
        })),
        poll: ((workflow, executionId) => Effect.gen(function* () {
            const polled = yield* call(stub(workflow).wfPoll(executionId));
            if (!polled.started)
                return Option.none();
            if (polled.result === null)
                return Option.some(Workflow.Suspended.make({}));
            return Option.some(yield* decodeResult(workflow, polled.result));
        })),
        interrupt: (workflow, executionId) => call(stub(workflow).wfInterrupt(executionId)),
        interruptUnsafe: (workflow, executionId) => call(stub(workflow).wfInterruptUnsafe(executionId)),
        resume: (workflow, executionId) => call(stub(workflow).wfResume(executionId)),
        deferredDone: ((deferred, options) => Effect.gen(function* () {
            const encoded = yield* Schema.encodeEffect(deferred.exitSchema)(options.exit).pipe(Effect.orDie);
            yield* call(workflows
                .getByName(options.workflowName)
                .wfSignal(options.executionId, options.deferredName, JSON.stringify(encoded)));
        })),
        activityExecute: () => outside("step"),
        deferredResult: () => outside("wait"),
        scheduleClock: () => outside("sleep"),
    });
};
/** A deferred left to Effect Cluster's engine to encode: its value arrives already encoded. */
const encodedDeferred = (name) => DurableDeferred.make(name, { success: Schema.Unknown, error: Schema.Unknown });
/**
 * The `~workflows/<name>` object: what {@link remoteEngine} asks of the
 * cluster's engine, by workflow name.
 */
const workflowsObject = (workflows, engine) => Effect.succeed({
    wfExecute: (executionId, payload, _discard) => Effect.gen(function* () {
        const workflow = workflows.get(yield* workflowName);
        const decoded = yield* Schema.decodeEffect(payloadCodec(workflow))(JSON.parse(payload)).pipe(Effect.orDie);
        yield* (yield* engine).execute(workflow, {
            executionId,
            payload: decoded,
            discard: true,
        });
        // The run starts; callers that wait poll it.
        const polled = yield* (yield* engine).poll(workflow, executionId);
        return Option.isSome(polled) && polled.value._tag === "Complete"
            ? yield* encodeResult(workflow, polled.value.exit)
            : null;
    }),
    wfPoll: (executionId) => Effect.gen(function* () {
        const workflow = workflows.get(yield* workflowName);
        const polled = yield* (yield* engine).poll(workflow, executionId);
        if (Option.isNone(polled))
            return { started: false, result: null };
        return {
            started: true,
            result: polled.value._tag === "Complete"
                ? yield* encodeResult(workflow, polled.value.exit)
                : null,
        };
    }),
    wfInterrupt: (executionId) => Effect.flatMap(Effect.all([workflowName, engine]), ([name, engine]) => engine.interrupt(workflows.get(name), executionId)),
    wfInterruptUnsafe: (executionId) => Effect.flatMap(Effect.all([workflowName, engine]), ([name, engine]) => engine.interruptUnsafe(workflows.get(name), executionId)),
    wfResume: (executionId) => Effect.flatMap(Effect.all([workflowName, engine]), ([name, engine]) => engine.resume(workflows.get(name), executionId)),
    wfSignal: (executionId, deferredName, exit) => Effect.gen(function* () {
        const deferred = encodedDeferred(deferredName);
        const decoded = yield* Schema.decodeEffect(deferred.exitSchema)(JSON.parse(exit)).pipe(Effect.orDie);
        yield* (yield* engine).deferredDone(deferred, {
            workflowName: yield* workflowName,
            executionId,
            deferredName,
            exit: decoded,
        });
    }),
});
/** The workflow a `~workflows/<name>` object serves: its key. */
const workflowName = Effect.map(EffectEntity.CurrentAddress, (address) => address.entityId.slice(WORKFLOWS.length + 1));
/**
 * Host a domain model on Effect Cluster entities. Provide it to the model's
 * Layer, as `Domain.InMemory` or `DomainCloudflare.layerDurableObjects()` would be, in
 * every runtime that serves the model: a container, a Lambda, a Worker.
 *
 * The model's aggregate instances, view keys, policies and projection keys
 * are entity ids of one entity, `name`, each named after what it holds
 * (`Bank.AccountAggregate/a-1`). Built in a caller, the Layer deploys that
 * entity to `pool` and reaches it through the pool's gateway. The pool's
 * runners load the model's Layer from `main`, and there the same Layer
 * hosts the entity.
 *
 * Commands to one aggregate instance run one at a time, through each
 * instance's input gate. Every instance's events, state and outbox live in
 * the cluster's Postgres, in one table, and commit together. Scheduled
 * commands and retries are persisted messages delivered when they are due.
 * The model's sagas run on Effect Cluster's workflow engine. Over
 * `Domain.protocolWebSocket`, the caller holds a live read's WebSocket and
 * the instance that owns the key pushes every commit to it, over a
 * streamed call through the pool's gateway. Over `Domain.protocolHttp`,
 * live reads are streamed responses that poll the owning instance.
 *
 * ### Hosting a model on Effect Cluster
 * **Example:** The model's Layer, served from a container
 * ```typescript
 * import * as Docker from "@alchemy.run/docker";
 * import * as ClusterDocker from "@alchemy.run/effect-cluster/Docker";
 * import * as DomainCluster from "@alchemy.run/domain/EffectCluster";
 * import * as Effect from "effect/Effect";
 * import * as Layer from "effect/Layer";
 * import { Bank, BankHandlers } from "./Bank.model.ts";
 * import { CustomerApi } from "./CustomerApi.api.ts";
 *
 * const Database = ClusterDocker.Database("Cluster");
 * const Default = ClusterDocker.SwarmPool("Default", { replicas: 2 }).pipe(
 *   Layer.provide(Database),
 * );
 *
 * export const BankLive = Bank.layer(BankHandlers).pipe(
 *   Layer.provide(
 *     DomainCluster.layerEntities({
 *       name: "Bank",
 *       main: import.meta.url,
 *       handler: "BankLive",
 *       pool: Default,
 *     }),
 *   ),
 * );
 *
 * export default class BankApi extends Docker.Service<BankApi>()(
 *   "BankApi",
 *   { main: import.meta.url, port: 3000 },
 *   Effect.gen(function* () {
 *     const api = yield* CustomerApi;
 *     return { fetch: api.fetch };
 *   }).pipe(Effect.provide(BankLive)),
 * ) {}
 * ```
 *
 * @layer
 * @provides Domain.Platform
 * @provides WorkflowEngine
 */
export const layerEntities = (options) => 
// oxlint-disable-next-line effecttsgo/unsafe-effect-type-assertion -- the entity is declared dynamically; its requirements are the pool's and the providers'
Layer.unwrap(Effect.gen(function* () {
    const name = options.name;
    // In this pool's shard group, as the runner registers its entities.
    const shardGroup = () => globalThis.process?.env
        .CLUSTER_SHARD_GROUPS ?? "default";
    const objects = entity(name).annotate(ClusterSchema.ShardGroup, shardGroup);
    // The sagas' runs too: a run is routed by its workflow's shard group.
    const placed = (workflow) => Object.create(workflow, {
        annotations: {
            value: Context.add(workflow.annotations, ClusterSchema.ShardGroup, shardGroup),
            enumerable: true,
        },
    });
    const classes = new Map();
    const workflows = new Map();
    // Lives as long as the runner: the model's Layer is the entity's.
    const scope = yield* Scope.make();
    // One Postgres pool per runner, opened on the first instance.
    const sql = yield* Effect.cached(Effect.gen(function* () {
        const url = yield* Config.Redacted("CLUSTER_DATABASE_URL").pipe(Effect.orDie);
        const context = yield* Layer.buildWithScope(PgClient.layer({ url }), scope).pipe(Effect.orDie);
        const client = Context.get(context, SqlClient);
        yield* migrate(client);
        return client;
    }));
    // Completed once the runner has joined the cluster; a call made
    // before then waits for it.
    const engine = yield* Deferred.make();
    const started = Deferred.await(engine);
    classes.set(WORKFLOWS, workflowsObject(workflows, started));
    // Each instance builds the object its entity id says.
    const instance = Effect.gen(function* () {
        const address = yield* EffectEntity.CurrentAddress;
        const id = address.entityId;
        const parsed = id.startsWith(`${WORKFLOWS}/`)
            ? { className: WORKFLOWS, key: id.slice(WORKFLOWS.length + 1) }
            : parseMultiplexedName(id);
        const build = parsed === undefined ? undefined : classes.get(parsed.className);
        if (build === undefined) {
            return yield* Effect.die(new DomainClassNotHosted({
                message: `Cluster.Entity '${name}' hosts no Domain class for '${id}'.`,
            }));
        }
        const gate = yield* makeInputGate;
        // The instance's own object where the pool gives it one; otherwise
        // its rows in the cluster's Postgres.
        const native = yield* Effect.serviceOption(InstanceStorage);
        // A Durable Object's storage has Cloudflare's input gate already, so it
        // doesn't go through this one: a transaction's callback runs in a
        // fiber of its own, which this gate would hold behind the transaction.
        const storage = Option.isSome(native)
            ? native.value
            : objectStorage(yield* sql, `${name}/${id}`, gate);
        const instanceScope = yield* Scope.Scope;
        const wakes = yield* objects.client;
        const callbacks = alarmCallbacks(storage, {
            set: (at) => Effect.gen(function* () {
                yield* storage.put("~alarm", at);
                const wake = wakes(id)
                    .Wake(Wake.make({ at, id: String(yield* Random.nextInt) }), { discard: true })
                    .pipe(Effect.orDie);
                // A Durable Object can't receive its own message while the
                // transaction that set the alarm holds its input gate, so the
                // wake goes out once the transaction lets go.
                if (Option.isSome(native))
                    yield* Effect.forkIn(wake, instanceScope);
                else
                    yield* wake;
            }),
            get: storage.get("~alarm").pipe(Effect.map((at) => at ?? null)),
        });
        // The live reads this instance pushes to, each the stream of a `Live` call.
        const open = new Map();
        const state = {
            storage,
            exclusive: (effect) => gate.exclusive(effect),
            // Background work stays part of the call that started it.
            waitUntil: (effect) => Effect.asVoid(Effect.forkIn(effect, instanceScope)),
            sockets: {
                accept: () => Effect.gen(function* () {
                    const queue = yield* LiveCall;
                    if (queue === undefined) {
                        return yield* Effect.die(new Error(`${id} was asked to accept outside a live read`));
                    }
                    return [
                        HttpServerResponse.empty({ status: 101 }),
                        liveSocket(queue, open),
                    ];
                }),
                all: () => Effect.sync(() => [...open.keys()]),
            },
        };
        const runtime = yield* RuntimeContext;
        const record = yield* build.pipe(Effect.provideService(ObjectState, state), Effect.provideService(RuntimeContext, {
            ...runtime,
            makeCallback: callbacks.makeCallback,
        }));
        return objects.of({
            Call: ({ payload }) => gate.call(Effect.suspend(() => {
                const method = record[payload.method];
                return typeof method === "function"
                    ? method(...JSON.parse(payload.args))
                    : Effect.die(new Error(`${id} has no method ${payload.method}`));
            }).pipe(Effect.map((result) => JSON.stringify(result ?? null)))),
            // The object accepts the read as it would a WebSocket, then pushes
            // every commit into the stream until the read ends or the caller goes.
            Live: ({ payload }) => Stream.unwrap(Effect.gen(function* () {
                const queue = yield* Queue.unbounded();
                const fetch = record.fetch;
                if (fetch === undefined) {
                    return Stream.make({
                        _tag: "Close",
                        code: 1011,
                        reason: "No live reads",
                    });
                }
                const request = ServerRequest.fromWeb(new Request("http://object/", {
                    headers: { upgrade: "websocket", [SUBSCRIPTION_HEADER]: payload.attachment },
                }));
                const response = yield* gate.call(fetch.pipe(Effect.provideService(HttpServerRequest, request), Effect.provideService(LiveCall, queue), Effect.scoped, Effect.orDie));
                if (response.status !== 101) {
                    return Stream.make({
                        _tag: "Close",
                        code: 1011,
                        reason: `HTTP ${response.status}`,
                    });
                }
                return Stream.fromQueue(queue).pipe(
                // The caller went away: stop pushing to it.
                Stream.ensuring(Effect.sync(() => {
                    for (const [socket, of] of open)
                        if (of === queue)
                            open.delete(socket);
                })));
            })),
            Wake: ({ payload }) => gate.call(Effect.gen(function* () {
                const at = yield* storage.get("~alarm");
                if (at !== undefined && at <= payload.at)
                    yield* storage.delete("~alarm");
                yield* callbacks.fire;
            })),
        });
    });
    const Objects = Entity()(objects, {
        main: options.main,
        handler: options.handler ?? "default",
        // The model's objects call each other, and a call can come back to
        // the instance that made it; each instance's input gate keeps its
        // storage consistent.
        concurrency: "unbounded",
    }, Effect.succeed(instance).pipe(Effect.provide(options.pool)));
    const runner = yield* Effect.serviceOption(RunnerHost);
    if (Option.isSome(runner)) {
        // A runner of the pool: host the entity, as the bootstrap hosts an
        // exported one, with the classes the model declares here.
        const context = yield* Layer.build(entrypointLayer(Objects[PlatformDeclaration]));
        const hosted = Context.get(context, entrypointTag).RuntimeContext.hosted();
        if (hosted === undefined) {
            return yield* Effect.die(new HasNoPool({ message: `${name} did not finish its Construction phase.` }));
        }
        const registrations = yield* Ref.make([]);
        // Sagas register while the model's Layer builds, before the runner
        // joins the cluster: hold them until then, then run every call on its engine.
        yield* runner.value.host(hosted, Effect.gen(function* () {
            const clusterEngine = yield* WorkflowEngine.WorkflowEngine;
            for (const [workflow, execute] of yield* Ref.get(registrations))
                yield* clusterEngine.register(workflow, execute);
            yield* Deferred.succeed(engine, clusterEngine);
        }).pipe(Layer.effectDiscard));
        const deferredEngine = WorkflowEngine.WorkflowEngine.of({
            register: ((workflow, execute) => Effect.andThen(Effect.sync(() => workflows.set(workflow._tag, placed(workflow))), Ref.update(registrations, (all) => [...all, [placed(workflow), execute]]))),
            execute: ((workflow, opts) => Effect.flatMap(started, (engine) => engine.execute(placed(workflow), opts))),
            poll: ((workflow, id) => Effect.flatMap(started, (engine) => engine.poll(placed(workflow), id))),
            interrupt: (workflow, id) => Effect.flatMap(started, (engine) => engine.interrupt(placed(workflow), id)),
            interruptUnsafe: (workflow, id) => Effect.flatMap(started, (engine) => engine.interruptUnsafe(placed(workflow), id)),
            resume: (workflow, id) => Effect.flatMap(started, (engine) => engine.resume(placed(workflow), id)),
            activityExecute: ((activity, attempt) => Effect.flatMap(started, (engine) => engine.activityExecute(activity, attempt))),
            deferredResult: ((deferred) => Effect.flatMap(started, (engine) => engine.deferredResult(deferred))),
            deferredDone: ((deferred, opts) => Effect.flatMap(started, (engine) => engine.deferredDone(deferred, opts))),
            scheduleClock: (workflow, opts) => Effect.flatMap(started, (engine) => engine.scheduleClock(placed(workflow), opts)),
        });
        // Inside the cluster, calls route through Effect Cluster itself.
        const self = remote(makeNamespace(objects, { url: "", token: "", service: "" }));
        const host = {
            declare: ({ modelName }, cls, impl) => Effect.sync(() => {
                classes.set(className(modelName, cls), impl);
                return self(className(modelName, cls));
            }),
            lookup: ({ modelName }, cls) => self(className(modelName, cls)),
            connect: connectTo,
            claimKey: Effect.succeed(claimOf(name)),
        };
        return Layer.merge(makePlatform(host), Layer.succeed(WorkflowEngine.WorkflowEngine, deferredEngine)).pipe(Layer.provideMerge(SecureRandom.layerWebCrypto));
    }
    // A caller: deploy the entity, and reach it through the gateway.
    const self = remote((yield* Objects));
    const host = {
        declare: ({ modelName }, cls) => Effect.succeed(self(className(modelName, cls))),
        lookup: ({ modelName }, cls) => self(className(modelName, cls)),
        connect: connectTo,
        claimKey: Effect.succeed(claimOf(name)),
    };
    return Layer.merge(makePlatform(host), Layer.succeed(WorkflowEngine.WorkflowEngine, remoteEngine(self(WORKFLOWS)))).pipe(Layer.provideMerge(SecureRandom.layerWebCrypto));
}));
//# sourceMappingURL=index.js.map