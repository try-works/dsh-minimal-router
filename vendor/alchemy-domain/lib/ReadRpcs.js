import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Rpc from "effect/rpc/Rpc";
import * as RpcSchema from "effect/rpc/RpcSchema";
import * as Schema from "effect/Schema";
import * as SchemaAST from "effect/SchemaAST";
import * as Aggregate from "./Aggregate.js";
import { FilterJson } from "./Filter.js";
import * as Key from "./Key.js";
import * as Middleware from "./Middleware.js";
import * as Read from "./Read.js";
import * as View from "./View.js";
/**
 * The RPCs of the views and streams an Api exposes. Shared by the Api
 * (which serves them) and the platforms (which push their stream messages
 * over WebSockets), so both encode exactly the same wire values.
 *
 * @internal
 */
/** What `watch` sends: a state with its cursor. */
const snapshotSchema = (state) => Schema.Struct({ state, cursor: Schema.Number });
/** The name of a view, a stream, or an aggregate a view reads from. */
export const nameOf = (entry) => entry.kind === "View"
    ? entry.viewName
    : entry.kind === "Stream"
        ? entry.streamName
        : entry.aggregateName;
export const union = (members) => members.length === 0 ? Schema.Never : Schema.Union(members);
/** The events a view emits: its declared events, or the events it applies. */
export const outputEvents = (view) => {
    const def = view.definition;
    if (def.events)
        return def.events;
    const handles = (tag, source) => Boolean(def.evolve?.[tag] || def.evolve?.[source] || def.emit?.[tag] || def.emit?.[source]);
    const out = new Set();
    for (const source of def.from) {
        const name = nameOf(source);
        const events = source.kind === "View"
            ? outputEvents(source)
            : source.definition.events;
        for (const event of events)
            if (handles(event.tag, name))
                out.add(event);
    }
    return [...out];
};
/** The read contract an entry's RPCs are built from. */
export const contractOf = (entry) => entry.definition;
const rpcCache = new WeakMap();
/** The RPCs of a view or stream exposed in an Api. */
export const readRpcs = (entry) => {
    const cached = rpcCache.get(entry);
    if (cached)
        return cached;
    const name = nameOf(entry);
    const contract = contractOf(entry);
    const guard = (rpc) => Middleware.apply(rpc, contract.middleware ?? []);
    const error = union(contract.rejects ?? []);
    // A read that takes `atLeast` can also time out waiting for the write.
    const waitError = union([...(contract.rejects ?? []), View.ConsistencyTimeout]);
    let rpcs;
    if (entry.kind === "Stream") {
        const def = entry.definition;
        const key = Key.idSchemaOf(def.key);
        const recorded = Schema.Struct({ event: union(def.entries), envelope: Aggregate.Envelope });
        const latest = Schema.NullOr(recorded);
        rpcs = {
            get: guard(Rpc.make(`${name}.peek`, {
                payload: {
                    key,
                    atLeast: Schema.optional(Schema.Struct({ stream: Schema.String, version: Schema.Number })),
                },
                success: latest,
                error: waitError,
            })),
            watch: guard(Rpc.make(`${name}.watch`, {
                payload: { key },
                success: snapshotSchema(latest),
                error,
                stream: true,
            })),
            events: guard(Rpc.make(`${name}.events`, {
                payload: {
                    key,
                    after: Schema.optional(Schema.Number),
                    where: Schema.optional(FilterJson),
                },
                success: Schema.Union([Read.CaughtUp, recorded]),
                error,
                stream: true,
            })),
            list: guard(Rpc.make(`${name}.list`, {
                payload: {
                    key,
                    where: Schema.optional(FilterJson),
                    order: Schema.optional(Schema.Literals(["asc", "desc"])),
                    take: Schema.optional(Schema.Number),
                    after: Schema.optional(Schema.Number),
                },
                success: Schema.Struct({
                    entries: Schema.Array(recorded),
                    cursor: Schema.NullOr(Schema.Number),
                }),
                error,
            })),
        };
    }
    else {
        const def = entry.definition;
        const key = Key.idSchemaOf(def.key);
        const state = Schema.NullOr(def.state ?? Schema.Null);
        const recorded = Schema.Struct({
            event: entry.pipe(outputEvents, union),
            state,
            envelope: Aggregate.Envelope,
        });
        rpcs = {
            get: guard(Rpc.make(`${name}.get`, {
                payload: {
                    key,
                    atLeast: Schema.optional(Schema.Struct({ stream: Schema.String, version: Schema.Number })),
                    where: Schema.optional(FilterJson),
                },
                success: state,
                error: waitError,
            })),
            watch: guard(Rpc.make(`${name}.watch`, {
                payload: { key, where: Schema.optional(FilterJson) },
                success: snapshotSchema(state),
                error,
                stream: true,
            })),
            events: guard(Rpc.make(`${name}.events`, {
                payload: {
                    key,
                    after: Schema.optional(Schema.Number),
                    where: Schema.optional(FilterJson),
                },
                success: Schema.Union([Read.CaughtUp, recorded]),
                error,
                stream: true,
            })),
            list: guard(Rpc.make(`${name}.list`, {
                payload: {
                    key,
                    atLeast: Schema.optional(Schema.Struct({ stream: Schema.String, version: Schema.Number })),
                    where: Schema.optional(FilterJson),
                    order: Schema.optional(Schema.Literals(["asc", "desc"])),
                    take: Schema.optional(Schema.Number),
                    after: Schema.optional(Schema.Number),
                },
                success: Schema.Struct({
                    entries: Schema.Array(recorded),
                    cursor: Schema.NullOr(Schema.Number),
                }),
                error: waitError,
            })),
            snapshot: guard(Rpc.make(`${name}.snapshot`, {
                payload: {
                    key,
                    atLeast: Schema.optional(Schema.Struct({ stream: Schema.String, version: Schema.Number })),
                    where: Schema.optional(FilterJson),
                },
                success: snapshotSchema(state),
                error: waitError,
            })),
        };
    }
    rpcCache.set(entry, rpcs);
    return rpcs;
};
/** Every call an Api serves, in the order it serves them. */
export const operationsOf = (serves) => serves.flatMap((served) => {
    if (served.kind === "Command") {
        const rpc = served.rpc;
        const description = served.annotations.description ?? SchemaAST.resolveDescription(served.ast);
        return [{ served, name: served.tag, operation: "send", rpc, stream: false, description }];
    }
    const { description } = served.annotations;
    if (served.kind === "Query") {
        const rpc = served.rpc;
        return [
            { served, name: served.queryName, operation: "ask", rpc, stream: false, description },
        ];
    }
    const name = nameOf(served);
    return Object.entries(readRpcs(served)).flatMap(([call, read]) => {
        if (read === undefined)
            return [];
        const rpc = read;
        // A stream's `get` RPC is its client's `peek`.
        const operation = call === "get" && served.kind === "Stream" ? "peek" : call;
        return [
            {
                served,
                name,
                operation,
                rpc,
                stream: RpcSchema.isStreamSchema(rpc.successSchema),
                description,
            },
        ];
    });
});
/** Whether the client calls it as a method of its own: a command's `send` or a query's `ask`. */
export const isMethod = (op) => op.operation === "send" || op.operation === "ask";
/** The {@link CallName} of an operation. */
export const callName = (op) => isMethod(op) ? op.name : `${op.name}.${op.operation}`;
/**
 * The operations a caller listed: nothing is exposed unless it is named.
 * An Api's calls stay private to its own clients until a surface opts in.
 */
export const exposedOf = (operations, expose) => {
    const named = new Set(expose ?? []);
    return operations.filter((op) => named.has(callName(op)));
};
/**
 * An Api's in-process client for a caller from outside the app, such as an
 * HTTP request or an MCP client. It runs no middleware's client half (what
 * `RpcMiddleware.layerClient` provides): a credential the server holds for
 * its own calls must never replace the caller's headers.
 */
export const outsideClient = (api) => {
    const middleware = new Set([...api.group.requests.values()].flatMap((rpc) => [...rpc.middlewares]));
    // The keys `RpcMiddleware.layerClient` provides a middleware's client half under.
    const halves = [...middleware].map((tag) => ({ key: `${tag.key}/Client` }));
    return api.clientInProcess.pipe(Effect.updateContext(Context.omit(...halves)));
};
//# sourceMappingURL=ReadRpcs.js.map