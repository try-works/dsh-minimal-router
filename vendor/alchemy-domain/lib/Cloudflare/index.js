import { outsideAlarmPass } from "@alchemy.run/cloudflare/Workers/AlarmCallback";
import { DurableObject as CloudflareDurableObject, } from "@alchemy.run/cloudflare/Workers/DurableObject";
import { DurableObjectState } from "@alchemy.run/cloudflare/Workers/DurableObjectState";
import { makeRpcStub } from "@alchemy.run/cloudflare/Workers/Rpc";
import { upgrade } from "@alchemy.run/cloudflare/Workers/WebSocket";
import { Worker as CloudflareWorker } from "@alchemy.run/cloudflare/Workers/Worker";
import { WorkerEnvironment } from "@alchemy.run/cloudflare/Workers/WorkerRuntime";
import { sleep, task, Workflow, } from "@alchemy.run/cloudflare/Workflows/Workflow";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { makeDurableObjectEngine } from "alchemy/Workers/DurableObjectEngine";
import { StorageName } from "alchemy/Workflows";
import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Data from "effect/Data";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Headers from "effect/http/Headers";
import { HttpServerRequest } from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { WorkflowEngine } from "effect/workflow";
import * as Backfill from "../Backfill.js";
import { Attachment, className, consumerClass, generationOfTarget, makePlatform, ObjectState, RUN_ROOT, runClass, SUBSCRIPTION_HEADER, TRANSIT_RETRY, unwrapDefects, } from "../DurableObjects.js";
import {} from "../Platform.js";
import { Backfill as BackfillRun } from "./Backfill.js";
import { DeployVersion } from "./Version.js";
export { Backfill, BackfillFailed, BackfillStillRunning } from "./Backfill.js";
export { providers, Providers } from "./Providers.js";
/**
 * Declare a Durable Object class on the host Worker from inside a factory.
 * The inline form of `Cloudflare.DurableObject` is typed for single-stage
 * implementations, so it is re-typed here for the two-stage form it runs.
 */
const declare = CloudflareDurableObject;
/**
 * A namespace whose objects live in the platform's jurisdiction and are
 * created near its location hint. Every namespace Domain reaches goes
 * through here, so no kind of object is left outside either.
 */
const placed = (namespace, placement) => {
    const inside = placement.jurisdiction === undefined
        ? namespace
        : namespace.jurisdiction(placement.jurisdiction);
    return placement.locationHint === undefined ? inside : hinted(inside, placement.locationHint);
};
/** A namespace that creates each new object near `locationHint`. */
const hinted = (namespace, locationHint) => ({
    ...namespace,
    getByName: (name, options) => namespace.getByName(name, { locationHint, ...options }),
    jurisdiction: (inside) => hinted(namespace.jurisdiction(inside), locationHint),
});
/** Domain's view of a Cloudflare Durable Object's state. */
const objectState = (state, runtime) => ({
    storage: state.storage,
    // Durable Objects run each event in its own I/O context, so in-memory
    // coordination across events is unsafe; the platform's gate is not.
    exclusive: (effect) => Effect.flatMap(state.blockConcurrencyWhile(() => Effect.exit(effect)), (exit) => exit).pipe(Effect.provideService(RuntimeContext, runtime)),
    // Background work outside the alarm pass, so a callback's alarm isn't held open by it.
    waitUntil: (effect) => state.waitUntil(outsideAlarmPass(effect)).pipe(Effect.provideService(RuntimeContext, runtime)),
    sockets: {
        accept: () => Effect.provideService(upgrade(), DurableObjectState, state),
        all: () => state.getWebSockets(),
    },
});
/** Run a Domain object on a Cloudflare Durable Object class. */
const onCloudflare = (impl) => Effect.succeed(Effect.gen(function* () {
    const state = yield* DurableObjectState;
    const runtime = yield* RuntimeContext;
    return yield* impl.pipe(Effect.provideService(ObjectState, objectState(state, runtime)));
}));
/**
 * Forward a WebSocket upgrade (the current request) to the instance that owns
 * `key`, carrying the subscription. The Worker sets the header, overwriting
 * any a client sent, so the object can trust it.
 */
const connectTo = (namespace, key, subscription) => Effect.gen(function* () {
    const request = yield* HttpServerRequest;
    const forwarded = request.modify({
        headers: Headers.set(request.headers, SUBSCRIPTION_HEADER, JSON.stringify({ key, subscription })),
    });
    // Like every other call, ride out a deploy's rollout: an instance still
    // running the previous script cannot upgrade, so retry until one does.
    const response = yield* namespace
        .getByName(key)
        .fetch(forwarded)
        .pipe(Effect.filterOrFail((response) => response.status === 101, (response) => new Error(`Live read upgrade answered ${response.status}`)), Effect.retry(TRANSIT_RETRY), Effect.orDie);
    // A fetched Response's headers are immutable; re-wrap the socket so
    // middleware (CORS, cookies) can still add headers to the upgrade.
    const body = response.body;
    if (body._tag === "Raw" && body.body instanceof Response) {
        const webSocket = body.body.webSocket;
        if (webSocket) {
            return HttpServerResponse.raw(new Response(null, { status: 101, webSocket }), { status: 101 });
        }
    }
    return response;
});
/** A step of the deploy's Workflow couldn't reach a consumer's class: this invocation runs older code. */
class Unreachable extends Data.TaggedError("Unreachable") {
}
/**
 * A Workflow step that reaches a consumer's class fails (rather than dies) when
 * the invocation runs code without it, and is tried a few times. A run started
 * on an edge that doesn't have the deployed code yet stays on that code: it
 * ends with this error, and the deploy starts it again (see `Backfill.ts`).
 */
const reachable = (effect) => effect.pipe(Effect.catchCause((cause) => Effect.fail(new Unreachable({ message: Cause.pretty(cause) }))));
const REACH_RETRIES = { limit: 3, delay: "1 second", backoff: "constant" };
/**
 * The class a model's class takes over: the one it was named before Domain
 * version 0, when models in one Worker that listed the same definition shared
 * its class. A model that sets `legacyData: false` takes over nothing.
 */
const renamedFrom = (version, legacyData, legacyName) => version !== undefined && legacyData ? { renamedFrom: legacyName } : {};
/** The Domain host over a Worker's Durable Objects. */
const cloudflareHost = (placement, 
/** How long a deploy waits for a backfill, in seconds. */
backfillTimeoutSeconds, 
/** The Domain version to lay models out with: `undefined` for the layout from before versions. */
version, legacySagas, 
/** The class each saga's runs live on, by its name before Domain version 0. */
sagaRenames) => Layer.unwrap(Effect.gen(function* () {
    /** A Durable Object namespace from the Worker's bindings, placed as the platform says. */
    const fromBinding = (native) => {
        const wrap = (namespace) => ({
            getByName: (name, options) => makeRpcStub(namespace.getByName(name, options)),
            jurisdiction: (inside) => wrap(namespace.jurisdiction(inside)),
        });
        return placed(wrap(native), placement);
    };
    // The Worker's bindings, at runtime: see `lookup`.
    const env = Option.getOrUndefined(yield* Effect.serviceOption(WorkerEnvironment));
    /** A model's class name on the Worker: `Bank.AccountAggregate` (or the bare name before versions). */
    const named = (modelName, name) => version === undefined ? name : className(modelName, name);
    const fromEnv = (workerEnv, binding) => {
        const namespace = workerEnv?.[binding];
        return namespace !== undefined && typeof namespace.getByName === "function"
            ? fromBinding(namespace)
            : undefined;
    };
    const host = {
        // Every kind of object is declared through here, so none is left
        // outside the jurisdiction or the location hint.
        declare: ({ modelName, legacyData }, name, impl) => Effect.map(declare(named(modelName, name), renamedFrom(version, legacyData, name), onCloudflare(impl)), (namespace) => placed(namespace, placement)),
        lookup: ({ modelName }, name) => fromEnv(env, named(modelName, name)),
        // Each saga's runs live on a Durable Object class of the workflow
        // engine, named after the model too.
        hosted: (model) => Effect.sync(() => {
            for (const saga of model.sagas) {
                if (version === undefined)
                    legacySagas.set(`${model.modelName}.${saga}`, saga);
                else
                    sagaRenames.set(className(model.modelName, `${saga}Workflow`), renamedFrom(version, model.legacyData, `${saga.replace(/[^A-Za-z0-9_]/g, "_")}Workflow`));
            }
        }),
        connect: connectTo,
        claimKey: CloudflareWorker,
        // A deploy's backfill: a Workflow starts each new consumer's run, then
        // waits until every one is complete. Reconciliation starts it and waits.
        backfill: ({ modelName }, plansOf) => Effect.gen(function* () {
            const backfill = yield* Workflow(named(modelName, "DomainBackfill"), Effect.succeed((params) => Effect.gen(function* () {
                const plans = { ...plansOf(params.targets), ...params.plans };
                const targets = params.targets.filter((target) => plans[target] !== undefined);
                // This isolate doesn't build the model: reach each run's root by its binding.
                const workerEnv = yield* WorkerEnvironment;
                const root = (target) => Effect.suspend(() => {
                    const namespace = fromEnv(workerEnv, named(modelName, runClass(consumerClass(Backfill.consumerOf(target).kind, Backfill.consumerOf(target).name, generationOfTarget(target)))));
                    return namespace === undefined
                        ? Effect.die(new Error(`backfill: ${target} isn't in the code this runs yet`))
                        : Effect.succeed(namespace.getByName(RUN_ROOT));
                });
                for (const target of targets) {
                    const begun = yield* task(`begin-${target}`, reachable(Effect.flatMap(root(target), (stub) => unwrapDefects(stub.bfRunBegin(target, plans[target])))), { retries: REACH_RETRIES });
                    // Started reading other sources: waiting on it would report a history
                    // that misses the new ones. The deploy fails, saying to bump the version.
                    if (begun.status === "changed")
                        return yield* Effect.die(new Backfill.PlanChanged({
                            message: Backfill.planChanged(target, begun.started, plans[target]),
                        }));
                }
                // Each check's output is the runs' progress: the deploy reads the latest one
                // from the instance's steps, and reports it while it waits.
                for (let check = 0;; check++) {
                    const progress = yield* task(`check-${check}`, reachable(Effect.forEach(targets, (target) => Effect.flatMap(root(target), (stub) => unwrapDefects(stub.bfRunProgress(target))))), { retries: REACH_RETRIES });
                    if (progress.every((run) => run.phase === "complete"))
                        return { complete: true, progress };
                    yield* sleep(`wait-${check}`, 
                    // Soon at first, then less often: each check is a step (an instance has 10,000).
                    `${Math.min(5_000, Math.round(500 * 1.25 ** check))} millis`);
                }
            })));
            return (targets) => Effect.gen(function* () {
                const worker = yield* CloudflareWorker;
                yield* BackfillRun(named(modelName, "DomainBackfillRun"), {
                    scriptName: worker.workerName,
                    workflowName: backfill.workflowName,
                    targets: [...targets],
                    plans: plansOf(targets),
                    ...(backfillTimeoutSeconds === undefined
                        ? {}
                        : { timeoutSeconds: backfillTimeoutSeconds }),
                });
            });
        }),
    };
    return makePlatform(host);
}));
/**
 * Host a domain model on Cloudflare Durable Objects. Every aggregate, view
 * and policy becomes a Durable Object class on the host Worker, declared
 * while the model's Layer is built, so there are no bindings to write. One
 * instance per aggregate id, per view key, and per policy and source.
 *
 * Commands to one instance run one at a time, and their events, state and
 * outbox commit together. Deliveries to views and policies are at least once
 * and in order per source, and survive restarts. Live reads over
 * `Domain.protocolWebSocket` are WebSockets to the object that owns the key,
 * pushed on every commit; the object hibernates in between.
 *
 * A view or projection added in a later deploy receives the history recorded
 * before it, and the deploy waits until it has. Every instance lists itself in
 * a directory of Durable Objects; a run of new objects reads it, fans out six
 * ways, and gives each key of the new consumer its sources' events, which the
 * key applies in timestamp order.
 *
 * ### Hosting on Cloudflare
 * The Stack that deploys the Worker registers `DomainCloudflare.providers()`
 * next to `Cloudflare.providers()`, for the backfills its deploys wait on.
 *
 * **Example:** A Worker serving an Api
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
 * ### Restricting a model to a jurisdiction
 * **Example:** Every Durable Object of the model in the EU
 * ```typescript
 * import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
 * import * as Layer from "effect/Layer";
 * import { Bank, BankPolicies } from "./Bank.ts";
 *
 * const BankLive = Bank.layer(BankPolicies).pipe(
 *   Layer.provide(DomainCloudflare.layerDurableObjects({ jurisdiction: "eu" })),
 * );
 * ```
 *
 * ### Placing a model's Durable Objects
 * A Durable Object is created near the Worker that first reaches it, and
 * stays there. When the model's other dependencies sit in one region (the
 * database its projections write to, the Workers that call it), hint that
 * region instead.
 *
 * **Example:** Every new Durable Object of the model in western North America
 * ```typescript
 * import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
 * import * as Layer from "effect/Layer";
 * import { Bank, BankPolicies } from "./Bank.ts";
 *
 * const BankLive = Bank.layer(BankPolicies).pipe(
 *   Layer.provide(DomainCloudflare.layerDurableObjects({ locationHint: "wnam" })),
 * );
 * ```
 *
 * ### Hosting several models in one Worker
 * Each model gets its own Durable Object classes, named after the model
 * (`Billing.AccountAggregate`), so models that list the same aggregate never
 * share its data. A Worker deployed before Domain version 0 named a class
 * after its definition alone (`AccountAggregate`), shared by every model that
 * listed it; the next deploy renames it to the model's class with
 * `renamedFrom`, keeping its objects. When two models shared one, set
 * `legacyData: false` on the `layer` of each model that starts empty.
 *
 * **Example:** Two models that both list `Account`
 * ```typescript
 * import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
 * import * as Layer from "effect/Layer";
 * import { Audit, AuditHandlers } from "./Audit.ts";
 * import { Billing, BillingHandlers } from "./Billing.ts";
 *
 * const Platform = DomainCloudflare.layerDurableObjects();
 * const BillingLive = Billing.layer(BillingHandlers).pipe(Layer.provide(Platform));
 * const AuditLive = Audit.layer(AuditHandlers).pipe(Layer.provide(Platform));
 * ```
 *
 * @layer
 * @provides Domain.Platform
 * @provides WorkflowEngine
 */
export function layerDurableObjects({ jurisdiction, locationHint, backfillTimeout, } = {}) {
    const timeoutSeconds = backfillTimeout === undefined ? undefined : Duration.toSeconds(backfillTimeout);
    // The same options return the same Layer, so models that each provide it
    // share one platform and one workflow engine.
    const key = `${jurisdiction ?? ""}|${locationHint ?? ""}|${timeoutSeconds ?? ""}`;
    const placement = { jurisdiction, locationHint };
    let platform = platforms.get(key);
    if (platform === undefined)
        platforms.set(key, (platform = Layer.unwrap(Effect.gen(function* () {
            const version = yield* DeployVersion;
            const sagaRenames = new Map();
            const engine = sagaEngine(placement, sagaRenames);
            const legacySagas = new Map();
            return Layer.merge(cloudflareHost(placement, timeoutSeconds, version, legacySagas, sagaRenames), version === undefined ? legacyEngine(legacySagas).pipe(Layer.provide(engine)) : engine);
        }))));
    // The Stack that deploys the Worker must register the providers too.
    return platform;
}
/**
 * Effect's workflow engine on the Worker's Durable Objects, as
 * `Cloudflare.Workflows.layerDurableObjectEngine` runs it, with each saga's
 * class taking over the class its runs lived on before Domain version 0.
 */
const sagaEngine = (placement, sagaRenames) => makeDurableObjectEngine({
    declare: (name, impl) => Effect.map(declare(name, sagaRenames.get(name) ?? {}, impl), (namespace) => placed(namespace, placement)),
    state: DurableObjectState,
});
/**
 * Before Domain version 0, a saga's runs lived on a class named after the
 * saga alone. Store each under that name, given by `legacySagas`.
 */
const legacyEngine = (legacySagas) => Layer.effect(WorkflowEngine.WorkflowEngine, Effect.gen(function* () {
    const engine = yield* WorkflowEngine.WorkflowEngine;
    const legacy = {
        ...engine,
        register: (workflow, execute) => {
            const storageName = Context.getOrUndefined(workflow.annotations, StorageName);
            const legacyName = storageName === undefined ? undefined : legacySagas.get(storageName);
            return engine.register(legacyName === undefined
                ? workflow
                : Object.create(workflow, {
                    annotations: {
                        value: Context.add(workflow.annotations, StorageName, legacyName),
                        enumerable: true,
                    },
                }), execute);
        },
    };
    return legacy;
}));
const platforms = new Map();
//# sourceMappingURL=index.js.map