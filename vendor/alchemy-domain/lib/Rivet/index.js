import { DurableObject, makeNamespace, PlatformDeclaration, } from "@alchemy.run/rivet/DurableObject";
import { DurableObjectState, } from "@alchemy.run/rivet/DurableObjectState";
import { NodeHost } from "@alchemy.run/rivet/Host";
import { upgrade } from "@alchemy.run/rivet/WebSocket";
import { entrypointLayer, entrypointTag } from "alchemy/Runtime/Bootstrap";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { makeDurableObjectEngine } from "alchemy/Workers/DurableObjectEngine";
import { gateExclusive, InputGate } from "alchemy/Workers/InputGate";
import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Headers from "effect/http/Headers";
import { HttpServerRequest } from "effect/http/HttpServerRequest";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Scope from "effect/Scope";
/**
 * Host a domain model (`@alchemy.run/domain`) on Rivet Durable Objects.
 *
 * @module
 */
import { alarmCallbacks, className, makePlatform, ObjectState, parseMultiplexedName, SUBSCRIPTION_HEADER, } from "../DurableObjects.js";
/** Domain's storage over a Rivet Durable Object's. */
const objectStorage = (storage) => {
    const put = (keyOrEntries, value) => typeof keyOrEntries === "string"
        ? storage.put(keyOrEntries, value)
        : Effect.forEach(Object.entries(keyOrEntries), ([key, entry]) => storage.put(key, entry), {
            discard: true,
        });
    const del = (keyOrKeys) => typeof keyOrKeys === "string"
        ? storage.delete(keyOrKeys)
        : Effect.map(Effect.forEach(keyOrKeys, (key) => storage.delete(key)), (deleted) => deleted.filter(Boolean).length);
    return {
        get: (key) => storage.get(key),
        put: put,
        delete: del,
        // Rivet lists from `start`; a key just after `startAfter` is where that starts.
        list: ({ startAfter, start, ...options } = {}) => storage.list({
            ...options,
            ...(start !== undefined || startAfter !== undefined
                ? {
                    start: startAfter === undefined
                        ? start
                        : start === undefined || `${startAfter}\u0000` > start
                            ? `${startAfter}\u0000`
                            : start,
                }
                : {}),
        }),
        transaction: (effect) => storage.transaction(effect),
    };
};
/** A run's instance state, as the workflow engine reads it. */
class EngineState extends Context.Service()("Rivet/Domain/EngineState") {
}
/**
 * The engine's SQL over a Rivet instance's database: its schema arrives as
 * one script, and RivetKit runs one statement per call.
 */
const engineState = (state) => ({
    storage: {
        sql: {
            exec: (query, ...bindings) => {
                const statements = query
                    .split(";")
                    .map((statement) => statement.trim())
                    .filter((statement) => statement.length > 0);
                if (statements.length <= 1)
                    return state.storage.sql.exec(query, ...bindings);
                return Effect.forEach(statements, (statement) => state.storage.sql.exec(statement)).pipe(Effect.map((cursors) => cursors[cursors.length - 1]));
            },
        },
        transaction: (effect, options) => state.storage.transaction(effect, options),
    },
});
/** Domain's view of a Rivet Durable Object's state. */
const objectState = (state, storage) => ({
    storage,
    // The instance's input gate, held across the whole section.
    exclusive: (effect) => gateExclusive(effect),
    waitUntil: (effect) => state.waitUntil(effect),
    // Live reads hold the WebSockets the gateway carries to the instance.
    sockets: {
        accept: () => upgrade(),
        all: () => state.getWebSockets(),
    },
});
/**
 * Forward a live read's WebSocket upgrade (the current request) to the
 * instance that owns `key`, carrying the subscription. The caller sets the
 * header, overwriting any a client sent, so the instance can trust it.
 */
const connectTo = (namespace, key, subscription) => 
// oxlint-disable-next-line effecttsgo/unsafe-effect-type-assertion -- erases RuntimeContext, which the caller's runtime provides at call time
Effect.gen(function* () {
    const request = yield* HttpServerRequest;
    const forwarded = request.modify({
        headers: Headers.set(request.headers, SUBSCRIPTION_HEADER, JSON.stringify({ key, subscription })),
    });
    const stub = namespace.getByName(key);
    return yield* stub.fetch(forwarded).pipe(Effect.orDie);
});
/** A Domain host class was asked for an object of a class it doesn't host. */
export class DomainClassNotHosted extends Data.TaggedError("Rivet.DomainClassNotHosted") {
}
/** The class names this host class claims, keyed by its id. */
const claims = new Map();
const claimOf = (name) => {
    let claim = claims.get(name);
    if (claim === undefined)
        claims.set(name, (claim = {}));
    return claim;
};
/**
 * Every class of a model on one Rivet class: the object `Bank.AccountAggregate`
 * named `a-1` is the instance `Bank.AccountAggregate/a-1`. `declare` hands the
 * class's implementation to `onDeclare`, which keeps it where the class runs.
 */
const multiplexed = (name, namespace, onDeclare) => {
    const remote = (cls) => ({
        getByName: (key) => namespace.getByName(`${cls}/${key}`),
    });
    const host = {
        declare: ({ modelName }, cls, impl) => Effect.sync(() => {
            onDeclare(className(modelName, cls), impl);
            return remote(className(modelName, cls));
        }),
        lookup: ({ modelName }, cls) => remote(className(modelName, cls)),
        connect: connectTo,
        claimKey: Effect.succeed(claimOf(name)),
    };
    // Sagas run on the workflow engine over the same class: each execution
    // is the instance `<Workflow>/<executionId>`, its journal in that
    // instance's SQLite.
    const engine = makeDurableObjectEngine({
        declare: (cls, impl) => Effect.sync(() => {
            // oxlint-disable-next-line effecttsgo/unsafe-effect-type-assertion -- an instance provides the engine's state, its own state and its RuntimeContext
            onDeclare(cls, Effect.flatten(impl));
            return remote(cls);
        }),
        // The engine reads only `toArray` from its cursors, which Rivet's have.
        state: EngineState,
    });
    return Layer.merge(makePlatform(host), engine).pipe(
    // The model's Layer needs it too.
    Layer.provideMerge(SecureRandom.layerWebCrypto));
};
/**
 * The class phase of the class that hosts a model: each instance builds the
 * object its name says (`Bank.AccountAggregate/a-1`) from the classes the
 * model declared on this node.
 */
const hostClassPhase = (name, classes) => Effect.gen(function* () {
    // Each instance gets Cloudflare's input gate: the objects' storage was
    // written for it.
    yield* Layer.buildWithScope(InputGate, yield* Scope.make());
    return Effect.gen(function* () {
        const state = yield* DurableObjectState;
        const parsed = parseMultiplexedName(state.id.name);
        const build = parsed === undefined ? undefined : classes.get(parsed.className);
        if (build === undefined) {
            return yield* Effect.die(new DomainClassNotHosted({
                message: `Rivet.DurableObject '${name}' hosts no Domain class for '${state.id.name}'.`,
            }));
        }
        const storage = objectStorage(state.storage);
        const callbacks = alarmCallbacks(storage, {
            set: (at) => state.storage.setAlarm(at),
            get: state.storage.getAlarm(),
        });
        const runtime = yield* RuntimeContext;
        const record = yield* build.pipe(Effect.provideService(ObjectState, objectState(state, storage)), Effect.provideService(EngineState, engineState(state)), Effect.provideService(RuntimeContext, { ...runtime, makeCallback: callbacks.makeCallback }));
        return { ...record, alarm: () => callbacks.fire };
    });
});
/**
 * Host a domain model on Rivet Durable Objects. Provide it to the model's
 * Layer, as `Domain.InMemory` or `DomainCloudflare.layerDurableObjects()` would be, in
 * every runtime that serves the model: a Worker, a Lambda, a container.
 *
 * The model's aggregate instances, view keys, policies and saga runs are
 * instances of one Durable Object class, `name`, each named after what it
 * holds (`Bank.AccountAggregate/a-1`). Built in a caller, the Layer deploys
 * that class to `pool` and reaches it through the control plane's gateway.
 * The pool's nodes load the model's Layer from `main`, and there the same
 * Layer hosts the class.
 *
 * Commands to one aggregate instance run one at a time. Events, state and
 * the outbox commit together in the instance's SQLite, and deliveries to
 * views, projections and policies are at least once and in order per source.
 * Scheduled commands and retries are the instance's alarm. Over
 * `Domain.protocolWebSocket`, a live read's WebSocket travels through the
 * control plane's gateway to the instance that owns the key, which pushes
 * every commit down it. Over `Domain.protocolHttp`, live reads are streamed
 * responses that poll the owning instance.
 *
 * ### Hosting a model on Rivet
 * **Example:** The model's Layer, served from a Worker
 * ```typescript
 * import * as Cloudflare from "@alchemy.run/cloudflare";
 * import * as RivetDocker from "@alchemy.run/rivet/Docker";
 * import * as DomainRivet from "@alchemy.run/domain/Rivet";
 * import * as Effect from "effect/Effect";
 * import * as Layer from "effect/Layer";
 * import { Bank, BankHandlers } from "./Bank.model.ts";
 * import { CustomerApi } from "./CustomerApi.api.ts";
 *
 * const ControlPlane = RivetDocker.SwarmControlPlane("Rivet");
 * const Default = RivetDocker.SwarmPool("Default").pipe(Layer.provide(ControlPlane));
 *
 * export const BankLive = Bank.layer(BankHandlers).pipe(
 *   Layer.provide(
 *     DomainRivet.layerDurableObjects({
 *       name: "Bank",
 *       main: import.meta.url,
 *       handler: "BankLive",
 *       pool: Default,
 *     }),
 *   ),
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
 * @layer
 * @provides Domain.Platform
 * @provides WorkflowEngine
 */
export const layerDurableObjects = (options) => 
// oxlint-disable-next-line effecttsgo/unsafe-effect-type-assertion -- the class is declared dynamically; its requirements are the pool's and the providers'
Layer.unwrap(Effect.gen(function* () {
    const classes = new Map();
    const Objects = DurableObject()(options.name, { main: options.main, handler: options.handler ?? "default" }, hostClassPhase(options.name, classes).pipe(Effect.provide(options.pool)));
    const node = yield* Effect.serviceOption(NodeHost);
    if (Option.isSome(node)) {
        // A node of the pool: host the class, as the bootstrap hosts an
        // exported one, with the classes the model declares here.
        const context = yield* Layer.build(entrypointLayer(Objects[PlatformDeclaration]));
        const hosted = Context.get(context, entrypointTag).RuntimeContext.hosted();
        if (hosted !== undefined)
            yield* node.value.host(hosted);
        // Calls between the model's objects go through the control plane, as
        // any caller's do: the object they reach may run on another node.
        const self = makeNamespace(options.name, yield* Config.all({
            endpoint: Config.String("RIVET_ENDPOINT").pipe(Config.withDefault("")),
            token: Config.String("RIVET_TOKEN").pipe(Config.withDefault("")),
            namespace: Config.String("RIVET_NAMESPACE").pipe(Config.withDefault("")),
            pool: Config.String("RIVET_POOL").pipe(Config.withDefault("")),
        }).pipe(Effect.orDie));
        return multiplexed(options.name, self, (cls, build) => classes.set(cls, build));
    }
    // A caller: deploy the class, and reach it through the gateway.
    const namespace = (yield* Objects);
    return multiplexed(options.name, namespace, () => undefined);
}));
//# sourceMappingURL=index.js.map