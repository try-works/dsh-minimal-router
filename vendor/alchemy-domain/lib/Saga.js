import { makeRun, StorageName } from "alchemy/Workflows";
import * as EffectCause from "effect/Cause";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Workflow, WorkflowEngine } from "effect/workflow";
import { targetId } from "./Aggregate.js";
import * as Telemetry from "./Telemetry.js";
/** The hidden payload field that carries a run's cause. */
const CAUSE = "__cause";
const RunCause = Schema.Struct({
    correlationId: Schema.String,
    trace: Schema.optional(Schema.Struct({ traceId: Schema.String, spanId: Schema.String, sampled: Schema.Boolean })),
});
/**
 * Trace one run (one replay) of a saga. A run can last for days, so each
 * starts its own trace and links to the span that started the saga; the
 * correlation id carries the flow, and every command a step sends keeps it.
 */
const observeRun = (name, executionId, cause) => (effect) => {
    const correlationId = cause?.correlationId ?? executionId;
    const attributes = {
        "domain.saga": name,
        "domain.key": executionId,
        "domain.correlation_id": correlationId,
    };
    return effect.pipe(Effect.provideService(Telemetry.Correlation, { id: correlationId }), Effect.onExit((exit) => Telemetry.record(Telemetry.runs, {
        "domain.kind": "saga",
        "domain.consumer": name,
        "domain.outcome": Exit.isSuccess(exit)
            ? "ok"
            : exit.cause.pipe(EffectCause.findErrorOption, Option.getOrUndefined, Telemetry.outcomeOf),
    })), Effect.annotateLogs(attributes), Effect.withSpan(`Domain.saga ${name}`, {
        kind: "consumer",
        root: true,
        attributes,
        links: cause?.trace ? [{ span: Telemetry.spanOf(cause.trace), attributes: {} }] : [],
    }));
};
/**
 * A process that spans several aggregates and takes time: a transfer that
 * debits one account and credits another, or an order that waits for
 * payment. Each step runs once and its result is kept, so a run that's
 * interrupted picks up where it left off. A step that fails after earlier
 * ones succeeded can undo them with compensations.
 *
 * A saga is an Effect workflow. Its steps are `Activity`s, it waits with
 * `DurableClock` and `DurableDeferred`, and it undoes steps with
 * `withCompensation`. A policy usually decides when to start one.
 *
 * ### Declaring a saga
 * **Example:** A transfer between two accounts
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Schema from "effect/Schema";
 * import { AccountId } from "./AccountId.ts";
 * import { TransferId } from "./TransferId.ts";
 *
 * export class DestinationClosed extends Domain.Rejection("DestinationClosed") {}
 *
 * export class ExecuteTransfer extends Domain.Saga("ExecuteTransfer", {
 *   key: TransferId,
 *   input: { from: AccountId, to: AccountId, amount: Schema.Int },
 *   rejects: [DestinationClosed],
 * }) {}
 * ```
 *
 * ### Implementing it
 * **Example:** Debit, credit, and refund if the credit fails
 * ```typescript
 * import * as Effect from "effect/Effect";
 * import { Activity } from "effect/workflow";
 * import { Account } from "./Account.ts";
 *
 * export const ExecuteTransferLive = ExecuteTransfer.toLayer(
 *   Effect.gen(function* () {
 *     const accounts = yield* Account;
 *     return Effect.fn(function* ({ key, from, to, amount }) {
 *       yield* Activity.make({
 *         name: "debit",
 *         execute: accounts.send(from, new DebitTransfer({ transferId: key, amount })).pipe(Effect.orDie),
 *       }).pipe(
 *         ExecuteTransfer.withCompensation(() =>
 *           Activity.make({
 *             name: "refund",
 *             execute: accounts.send(from, new RefundTransfer({ transferId: key, amount })).pipe(Effect.orDie),
 *           }),
 *         ),
 *       );
 *       yield* Activity.make({
 *         name: "credit",
 *         error: DestinationClosed,
 *         execute: accounts
 *           .send(to, new CreditTransfer({ transferId: key, amount }))
 *           .pipe(Effect.catchTag("NotOpen", () => new DestinationClosed()), Effect.orDie),
 *       });
 *     });
 *   }),
 * );
 * ```
 *
 * ### Starting it
 * **Example:** From a policy
 * ```typescript
 * export const TransferExecutionLive = TransferExecution.toLayer(
 *   Effect.gen(function* () {
 *     const executions = yield* ExecuteTransfer;
 *     return Effect.fn(function* ({ source, event }) {
 *       yield* executions.start(source, { from: event.from, to: event.to, amount: event.amount });
 *     });
 *   }),
 * );
 * ```
 *
 * ### Annotating sagas
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * Nothing a client calls shows it; it is for the people and the tools that
 * read the model, as `X.annotations`.
 *
 * **Example:** A description
 * ```typescript
 * export class ExecuteTransfer extends Domain.Saga(
 *   "ExecuteTransfer",
 *   { key: TransferId, input: { from: AccountId, to: AccountId, amount: Cents } },
 *   { description: "Debits one account, credits another, and refunds the debit if the credit fails." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (name, definition, annotations = {}) => {
    const rejects = definition.rejects ?? [];
    const workflow = Workflow.make(name, {
        // The run's cause rides along, so every replay links back to it and keeps its flow.
        payload: {
            key: definition.key,
            ...definition.input,
            [CAUSE]: Schema.optional(RunCause),
        },
        idempotencyKey: (payload) => payload.key,
        success: (definition.result ? Schema.Struct(definition.result) : Schema.Void),
        error: (rejects.length > 0 ? Schema.Union(rejects) : Schema.Never),
    });
    const Tag = Context.Service()(`alchemy/Domain/Saga/${name}`);
    const Implementation = Context.Service()(`alchemy/Domain/Saga/${name}/Implementation`);
    return class extends Tag {
        static kind = "Saga";
        static annotations = annotations;
        static sagaName = name;
        static definition = definition;
        static workflow = workflow;
        static Implementation = Implementation;
        static withCompensation = workflow.withCompensation;
        static toLayer(build) {
            const register = Layer.unwrap(Effect.map(build, (handle) => workflow.toLayer((payload, executionId) => {
                const { [CAUSE]: cause, ...rest } = payload;
                return observeRun(name, executionId, cause)(handle(rest));
            })));
            return Layer.merge(register, Layer.succeed(Implementation, true));
        }
    };
};
// ---------------------------------------------------------------- the client
/**
 * A model's view of a workflow engine. Its sagas' workflows are named
 * `<model>/<saga>`, so two models that run the same saga never share its runs.
 *
 * @internal
 */
export const engineFor = (engine, modelName) => {
    const prefix = `${modelName}/`;
    const renamed = new WeakMap();
    // A running saga reports its own (already renamed) workflow back; keep it as is.
    const rename = (workflow) => {
        if (workflow._tag.startsWith(prefix))
            return workflow;
        let found = renamed.get(workflow);
        if (found === undefined) {
            found = Object.create(workflow, {
                _tag: { value: `${prefix}${workflow._tag}`, enumerable: true },
                // Storage named after the model too: `Billing.OpenAccount`.
                annotations: {
                    value: Context.add(workflow.annotations, StorageName, `${modelName}.${workflow._tag}`),
                    enumerable: true,
                },
            });
            renamed.set(workflow, found);
        }
        return found;
    };
    return {
        ...engine,
        register: (workflow, execute) => engine.register(rename(workflow), execute),
        execute: (workflow, options) => engine.execute(rename(workflow), options),
        poll: (workflow, executionId) => engine.poll(rename(workflow), executionId),
        interrupt: (workflow, executionId) => engine.interrupt(rename(workflow), executionId),
        interruptUnsafe: (workflow, executionId) => engine.interruptUnsafe(rename(workflow), executionId),
        resume: (workflow, executionId) => engine.resume(rename(workflow), executionId),
        scheduleClock: (workflow, options) => engine.scheduleClock(rename(workflow), options),
        deferredDone: (deferred, options) => engine.deferredDone(deferred, {
            ...options,
            workflowName: options.workflowName.startsWith(prefix)
                ? options.workflowName
                : `${prefix}${options.workflowName}`,
        }),
    };
};
/** @internal Build a saga's client over a workflow engine. */
export const client = (saga, engine) => {
    const workflow = saga.workflow;
    const get = (key) => {
        const run = makeRun(engine, workflow, targetId(key));
        return {
            ...run,
            // A saga fails only with its rejections.
            status: Effect.map(run.status, (status) => status._tag === "Failed" ? { _tag: "Rejected", rejection: status.error } : status),
        };
    };
    return {
        start: (key, input) => Effect.gen(function* () {
            const executionId = targetId(key);
            const trace = yield* Telemetry.currentTrace;
            const correlation = yield* Telemetry.correlationFor(executionId);
            yield* engine.execute(workflow, {
                executionId,
                payload: {
                    ...input,
                    key: executionId,
                    [CAUSE]: { correlationId: correlation, ...(trace ? { trace } : {}) },
                },
                discard: true,
            });
            return get(executionId);
        }),
        get,
    };
};
//# sourceMappingURL=Saga.js.map