import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { DefinitionError, ReservedOperation } from "./DefinitionError.js";
import * as Telemetry from "./Telemetry.js";
/**
 * Trace every call to an external system: one client span per call, named
 * after the system and operation, plus a call count by outcome.
 *
 * @internal
 */
export const observeOps = (system, impl) => Object.fromEntries(Object.entries(impl).map(([op, call]) => [
    op,
    (args) => call(args).pipe(Effect.onExit((exit) => Telemetry.record(Telemetry.externalCalls, {
        "domain.system": system,
        "domain.operation": op,
        "domain.outcome": Exit.isSuccess(exit) ? "ok" : "failed",
    })), Effect.withSpan(`Domain.external ${system}.${op}`, {
        kind: "client",
        attributes: { "domain.system": system, "domain.operation": op },
    })),
]));
/** @internal */
export const CallRecorder = Context.Reference("alchemy/Domain/ExternalSystem/CallRecorder", { defaultValue: () => undefined });
const recordOps = (system, impl) => Object.fromEntries(Object.entries(impl).map(([op, call]) => [
    op,
    Effect.fn(function* (args) {
        const recorder = yield* CallRecorder;
        return yield* recorder ? recorder.record(system, op, args, call(args)) : call(args);
    }),
]));
/**
 * A call to an external system broke its declared schema: the model sent
 * arguments the operation's `args` reject, or the adapter answered with a
 * value or error the operation's `success` or `error` reject. It is a defect,
 * not a business error, because the declaration and the implementation
 * disagree.
 */
export class ExternalSystemSchemaError extends Data.TaggedError("ExternalSystemSchemaError") {
}
const describePart = {
    args: "was called with arguments its schema rejects",
    success: "returned a value its success schema rejects",
    error: "failed with an error its error schema rejects",
};
const makeCheck = (system, op, part, schema) => {
    // Only the type side: it validates values and never re-runs a transformation.
    const decode = Schema.decodeUnknownExit(Schema.toType(schema));
    return (value) => {
        const exit = decode(value);
        if (Exit.isSuccess(exit))
            return Exit.succeed(exit.value);
        const found = Cause.findError(exit.cause);
        return Exit.die(found._tag === "Success"
            ? new ExternalSystemSchemaError({
                system,
                op,
                part,
                message: `${system}.${op} ${describePart[part]}\n${found.success.message}`,
            })
            : // A defect inside the schema passes through.
                Cause.squash(exit.cause));
    };
};
/**
 * Build the checks for every operation of a system, once: its arguments, its
 * success value and its typed error.
 *
 * @internal
 */
export const compileChecks = (system, ops) => Effect.sync(() => Object.fromEntries(Object.entries(ops).map(([op, spec]) => [
    op,
    {
        args: spec.args === undefined
            ? undefined
            : makeCheck(system, op, "args", Schema.Struct(spec.args)),
        success: spec.success === undefined
            ? undefined
            : makeCheck(system, op, "success", successSchema(spec)),
        error: makeCheck(system, op, "error", errorSchema(spec)),
    },
])));
/**
 * Check every call against its operation's built checks: the arguments before
 * the implementation runs, and its success value or typed error after. A value
 * a schema rejects becomes an {@link ExternalSystemSchemaError} defect. Defects
 * pass through.
 *
 * @internal
 */
export const validateOps = (checks, impl) => Object.fromEntries(Object.entries(impl).map(([op, call]) => {
    const check = checks[op];
    if (check === undefined)
        return [op, call];
    const { args, success, error } = check;
    const checked = (input) => Effect.matchEffect(args ? Effect.flatMap(args(input), call) : call(input), {
        onSuccess: success ?? Effect.succeed,
        onFailure: (failure) => Effect.flatMap(error(failure), Effect.fail),
    });
    return [op, checked];
}));
const RESERVED = [
    "name",
    "length",
    "prototype",
    "kind",
    "systemName",
    "ops",
    "toLayer",
    "key",
    "annotations",
];
const reserved = new Set(RESERVED);
/**
 * An outside system your model calls, such as a payment provider or a fraud
 * scorer, declared as the operations the model uses. It's an Effect service:
 * policies `yield*` it, an adapter implements it with `toLayer`, and stories
 * answer its calls themselves, so the model depends on what it asks for and
 * never on a vendor.
 *
 * ### Declaring an external system and an adapter
 * **Example:** A fraud scorer
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Effect from "effect/Effect";
 * import * as Schema from "effect/Schema";
 *
 * export class FraudCheck extends Domain.ExternalSystem("FraudCheck", {
 *   score: { args: { accountId: Schema.String, amount: Schema.Int }, success: { risk: Schema.Number } },
 * }) {}
 *
 * export const SiftFraudCheck = FraudCheck.toLayer(
 *   Effect.succeed({
 *     score: ({ amount }) => Effect.succeed({ risk: amount >= 80_000 ? 0.95 : 0.05 }),
 *   }),
 * );
 * ```
 *
 * ### Annotating external systems
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * Nothing a client calls shows it; it is for the people and the tools that
 * read the model, as `X.annotations`. `annotations` is the class's own
 * static, so no operation may take that name.
 *
 * **Example:** A description
 * ```typescript
 * export class Payments extends Domain.ExternalSystem(
 *   "Payments",
 *   { refund: { args: { settlementId: Schema.String, amount: Cents }, success: { refundId: Schema.String } } },
 *   { description: "The payment provider that refunds settlements." },
 * ) {}
 * ```
 *
 * @primitive
 */
export const make = (name, 
// An operation named after a static of the class would replace it.
ops, annotations = {}) => {
    const Tag = Context.Service()(`alchemy/Domain/ExternalSystem/${name}`);
    const cls = class extends Tag {
        static kind = "ExternalSystem";
        static annotations = annotations;
        static systemName = name;
        static ops = ops;
        /** Implement the external system with an Effect that builds its service. */
        static toLayer(build, options) {
            return Layer.effect(Tag, Effect.gen(function* () {
                const clash = Object.keys(ops).find((op) => reserved.has(op));
                if (clash !== undefined) {
                    return yield* Effect.die(new DefinitionError({
                        reason: new ReservedOperation({ system: name, operation: clash }),
                    }));
                }
                const checks = options?.validate === false ? undefined : yield* compileChecks(name, ops);
                const impl = (yield* build);
                const checked = checks === undefined ? impl : validateOps(checks, impl);
                return observeOps(name, recordOps(name, checked));
            }));
        }
    };
    for (const op of Object.keys(ops)) {
        // The signature rejects a reserved name; toLayer dies if one gets through.
        if (reserved.has(op))
            continue;
        // oxlint-disable-next-line effecttsgo/floating-effect -- returns `cls`, which is Effect-able; nothing to run
        Object.defineProperty(cls, op, {
            value: { kind: "ExternalSystemOp", system: name, op },
            enumerable: true,
        });
    }
    return cls;
};
/** @internal */
export const successSchema = (spec) => spec.success === undefined
    ? Schema.Void
    : "ast" in spec.success
        ? spec.success
        : Schema.Struct(spec.success);
/**
 * The schema of an operation's declared `error`: the schema itself, a
 * `Schema.Union` of a list, or `Schema.Never` when it declares none.
 *
 * @internal
 */
export const errorSchema = (spec) => spec.error === undefined
    ? Schema.Never
    : Array.isArray(spec.error)
        ? Schema.Union(spec.error)
        : spec.error;
//# sourceMappingURL=ExternalSystem.js.map