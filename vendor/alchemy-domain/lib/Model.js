import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schedule from "effect/Schedule";
import * as Stream from "effect/Stream";
import { WorkflowEngine } from "effect/workflow";
import * as Aggregate from "./Aggregate.js";
import * as CatchUp from "./CatchUp.js";
import { DefinitionError, ForeignAppend, LazyViewNeedsOneSource, MissingWorkflowEngine, UnvalidatedRead, } from "./DefinitionError.js";
import { matches } from "./Filter.js";
import * as Kernel from "./Kernel.js";
import * as Key from "./Key.js";
import { Platform, } from "./Platform.js";
import * as Projection from "./Projection.js";
import * as Query from "./Query.js";
import * as Read from "./Read.js";
import * as RequestContext from "./RequestContext.js";
import * as Saga from "./Saga.js";
import * as Telemetry from "./Telemetry.js";
import * as View from "./View.js";
import * as Watch from "./Watch.js";
/**
 * Low-level access to a built Model's kernel and stores (story runner,
 * diagnostics).
 *
 * @internal
 */
export class Internals extends Context.Service()("alchemy/Domain/ModelInternals") {
}
/**
 * The aggregates, views and policies you host together. `layer(policies)`
 * builds them all on the Platform you provide, and provides each aggregate
 * and view as a service.
 *
 * ### Declaring and hosting a model
 * **Example:** In memory, with its policies and external systems
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Layer from "effect/Layer";
 * import { Account } from "./Account.ts";
 * import { AccountSummary } from "./AccountSummary.ts";
 * import { Customer } from "./Customer.ts";
 * import { MainAccountProvisioning, MainAccountProvisioningLive } from "./MainAccountProvisioning.ts";
 *
 * export class Bank extends Domain.Model("Bank", {
 *   aggregates: [Account, Customer],
 *   views: [AccountSummary],
 *   policies: [MainAccountProvisioning],
 * }) {}
 *
 * export const BankInMemory = Bank.layer(MainAccountProvisioningLive).pipe(
 *   Layer.provide(Domain.InMemory),
 * );
 * ```
 *
 * ### Annotating models
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * A model lists its declarations, so tooling can walk them and read each
 * one's annotations.
 *
 * **Example:** A description
 * ```typescript
 * export class Bank extends Domain.Model(
 *   "Bank",
 *   { aggregates: [Account], views: [AccountSummary] },
 *   { description: "Accounts and their balances." },
 * ) {}
 *
 * const glossary = Bank.commands.map((command) => `${command.tag}: ${command.annotations.description}`);
 * ```
 *
 * @primitive
 */
export const make = (name, members, annotations = {}) => {
    const definitions = {
        aggregates: members.aggregates,
        views: members.views ?? [],
        policies: members.policies ?? [],
        projections: members.projections ?? [],
        streams: members.streams ?? [],
        queries: members.queries ?? [],
    };
    return class {
        static kind = "Model";
        static annotations = annotations;
        static modelName = name;
        static definitions = definitions;
        static sagas = members.sagas ?? [];
        static aggregates = definitions.aggregates;
        static commands = [
            ...new Set(definitions.aggregates.flatMap((aggregate) => aggregate.definition.commands)),
        ];
        static views = definitions.views;
        static streams = definitions.streams;
        static queries = members.queries ?? [];
        static layer(handlers, options) {
            return Layer.effectContext(build(name, definitions, handlers, members.sagas ?? [], members.queries ?? [], Telemetry.resolve(options?.telemetry), options?.legacyData ?? true, options?.lazy ?? []));
        }
    };
};
/**
 * Check a Model's definitions without hosting it: every problem that would
 * otherwise fail its Layer's build, such as a view consuming a source keyed
 * by another aggregate without `keyOf`, a view with `state` but no
 * `initial`, a policy listening for an event no source emits, or a stream
 * with two writers. Returns all of them, in definition order; an empty
 * array means the Model is valid. Problems that depend on what a handler
 * returns, such as `decide` returning an event its command does not
 * declare, still surface when the handler runs.
 *
 * **Example:** A unit test for the whole Model
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import { expect, it } from "vitest";
 * import { Bank } from "./Bank.model.ts";
 *
 * it("the model is well defined", () => {
 *   expect(Domain.verify(Bank)).toEqual([]);
 * });
 * ```
 */
export const verify = (model) => Kernel.verify(model.definitions);
/**
 * Trace one projection batch. A batch merges events from many commits, so it
 * starts its own trace and links to each event's.
 */
const observeProjection = (name, key, batch) => (effect) => {
    const tags = { "domain.kind": "projection", "domain.consumer": name };
    const links = batch.flatMap(({ delivery }) => delivery.envelope.trace
        ? [{ span: Telemetry.spanOf(delivery.envelope.trace), attributes: {} }]
        : []);
    const correlations = [
        ...new Set(batch.map(({ delivery }) => delivery.envelope.correlationId ?? delivery.envelope.commandId)),
    ];
    return effect.pipe(Effect.onExit((exit) => Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        for (const { delivery } of batch) {
            yield* Telemetry.record(Telemetry.lag, tags, now - delivery.envelope.at);
        }
        yield* Telemetry.record(Telemetry.batchSize, { "domain.consumer": name }, batch.length);
        yield* Telemetry.record(Telemetry.runs, {
            ...tags,
            "domain.outcome": Exit.isSuccess(exit) ? "ok" : "failed",
        });
    })), Effect.withSpan(`Domain.projection ${name}`, {
        kind: "consumer",
        root: true,
        links,
        attributes: {
            "domain.projection": name,
            "domain.key": key,
            "domain.batch": batch.length,
            ...(correlations.length === 1 ? { "domain.correlation_id": correlations[0] } : {}),
        },
    }));
};
const build = (modelName, definitions, policies, sagas, queries, telemetry, legacyData, lazy) => Effect.gen(function* () {
    // The model's own storage: models sharing a definition never share its data.
    const platform = yield* (yield* Platform).model({
        modelName,
        id: definitions,
        sagas: sagas.map((saga) => saga.workflow._tag),
        legacyData,
    });
    const kernel = yield* Kernel.make(definitions, telemetry);
    const random = yield* SecureRandom.SecureRandom;
    const aggregateStores = new Map();
    const viewStores = new Map();
    const policyStores = new Map();
    const projectionStores = new Map();
    const streamStores = new Map();
    // Filled once the handlers' Layer is built; pushes read it when they run.
    const validators = new Map();
    const validatorOf = (name) => validators.get(name);
    const deliver = (delivery) => Effect.suspend(() => {
        const { kind, name } = delivery.target;
        if (kind === "view")
            return viewStores.get(name).receive(delivery.key, [delivery]);
        const store = kind === "policy" ? policyStores.get(name) : projectionStores.get(name);
        return store
            ? store.receive(delivery)
            : Effect.die(new Error(`${kind} ${name} is not hosted yet`));
    });
    for (const aggregate of definitions.aggregates) {
        aggregateStores.set(aggregate.aggregateName, 
        // Assigned, not spread: a kit's `targets` is read when used, once versions are set.
        yield* platform.aggregate(aggregate, kernel.aggregateKit(aggregate, deliver)));
    }
    const viewTarget = (name) => kernel.targetIdOf("view", name);
    for (const name of lazy) {
        if (!kernel.inPlace("view", name))
            return yield* Effect.die(new DefinitionError({ reason: new LazyViewNeedsOneSource({ view: name }) }));
    }
    // A view keyed by the one aggregate it reads fills each key itself, from its
    // instance's events, before the key answers: when it is lazy, and when its
    // version was bumped (it is rebuilt in place). The deploy runs no backfill for it.
    const selfFilled = new Set(definitions.views
        .filter((view) => kernel.inPlace("view", view.viewName) &&
        (lazy.includes(view.viewName) || kernel.generationOf("view", view.viewName) > 0))
        .map((view) => view.viewName));
    for (const view of definitions.views) {
        // Only a view that fills itself reads its keys' history on first touch; any
        // other view is filled by the deploy's backfill, and its keys apply live.
        const source = selfFilled.has(view.viewName)
            ? kernel.sourcesOf(viewTarget(view.viewName))?.[0]
            : undefined;
        viewStores.set(view.viewName, yield* platform.view(view, Object.assign(kernel.viewKit(view, deliver), {
            push: Watch.viewPush(kernel, view, validatorOf),
            ...(source === undefined ? {} : { catchUp: { source } }),
        })));
    }
    for (const stream of definitions.streams) {
        streamStores.set(stream.streamName, yield* platform.stream(stream, {
            name: stream.streamName,
            push: Watch.streamPush(kernel, stream, validatorOf),
        }));
    }
    let hosts = Context.empty();
    const commands = new Map();
    for (const aggregate of definitions.aggregates) {
        const client = aggregateClient(kernel, aggregate, aggregateStores.get(aggregate.aggregateName), random);
        hosts = Context.add(hosts, aggregate, client);
        for (const command of aggregate.definition.commands)
            commands.set(command.tag, client);
    }
    const viewHosts = new Map();
    for (const view of definitions.views) {
        const host = viewHost(kernel, view, viewStores.get(view.viewName), 
        // Such a key reads its history before it answers: every answer has it all.
        selfFilled.has(view.viewName)
            ? Effect.succeed({ complete: true })
            : history(platform, () => viewTarget(view.viewName)));
        viewHosts.set(view.viewName, host);
        hosts = Context.add(hosts, view, host);
    }
    const streamHosts = new Map();
    for (const stream of definitions.streams) {
        const host = streamHost(kernel, stream, streamStores.get(stream.streamName));
        streamHosts.set(stream.streamName, host);
        hosts = Context.add(hosts, stream, host);
    }
    for (const projection of definitions.projections) {
        hosts = Context.add(hosts, projection.Progress, projectionProgress(kernel, projection, () => projectionStores.get(projection.projectionName), history(platform, () => CatchUp.targetId({
            kind: "projection",
            name: projection.projectionName,
            generation: kernel.generationOf("projection", projection.projectionName),
        })), aggregateStores));
    }
    // Sagas run on the platform's workflow engine.
    if (sagas.length > 0) {
        const engine = yield* Effect.serviceOption(WorkflowEngine.WorkflowEngine);
        if (Option.isNone(engine)) {
            return yield* Effect.die(new DefinitionError({
                reason: new MissingWorkflowEngine({ sagas: sagas.map((saga) => saga.sagaName) }),
            }));
        }
        // The model's own runs: its sagas register and start under `<model>/<saga>`.
        const modelEngine = Saga.engineFor(engine.value, modelName);
        hosts = Context.add(hosts, WorkflowEngine.WorkflowEngine, modelEngine);
        for (const saga of sagas)
            hosts = Context.add(hosts, saga, Saga.client(saga, modelEngine));
    }
    // Policies, projections and sagas are built with the clients available, then hosted.
    const implementations = yield* Layer.build(policies).pipe(Effect.provide(hosts));
    // Each guarded view's and stream's `validate`, traced as `Domain.validate <Name>`.
    for (const [name, entry] of [
        ...definitions.views.map((view) => [view.viewName, view]),
        ...definitions.streams.map((stream) => [stream.streamName, stream]),
    ]) {
        const implementation = Context.getOption(implementations, entry.Validator);
        if (Option.isNone(implementation)) {
            if (Read.isGuarded(entry.definition)) {
                return yield* Effect.die(new DefinitionError({ reason: new UnvalidatedRead({ entity: name }) }));
            }
            continue;
        }
        const validate = implementation.value.validate;
        validators.set(name, (request, state) => validate(request, state).pipe(Effect.withSpan(`Domain.validate ${name}`, {
            attributes: { "domain.read": name, "domain.mode": request.mode },
        })));
    }
    const implementationOf = (projection) => Context.getUnsafe(implementations, projection);
    for (const projection of definitions.projections) {
        const version = implementationOf(projection).options.version;
        if (version)
            kernel.setVersion(`projection:${projection.projectionName}`, version);
    }
    for (const projection of definitions.projections) {
        const implementation = implementationOf(projection);
        const writes = (projection.definition.writes ?? []).map((stream) => streamStores.get(stream.streamName));
        projectionStores.set(projection.projectionName, yield* platform.projection(projection, {
            name: projection.projectionName,
            options: { batch: Projection.batchMillis(implementation.options) },
            generation: kernel.generationOf("projection", projection.projectionName),
            singleSource: kernel.singleSource(`projection:${projection.projectionName}`),
            history: kernel.history,
            run: (key, batch) => Effect.gen(function* () {
                // Platforms run handlers inside their runtime (a Durable Object, or this process).
                const inputs = yield* kernel.projectionInputs(projection, key, batch);
                // oxlint-disable-next-line effecttsgo/unsafe-effect-type-assertion -- the platform runs handlers inside its runtime, which provides RuntimeContext
                yield* implementation.handle(inputs);
                // What this run handled, so stream reads `atLeast` a receipt see it.
                if (writes.length === 0)
                    return;
                const checkpoints = {};
                for (const { delivery } of batch) {
                    checkpoints[delivery.source] = Math.max(checkpoints[delivery.source] ?? 0, delivery.seq);
                }
                yield* Effect.forEach(writes, (store) => store.advance(key, checkpoints), {
                    discard: true,
                });
            }).pipe(observeProjection(projection.projectionName, key, batch)),
        }));
    }
    for (const policy of definitions.policies) {
        const handler = Context.getUnsafe(implementations, policy);
        policyStores.set(policy.policyName, yield* platform.policy(policy, kernel.policyKit(policy, handler)));
    }
    // Every store is built: catch up the consumers that are new to the platform.
    // Lazy views have no backfill: their keys catch up when read.
    const lazyTargets = new Set([...selfFilled].map(viewTarget));
    // Every consumer is in the model, so its sources route to it; those that fill
    // themselves get no backfill.
    if (platform.start)
        yield* platform.start(kernel.targets, kernel.planOf, kernel.targets.filter((target) => !lazyTargets.has(target)));
    // Queries run where the Api runs, reading your store and the model's members.
    const queryHosts = new Map();
    const progressOf = (projection) => Context.getUnsafe(hosts, projection.Progress);
    // The kernel has refused duplicate names and unknown projections.
    for (const query of queries) {
        const implementation = Context.getUnsafe(implementations, query);
        queryHosts.set(query.queryName, Query.host(query, implementation, hosts, (read) => {
            if (read.kind === "Projection")
                return progressOf(read).caughtUp;
            if (read.kind === "View")
                return viewCaughtUp(kernel, read, viewHosts.get(read.viewName), aggregateStores);
            // A stream is caught up once every projection that writes it is.
            const writers = definitions.projections.filter((projection) => (projection.definition.writes ?? []).includes(read));
            return (receipt, options) => Effect.forEach(writers, (writer) => progressOf(writer).caughtUp(receipt, options), {
                discard: true,
            });
        }));
    }
    return Context.add(hosts, Internals, {
        kernel,
        aggregates: aggregateStores,
        views: viewStores,
        streams: streamStores,
        commands,
        viewHosts,
        streamHosts,
        queries: queryHosts,
        validators,
    });
});
const aggregateClient = (kernel, aggregate, store, random) => {
    /** What a send carries besides the command: its id, context, flow and trace. */
    const metaFor = (target, command, options, link) => Effect.gen(function* () {
        const commandId = yield* Aggregate.commandIdFor(options, random);
        const context = yield* RequestContext.capture;
        const correlationId = yield* Telemetry.correlationFor(commandId);
        yield* Effect.annotateCurrentSpan({
            "domain.command_id": commandId,
            "domain.correlation_id": correlationId,
        });
        const trace = yield* Telemetry.currentTrace;
        return {
            id: Aggregate.targetId(target),
            meta: {
                commandId,
                context,
                correlationId,
                ...(trace ? { trace } : {}),
                ...(link ? { link } : {}),
            },
        };
    });
    const spanOptions = (target) => ({
        kind: "client",
        attributes: {
            "domain.aggregate": aggregate.aggregateName,
            "domain.id": Aggregate.targetId(target),
        },
    });
    return {
        send: (target, command, options) => Effect.gen(function* () {
            // The span records a rejection as an outcome; the caller still fails with it.
            const result = yield* Effect.gen(function* () {
                const { id, meta } = yield* metaFor(target, command, options, false);
                const encoded = yield* kernel.encodeCommand(aggregate, command);
                const result = yield* store.send(id, encoded, meta);
                yield* Effect.annotateCurrentSpan("domain.outcome", result._tag === "Accepted"
                    ? "accepted"
                    : (result.rejection._tag ?? "rejected"));
                return result;
            }).pipe(Effect.withSpan(`Domain.send ${aggregate.aggregateName}.${command._tag}`, spanOptions(target)));
            return result._tag === "Rejected"
                ? yield* Effect.fail(kernel.decodeRejection(aggregate, result.rejection))
                : yield* kernel.decodeReceipt(aggregate, command._tag, result.receipt);
        }),
        schedule: (target, command, options) => Effect.gen(function* () {
            // The command runs later, so its span links back here rather than continuing this trace.
            // `commandId` names the scheduled command; the arming gets its own id, derived like a
            // send's, so a policy or step that runs again arms nothing new, and a later trigger
            // arms the name again even after its command ran.
            const { id, meta } = yield* metaFor(target, command, undefined, true);
            const name = options.commandId ?? meta.commandId;
            const at = yield* store.schedule(id, name, yield* kernel.encodeCommand(aggregate, command), meta, options.at !== undefined
                ? { at: DateTime.toEpochMillis(options.at) }
                : { afterMillis: Duration.toMillis(Duration.fromInputUnsafe(options.after)) });
            return { commandId: name, at: DateTime.makeUnsafe(at) };
        }).pipe(Effect.withSpan(`Domain.schedule ${aggregate.aggregateName}.${command._tag}`, spanOptions(target))),
        unschedule: (target, commandId) => store.unschedule(Aggregate.targetId(target), commandId).pipe(Effect.withSpan(`Domain.unschedule ${aggregate.aggregateName}`, {
            ...spanOptions(target),
            attributes: { ...spanOptions(target).attributes, "domain.command_id": commandId },
        })),
        get: (target) => store
            .state(Aggregate.targetId(target))
            .pipe(Effect.map(({ state }) => kernel.decodeState(aggregate, state))),
    };
};
const decodeSnapshot = (kernel, view, snapshot) => snapshot.state === null
    ? Option.none()
    : Option.some(kernel.decodeViewState(view, snapshot.state));
const viewHost = (kernel, view, store, history) => {
    const watch = (key, options) => store.changes(Aggregate.targetId(key)).pipe(Stream.map((snapshot) => Option.filter(decodeSnapshot(kernel, view, snapshot), (state) => matches(options?.where, state))), Stream.changesWith((a, b) => Option.isNone(a) && Option.isNone(b)
        ? true
        : Option.isSome(a) && Option.isSome(b) && a.value === b.value));
    const watchEach = (parent, keysOf, options) => parent.pipe(Stream.switchMap((p) => {
        const keys = keysOf(p);
        if (keys.length === 0)
            return Stream.succeed([p, []]);
        return Stream.zipLatestAll(...keys.map((key) => watch(key, options).pipe(Stream.map((o) => [key, o])))).pipe(Stream.map((pairs) => [
            p,
            pairs.flatMap(([key, state]) => Option.isSome(state) ? [[key, state.value]] : []),
        ]));
    }));
    /** The stored snapshot of a key, once it has applied `atLeast` (if given). */
    const readAtLeast = (id, options) => {
        const read = store.read(id);
        const atLeast = options?.atLeast;
        if (!atLeast)
            return read;
        return read.pipe(Effect.flatMap((snapshot) => (snapshot.checkpoints[atLeast.stream] ?? 0) >= atLeast.version
            ? Effect.succeed(snapshot)
            : Effect.fail("stale")), Effect.retry({
            schedule: Schedule.spaced("25 millis"),
            times: Math.ceil(Duration.toMillis(Duration.fromInputUnsafe(options?.timeout ?? "10 seconds")) / 25),
        }), Effect.mapError(() => View.ConsistencyTimeout.make({
            view: view.viewName,
            key: id,
            stream: atLeast.stream,
            version: atLeast.version,
        })));
    };
    return {
        history,
        get: (key, options) => readAtLeast(Aggregate.targetId(key), options).pipe(Effect.map((snapshot) => decodeSnapshot(kernel, view, snapshot))),
        // State and seq come from one stored snapshot, so the cursor matches the state.
        snapshot: (key, options) => readAtLeast(Aggregate.targetId(key), options).pipe(Effect.map((snapshot) => ({
            state: Option.getOrNull(decodeSnapshot(kernel, view, snapshot)),
            cursor: snapshot.seq,
        }))),
        waitFor: (key, where, options) => watch(key, { where }).pipe(Stream.filter(Option.isSome), Stream.map((state) => state.value), Stream.runHead, Effect.timeoutOption(options.timeout), Effect.flatMap((result) => Option.isSome(result) && Option.isSome(result.value)
            ? Effect.succeed(result.value.value)
            : Effect.fail(new View.WaitTimeout({ view: view.viewName, key: Aggregate.targetId(key) })))),
        watch,
        watchEach,
        events: (key, options) => store.tail(Aggregate.targetId(key), options?.after ?? 0).pipe(Stream.mapEffect((entry) => kernel.decodeViewEntry(view, entry)), Stream.filter((entry) => matches(options?.where, entry.event))),
        list: (key, options) => listPage((range) => store.list(Aggregate.targetId(key), range), (row) => kernel.decodeViewEntry(view, row), options),
    };
};
/** How many entries a filtered `list` reads at a time, at least. */
const LIST_BATCH = 128;
/**
 * A page of a key's entries. Order, cursor and size go to the store, so it
 * reads the page and one entry more (to know there is a next page), not the
 * whole key. A filter reads in batches until it has them.
 */
const listPage = (read, decode, options) => Effect.gen(function* () {
    const take = options?.take === undefined ? undefined : Math.max(0, options.take);
    const where = options?.where;
    const limit = take === undefined
        ? undefined
        : where === undefined
            ? take + 1
            : Math.max(take + 1, LIST_BATCH);
    const page = [];
    let last = null;
    let after = options?.after;
    for (;;) {
        const rows = yield* read({
            ...(options?.order === undefined ? {} : { order: options.order }),
            ...(after === undefined ? {} : { after }),
            ...(limit === undefined ? {} : { limit }),
        });
        for (const row of rows) {
            const entry = yield* decode(row);
            if (!matches(where, entry.event))
                continue;
            // One more match than the page: there is a next page, after the page's last entry.
            if (page.length === take)
                return { entries: page, cursor: page.length > 0 ? last : null };
            page.push(entry);
            last = row.seq;
        }
        if (limit === undefined || rows.length < limit)
            return { entries: page, cursor: null };
        after = rows[rows.length - 1].seq;
    }
});
/** Wait until a progress check passes, retrying every 25ms up to `timeout`. */
const waitUntil = (check, timeout, onTimeout) => check.pipe(Effect.retry({
    schedule: Schedule.spaced("25 millis"),
    times: Math.ceil(Duration.toMillis(Duration.fromInputUnsafe(timeout ?? "10 seconds")) / 25),
}), Effect.mapError(onTimeout));
const streamHost = (kernel, stream, store) => {
    const decode = (entry) => kernel.decodeStreamEntry(entry);
    const latest = (key, meta) => meta.seq === 0
        ? Effect.succeedNone
        : store.tail(key, meta.seq - 1).pipe(Stream.take(1), Stream.runHead, Effect.flatMap(Option.match({
            onNone: () => Effect.succeedNone,
            onSome: (entry) => Effect.asSome(decode(entry)),
        })));
    return {
        peek: (key, options) => {
            const atLeast = options?.atLeast;
            const read = atLeast
                ? waitUntil(store
                    .read(Aggregate.targetId(key))
                    .pipe(Effect.flatMap((meta) => (meta.checkpoints[atLeast.stream] ?? 0) >= atLeast.version
                    ? Effect.succeed(meta)
                    : Effect.fail("stale"))), options?.timeout, () => View.ConsistencyTimeout.make({
                    view: stream.streamName,
                    key: Aggregate.targetId(key),
                    stream: atLeast.stream,
                    version: atLeast.version,
                }))
                : store.read(Aggregate.targetId(key));
            return read.pipe(Effect.flatMap((meta) => latest(Aggregate.targetId(key), meta)));
        },
        watch: (key) => store.changes(Aggregate.targetId(key)).pipe(Stream.changesWith((a, b) => a.seq === b.seq), Stream.mapEffect((meta) => latest(Aggregate.targetId(key), meta))),
        events: (key, options) => store.tail(Aggregate.targetId(key), options?.after ?? 0).pipe(Stream.mapEffect(decode), Stream.filter((entry) => matches(options?.where, entry.event))),
        list: (key, options) => listPage((range) => store.list(Aggregate.targetId(key), range), decode, options),
        append: (origin, ...events) => Effect.suspend(() => {
            const meta = origin[Kernel.InputMeta];
            const writer = kernel.writerOf(stream);
            if (!meta || !writer || writer.projectionName !== meta.projection) {
                return Effect.die(new DefinitionError({ reason: new ForeignAppend({ stream: stream.streamName }) }));
            }
            meta.appends += 1;
            const position = [meta.position, meta.appends];
            return Effect.forEach(events, (event) => kernel.encodeEvent(event)).pipe(Effect.flatMap((encoded) => store.append(meta.key, {
                origin: position,
                source: meta.source,
                sourceSeq: meta.sourceSeq,
                at: meta.at,
                commandId: meta.commandId,
                events: encoded,
            })));
        }),
    };
};
/** How much history has reached a consumer, as the platform reports it. */
const history = (platform, target) => Effect.suspend(() => platform.history
    ? Effect.map(platform.history(target()), ({ complete }) => ({ complete }))
    : Effect.succeed({ complete: true }));
/**
 * The events of the command that brought an aggregate instance to `version`:
 * the run of events up to it that share its last event's command id. Reads a
 * small window first, and widens it only for a command with many events.
 */
const commandEvents = (store, id, version) => Effect.gen(function* () {
    // A version beyond the instance's is clamped: there is nothing more to wait for.
    const last = Math.min(version, (yield* store.state(id)).version);
    if (last <= 0)
        return [];
    for (let window = 8;; window *= 4) {
        const from = Math.max(0, last - window);
        const events = yield* store.tail(id, from).pipe(Stream.takeUntil((stored) => stored.envelope.seq >= last), Stream.runCollect);
        const commandId = events[events.length - 1]?.envelope.commandId;
        let start = events.length - 1;
        while (start > 0 && events[start - 1].envelope.commandId === commandId)
            start--;
        if (start > 0 || from === 0)
            return events.slice(Math.max(0, start));
    }
});
/**
 * Wait until a view has applied a command's events on every key they reach,
 * so a query that reads it sees the caller's write. Only the events of an
 * aggregate the view reads directly reach it this way.
 */
const viewCaughtUp = (kernel, view, host, aggregates) => (receipt, options) => Effect.gen(function* () {
    const [aggregate, ...rest] = receipt.stream.split("/");
    const id = rest.join("/");
    const source = aggregates.get(aggregate);
    const consumes = view.definition.from.some((from) => from.kind === "Aggregate" && from.aggregateName === aggregate);
    if (!consumes || !source)
        return;
    const waits = new Map();
    for (const stored of yield* commandEvents(source, id, receipt.version)) {
        const event = (yield* kernel.decodeEvent(stored.event));
        for (const key of kernel.viewKeys(view, aggregate, id, event, stored.envelope.seq)) {
            waits.set(key, Math.max(waits.get(key) ?? 0, stored.envelope.seq));
        }
    }
    yield* Effect.forEach(waits, ([key, seq]) => host.get(Key.refOf(view.definition.key, key), {
        atLeast: { stream: receipt.stream, version: seq },
        ...(options?.timeout === undefined ? {} : { timeout: options.timeout }),
    }), { discard: true });
});
const projectionProgress = (kernel, projection, store, history, aggregates) => ({
    history,
    caughtUp: (receipt, options) => Effect.gen(function* () {
        const [aggregate, ...rest] = receipt.stream.split("/");
        const id = rest.join("/");
        // A receipt from a client carries no events: read them from the aggregate.
        const consumes = projection.definition.from.some((source) => source.kind === "Aggregate" && source.aggregateName === aggregate);
        const source = aggregates.get(aggregate);
        const events = receipt.events !== undefined
            ? receipt.events.map((event, index) => ({
                event,
                seq: receipt.version - receipt.events.length + 1 + index,
            }))
            : consumes && source
                ? yield* Effect.forEach(yield* commandEvents(source, id, receipt.version), (stored) => Effect.map(kernel.decodeEvent(stored.event), (event) => ({
                    event,
                    seq: stored.envelope.seq,
                })))
                : [];
        const waits = new Map();
        for (const { event, seq } of events) {
            for (const key of kernel.projectionKeys(projection, aggregate, id, event, seq)) {
                waits.set(key, Math.max(waits.get(key) ?? 0, seq));
            }
        }
        yield* Effect.forEach(waits, ([key, seq]) => waitUntil(store()
            .checkpoints(key)
            .pipe(Effect.flatMap((checkpoints) => (checkpoints[receipt.stream] ?? 0) >= seq
            ? Effect.void
            : Effect.fail("stale"))), options?.timeout, () => View.ConsistencyTimeout.make({
            view: projection.projectionName,
            key,
            stream: receipt.stream,
            version: seq,
        })), { discard: true });
    }),
});
//# sourceMappingURL=Model.js.map