import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Scope } from "effect/Scope";
import * as Aggregate from "./Aggregate.js";
import { ModelHostedTwice } from "./DefinitionError.js";
import { DefinitionError } from "./internal.js";
import { TraceJson } from "./Telemetry.js";
/**
 * Capture the services `R` for later use, minus the `Scope`: a captured
 * construction-time scope must never replace the scope of a later request or
 * event (finalizers would attach to the wrong lifetime, and on workerd the
 * work would be pinned to another request's I/O context). Platforms that host
 * a model call this when they are built.
 */
export const captureContext = () => Effect.map(Effect.context(), (context) => Context.omit(Scope)(context));
/**
 * An event envelope in JSON form. `at` is epoch milliseconds.
 */
export const EnvelopeJson = Schema.Struct({
    ...Aggregate.Envelope.fields,
    at: Schema.Number,
    /** Absent on events stored before correlation ids: the command id stands in. */
    correlationId: Schema.optionalKey(Schema.String),
    /** The span that committed the event, so its reactions continue or link to it. */
    trace: Schema.optionalKey(TraceJson),
});
/**
 * A client's live read (`watch` or `events`) of one key, in JSON form. A
 * platform that pushes keeps it with the connection (on a WebSocket's
 * attachment, so a hibernated object can resume pushing) and asks the kit's
 * `push` what to send after each commit.
 */
export const Subscription = Schema.Struct({
    /** The client's request id, echoed as is (the client matches it by identity). */
    requestId: Schema.Union([Schema.String, Schema.Number]),
    mode: Schema.Literals(["watch", "events"]),
    /** The client's filter: it narrows what a permitted read sends. */
    where: Schema.optionalKey(Schema.Unknown),
    /** The context the read's middleware provided (see `Domain.RequestContext`), for `validate`. */
    context: Schema.Record(Schema.String, Schema.Unknown),
    /** Progress: the last state version (`watch`) or event `seq` (`events`) sent. */
    cursor: Schema.Number,
    /** Set when the read was refused before reaching the key: the encoded `Exit` to send. */
    refused: Schema.optionalKey(Schema.Unknown),
    /** `events` only: set once the `CaughtUp` frame after the read's history was sent. */
    caughtUpSent: Schema.optionalKey(Schema.Boolean),
});
/** The snapshot of a key that has never received a delivery. */
export const emptySnapshot = { state: null, version: 0, checkpoints: {}, seq: 0 };
/** The entries of `entries` (sorted by `seq`) in `range`, for platforms that hold them in memory. */
export const inRange = (entries, range) => {
    const desc = range?.order === "desc";
    const after = range?.after;
    const ordered = (desc ? [...entries].reverse() : entries).filter((entry) => after === undefined || (desc ? entry.seq < after : entry.seq > after));
    return range?.limit === undefined ? ordered : ordered.slice(0, Math.max(0, range.limit));
};
/** The meta of a stream key nothing has written. */
export const emptyStreamMeta = { seq: 0, checkpoints: {}, origin: [0, 0] };
/**
 * How a Domain is hosted. `model` is called once per model while its Layer is
 * built, and gives that model storage of its own: two models that use the
 * same aggregate, view or stream definition never share its data. Hosting
 * two models with the same name on one platform fails.
 *
 * Swap the platform Layer to move a Domain between infrastructures: in-memory
 * for tests and single processes, Durable Objects on Cloudflare, and so on.
 */
export class Platform extends Context.Service()("alchemy/Domain/Platform") {
}
/**
 * Track the models a platform hosts: `claim` fails while a different model
 * with the same name is hosted, since both would address the same storage.
 * The same model may be built again while an earlier build is open.
 *
 * @internal
 */
export const hostedModels = ({ release, }) => {
    const hosted = new Map();
    return (modelName, id) => Effect.acquireRelease(Effect.suspend(() => {
        const held = hosted.get(modelName);
        if (held !== undefined && held.id !== id) {
            return Effect.die(new DefinitionError({ reason: new ModelHostedTwice({ model: modelName }) }));
        }
        if (held === undefined)
            hosted.set(modelName, { id, builds: 1 });
        else
            held.builds++;
        return Effect.void;
    }), 
    // Built again after this build closes (a redeploy), the name is free.
    () => Effect.sync(() => {
        if (!release)
            return;
        const held = hosted.get(modelName);
        if (held !== undefined && --held.builds === 0)
            hosted.delete(modelName);
    }));
};
//# sourceMappingURL=Platform.js.map