import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";
import * as Aggregate from "./Aggregate.js";
import * as CatchUp from "./CatchUp.js";
import * as Command from "./Command.js";
import { ConsumesItself, DefinitionError, DuplicateDefinition, DuplicateEventTag, DuplicateName, InvalidInitial, MissingInitial, MissingKeyOf, NoEmitter, PagedWithoutSuccess, TwoWriters, NewerGeneration, UndeclaredEmit, UndeclaredEvent, UnhandledCommand, UnknownEvent, UnknownSource, UnknownWait, UnknownStream, UnmatchedRoute, WriterKeyMismatch, } from "./DefinitionError.js";
import { judge, rejectionTag, settle } from "./internal.js";
import * as Key from "./Key.js";
import * as RequestContext from "./RequestContext.js";
import * as Telemetry from "./Telemetry.js";
/**
 * What a projection input carries for `Stream.append`, out of sight of the
 * handler's types: who is writing, where in its input log, and the source
 * event being handled. Appends count up per input, so a re-run of the same
 * input makes exactly the same writes.
 *
 * @internal
 */
export const InputMeta = Symbol.for("alchemy/Domain/Projection/InputMeta");
export { DefinitionError };
const jsonCodec = (schema) => {
    const codec = Schema.toCodecJson(schema);
    return {
        // oxlint-disable-next-line effecttsgo/schema-sync -- JsonCodec is sync by contract
        encode: Schema.encodeUnknownSync(codec),
        // oxlint-disable-next-line effecttsgo/schema-sync -- JsonCodec is sync by contract
        decode: Schema.decodeUnknownSync(codec),
    };
};
/** @internal */
export const encodeEnvelope = (envelope, trace) => ({
    id: envelope.id,
    stream: envelope.stream,
    seq: envelope.seq,
    at: DateTime.toEpochMillis(envelope.at),
    commandId: envelope.commandId,
    correlationId: envelope.correlationId,
    ...(trace ? { trace } : {}),
});
/** @internal */
export const decodeEnvelope = (json) => ({
    id: json.id,
    stream: json.stream,
    seq: json.seq,
    at: DateTime.makeUnsafe(json.at),
    commandId: json.commandId,
    correlationId: json.correlationId ?? json.commandId,
});
/** The structural attributes of a delivery a reaction handles. */
const deliveryAttributes = (delivery) => ({
    "domain.source": delivery.source,
    "domain.seq": delivery.seq,
    "domain.event": delivery.tag,
    "domain.command_id": delivery.envelope.commandId,
    "domain.correlation_id": delivery.envelope.correlationId ?? delivery.envelope.commandId,
});
/** A reaction to one delivery continues the trace of the commit that caused it. */
const parentOf = (delivery) => delivery.envelope.trace ? Telemetry.spanOf(delivery.envelope.trace) : undefined;
/**
 * Build the kernel for a set of definitions. Validates tags and routing, and
 * dies with a {@link DefinitionError} for the first problem.
 */
export const make = (definitions, telemetry = Telemetry.resolve(undefined)) => Effect.suspend(() => {
    const { kernel, problems } = collect(definitions, telemetry);
    return problems.length > 0 ? Effect.die(problems[0]) : Effect.succeed(kernel);
});
/**
 * Every problem {@link make} would die with, without building anything.
 * Empty when the definitions are valid.
 */
export const verify = (definitions) => collect(definitions, Telemetry.resolve(undefined)).problems;
/** Build the kernel and collect every definition problem, each once, in order. */
const collect = (definitions, telemetry) => {
    const problems = [];
    const seen = new Set();
    const kernel = build(definitions, telemetry, (problem) => {
        if (seen.has(problem.message))
            return;
        seen.add(problem.message);
        problems.push(problem);
    });
    return { kernel, problems };
};
/**
 * Build the kernel. Each definition problem goes to `report`, and the build
 * goes on past it, so {@link verify} sees every problem.
 */
const build = (definitions, telemetry, report) => {
    const problem = (reason) => report(new DefinitionError({ reason }));
    // ---------------------------------------------------------------- events
    const eventCodecs = new Map();
    const registerEvent = (cls) => {
        const existing = eventCodecs.get(cls.tag);
        if (existing && existing.cls !== cls) {
            return problem(new DuplicateEventTag({ tag: cls.tag }));
        }
        if (!existing)
            eventCodecs.set(cls.tag, { cls, codec: jsonCodec(cls) });
    };
    for (const aggregate of definitions.aggregates) {
        for (const event of aggregate.definition.events)
            registerEvent(event);
    }
    const eventCodec = (tag) => {
        const entry = eventCodecs.get(tag);
        return entry
            ? Effect.succeed(entry.codec)
            : Effect.die(new DefinitionError({ reason: new UnknownEvent({ event: tag }) }));
    };
    const encodeEvent = (event) => Effect.map(eventCodec(event._tag), (codec) => codec.encode(event));
    const decodeEvent = (json) => Effect.map(eventCodec(json._tag), (codec) => codec.decode(json));
    const aggregateCodecs = new Map();
    const aggregateByName = new Map();
    for (const aggregate of definitions.aggregates) {
        if (aggregateByName.has(aggregate.aggregateName)) {
            problem(new DuplicateDefinition({ kind: "aggregate", entity: aggregate.aggregateName }));
            continue;
        }
        aggregateByName.set(aggregate.aggregateName, aggregate);
        const def = aggregate.definition;
        const state = jsonCodec(def.state);
        const commands = new Map();
        const rejections = new Map();
        for (const command of def.commands) {
            commands.set(command.tag, {
                cls: command,
                codec: jsonCodec(command),
                reply: command.reply ? jsonCodec(command.reply) : undefined,
            });
            for (const rejection of command.rejects) {
                const tag = rejectionTag(rejection);
                if (!rejections.has(tag))
                    rejections.set(tag, jsonCodec(rejection));
            }
        }
        const encodedInitial = Schema.encodeUnknownExit(Schema.toCodecJson(def.state))(def.initial);
        const initial = Exit.isSuccess(encodedInitial) ? encodedInitial.value : null;
        if (Exit.isFailure(encodedInitial)) {
            problem(new InvalidInitial({
                owner: aggregate.aggregateName,
                cause: Cause.squash(encodedInitial.cause),
            }));
        }
        aggregateCodecs.set(aggregate.aggregateName, {
            state,
            initial,
            commands,
            rejections,
            events: new Set(def.events.map((e) => e.tag)),
        });
    }
    const codecsOf = (aggregate) => aggregateCodecs.get(aggregate.aggregateName);
    const sources = new Map();
    const addSource = (name, entry) => {
        if (sources.has(name))
            return problem(new DuplicateName({ entity: name }));
        sources.set(name, entry);
    };
    for (const aggregate of definitions.aggregates) {
        addSource(aggregate.aggregateName, { kind: "aggregate", aggregate });
    }
    for (const view of definitions.views) {
        addSource(view.viewName, { kind: "view", view });
        for (const event of view.definition.events ?? [])
            registerEvent(event);
    }
    const nameOf = (source) => source.kind === "Aggregate"
        ? source.aggregateName
        : source.viewName;
    const sourceEntry = (owner, source) => {
        const entry = sources.get(nameOf(source));
        const entity = entry?.kind === "aggregate" ? entry.aggregate : entry?.view;
        if (entity !== source) {
            problem(new UnknownSource({ consumer: owner, source: nameOf(source) }));
            return undefined;
        }
        return entry;
    };
    /** The key that identifies a source's instances: its aggregate, or a view's key. */
    const keyOfSource = (entry) => entry.kind === "aggregate" ? entry.aggregate : entry.view.definition.key;
    for (const stream of definitions.streams) {
        if (sources.has(stream.streamName)) {
            problem(new DuplicateName({ entity: stream.streamName }));
        }
        for (const event of stream.definition.entries)
            registerEvent(event);
    }
    /** Does a view take this event from this source? */
    const consumes = (view, tag, source) => {
        const def = view.definition;
        return Boolean(def.evolve?.[tag] ||
            def.evolve?.[source] ||
            def.emit?.[tag] ||
            def.emit?.[source] ||
            def.events?.some((event) => event.tag === tag));
    };
    /** The tags of the events a source produces. */
    const outputs = new Map();
    const visiting = new Set();
    const outputTags = (entry) => {
        if (entry.kind === "aggregate")
            return codecsOf(entry.aggregate).events;
        const view = entry.view;
        const known = outputs.get(view.viewName);
        if (known)
            return known;
        if (view.definition.events) {
            const declared = new Set(view.definition.events.map((event) => event.tag));
            outputs.set(view.viewName, declared);
            return declared;
        }
        if (visiting.has(view.viewName)) {
            problem(new ConsumesItself({ view: view.viewName }));
            return new Set();
        }
        visiting.add(view.viewName);
        const tags = new Set();
        for (const source of view.definition.from) {
            const upstream = sourceEntry(view.viewName, source);
            if (!upstream)
                continue;
            for (const tag of outputTags(upstream)) {
                if (consumes(view, tag, nameOf(source)))
                    tags.add(tag);
            }
        }
        visiting.delete(view.viewName);
        outputs.set(view.viewName, tags);
        return tags;
    };
    const handlers = (value) => value;
    const subscribers = new Map();
    const subscribe = (source, tag, subscriber) => {
        const byTag = subscribers.get(source) ?? new Map();
        subscribers.set(source, byTag);
        const list = byTag.get(tag) ?? [];
        byTag.set(tag, list);
        list.push(subscriber);
    };
    /** Routes that key an event by its own source instance: key `x` hears only from instance `x`. */
    const identityRoutes = new WeakSet();
    /** How a consumer keyed by `def.key` routes `tag` from `source`. */
    const keyRoute = (owner, def, upstream, source, tag) => {
        const custom = handlers(def.keyOf)?.[tag] ?? handlers(def.keyOf)?.[source];
        const routing = (input) => ({
            event: input.event,
            source: input.source,
            state: input.state,
            envelope: input.envelope,
        });
        // A route returns a ref for an aggregate key, or the value of a Schema key.
        if (typeof custom === "function") {
            return (input) => {
                const ref = custom(routing(input));
                return ref === undefined ? [] : [{ key: Aggregate.targetId(ref) }];
            };
        }
        if (custom) {
            const routes = Object.entries(custom);
            return (input) => {
                const byKey = new Map();
                for (const [route, fn] of routes) {
                    const ref = fn?.(routing(input));
                    if (ref === undefined)
                        continue;
                    const key = Aggregate.targetId(ref);
                    const list = byKey.get(key) ?? [];
                    byKey.set(key, list);
                    list.push(route);
                }
                return [...byKey].map(([key, names]) => ({ key, routes: names }));
            };
        }
        if (keyOfSource(upstream) === def.key) {
            const route = (input) => [{ key: Aggregate.targetId(input.source) }];
            identityRoutes.add(route);
            return route;
        }
        problem(new MissingKeyOf({
            consumer: owner,
            event: tag,
            source,
            keyedBy: Key.isAggregate(def.key) ? def.key.aggregateName : undefined,
        }));
        return () => [];
    };
    for (const view of definitions.views) {
        const def = view.definition;
        if (def.state !== undefined && def.initial === undefined) {
            problem(new MissingInitial({ view: view.viewName }));
        }
        // Route-keyed handlers need the same routes in keyOf.
        for (const field of ["evolve", "emit"]) {
            for (const [name, handler] of Object.entries(handlers(def[field]) ?? {})) {
                if (typeof handler === "function" || !handler)
                    continue;
                const routes = handlers(def.keyOf)?.[name];
                for (const route of Object.keys(handler)) {
                    if (typeof routes !== "object" || !(route in routes)) {
                        problem(new UnmatchedRoute({ view: view.viewName, handler: field, source: name, route }));
                    }
                }
            }
        }
        for (const source of def.from) {
            const upstream = sourceEntry(view.viewName, source);
            if (!upstream)
                continue;
            const name = nameOf(source);
            for (const tag of outputTags(upstream)) {
                if (!consumes(view, tag, name))
                    continue;
                subscribe(name, tag, {
                    kind: "view",
                    name: view.viewName,
                    route: keyRoute(view.viewName, def, upstream, name, tag),
                });
            }
        }
    }
    const fromList = (from) => Array.isArray(from) ? from : [from];
    /** Subscribe a consumer to the `on` events its sources produce. */
    const subscribeConsumer = (kind, owner, from, on, route) => {
        for (const event of on) {
            let produced = false;
            for (const source of from) {
                const upstream = sourceEntry(owner, source);
                if (!upstream) {
                    produced = true; // already reported
                    continue;
                }
                if (!outputTags(upstream).has(event.tag))
                    continue;
                produced = true;
                const name = nameOf(source);
                subscribe(name, event.tag, {
                    kind,
                    name: owner.replace(/^(Policy|Projection) /, ""),
                    route: route(upstream, name, event.tag),
                });
            }
            if (!produced) {
                problem(new NoEmitter({ consumer: owner, sources: from.map(nameOf), event: event.tag }));
            }
        }
    };
    const policyByName = new Map();
    for (const policy of definitions.policies) {
        if (policyByName.has(policy.policyName)) {
            problem(new DuplicateDefinition({ kind: "policy", entity: policy.policyName }));
            continue;
        }
        policyByName.set(policy.policyName, policy);
        const def = policy.definition;
        const owner = `Policy ${policy.policyName}`;
        subscribeConsumer("policy", owner, fromList(def.from), def.on, (upstream, source, tag) => def.key
            ? keyRoute(owner, { key: def.key, keyOf: def.keyOf }, upstream, source, tag)
            : // Unkeyed: one partition per source instance, so its triggers run in order.
                (input) => [{ key: input.stream }]);
    }
    const projectionByName = new Map();
    const writers = new Map();
    const streamNames = new Set(definitions.streams.map((stream) => stream.streamName));
    for (const projection of definitions.projections) {
        const name = projection.projectionName;
        if (projectionByName.has(name)) {
            problem(new DuplicateDefinition({ kind: "projection", entity: name }));
            continue;
        }
        projectionByName.set(name, projection);
        const def = projection.definition;
        const owner = `Projection ${name}`;
        subscribeConsumer("projection", owner, def.from, def.on, (upstream, source, tag) => keyRoute(owner, def, upstream, source, tag));
        for (const stream of def.writes ?? []) {
            if (!streamNames.has(stream.streamName)) {
                problem(new UnknownStream({ writer: owner, stream: stream.streamName }));
                continue;
            }
            const existing = writers.get(stream.streamName);
            if (existing && existing !== projection) {
                problem(new TwoWriters({
                    stream: stream.streamName,
                    first: existing.projectionName,
                    second: name,
                }));
                continue;
            }
            if (stream.definition.key !== def.key) {
                problem(new WriterKeyMismatch({
                    writer: owner,
                    key: Key.describe(def.key),
                    stream: stream.streamName,
                    streamKey: Key.describe(stream.definition.key),
                }));
                continue;
            }
            writers.set(stream.streamName, projection);
        }
    }
    // ---------------------------------------------------------------- queries
    // A query is a method of an Api's client, beside its commands, views,
    // streams and aggregates, so it shares their names.
    const callNames = new Set([
        ...sources.keys(),
        ...streamNames,
        ...definitions.aggregates.flatMap((aggregate) => aggregate.definition.commands.map((command) => command.tag)),
    ]);
    const queryNames = new Set();
    for (const query of definitions.queries ?? []) {
        const name = query.queryName;
        if (queryNames.has(name)) {
            problem(new DuplicateDefinition({ kind: "query", entity: name }));
            continue;
        }
        queryNames.add(name);
        if (callNames.has(name))
            problem(new DuplicateName({ entity: name }));
        const def = query.definition;
        if (def.paged && !def.success)
            problem(new PagedWithoutSuccess({ query: name }));
        for (const read of def.waitsFor ?? []) {
            const [readName, held] = read.kind === "Projection"
                ? [read.projectionName, projectionByName.get(read.projectionName) === read]
                : read.kind === "View"
                    ? [read.viewName, definitions.views.includes(read)]
                    : [read.streamName, definitions.streams.includes(read)];
            if (!held)
                problem(new UnknownWait({ query: name, read: readName }));
        }
    }
    // ------------------------------------------------------------ generations
    const versions = new Map();
    const generations = new Map();
    const viewSources = (from) => from.flatMap((source) => (source.kind === "Aggregate" ? [] : [source.viewName]));
    const viewByName = new Map(definitions.views.map((view) => [view.viewName, view]));
    /** A consumer's own version: a view's from its declaration, a projection's from its Layer. */
    const versionOf = (kind, name) => versions.get(`${kind}:${name}`) ??
        (kind === "view" ? (viewByName.get(name)?.definition.version ?? 0) : 0);
    /**
     * A consumer's generation: its own version plus the generations of the
     * views it reads, so rebuilding a view rebuilds everything built on it.
     */
    const generationOf = (kind, name) => {
        if (kind === "policy")
            return 0;
        const id = `${kind}:${name}`;
        const known = generations.get(id);
        if (known !== undefined)
            return known;
        const from = kind === "view"
            ? viewByName.get(name)?.definition.from
            : projectionByName.get(name)?.definition.from;
        const generation = versionOf(kind, name) +
            viewSources(from ?? []).reduce((sum, view) => sum + generationOf("view", view), 0);
        generations.set(id, generation);
        return generation;
    };
    /**
     * A view keyed by the one aggregate it reads is rebuilt in place: every key
     * holds exactly its own instance's events, so it can read them again itself.
     */
    const inPlace = (kind, name) => {
        if (kind !== "view")
            return false;
        const from = viewByName.get(name)?.definition.from ?? [];
        return (from.length === 1 &&
            from[0].kind === "Aggregate" &&
            singleSource(CatchUp.targetId({ kind, name })));
    };
    /**
     * The generation of a consumer's storage (its Durable Object class): its
     * generation, except that a view rebuilt in place keeps its storage.
     */
    const classGenerationOf = (kind, name) => inPlace(kind, name) ? 0 : generationOf(kind, name);
    /** Where a subscriber's deliveries go, with its generation when it has one. */
    const targetOf = (subscriber) => {
        const generation = generationOf(subscriber.kind, subscriber.name);
        return {
            kind: subscriber.kind,
            name: subscriber.name,
            ...(generation > 0 ? { generation } : {}),
            ...(generation > 0 && inPlace(subscriber.kind, subscriber.name) ? { inPlace: true } : {}),
        };
    };
    /** A consumer's id, by `CatchUp.targetId`, in this code. */
    const targetIdOf = (kind, name) => CatchUp.targetId(targetOf({ kind, name }));
    /** Every delivery an event produces; only to the consumers in `only`, if given. */
    const fanOut = (input, delivery, only) => {
        const out = [];
        for (const subscriber of subscribers.get(delivery.origin)?.get(delivery.tag) ?? []) {
            const target = targetOf(subscriber);
            if (only && !only.has(CatchUp.targetId(target)))
                continue;
            for (const { key, routes } of subscriber.route(input)) {
                out.push({
                    ...delivery,
                    target,
                    key,
                    ...(routes ? { routes } : {}),
                });
            }
        }
        return out;
    };
    /** The views and projections that consume a source: the consumers it catches up. */
    const targetsOf = (source) => {
        const out = new Set();
        for (const list of subscribers.get(source)?.values() ?? []) {
            for (const subscriber of list) {
                if (subscriber.kind !== "policy")
                    out.add(CatchUp.targetId(targetOf(subscriber)));
            }
        }
        return [...out].sort();
    };
    /**
     * Whether every key of a consumer has exactly one source: it hears only from
     * the instance with its own id, of one source. Such a key has nothing to merge
     * and nothing to wait for: it can take its history as soon as its source has it.
     */
    const singleSource = (target) => {
        const [kind, rest] = target.split(":");
        const name = rest.replace(/[#@]\d+$/, "");
        const sources = new Set();
        for (const [source, byTag] of subscribers) {
            for (const list of byTag.values()) {
                for (const subscriber of list) {
                    if (subscriber.kind !== kind || subscriber.name !== name)
                        continue;
                    if (!identityRoutes.has(subscriber.route))
                        return false;
                    sources.add(source);
                }
            }
        }
        return sources.size === 1;
    };
    /**
     * The sources (aggregates and views, by name) a consumer reads, by
     * `CatchUp.targetId`; `undefined` for one this model doesn't have.
     */
    const sourcesOf = (target) => {
        const [kind, rest] = target.split(":");
        const name = (rest ?? "").replace(/[#@]\d+$/, "");
        const known = kind === "view"
            ? definitions.views.some((view) => view.viewName === name)
            : definitions.projections.some((projection) => projection.projectionName === name);
        if (!known)
            return undefined;
        const sources = new Set();
        for (const [source, byTag] of subscribers) {
            for (const list of byTag.values()) {
                if (list.some((subscriber) => subscriber.kind === kind && subscriber.name === name))
                    sources.add(source);
            }
        }
        return [...sources].sort();
    };
    const planOf = (target) => {
        const sources = sourcesOf(target);
        if (sources === undefined)
            return undefined;
        // Rebuilt views among its sources: their keys are the objects named for their generation.
        const generations = {};
        for (const source of sources) {
            if (!definitions.views.some((view) => view.viewName === source))
                continue;
            // Where the source's keys are stored: a view rebuilt in place keeps its storage.
            const generation = classGenerationOf("view", source);
            if (generation > 0)
                generations[source] = generation;
        }
        return {
            sources,
            singleSource: singleSource(target),
            ...(Object.keys(generations).length > 0 ? { generations } : {}),
        };
    };
    /** Each source's replay, built once: what routes its stored rows as history. */
    const replayers = new Map();
    const replayerOf = (source) => {
        let found = replayers.get(source);
        if (found)
            return found;
        const aggregate = definitions.aggregates.find((a) => a.aggregateName === source);
        const view = definitions.views.find((v) => v.viewName === source);
        if (aggregate)
            found = {
                replay: aggregateKit(aggregate, () => Effect.void).replay,
                seqOf: (row) => row.envelope.seq,
            };
        else if (view)
            found = {
                replay: viewKit(view, () => Effect.void).replay,
                seqOf: (row) => row.seq,
            };
        if (found)
            replayers.set(source, found);
        return found;
    };
    const history = (target, source, id, rows) => {
        const replayer = replayerOf(source);
        if (!replayer)
            return Effect.succeed([]);
        const targets = targetsOf(source);
        return Effect.forEach(rows, (row) => {
            const seq = replayer.seqOf(row);
            return Effect.map(replayer.replay({
                id,
                routed: Object.fromEntries(targets.map((t) => [t, t === target ? seq - 1 : Number.MAX_SAFE_INTEGER])),
                rows: [row],
            }), ({ deliveries }) => ({ seq, deliveries }));
        });
    };
    /** Replay stored rows to the consumers lagging behind them, in order. */
    const replay = Effect.fnUntraced(function* (targets, input, seqOf, route) {
        const routed = { ...input.routed };
        const deliveries = [];
        for (const row of input.rows) {
            const seq = seqOf(row);
            const lagging = new Set(targets.filter((target) => (routed[target] ?? 0) < seq));
            if (lagging.size === 0)
                continue;
            deliveries.push(...(yield* route(row, lagging)));
            for (const target of lagging)
                routed[target] = seq;
        }
        return { deliveries, routed };
    });
    const viewCodecs = new Map();
    const viewCodec = (view) => {
        let codec = viewCodecs.get(view.viewName);
        if (!codec)
            viewCodecs.set(view.viewName, (codec = jsonCodec(view.definition.state)));
        return codec;
    };
    /** Decode the state a delivery carries from a view source. */
    const sourceState = (entry, json) => json === undefined || json === null || entry.kind !== "view" || !entry.view.definition.state
        ? json
        : viewCodec(entry.view).decode(json);
    // ------------------------------------------------------------------ kits
    const aggregateKit = (aggregate, deliver) => {
        const def = aggregate.definition;
        const codecs = codecsOf(aggregate);
        // oxlint-disable-next-line effecttsgo/schema-sync -- ids decode synchronously when building refs
        const decodeId = Schema.decodeUnknownSync(def.id);
        const commit = Effect.fnUntraced(function* (id, state, version, decided, now, commandId, history, correlationId = commandId, trace) {
            const stream = `${aggregate.aggregateName}/${id}`;
            const events = [];
            const deliveries = [];
            const sourceRef = Aggregate.makeRef(aggregate, id);
            let next = state;
            for (const [index, event] of decided.entries()) {
                if (!codecs.events.has(event._tag)) {
                    return yield* Effect.die(new DefinitionError({
                        reason: new UndeclaredEvent({
                            aggregate: aggregate.aggregateName,
                            event: event._tag,
                        }),
                    }));
                }
                const envelope = {
                    id,
                    stream,
                    seq: version + index + 1,
                    at: now,
                    commandId,
                    correlationId,
                };
                next = def.evolve[event._tag](next, event, envelope);
                const stored = {
                    event: yield* encodeEvent(event),
                    envelope: encodeEnvelope(envelope, trace),
                };
                events.push(stored);
                deliveries.push(...fanOut({ event, source: sourceRef, envelope, state: undefined, stream }, {
                    source: stream,
                    seq: envelope.seq,
                    origin: aggregate.aggregateName,
                    tag: event._tag,
                    event: stored.event,
                    envelope: stored.envelope,
                    ...(history ? { history } : {}),
                }));
            }
            return { next, events, deliveries };
        });
        return {
            name: aggregate.aggregateName,
            deliver,
            // Read when used: versions are set once the whole model is built.
            consumerSingleSource: (target) => singleSource(target),
            get targets() {
                return targetsOf(aggregate.aggregateName);
            },
            replay: (input) => {
                const targets = targetsOf(aggregate.aggregateName);
                const id = decodeId(input.id);
                const stream = `${aggregate.aggregateName}/${id}`;
                const sourceRef = Aggregate.makeRef(aggregate, id);
                return replay(targets, input, (row) => row.envelope.seq, (row, only) => Effect.map(decodeEvent(row.event), (event) => fanOut({
                    event,
                    source: sourceRef,
                    envelope: decodeEnvelope(row.envelope),
                    state: undefined,
                    stream,
                }, {
                    source: stream,
                    seq: row.envelope.seq,
                    origin: aggregate.aggregateName,
                    tag: row.event._tag,
                    event: row.event,
                    envelope: row.envelope,
                    history: true,
                }, only)));
            },
            seed: Effect.fnUntraced(function* (input) {
                const id = decodeId(input.id);
                const state = codecs.state.decode(input.state ?? codecs.initial);
                const decided = (yield* Effect.forEach(input.events, decodeEvent));
                const result = yield* commit(id, state, input.version, decided, DateTime.makeUnsafe(input.now), input.commandId, true);
                return {
                    state: codecs.state.encode(result.next),
                    version: input.version + decided.length,
                    events: result.events,
                    deliveries: result.deliveries,
                };
            }),
            handle: (input) => {
                const tag = input.command._tag;
                const correlationId = input.correlationId ?? input.commandId;
                const base = {
                    "domain.aggregate": aggregate.aggregateName,
                    "domain.command": tag,
                    "domain.id": String(input.id),
                    "domain.stream": `${aggregate.aggregateName}/${input.id}`,
                    "domain.command_id": input.commandId,
                    "domain.correlation_id": correlationId,
                };
                const decideAndCommit = Effect.gen(function* () {
                    const command = codecs.commands.get(tag);
                    if (!command) {
                        return yield* Effect.die(new DefinitionError({
                            reason: new UnhandledCommand({ aggregate: aggregate.aggregateName, command: tag }),
                        }));
                    }
                    const decoded = command.codec.decode(input.command);
                    const state = codecs.state.decode(input.state ?? codecs.initial);
                    const id = decodeId(input.id);
                    const now = DateTime.makeUnsafe(input.now);
                    let decision = Aggregate.decisionOf(aggregate, state, decoded, {
                        id,
                        now,
                        commandId: input.commandId,
                        stream: `${aggregate.aggregateName}/${id}`,
                        version: input.version,
                    });
                    if (decision === undefined) {
                        return yield* Effect.die(new DefinitionError({
                            reason: new UnhandledCommand({ aggregate: aggregate.aggregateName, command: tag }),
                        }));
                    }
                    // An effectful decision runs here, inside the decide span, with the
                    // context the command was sent with (its only requirement, enforced
                    // by `Aggregate.Decision`).
                    if (Effect.isEffect(decision)) {
                        const context = yield* RequestContext.restore(input.context);
                        const settled = settle(yield* Effect.exit(Effect.provideContext(decision, context)));
                        if (settled._tag === "Failed")
                            return yield* Effect.failCause(settled.cause);
                        decision = settled.decision;
                    }
                    const judged = judge(aggregate.aggregateName, command.cls, decision);
                    if (judged._tag === "Undeclared")
                        return yield* Effect.die(judged.error);
                    if (judged._tag === "Rejected") {
                        const rejection = judged.rejection;
                        const codec = codecs.rejections.get(rejection._tag);
                        yield* Effect.annotateCurrentSpan({ "domain.outcome": rejection._tag });
                        return { _tag: "Rejected", rejection: codec.encode(rejection) };
                    }
                    const trace = yield* Telemetry.currentTrace;
                    const { next, events, deliveries } = yield* commit(id, state, input.version, judged.events, now, input.commandId, false, correlationId, trace);
                    const replyFn = def.reply?.[decoded._tag];
                    const reply = replyFn && command.reply ? command.reply.encode(replyFn(next, judged.events)) : null;
                    const decided = judged.events;
                    yield* Effect.annotateCurrentSpan({
                        "domain.outcome": "accepted",
                        "domain.events": decided.length,
                        "domain.version": input.version + decided.length,
                    });
                    const span = yield* Effect.orElseSucceed(Effect.currentSpan, () => undefined);
                    const at = BigInt(input.now) * 1000000n;
                    for (const [index, event] of decided.entries()) {
                        span?.event(event._tag, at, { "domain.seq": input.version + index + 1 });
                        yield* Telemetry.record(Telemetry.events, {
                            "domain.aggregate": aggregate.aggregateName,
                            "domain.event": event._tag,
                        });
                    }
                    return {
                        _tag: "Accepted",
                        state: codecs.state.encode(next),
                        version: input.version + decided.length,
                        events,
                        reply,
                        deliveries,
                    };
                });
                return Effect.gen(function* () {
                    const started = yield* Clock.currentTimeMillis;
                    const result = yield* decideAndCommit.pipe(Effect.annotateLogs(base), Effect.withSpan(`Domain.decide ${aggregate.aggregateName}.${tag}`, {
                        kind: "server",
                        attributes: base,
                        ...(input.trace && !input.link ? { parent: Telemetry.spanOf(input.trace) } : {}),
                        ...(input.trace && input.link
                            ? { links: [{ span: Telemetry.spanOf(input.trace), attributes: {} }] }
                            : {}),
                    }));
                    const outcome = result._tag === "Accepted"
                        ? "accepted"
                        : (result.rejection._tag ?? "rejected");
                    const tags = { "domain.aggregate": aggregate.aggregateName, "domain.command": tag };
                    yield* Telemetry.record(Telemetry.commands, { ...tags, "domain.outcome": outcome });
                    yield* Telemetry.record(Telemetry.commandDuration, tags, (yield* Clock.currentTimeMillis) - started);
                    return result;
                });
            },
        };
    };
    /** The handler for an input: by event tag, else by source name; per route if routed. */
    const pick = (map, tag, source, route) => {
        const handler = map?.[tag] ?? map?.[source];
        if (typeof handler === "function")
            return handler;
        return handler && route !== undefined ? handler[route] : undefined;
    };
    const viewKit = (view, deliver) => {
        const def = view.definition;
        const stateful = def.state !== undefined;
        const codec = stateful ? viewCodec(view) : undefined;
        const declared = def.events ? new Set(def.events.map((event) => event.tag)) : undefined;
        const evolve = handlers(def.evolve);
        const emit = handlers(def.emit);
        const encodeState = (state) => codec && state !== null && state !== undefined ? codec.encode(state) : null;
        return {
            name: view.viewName,
            deliver,
            consumerSingleSource: (target) => singleSource(target),
            get targets() {
                return targetsOf(view.viewName);
            },
            get generation() {
                return generationOf("view", view.viewName);
            },
            get classGeneration() {
                return classGenerationOf("view", view.viewName);
            },
            get target() {
                return targetIdOf("view", view.viewName);
            },
            get singleSource() {
                return singleSource(`view:${view.viewName}`);
            },
            history: (target, source, id, rows) => history(target, source, id, rows),
            replay: (input) => {
                const targets = targetsOf(view.viewName);
                const keyRef = Key.refOf(def.key, input.id);
                const stream = `${view.viewName}/${input.id}`;
                return replay(targets, input, (row) => row.seq, (row, only) => Effect.map(decodeEvent(row.event), (event) => fanOut({
                    event,
                    source: keyRef,
                    envelope: decodeEnvelope(row.envelope),
                    state: codec && row.state !== null ? codec.decode(row.state) : null,
                    stream,
                }, {
                    source: stream,
                    seq: row.seq,
                    origin: view.viewName,
                    tag: row.event._tag,
                    event: row.event,
                    envelope: row.envelope,
                    state: row.state,
                    history: true,
                }, only)));
            },
            observe: (key, batch) => (effect) => {
                if (!telemetry.views || batch.every((d) => d.history))
                    return effect;
                const traces = batch.flatMap((d) => (d.envelope.trace ? [d.envelope.trace] : []));
                const single = batch.length === 1 && traces.length === 1;
                const attributes = {
                    "domain.view": view.viewName,
                    "domain.key": key,
                    "domain.batch": batch.length,
                    ...(batch.length === 1 ? deliveryAttributes(batch[0]) : {}),
                };
                return effect.pipe(Effect.withSpan(`Domain.view ${view.viewName}`, {
                    kind: "consumer",
                    attributes,
                    ...(single
                        ? { parent: Telemetry.spanOf(traces[0]) }
                        : { links: traces.map((t) => ({ span: Telemetry.spanOf(t), attributes: {} })) }),
                }), Effect.tap(() => Telemetry.record(Telemetry.runs, {
                    "domain.kind": "view",
                    "domain.consumer": view.viewName,
                    "domain.outcome": "ok",
                })));
            },
            apply: Effect.fnUntraced(function* (key, snapshot, batch) {
                let current = codec && snapshot.state !== null ? codec.decode(snapshot.state) : null;
                let { version, seq } = snapshot;
                const checkpoints = { ...snapshot.checkpoints };
                let changed = false;
                const entries = [];
                const downstream = [];
                const keyRef = Key.refOf(def.key, key);
                const stream = `${view.viewName}/${key}`;
                const generation = generationOf("view", view.viewName);
                for (const delivery of batch) {
                    const sent = delivery.target.generation ?? 0;
                    // For an earlier generation: sent by an instance still on older code.
                    if (sent < generation)
                        continue;
                    if (sent > generation) {
                        return yield* Effect.die(new DefinitionError({
                            reason: new NewerGeneration({ consumer: view.viewName, sent, runs: generation }),
                        }));
                    }
                    if ((checkpoints[delivery.source] ?? 0) >= delivery.seq)
                        continue;
                    checkpoints[delivery.source] = delivery.seq;
                    changed = true;
                    const origin = sources.get(delivery.origin);
                    const event = (yield* decodeEvent(delivery.event));
                    const envelope = decodeEnvelope(delivery.envelope);
                    const context = {
                        key: keyRef,
                        source: Key.refOf(keyOfSource(origin), envelope.id),
                        state: sourceState(origin, delivery.state),
                        envelope,
                        at: envelope.at,
                    };
                    for (const route of delivery.routes ?? [undefined]) {
                        const before = stateful ? (current ?? def.initial) : null;
                        const evolveFn = stateful
                            ? pick(evolve, delivery.tag, delivery.origin, route)
                            : undefined;
                        if (evolveFn) {
                            current = evolveFn(before, event, context) ?? null;
                            version += 1;
                        }
                        const emitFn = pick(emit, delivery.tag, delivery.origin, route);
                        const emitted = !declared
                            ? evolveFn
                                ? [event]
                                : []
                            : emitFn
                                ? [emitFn(event, { ...context, before, after: current })].flat()
                                : declared.has(delivery.tag)
                                    ? [event]
                                    : [];
                        for (const out of emitted) {
                            if (out === undefined)
                                continue;
                            if (declared && !declared.has(out._tag)) {
                                return yield* Effect.die(new DefinitionError({
                                    reason: new UndeclaredEmit({ view: view.viewName, event: out._tag }),
                                }));
                            }
                            seq += 1;
                            const outEnvelope = {
                                id: key,
                                stream,
                                seq,
                                at: envelope.at,
                                commandId: envelope.commandId,
                                correlationId: envelope.correlationId,
                            };
                            const entry = {
                                seq,
                                event: yield* encodeEvent(out),
                                envelope: encodeEnvelope(outEnvelope, delivery.envelope.trace),
                                state: encodeState(current),
                            };
                            entries.push(entry);
                            downstream.push(...fanOut({ event: out, source: keyRef, envelope: outEnvelope, state: current, stream }, {
                                source: stream,
                                seq,
                                origin: view.viewName,
                                tag: out._tag,
                                event: entry.event,
                                envelope: entry.envelope,
                                state: entry.state,
                                ...(delivery.history ? { history: true } : {}),
                            }));
                        }
                    }
                }
                const next = {
                    state: encodeState(current),
                    version,
                    checkpoints,
                    seq,
                    ...(generation > 0 ? { generation } : {}),
                };
                return { snapshot: next, changed, entries, downstream };
            }),
        };
    };
    const policyKit = (policy, handler) => {
        const policyKey = policy.definition.key;
        return {
            name: policy.policyName,
            run: (delivery) => {
                // Seeded history is the past; policies only react to what happens now.
                if (delivery.history)
                    return Effect.void;
                const upstream = sources.get(delivery.origin);
                const envelope = decodeEnvelope(delivery.envelope);
                const source = Key.refOf(keyOfSource(upstream), envelope.id);
                const key = policyKey ? Key.refOf(policyKey, delivery.key) : source;
                const state = sourceState(upstream, delivery.state);
                const attributes = {
                    "domain.policy": policy.policyName,
                    "domain.key": delivery.key,
                    ...deliveryAttributes(delivery),
                };
                const parent = parentOf(delivery);
                return Effect.flatMap(decodeEvent(delivery.event), (event) => Effect.forEach(delivery.routes ?? [undefined], (route) => {
                    let n = 0;
                    const prefix = `${delivery.source}:${delivery.seq}:${policy.policyName}${route === undefined ? "" : `:${route}`}`;
                    return handler({ key, route, source, event, envelope, state }).pipe(Effect.provideContext(Context.make(Aggregate.PolicyRun, { next: () => `${prefix}:${n++}` }).pipe(Context.add(Telemetry.Correlation, { id: envelope.correlationId }))));
                }, { discard: true })).pipe(Effect.onExit((exit) => Effect.gen(function* () {
                    const now = yield* Clock.currentTimeMillis;
                    const tags = { "domain.kind": "policy", "domain.consumer": policy.policyName };
                    yield* Telemetry.record(Telemetry.lag, tags, now - delivery.envelope.at);
                    yield* Telemetry.record(Telemetry.runs, {
                        ...tags,
                        "domain.outcome": Exit.isSuccess(exit) ? "ok" : "failed",
                    });
                })), Effect.annotateLogs(attributes), Effect.withSpan(`Domain.policy ${policy.policyName}`, {
                    kind: "consumer",
                    attributes,
                    ...(parent ? { parent } : {}),
                }));
            },
        };
    };
    const projectionInputs = (projection, key, batch) => Effect.gen(function* () {
        const keyRef = Key.refOf(projection.definition.key, key);
        const inputs = [];
        for (const { delivery, position } of batch) {
            const upstream = sources.get(delivery.origin);
            const envelope = decodeEnvelope(delivery.envelope);
            const source = Key.refOf(keyOfSource(upstream), envelope.id);
            const event = yield* decodeEvent(delivery.event);
            const state = sourceState(upstream, delivery.state);
            // Shared by every route the delivery takes, so their appends count up together.
            const meta = {
                projection: projection.projectionName,
                key,
                position,
                source: delivery.source,
                sourceSeq: delivery.seq,
                at: delivery.envelope.at,
                commandId: delivery.envelope.commandId,
                appends: 0,
            };
            for (const route of delivery.routes ?? [undefined]) {
                const input = { key: keyRef, route, source, event, envelope, state, position };
                Object.defineProperty(input, InputMeta, { value: meta, enumerable: false });
                inputs.push(input);
            }
        }
        return inputs;
    });
    const consumerKeys = (kind, name, aggregate, id, event, seq) => {
        const entry = sources.get(aggregate);
        if (entry?.kind !== "aggregate")
            return [];
        const stream = `${aggregate}/${id}`;
        const envelope = {
            id,
            stream,
            seq,
            at: DateTime.makeUnsafe(0),
            commandId: "",
            correlationId: "",
        };
        const keys = [];
        for (const subscriber of subscribers.get(aggregate)?.get(event._tag) ?? []) {
            if (subscriber.kind !== kind || subscriber.name !== name)
                continue;
            const input = {
                event,
                source: Aggregate.makeRef(entry.aggregate, id),
                envelope,
                state: undefined,
                stream,
            };
            for (const { key } of subscriber.route(input))
                keys.push(key);
        }
        return keys;
    };
    const projectionKeys = (projection, aggregate, id, event, seq) => consumerKeys("projection", projection.projectionName, aggregate, id, event, seq);
    const viewKeys = (view, aggregate, id, event, seq) => consumerKeys("view", view.viewName, aggregate, id, event, seq);
    return {
        aggregateKit,
        viewKit,
        policyKit,
        projectionInputs,
        projectionKeys,
        viewKeys,
        get targets() {
            return [
                ...definitions.views.map((view) => targetIdOf("view", view.viewName)),
                ...definitions.projections.map((projection) => targetIdOf("projection", projection.projectionName)),
            ].sort();
        },
        singleSource,
        sourcesOf,
        planOf,
        history,
        setVersion: (consumer, version) => {
            versions.set(consumer, version);
            generations.clear();
        },
        generationOf,
        classGenerationOf,
        targetIdOf,
        inPlace,
        writerOf: (stream) => writers.get(stream.streamName),
        decodeStreamEntry: (entry) => Effect.map(decodeEvent(entry.event), (event) => ({
            event,
            envelope: decodeEnvelope(entry.envelope),
        })),
        decodeEvent,
        encodeEvent,
        encodeCommand: (aggregate, command) => {
            const entry = codecsOf(aggregate).commands.get(command._tag);
            return entry
                ? Effect.sync(() => entry.codec.encode(command))
                : Effect.die(new DefinitionError({
                    reason: new UnhandledCommand({
                        aggregate: aggregate.aggregateName,
                        command: command._tag,
                    }),
                }));
        },
        decodeRejection: (aggregate, json) => codecsOf(aggregate)
            .rejections.get(json._tag)
            .decode(json),
        decodeReceipt: (aggregate, commandTag, json) => {
            const reply = codecsOf(aggregate).commands.get(commandTag)?.reply;
            return Effect.map(Effect.forEach(json.events, decodeEvent), (events) => ({
                stream: json.stream,
                version: json.version,
                events,
                reply: reply && json.reply !== null ? reply.decode(json.reply) : undefined,
            }));
        },
        decodeState: (aggregate, json) => {
            const codecs = codecsOf(aggregate);
            return codecs.state.decode(json ?? codecs.initial);
        },
        decodeViewState: (view, json) => viewCodec(view).decode(json),
        decodeViewEntry: (view, entry) => Effect.map(decodeEvent(entry.event), (event) => ({
            event,
            state: entry.state === null || !view.definition.state
                ? null
                : viewCodec(view).decode(entry.state),
            envelope: decodeEnvelope(entry.envelope),
        })),
    };
};
//# sourceMappingURL=Kernel.js.map