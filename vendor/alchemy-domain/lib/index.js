/**
 * Model a domain from commands, events and rejections; aggregates that decide;
 * views that fold; policies that react; and queries that read across keys.
 * Expose it to clients as an Api, and host it on whichever Platform Layer is
 * provided.
 *
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 *
 * export class MoneyDeposited extends Domain.Event("MoneyDeposited", {
 *   amount: Cents,
 *   balanceAfter: Cents,
 * }) {}
 * ```
 *
 * Every building block is `Domain.<Noun>(...)`, and its types live on the
 * same name: `Domain.Event.Any`, `Domain.Aggregate.StateOf<typeof Account>`.
 * Stories (given / when / then specifications) are in `@alchemy.run/domain/Story`;
 * the Cloudflare platform is in `@alchemy.run/domain/Cloudflare`.
 */
import * as AggregateModule from "./Aggregate.js";
import * as ApiModule from "./Api.js";
import * as CommandModule from "./Command.js";
import * as EventModule from "./Event.js";
import * as ExternalSystemModule from "./ExternalSystem.js";
import * as ModelModule from "./Model.js";
import * as PolicyModule from "./Policy.js";
import * as ProjectionModule from "./Projection.js";
import * as QueryModule from "./Query.js";
import * as RejectionModule from "./Rejection.js";
import * as RequestContextModule from "./RequestContext.js";
import * as SagaModule from "./Saga.js";
import * as StreamModule from "./Stream.js";
import * as ViewModule from "./View.js";
/** A fact the domain recorded. See {@link EventModule.make}. */
export const Event = EventModule.make;
/** A request to change one aggregate. See {@link CommandModule.make}. */
export const Command = CommandModule.make;
/** A typed reason a command or read was refused. See {@link RejectionModule.make}. */
export const Rejection = RejectionModule.make;
/** A consistency boundary that decides commands. See {@link AggregateModule.make}. */
export const Aggregate = AggregateModule.make;
/** A command with this id already ran, so it can't be scheduled or cancelled. */
export const AlreadyExecuted = AggregateModule.AlreadyExecuted;
/** The scheduled command was already cancelled. */
export const AlreadyCancelled = AggregateModule.AlreadyCancelled;
/** No command was scheduled with that id. */
export const NotScheduled = AggregateModule.NotScheduled;
/** A read model folded from events, per key. See {@link ViewModule.make}. */
export const View = ViewModule.make;
/** A view read waited longer than allowed. */
export const WaitTimeout = ViewModule.WaitTimeout;
/** A view did not catch up to a write in time. */
export const ConsistencyTimeout = ViewModule.ConsistencyTimeout;
/** A standing business rule: on an event, decide what to do next. See {@link PolicyModule.make}. */
export const Policy = PolicyModule.make;
/** A process that spans aggregates and takes time, run as an Effect workflow. See {@link SagaModule.make}. */
export const Saga = SagaModule.make;
/** Consumes events into a store you own, in order per key; replayable, never sends commands. See {@link ProjectionModule.make}. */
export const Projection = ProjectionModule.make;
/** A question asked across keys, answered from a store a projection writes. See {@link QueryModule.make}. */
export const Query = QueryModule.make;
/** A keyed, append-only, replayable log a projection writes and clients read. See {@link StreamModule.make}. */
export const Stream = StreamModule.make;
/** An outside system the model calls, as an Effect service. See {@link ExternalSystemModule.make}. */
export const ExternalSystem = ExternalSystemModule.make;
/** The public surface of a domain for one client. See {@link ApiModule.make}. */
export const Api = ApiModule.make;
/** An Api client protocol: everything over HTTP, live reads as streamed responses. */
export const protocolHttp = ApiModule.protocolHttp;
/** An Api client protocol: calls over HTTP, each live read a WebSocket to the object that owns it. */
export const protocolWebSocket = ApiModule.protocolWebSocket;
/** An Api client protocol: the Api served in the caller's process, through its middleware. */
export const protocolInProcess = ApiModule.protocolInProcess;
/** The aggregates, views, policies, projections, streams and queries hosted together. See {@link ModelModule.make}. */
export const Model = ModelModule.make;
/** Every definition problem in a Model, without hosting it. See {@link ModelModule.verify}. */
export const verify = ModelModule.verify;
export { DefinitionError } from "./Kernel.js";
/** A service middleware provides to a request, carried into the domain. See {@link RequestContextModule.make}. */
export const RequestContext = RequestContextModule.make;
export { InMemory } from "./InMemory.js";
export { Platform } from "./Platform.js";
export * as Read from "./Read.js";
/** Trace attributes, hosting options and the metrics a model records. */
export * as Telemetry from "./Telemetry.js";
//# sourceMappingURL=index.js.map