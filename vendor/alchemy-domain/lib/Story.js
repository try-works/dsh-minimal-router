import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Data from "effect/Data";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Formatter from "effect/Formatter";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Aggregate from "./Aggregate.js";
import * as ExternalSystem from "./ExternalSystem.js";
import * as InMemory from "./InMemory.js";
import * as Model from "./Model.js";
/**
 * A failed story expectation. `message` starts with `reason`, then lists every
 * step (✓ passed, ✗ failed, blank: not run) and the events each touched
 * aggregate committed so far.
 */
export class StoryFailure extends Data.TaggedError("StoryFailure") {
}
/** A failure inside the runner, before it is turned into a {@link StoryFailure}. */
class StepFailed extends Data.TaggedError("StepFailed") {
}
/** Marker for "the view key does not exist". */
const none = Symbol.for("alchemy/Domain/Story.none");
/** History: events already committed on a stream before the story starts. */
const given = (ref, ...events) => ({
    _tag: "Given",
    ref,
    events: events,
});
/** Send a command. Its policies run until they finish or suspend on an external system call. */
const when = (ref, command, options) => ({
    _tag: "When",
    ref,
    command: command,
    commandId: options?.commandId,
});
/**
 * The next events committed on a stream. With no events: nothing new was
 * committed. Events listed one after another must commit in that order; wrap
 * events whose order the model does not define in {@link anyOrder}.
 */
const then = (ref, ...events) => ({
    _tag: "Then",
    ref,
    events: events,
});
const OrderTypeId = Symbol.for("alchemy/Domain/Story.Order");
const isOrder = (value) => value !== null && typeof value === "object" && OrderTypeId in value;
/**
 * These events commit in any order: the same events, with the same payloads
 * and as many of each, consumed once each. A group inside it keeps its own
 * order, and its events may interleave with the others.
 */
const anyOrder = (...items) => ({ [OrderTypeId]: "any", items });
/**
 * These events commit in this order. Inside {@link anyOrder}, the others may
 * commit between them; `then` is already in order at the top.
 */
const inOrder = (...items) => ({ [OrderTypeId]: "in", items });
/**
 * Flatten expected events and groups into leaves with their precedences: in
 * order, every event of an item comes after every event of the items before it.
 */
const leavesOf = (items) => {
    const leaves = [];
    const walk = (item, before) => {
        if (!isOrder(item)) {
            leaves.push({ event: item, after: before });
            return [leaves.length - 1];
        }
        if (item[OrderTypeId] === "any")
            return item.items.flatMap((child) => walk(child, before));
        let last = before;
        for (const child of item.items) {
            const own = walk(child, last);
            // An empty group adds no constraint.
            if (own.length > 0)
                last = own;
        }
        return last === before ? [] : last;
    };
    walk({ [OrderTypeId]: "in", items }, []);
    return leaves;
};
/**
 * Whether `actual` (encoded events) satisfies the leaves: each event matches one
 * leaf whose predecessors already matched. Backtracks over equal leaves.
 */
const matchesOrder = (leaves, actual) => {
    if (actual.length !== leaves.length)
        return false;
    const expected = leaves.map((leaf) => show(encodeInstance(leaf.event)));
    const got = actual.map(show);
    const used = leaves.map(() => false);
    const dead = new Set();
    const go = (position) => {
        if (position === got.length)
            return true;
        const key = used.map((u) => (u ? "1" : "0")).join("");
        if (dead.has(key))
            return false;
        for (let i = 0; i < leaves.length; i++) {
            if (used[i] || expected[i] !== got[position])
                continue;
            if (!leaves[i].after.every((j) => used[j]))
                continue;
            used[i] = true;
            if (go(position + 1))
                return true;
            used[i] = false;
        }
        dead.add(key);
        return false;
    };
    return go(0);
};
/** Expected events and groups in a short form: `Opened, any(Recorded, Admitted)`. */
const briefExpected = (items, depth = 0) => items
    .map((item) => isOrder(item)
    ? `${item[OrderTypeId]}(${briefExpected(item.items, depth + 1)})`
    : depth === 0
        ? brief(item)
        : brief(item, 1))
    .join(", ");
/** Expected events and groups as JSON for a failure message. */
const showExpected = (items) => `[${items
    .map((item) => isOrder(item)
    ? `${item[OrderTypeId] === "any" ? "anyOrder" : "inOrder"}(${showExpected(item.items).slice(1, -1)})`
    : show(item))
    .join(",")}]`;
/**
 * The last command was rejected with exactly this rejection. It must be one
 * the last `when` command declares in `rejects`.
 */
const rejected = (rejection) => ({
    _tag: "Rejected",
    rejection,
});
/** The last command's reply, of the type the last `when` command declares. */
const replied = (reply) => ({ _tag: "Replied", reply });
/** Assert on an aggregate instance's current state: an expected (partial) state, or a function. */
const state = (ref, expected) => ({ _tag: "State", ref, expected });
/** Assert on a view key: an expected (partial) state, a function, or {@link none}. */
const view = (view, key, expected) => ({ _tag: "View", view, key, expected });
/**
 * Assert on every event a view key has emitted: the expected (partial) events
 * in order, or a function over the entries (each event with the state after it).
 */
const emitted = (view, key, expected) => ({ _tag: "Emitted", view, key, expected });
/**
 * The next entries appended to a stream key (by its projection). With no
 * events: nothing new was appended.
 */
const streamed = (stream, key, ...events) => ({
    _tag: "Streamed",
    stream,
    key,
    events: events,
});
/**
 * Ask a query, as the context `provide` set: `validate`, the handler, then
 * `visible`, with the result through its wire schema and back, as a client
 * gets it. Expect the rows of a paged query in order, each a partial match;
 * a partial result; or a function over the result. Without `expected`, the
 * query must be rejected, and the next step asserts it with `rejected`.
 */
const queryStep = (query, input, expected, page) => ({ _tag: "Query", query, input, expected, page });
/**
 * A call to an external system was made with these (partial) arguments:
 * `Story.call(Payments.refund, { settlementId: "st_1" })`. Every call needs
 * one: a stubbed call before it's answered, a real call before it's asserted.
 * Each call is matched once, earliest first. With a tag first, the tag names
 * that call, so a later step can answer or assert exactly it.
 */
const callStep = (...a) => typeof a[0] === "string"
    ? { _tag: "Call", tag: a[0], op: a[1], args: a[2] }
    : { _tag: "Call", tag: undefined, op: a[0], args: a[1] };
/** Answer a pending call with an exit; the tag, when given, comes first. */
const answer = (a, exit) => typeof a[0] === "string"
    ? { _tag: "Answer", tag: a[0], op: a[1], exit: exit(a[2]) }
    : { _tag: "Answer", tag: undefined, op: a[0], exit: exit(a[1]) };
/**
 * Answer an external system call a `call` step has checked. With a tag
 * first, answers the call a `call` step tagged; without one, answers the only
 * pending call to the operation, and fails if several are pending.
 */
const succeed = (...a) => answer(a, Exit.succeed);
/**
 * Fail an external system call with one of the operation's declared errors,
 * as when the vendor refuses. Finds the call the same way `succeed` does.
 */
const fail = (...a) => answer(a, Exit.fail);
/**
 * Fail an external system call with a defect, as when the transport breaks.
 * Finds the call the same way `succeed` does.
 */
const die = (...a) => answer(a, Exit.die);
/** Assert how a real call to a system that is not stubbed ended; the tag, when given, comes first. */
const outcome = (a, expected) => typeof a[0] === "string"
    ? { _tag: "Returned", tag: a[0], op: a[1], expected: expected(a[2]) }
    : { _tag: "Returned", tag: undefined, op: a[0], expected: expected(a[1]) };
/**
 * A real call to an external system that is not stubbed returned this value.
 * Finds the call the way `succeed` does: by tag, or the only unasserted call
 * to the operation. Every real call needs a `call` step, then one of
 * `returned`, `failed` or `died`.
 */
const returned = (...a) => outcome(a, (value) => ({ _tag: "Success", value }));
/** A real call to an external system that is not stubbed failed with this declared error. */
const failed = (...a) => outcome(a, (error) => ({ _tag: "Failure", error }));
/** A real call to an external system that is not stubbed died with a defect. */
const died = (...a) => typeof a[0] === "string"
    ? { _tag: "Returned", tag: a[0], op: a[1], expected: { _tag: "Died" } }
    : { _tag: "Returned", tag: undefined, op: a[0], expected: { _tag: "Died" } };
/** Move the clock: later commands are stamped with it, and scheduled commands now due fire. */
const clock = (at) => ({ _tag: "Clock", at });
/** Move the clock forward by a duration, like `"1 day"`: the same as `clock` at the current time plus `by`. */
const advance = (by) => ({ _tag: "Advance", by });
/** Complete a `DurableDeferred` a saga run waits on, then let it run. */
const signal = (saga, key, deferred, value) => ({ _tag: "Signal", saga, key, deferred, value });
/**
 * Check where a saga run is: running, completed with a result, rejected,
 * interrupted, or died. `{ _tag: "Died" }` matches any defect; with a
 * `defect`, it must read the same.
 */
const saga = (saga, key, expected) => ({
    _tag: "Saga",
    saga,
    key,
    expected: expected,
});
/** A saga status, in a form to compare: rejections encoded, defects as text. */
const statusJson = (status) => status._tag === "Rejected"
    ? { _tag: "Rejected", rejection: encodeInstance(status.rejection) }
    : status._tag === "Died"
        ? "defect" in status
            ? { _tag: "Died", defect: String(status.defect) }
            : { _tag: "Died" }
        : status;
/**
 * Provide a service to subsequent commands, as their middleware would (for
 * example the current actor). Replaces any earlier value of the same service.
 */
const provide = (service, value) => ({
    _tag: "Provide",
    service: service,
    value,
});
const normalize = (value, redact = false) => {
    if (redact && Redacted.isRedacted(value))
        return "<redacted>";
    if (DateTime.isDateTime(value))
        return DateTime.formatIso(value);
    if (Array.isArray(value))
        return value.map((v) => normalize(v, redact));
    if (value !== null && typeof value === "object") {
        const out = {};
        for (const key of Object.keys(value))
            out[key] = normalize(value[key], redact);
        return out;
    }
    return value;
};
/** JSON for a failure message: redacted values print as `<redacted>`. */
const show = (value) => JSON.stringify(normalize(value, true));
const clip = (text, max) => text.length > max ? `${text.slice(0, max - 1)}…` : text;
/** A short, one-line form of a value: `Tag { field: value }`, nested values elided. */
const brief = (value, depth = 0) => {
    if (Redacted.isRedacted(value))
        return "<redacted>";
    if (DateTime.isDateTime(value))
        return DateTime.formatIso(value);
    if (value instanceof Date)
        return value.toISOString();
    if (typeof value === "string")
        return JSON.stringify(clip(value, 24));
    if (typeof value === "bigint")
        return `${value}n`;
    if (value === null || typeof value !== "object")
        return String(value);
    if (Array.isArray(value))
        return depth > 0 ? `[${value.length}]` : `[${value.map((v) => brief(v, 1)).join(", ")}]`;
    const tag = typeof value._tag === "string" ? value._tag : undefined;
    if (depth > 1)
        return tag ?? "{…}";
    const fields = Object.keys(value)
        .filter((key) => key !== "_tag")
        .map((key) => `${key}: ${brief(value[key], depth + 1)}`);
    const body = fields.length > 0 ? `{ ${fields.join(", ")} }` : tag ? "" : "{}";
    return tag && body ? `${tag} ${body}` : (tag ?? body);
};
const summarize = (value) => clip(brief(value), 80);
const summarizeAll = (values, none = "nothing new") => values.length === 0 ? none : clip(values.map((v) => brief(v)).join(", "), 80);
const refName = (ref) => `${ref.aggregate}/${ref.id}`;
const callName = (tag, op) => `${tag === undefined ? "" : `"${tag}" `}${op.system}.${op.op}`;
/** A `clock` step's time in epoch milliseconds; `NaN` for a string that is not a time. */
const clockMillis = (at) => typeof at === "number"
    ? at
    : typeof at === "string"
        ? Date.parse(at)
        : DateTime.toEpochMillis(at);
/** An `advance` step's duration; `undefined` for an input that is not a finite duration. */
const advanceDuration = (by) => Option.getOrUndefined(Option.filter(Duration.fromInput(by), Duration.isFinite));
const showDurationInput = (by) => typeof by === "string" ? by : Formatter.format(by);
/** A one-line summary of a step, before it runs. */
const describeStep = (s) => {
    switch (s._tag) {
        case "Advance": {
            const by = advanceDuration(s.by);
            if (by === undefined)
                return showDurationInput(s.by);
            return `${Duration.isNegative(by) ? "" : "+"}${Duration.format(by)}`;
        }
        case "Clock": {
            const at = clockMillis(s.at);
            return Number.isNaN(at) ? String(s.at) : new Date(at).toISOString();
        }
        case "Provide":
            return `${s.service.key} = ${summarize(s.value)}`;
        case "Given":
            return `${refName(s.ref)}: ${summarizeAll(s.events)}`;
        case "Then":
            return `${refName(s.ref)}: ${s.events.length === 0 ? "nothing new" : clip(briefExpected(s.events), 80)}`;
        case "When":
            return `${refName(s.ref)}: ${summarize(s.command)}`;
        case "Rejected":
            return summarize(s.rejection);
        case "Replied":
            return summarize(s.reply);
        case "State":
            return `${refName(s.ref)}${typeof s.expected === "function" ? "" : `: ${summarize(s.expected)}`}`;
        case "View":
            return `${s.view.viewName}(${Aggregate.targetId(s.key)})${s.expected === none ? ": none" : typeof s.expected === "function" ? "" : `: ${summarize(s.expected)}`}`;
        case "Emitted":
            return `${s.view.viewName}(${Aggregate.targetId(s.key)})${typeof s.expected === "function" ? "" : `: ${summarizeAll(s.expected)}`}`;
        case "Streamed":
            return `${s.stream.streamName}/${Aggregate.targetId(s.key)}: ${summarizeAll(s.events)}`;
        case "Query":
            return `${s.query.queryName} ${summarize(s.input)}${s.expected === undefined
                ? ""
                : typeof s.expected === "function"
                    ? ""
                    : Array.isArray(s.expected)
                        ? `: ${summarizeAll(s.expected, "no rows")}`
                        : `: ${summarize(s.expected)}`}`;
        case "Call":
            return `${callName(s.tag, s.op)} ${summarize(s.args)}`;
        case "Answer":
            return `${callName(s.tag, s.op)} → ${Exit.isSuccess(s.exit)
                ? summarize(s.exit.value)
                : Option.match(Cause.findErrorOption(s.exit.cause), {
                    onSome: (error) => `fail ${summarize(error)}`,
                    onNone: () => "die",
                })}`;
        case "Returned":
            return `${callName(s.tag, s.op)} → ${s.expected._tag === "Success"
                ? summarize(s.expected.value)
                : s.expected._tag === "Failure"
                    ? `failed ${summarize(s.expected.error)}`
                    : "died"}`;
        case "Signal":
            return `${s.saga.sagaName} ${summarize(s.key)}: ${summarize(s.value)}`;
        case "Saga":
            return `${s.saga.sagaName} ${summarize(s.key)}: ${s.expected._tag}`;
    }
};
/** The story, step by step, with the failed step marked: the tail of a failure message. */
const renderReport = (failure, steps, events) => {
    const width = String(steps.length).length;
    const lines = [];
    for (const s of steps) {
        const mark = s.status === "passed" ? "✓" : s.status === "failed" ? "✗" : " ";
        const head = `  ${mark} ${String(s.step).padStart(width)} ${s.kind.padEnd(10)} `;
        const indent = " ".repeat(head.length);
        if (s.status !== "failed") {
            lines.push(head + s.summary);
            continue;
        }
        if (failure.expected !== undefined && failure.actual !== undefined) {
            // `Ref: expected X` / `     got      Y`, with the ref (if any) kept in front.
            const label = failure.label === undefined ? "" : `${failure.label}: `;
            lines.push(`${head}${label}expected ${failure.expected}`);
            lines.push(`${indent}${" ".repeat(label.length)}got      ${failure.actual}`);
        }
        else {
            lines.push(head + s.summary);
        }
        if (failure.detail !== undefined)
            lines.push(indent + failure.detail);
    }
    if (failure.atEnd) {
        const head = `  ✗ ${" ".repeat(width)} ${"end".padEnd(10)} `;
        const detail = failure.detail?.split("\n") ?? [];
        lines.push(detail.length > 0 ? head + detail[0] : head.trimEnd());
        for (const line of detail.slice(1))
            lines.push(" ".repeat(head.length) + line);
    }
    lines.push("  events so far");
    const streams = Object.entries(events);
    if (streams.length === 0)
        lines.push("    nothing");
    for (const [stream, tags] of streams)
        lines.push(`    ${stream}: ${tags.length === 0 ? "nothing" : clip(tags.join(" → "), 120)}`);
    return lines.join("\n");
};
const encodeInstance = (value) => {
    const schema = value.constructor;
    // oxlint-disable-next-line effecttsgo/schema-sync -- encodes a value for a sync story report
    return Schema.encodeUnknownSync(Schema.toCodecJson(schema))(value);
};
const equal = (a, b) => show(a) === show(b);
/** A tagged error by its encoded fields; anything else as it is. */
const errorJson = (error) => {
    if (error !== null && typeof error === "object" && "_tag" in error) {
        try {
            return encodeInstance(error);
        }
        catch {
            return normalize(error);
        }
    }
    return normalize(error);
};
const exitJson = (exit) => {
    if (Exit.isSuccess(exit))
        return { _tag: "Success", value: normalize(exit.value) };
    const error = Cause.findErrorOption(exit.cause);
    return Option.isSome(error)
        ? { _tag: "Failure", error: errorJson(error.value) }
        : { _tag: "Died", defect: String(Cause.squash(exit.cause)) };
};
const partial = (expected, actual) => {
    const e = normalize(expected);
    const a = normalize(actual);
    if (e !== null && typeof e === "object" && !Array.isArray(e)) {
        if (a === null || typeof a !== "object")
            return false;
        return Object.keys(e).every((k) => partial(e[k], a[k]));
    }
    return JSON.stringify(e) === JSON.stringify(a);
};
/**
 * Create a story runner for a Domain. A story is a sequence of steps run
 * against an in-memory host: policies run for real, calls to stubbed external
 * systems suspend until the story answers them, and calls to the others run
 * through the Layers you provide while the story records them.
 *
 * **Example:** A story
 * ```typescript
 * const story = Story.make(Bank, {
 *   layer: BankPolicies,
 *   stub: [FraudCheck, Payments],
 * });
 *
 * it.effect("withdraw replies with the new balance", () =>
 *   story(
 *     Story.given(a1, new AccountOpened({ ... }), new MoneyDeposited({ amount: 100, balanceAfter: 100 })),
 *     Story.provide(CurrentActor, sam),
 *     Story.when(a1, new WithdrawMoney({ amount: 30 })),
 *     Story.then(a1, new MoneyWithdrawn({ amount: 30, balanceAfter: 70 })),
 *     Story.replied({ balance: 70 }),
 *   ),
 * );
 * ```
 */
/** A story with more orders of concurrent work than this fails, rather than check only some. */
const maxOrders = 256;
/**
 * Run a story once per order of its concurrent work that can matter: when
 * several writers (policy deliveries, saga runs and saga steps) are ready at
 * once, a writer is also tried first when it committed to a stream that a
 * writer let ahead of it also committed to. Writers on different streams
 * commute, so one order covers them. Depth first, replaying the story from a
 * fresh platform each time. Every run must pass.
 */
const explore = (steps, once) => Effect.gen(function* () {
    const path = [];
    for (let order = 1;; order++) {
        let depth = 0;
        const wrote = new Map();
        const exit = yield* Effect.exit(once({
            choose: (ready) => {
                const known = path[depth];
                let index = known ? ready.indexOf(known.chosen) : 0;
                if (index < 0)
                    index = 0;
                if (!known || known.ready.join("\n") !== ready.join("\n")) {
                    // A different queue than the replayed prefix had: start a fresh choice here.
                    path.length = depth;
                    path.push({
                        ready,
                        chosen: ready[index],
                        done: new Set([ready[index]]),
                        todo: new Set(),
                    });
                }
                depth++;
                return index;
            },
            ran: (label, streams) => void wrote.set(label, streams),
        }));
        path.length = depth;
        if (Exit.isFailure(exit)) {
            const error = Cause.findErrorOption(exit.cause);
            const swaps = path
                .filter((c) => c.chosen !== c.ready[0])
                .map((c) => `${c.chosen} ran before ${c.ready[0]}`);
            if (swaps.length === 0 || Option.isNone(error) || !isStoryFailure(error.value)) {
                return yield* exit;
            }
            const failure = error.value;
            const head = `in another order of concurrent work: ${swaps.join("; ")}`;
            return yield* new StoryFailure({
                step: failure.step,
                steps: failure.steps,
                events: failure.events,
                order: swaps,
                reason: `${failure.reason}\n  ${head}`,
                message: `${failure.reason}\n  ${head}${failure.message.slice(failure.reason.length)}`,
            });
        }
        // A writer let wait behind one that committed to the same stream is tried first there.
        const conflicts = (a, b) => {
            const left = wrote.get(a) ?? [];
            return (wrote.get(b) ?? []).some((stream) => left.includes(stream));
        };
        for (const choice of path) {
            for (const other of choice.ready) {
                if (!choice.done.has(other) && conflicts(choice.chosen, other))
                    choice.todo.add(other);
            }
        }
        let last = path.length - 1;
        while (last >= 0 && path[last].todo.size === 0)
            last--;
        if (last < 0)
            return;
        if (order >= maxOrders) {
            const reason = `the story has more than ${maxOrders} orders of concurrent work that commit to the same streams; split it into smaller stories`;
            return yield* new StoryFailure({
                step: steps.length,
                reason,
                message: reason,
                steps: steps.map((s, index) => ({
                    step: index + 1,
                    kind: s._tag,
                    status: "passed",
                    summary: describeStep(s),
                })),
                events: {},
                order: [],
            });
        }
        const choice = path[last];
        const [next] = choice.todo;
        choice.todo.delete(next);
        choice.done.add(next);
        choice.chosen = next;
        path.length = last + 1;
    }
});
const isStoryFailure = (error) => error !== null &&
    typeof error === "object" &&
    error._tag === "StoryFailure";
const make = (domain, ...[options = {}]) => (...steps) => explore(steps, (scheduler) => Effect.gen(function* () {
    const clockState = { now: Date.parse("2026-01-01T00:00:00.000Z") };
    const platform = InMemory.make({ manual: true, now: () => clockState.now, ...scheduler });
    const calls = [];
    const observed = [];
    const stubbed = new Set((options.stub ?? []).map((system) => system.systemName));
    const recorder = {
        record: (system, op, args, call) => Effect.gen(function* () {
            const entry = {
                system,
                op,
                args,
                exit: undefined,
                done: yield* Deferred.make(),
                tag: undefined,
                expected: false,
            };
            observed.push(entry);
            return yield* call.pipe(Effect.onExit((exit) => Effect.suspend(() => {
                entry.exit = exit;
                return Deferred.succeed(entry.done, undefined);
            })));
        }),
    };
    const systemLayers = (options.stub ?? []).map((system) => Layer.effect(system, Effect.map(ExternalSystem.compileChecks(system.systemName, system.ops), (checks) => ExternalSystem.observeOps(system.systemName, 
    // The story's answers are checked like an adapter's.
    ExternalSystem.validateOps(checks, Object.fromEntries(Object.keys(system.ops).map((op) => [
        op,
        (args) => platform.control.suspended(Effect.gen(function* () {
            const deferred = yield* Deferred.make();
            calls.push({
                system: system.systemName,
                op,
                args,
                deferred,
                tag: undefined,
                expected: false,
            });
            return yield* Deferred.await(deferred);
        })),
    ])))))));
    const systems = Layer.mergeAll(Layer.empty, ...systemLayers);
    const policies = (options.layer ?? Layer.empty).pipe(Layer.provide(systems));
    const hosted = domain
        .layer(policies)
        .pipe(Layer.provide(Layer.mergeAll(platform.layer, systems)));
    // The aggregates the story touched, for the report's "events so far".
    const touched = new Map();
    const run = Effect.gen(function* () {
        const internals = yield* Model.Internals;
        const cursors = new Map();
        // The step that committed each event, by `Aggregate/id#index`.
        const committedAt = new Map();
        const attribute = (step) => {
            for (const { aggregate, id, index } of platform.control.commits.slice(committedAt.size))
                committedAt.set(`${aggregate}/${id}#${index}`, step);
        };
        let last;
        let unassertedRejection;
        let provided = Context.empty();
        const assertedDeaths = new Set();
        const storeOf = (ref) => internals.aggregates.get(ref.aggregate);
        const committed = (ref) => storeOf(ref).events?.(ref.id) ?? Effect.succeed([]);
        const settle = (step) => Effect.gen(function* () {
            for (let i = 0; i < 10_000; i++) {
                // Real calls take real time: wait for them instead of spinning.
                for (const call of observed) {
                    if (call.exit === undefined)
                        yield* Deferred.await(call.done);
                }
                yield* platform.control.drain;
                yield* Effect.yieldNow;
                if (yield* platform.control.idle) {
                    yield* Effect.yieldNow;
                    yield* platform.control.drain;
                    if (yield* platform.control.idle) {
                        if (platform.control.failures.length > 0) {
                            return yield* new StepFailed({
                                step,
                                message: `a policy or projection failed: ${String(platform.control.failures[0])}`,
                            });
                        }
                        return;
                    }
                }
            }
            return yield* new StepFailed({
                step,
                message: "the domain did not settle (a policy or projection is looping?)",
            });
        });
        const rejectionNotAsserted = (rejected) => new StepFailed({
            step: rejected.step,
            message: `${rejected.what ?? "the command"} was rejected with ${rejected.rejection._tag}, which no step asserts`,
            detail: `rejected ${summarize(rejected.rejection)}`,
        });
        for (const [index, s] of steps.entries()) {
            const step = index + 1;
            attribute(index);
            const fail = (message, compared) => new StepFailed({ step, message: `${s._tag}: ${message}`, ...compared });
            if (unassertedRejection && s._tag !== "Rejected") {
                return yield* rejectionNotAsserted(unassertedRejection);
            }
            if ("ref" in s)
                touched.set(refName(s.ref), s.ref);
            switch (s._tag) {
                case "Clock": {
                    const at = clockMillis(s.at);
                    if (Number.isNaN(at))
                        return yield* fail(`${String(s.at)} is not a time`);
                    // Once a step has run at the current time, the clock only moves forward.
                    const started = steps.slice(0, index).some((earlier) => earlier._tag !== "Provide");
                    if (started && at < clockState.now) {
                        const now = DateTime.formatIso(DateTime.makeUnsafe(clockState.now));
                        return yield* fail(`the clock cannot move back, from ${now} to ${DateTime.formatIso(DateTime.makeUnsafe(at))}`, {
                            expected: `${now} or later`,
                            actual: DateTime.formatIso(DateTime.makeUnsafe(at)),
                        });
                    }
                    clockState.now = at;
                    // Scheduled commands that are now due fire, and their policies run.
                    yield* settle(step);
                    break;
                }
                case "Advance": {
                    const by = advanceDuration(s.by);
                    if (by === undefined)
                        return yield* fail(`${showDurationInput(s.by)} is not a duration`);
                    if (Duration.isNegative(by)) {
                        return yield* fail(`the clock only moves forward, not by ${Duration.format(by)}`);
                    }
                    clockState.now += Duration.toMillis(by);
                    yield* settle(step);
                    break;
                }
                case "Provide": {
                    provided = Context.add(provided, s.service, s.value);
                    break;
                }
                case "Given": {
                    const store = storeOf(s.ref);
                    if (!store.seed)
                        return yield* fail("the platform cannot seed events");
                    yield* store.seed(s.ref.id, yield* Effect.forEach(s.events, internals.kernel.encodeEvent));
                    cursors.set(`${s.ref.aggregate}/${s.ref.id}`, (yield* committed(s.ref)).length);
                    yield* settle(step);
                    break;
                }
                case "When": {
                    const client = yield* Aggregate.refClass(s.ref);
                    const result = yield* client
                        .send(s.ref, s.command, { commandId: s.commandId ?? `story:${step}` })
                        .pipe(Effect.provide(provided), Effect.result);
                    if (result._tag === "Success") {
                        last = { _tag: "Accepted", receipt: result.success };
                    }
                    else {
                        last = {
                            _tag: "Rejected",
                            rejection: result.failure,
                        };
                        unassertedRejection = { step, rejection: last.rejection };
                    }
                    yield* settle(step);
                    break;
                }
                case "Then": {
                    const stream = `${s.ref.aggregate}/${s.ref.id}`;
                    const events = yield* committed(s.ref);
                    const from = cursors.get(stream) ?? 0;
                    const leaves = leavesOf(s.events);
                    const window = events.slice(from, from + leaves.length);
                    // Decoded, so redacted fields stay redacted in the message.
                    const got = yield* Effect.forEach(events.slice(from), (e) => internals.kernel.decodeEvent(e.event));
                    const compared = {
                        label: stream,
                        expected: s.events.length === 0 ? "nothing new" : clip(briefExpected(s.events), 80),
                        actual: summarizeAll(got),
                    };
                    if (s.events.length === 0) {
                        if (events.length > from) {
                            return yield* fail(`expected no new events on ${stream}, got ${show(got)}`, compared);
                        }
                        break;
                    }
                    if (leaves.length === 0) {
                        return yield* fail("expected events, got only empty anyOrder/inOrder groups; assert nothing new with then(ref)");
                    }
                    const actual = window.map((e) => e.event);
                    if (!matchesOrder(leaves, actual)) {
                        // The right events in an order the step rules out: say so when
                        // different commands wrote them in one step, as concurrent
                        // reactions (policies, saga steps) do.
                        const unordered = leaves.map((leaf) => ({ event: leaf.event, after: [] }));
                        const writers = new Set(window.map((e) => e.envelope.commandId));
                        const writtenIn = new Set(window.map((_, i) => committedAt.get(`${stream}#${from + i}`) ?? step));
                        const reordered = matchesOrder(unordered, actual) && writers.size > 1 && writtenIn.size === 1;
                        return yield* new StepFailed({
                            step,
                            message: `Then: on ${stream}\n  expected ${showExpected(s.events)}\n  actual   ${show(got)}${reordered
                                ? `\n  The same events, in another order. ${writers.size} different commands wrote them in step ${[...writtenIn][0]}; if the model does not order them, wrap them in Story.anyOrder(...)`
                                : ""}`,
                            ...compared,
                        });
                    }
                    cursors.set(stream, from + leaves.length);
                    break;
                }
                case "Rejected": {
                    if (last?._tag !== "Rejected")
                        return yield* fail(`expected a rejection, the ${last?._tag === "Answered"
                            ? "query was answered"
                            : `command was ${last ? "accepted" : "never sent"}`}`, {
                            expected: summarize(s.rejection),
                            actual: last?._tag === "Answered"
                                ? `answered ${summarize(last.result)}`
                                : last
                                    ? `accepted ${summarize(last.receipt.reply)}`
                                    : "never sent",
                        });
                    const expected = encodeInstance(s.rejection);
                    const actual = encodeInstance(last.rejection);
                    if (!equal(expected, actual))
                        return yield* fail(`expected ${show(s.rejection)}, got ${show(last.rejection)}`, {
                            expected: summarize(s.rejection),
                            actual: summarize(last.rejection),
                        });
                    unassertedRejection = undefined;
                    break;
                }
                case "Replied": {
                    if (last?._tag === "Answered")
                        return yield* fail("the last step asked a query; replied asserts a command's reply");
                    if (last?._tag !== "Accepted")
                        return yield* fail("the last command was not accepted");
                    if (!equal(last.receipt.reply, s.reply)) {
                        return yield* fail(`expected ${show(s.reply)}, got ${show(last.receipt.reply)}`, {
                            expected: summarize(s.reply),
                            actual: summarize(last.receipt.reply),
                        });
                    }
                    break;
                }
                case "State": {
                    const client = yield* Aggregate.refClass(s.ref);
                    const current = yield* client.get(s.ref);
                    if (typeof s.expected === "function") {
                        const assert = s.expected;
                        yield* Effect.try({ try: () => assert(current), catch: (e) => fail(String(e)) });
                    }
                    else if (!partial(s.expected, current)) {
                        const label = refName(s.ref);
                        return yield* fail(`${label}\n  expected ${show(s.expected)}\n  actual   ${show(current)}`, { label, expected: summarize(s.expected), actual: summarize(current) });
                    }
                    break;
                }
                case "View": {
                    const host = yield* s.view;
                    const current = yield* host.get(s.key).pipe(Effect.orDie);
                    if (s.expected === none) {
                        if (Option.isSome(current))
                            return yield* fail(`expected ${s.view.viewName}(${Aggregate.targetId(s.key)}) to not exist, got ${show(current.value)}`, {
                                label: `${s.view.viewName}(${Aggregate.targetId(s.key)})`,
                                expected: "none",
                                actual: summarize(current.value),
                            });
                        break;
                    }
                    const viewLabel = `${s.view.viewName}(${Aggregate.targetId(s.key)})`;
                    if (Option.isNone(current))
                        return yield* fail(`${viewLabel} does not exist`, {
                            label: viewLabel,
                            expected: typeof s.expected === "function" ? "a state" : summarize(s.expected),
                            actual: "none",
                        });
                    if (typeof s.expected === "function") {
                        const assert = s.expected;
                        yield* Effect.try({
                            try: () => assert(current.value),
                            catch: (e) => fail(String(e)),
                        });
                    }
                    else if (!partial(s.expected, current.value)) {
                        return yield* fail(`${viewLabel}\n  expected ${show(s.expected)}\n  actual   ${show(current.value)}`, {
                            label: viewLabel,
                            expected: summarize(s.expected),
                            actual: summarize(current.value),
                        });
                    }
                    break;
                }
                case "Emitted": {
                    const host = yield* s.view;
                    const { entries } = yield* host.list(s.key);
                    if (typeof s.expected === "function") {
                        const assert = s.expected;
                        yield* Effect.try({ try: () => assert(entries), catch: (e) => fail(String(e)) });
                    }
                    else {
                        const expected = s.expected;
                        const events = entries.map((entry) => entry.event);
                        const ok = expected.length === events.length &&
                            expected.every((e, i) => partial(e, events[i]));
                        if (!ok)
                            return yield* fail(`${s.view.viewName}(${Aggregate.targetId(s.key)})\n  expected ${show(expected)}\n  actual   ${show(events)}`);
                    }
                    break;
                }
                case "Streamed": {
                    const store = internals.streams.get(s.stream.streamName);
                    const key = Aggregate.targetId(s.key);
                    const id = `${s.stream.streamName}/${key}`;
                    const entries = yield* store.list(key);
                    const from = cursors.get(id) ?? 0;
                    const actual = entries.slice(from).map((e) => e.event);
                    const expected = s.events.map(encodeInstance);
                    if (s.events.length === 0) {
                        if (actual.length > 0)
                            return yield* fail(`expected nothing new on ${id}, got ${show(actual)}`);
                        break;
                    }
                    if (!equal(actual.slice(0, expected.length), expected)) {
                        return yield* fail(`on ${id}\n  expected ${show(expected)}\n  actual   ${show(actual)}`);
                    }
                    cursors.set(id, from + expected.length);
                    break;
                }
                case "Query": {
                    const name = s.query.queryName;
                    const host = internals.queries.get(name);
                    if (!host)
                        return yield* fail(`${name} is not in the model's \`queries\``);
                    const exit = yield* host
                        .run(s.input, s.page ?? {})
                        .pipe(Effect.provide(provided), Effect.exit);
                    if (Exit.isFailure(exit)) {
                        const error = Cause.findErrorOption(exit.cause);
                        if (Option.isNone(error)) {
                            return yield* fail(`${name} died: ${String(Cause.squash(exit.cause))}`);
                        }
                        const rejection = error.value;
                        if (s.expected !== undefined) {
                            return yield* fail(`${name} was rejected with ${show(rejection)}`, {
                                expected: "a result",
                                actual: `rejected ${summarize(rejection)}`,
                            });
                        }
                        last = { _tag: "Rejected", rejection };
                        unassertedRejection = { step, rejection, what: `the query ${name}` };
                        break;
                    }
                    // Through the wire schema and back: what a client of the query receives.
                    const codec = Schema.toCodecJson(s.query.rpc.successSchema);
                    const wire = yield* Schema.encodeUnknownEffect(codec)(exit.value).pipe(Effect.flatMap(Schema.decodeUnknownEffect(codec)), Effect.mapError((error) => fail(`${name}'s handler returned a result its schema refuses: ${error.message}`)));
                    last = { _tag: "Answered", result: wire };
                    if (s.expected === undefined) {
                        return yield* fail(`expected ${name} to be rejected, it answered`, {
                            expected: "a rejection",
                            actual: summarize(wire),
                        });
                    }
                    if (typeof s.expected === "function") {
                        const assert = s.expected;
                        yield* Effect.try({ try: () => assert(wire), catch: (e) => fail(String(e)) });
                        break;
                    }
                    const label = `${name}(${brief(s.input)})`;
                    if (s.query.definition.paged) {
                        const rows = wire.entries;
                        const expected = s.expected;
                        const ok = expected.length === rows.length &&
                            expected.every((e, i) => partial(e, rows[i]));
                        if (!ok) {
                            return yield* fail(`${label}\n  expected ${show(expected)}\n  actual   ${show(rows)}`, {
                                label,
                                expected: summarizeAll(expected, "no rows"),
                                actual: summarizeAll(rows, "no rows"),
                            });
                        }
                    }
                    else if (!partial(s.expected, wire)) {
                        return yield* fail(`${label}\n  expected ${show(s.expected)}\n  actual   ${show(wire)}`, {
                            label,
                            expected: summarize(s.expected),
                            actual: summarize(wire),
                        });
                    }
                    break;
                }
                case "Call": {
                    const name = `${s.op.system}.${s.op.op}`;
                    if (s.tag !== undefined && observed.some((c) => c.tag === s.tag)) {
                        return yield* fail(`"${s.tag}" already names a call`);
                    }
                    if (!stubbed.has(s.op.system)) {
                        const made = observed.filter((c) => c.system === s.op.system && c.op === s.op.op);
                        // Each real call is matched once, in the order calls were made.
                        const match = made.find((c) => !c.expected && partial(s.args, c.args));
                        if (!match) {
                            return yield* fail(`no unmatched call to ${name} matches ${show(s.args)}; made: ${show(made.map((c) => c.args))}`);
                        }
                        match.expected = true;
                        match.tag = s.tag;
                        break;
                    }
                    const pending = calls.filter((c) => c.system === s.op.system && c.op === s.op.op);
                    // Calls are kept in the order they were made: each is matched once, earliest first.
                    const match = pending.find((c) => !c.expected && partial(s.args, c.args));
                    if (!match) {
                        return yield* fail(`no unmatched pending call to ${name} matches ${show(s.args)}; pending: ${show(pending.map((c) => c.args))}`);
                    }
                    if (s.tag !== undefined) {
                        if (calls.some((c) => c.tag === s.tag)) {
                            return yield* fail(`"${s.tag}" already names a pending call`);
                        }
                        match.tag = s.tag;
                    }
                    match.expected = true;
                    break;
                }
                case "Signal": {
                    const client = yield* s.saga;
                    yield* client.get(s.key).signal(s.deferred, s.value);
                    yield* settle(step);
                    break;
                }
                case "Saga": {
                    const client = yield* s.saga;
                    const run = client.get(s.key);
                    const actual = yield* run.status;
                    // `{ _tag: "Died" }` matches any defect.
                    const compared = actual._tag === "Died" && !("defect" in s.expected)
                        ? { _tag: "Died" }
                        : actual;
                    if (!equal(statusJson(compared), statusJson(s.expected))) {
                        return yield* fail(`${s.saga.sagaName}\n  expected ${show(statusJson(s.expected))}\n  actual   ${show(statusJson(actual))}`);
                    }
                    if (actual._tag === "Died")
                        // The engine names a model's sagas `<model>/<saga>`.
                        assertedDeaths.add(`${domain.modelName}/${s.saga.sagaName}/${run.executionId}`);
                    break;
                }
                case "Answer": {
                    const name = `${s.op.system}.${s.op.op}`;
                    if (!stubbed.has(s.op.system)) {
                        return yield* fail(`${s.op.system} is not stubbed, so its calls run for real; assert how one ended with returned, failed or died`);
                    }
                    let call;
                    if (s.tag !== undefined) {
                        call = calls.find((c) => c.tag === s.tag);
                        if (!call) {
                            const tags = calls.flatMap((c) => (c.tag === undefined ? [] : [`"${c.tag}"`]));
                            return yield* fail(`no pending call is named "${s.tag}"; named: ${tags.length > 0 ? tags.join(", ") : "none"}`);
                        }
                        if (call.system !== s.op.system || call.op !== s.op.op) {
                            return yield* fail(`"${s.tag}" names a call to ${call.system}.${call.op}, not ${name}`);
                        }
                    }
                    else {
                        const pending = calls.filter((c) => c.system === s.op.system && c.op === s.op.op);
                        if (pending.length === 0)
                            return yield* fail(`no pending call to ${name}`);
                        if (pending.length > 1) {
                            return yield* fail(`${pending.length} pending calls to ${name}; name each with call("<tag>", ...) and answer it by tag`);
                        }
                        call = pending[0];
                    }
                    if (!call.expected) {
                        return yield* fail(`${name}(${show(call.args)}) is answered before a call step checks its arguments`);
                    }
                    calls.splice(calls.indexOf(call), 1);
                    yield* Deferred.done(call.deferred, s.exit);
                    yield* settle(step);
                    break;
                }
                case "Returned": {
                    const name = `${s.op.system}.${s.op.op}`;
                    if (stubbed.has(s.op.system)) {
                        return yield* fail(`${s.op.system} is stubbed; answer its calls with succeed, fail or die`);
                    }
                    let call;
                    if (s.tag !== undefined) {
                        call = observed.find((c) => c.tag === s.tag);
                        if (!call)
                            return yield* fail(`no call is named "${s.tag}"`);
                        if (call.system !== s.op.system || call.op !== s.op.op) {
                            return yield* fail(`"${s.tag}" names a call to ${call.system}.${call.op}, not ${name}`);
                        }
                    }
                    else {
                        const made = observed.filter((c) => c.system === s.op.system && c.op === s.op.op);
                        if (made.length === 0)
                            return yield* fail(`no unasserted call to ${name}`);
                        if (made.length > 1) {
                            return yield* fail(`${made.length} unasserted calls to ${name}; name each with call("<tag>", ...) and assert it by tag`);
                        }
                        call = made[0];
                    }
                    if (!call.expected) {
                        return yield* fail(`${name}(${show(call.args)}) is asserted before a call step checks its arguments`);
                    }
                    const actual = exitJson(call.exit);
                    const expected = s.expected._tag === "Success"
                        ? { _tag: "Success", value: normalize(s.expected.value) }
                        : s.expected._tag === "Failure"
                            ? { _tag: "Failure", error: errorJson(s.expected.error) }
                            : { _tag: "Died" };
                    const compared = actual._tag === "Died" ? { _tag: "Died" } : actual;
                    if (!equal(expected, compared)) {
                        return yield* fail(`${name}(${show(call.args)})\n  expected ${show(expected)}\n  actual   ${show(actual)}`);
                    }
                    observed.splice(observed.indexOf(call), 1);
                    break;
                }
            }
        }
        if (unassertedRejection)
            return yield* rejectionNotAsserted(unassertedRejection);
        const death = platform.control.deaths.find(({ saga, executionId }) => !assertedDeaths.has(`${saga}/${executionId}`));
        if (death) {
            return yield* new StepFailed({
                step: steps.length,
                atEnd: true,
                message: `saga ${death.saga.slice(`${domain.modelName}/`.length)} run ${death.executionId} died with ${String(death.defect)}, which no step asserts`,
            });
        }
        if (observed.length > 0) {
            return yield* new StepFailed({
                step: steps.length,
                atEnd: true,
                message: `real external system calls no step asserts (use returned, failed or died): ${show(observed.map((c) => `${c.system}.${c.op}(${show(c.args)})`))}`,
            });
        }
        if (calls.length > 0) {
            return yield* new StepFailed({
                step: steps.length,
                atEnd: true,
                message: `unanswered external system calls at the end of the story: ${show(calls.map((c) => `${c.system}.${c.op}(${show(c.args)})`))}`,
            });
        }
        attribute(steps.length);
        // Every committed event past its stream's cursor is one no `then` asserts.
        const unasserted = [];
        const streams = new Map();
        for (const { aggregate, id } of platform.control.commits)
            streams.set(`${aggregate}/${id}`, { aggregate, id });
        for (const [stream, ref] of streams) {
            const events = yield* committed(ref);
            const from = cursors.get(stream) ?? 0;
            if (events.length <= from)
                continue;
            touched.set(stream, ref);
            // Decoded, so redacted fields stay redacted in the message.
            const rest = yield* Effect.forEach(events.slice(from), (e) => internals.kernel.decodeEvent(e.event));
            const first = committedAt.get(`${stream}#${from}`);
            unasserted.push(`${stream}: ${summarizeAll(rest)}${first === undefined ? "" : ` (from step ${first})`}`);
        }
        if (unasserted.length > 0) {
            return yield* new StepFailed({
                step: steps.length,
                atEnd: true,
                message: `committed events no step asserts (assert them with then): ${unasserted.join("; ")}`,
                detail: unasserted.join("\n"),
            });
        }
    });
    // Turn a failed step into a failure that shows the whole story.
    const report = (failure) => Effect.gen(function* () {
        const internals = yield* Model.Internals;
        const events = {};
        for (const [name, ref] of touched) {
            const committed = internals.aggregates.get(ref.aggregate).events?.(ref.id) ??
                Effect.succeed([]);
            events[name] = (yield* committed).map((e) => e.event._tag);
        }
        const reports = steps.map((s, index) => ({
            step: index + 1,
            kind: s._tag,
            status: index + 1 < failure.step || (failure.atEnd && index + 1 === failure.step)
                ? "passed"
                : index + 1 === failure.step
                    ? "failed"
                    : "not-run",
            summary: describeStep(s),
        }));
        return yield* new StoryFailure({
            step: failure.step,
            order: [],
            reason: failure.message,
            message: `${failure.message}\n\n${renderReport(failure, reports, events)}`,
            steps: reports,
            events,
        });
    });
    // `hosted` satisfies the Domain, the platform and the stubbed external systems; what
    // remains is whatever the policy Layers need from outside (`LR`'s rest).
    return yield* run.pipe(Effect.catchTag("StepFailed", report), Effect.provide(Layer.mergeAll(hosted, Layer.succeed(ExternalSystem.CallRecorder, recorder))));
}));
/**
 * Given / when / then specifications of a domain model, run against the real
 * model in memory: policies, projections and queries run for real, calls to
 * stubbed external systems wait until you answer them, calls to the others
 * run through their adapters while the story records them, and a clock you
 * control stamps commands and fires scheduled ones. A story fails on any
 * committed event, rejection, external system call or saga defect it doesn't
 * account for, in any order its concurrent policies and saga steps can run.
 *
 * ### Writing a story
 * **Example:** A withdrawal and an overdraft
 * ```typescript
 * import { it } from "@effect/vitest";
 * import { Story } from "@alchemy.run/domain/Story";
 * import { Account, InsufficientFunds, MoneyDeposited, MoneyWithdrawn, WithdrawMoney } from "../src/Account.ts";
 * import { Bank, BankPolicies } from "../src/Bank.ts";
 *
 * const story = Story.make(Bank, { layer: BankPolicies });
 * const account = Account.ref("a-1");
 *
 * it.effect("withdraws within the balance, and refuses beyond it", () =>
 *   story(
 *     Story.given(account, new MoneyDeposited({ amount: 100, balanceAfter: 100 })),
 *     Story.when(account, new WithdrawMoney({ amount: 30 })),
 *     Story.then(account, new MoneyWithdrawn({ amount: 30, balanceAfter: 70 })),
 *     Story.replied({ balance: 70 }),
 *     Story.when(account, new WithdrawMoney({ amount: 100 })),
 *     Story.rejected(new InsufficientFunds({ balance: 70, requested: 100 })),
 *   ),
 * );
 * ```
 *
 * ### Events with no defined order
 * A story runs each policy and saga step until it finishes or waits. When
 * several that write the same stream are ready at once, it replays the story
 * once per order of them, and every run must pass.
 *
 * **Example:** A policy and a saga step write one aggregate concurrently
 * ```typescript
 * Story.when(subject, new Request()),
 * Story.then(subject, new Requested(), new Settled()),
 * Story.then(
 *   registry,
 *   Story.anyOrder(new Recorded(), new Admitted({ payloadHash })),
 * ),
 * ```
 *
 * **Example:** Some events in order, interleaved with another
 * ```typescript
 * Story.then(
 *   account,
 *   new AccountOpened(),
 *   Story.anyOrder(Story.inOrder(new Debited(), new Refunded()), new Flagged()),
 *   new AccountClosed(),
 * ),
 * ```
 *
 * ### External systems and the clock
 * **Example:** Answer an external system call, then move the clock
 * ```typescript
 * Story.call(FraudCheck.score, { accountId: account.id, amount: 60_000 }),
 * Story.succeed(FraudCheck.score, { risk: 0.95 }),
 * Story.clock("2026-01-02T09:00:00Z"),
 * Story.advance("1 day"),
 * ```
 *
 * **Example:** Name calls when several are waiting
 * ```typescript
 * Story.call("a-1", FraudCheck.score, { accountId: a1.id }),
 * Story.call("a-2", FraudCheck.score, { accountId: a2.id }),
 * Story.succeed("a-2", FraudCheck.score, { risk: 0.1 }),
 * Story.succeed("a-1", FraudCheck.score, { risk: 0.95 }),
 * ```
 *
 * **Example:** Assert a real call to a system that is not stubbed
 * ```typescript
 * const story = Story.make(Bank, { layer: BankHandlers, stub: [FraudCheck] });
 *
 * story(
 *   Story.when(account, new RecordSettlement({ settlementId: "st_1", amount: 500 })),
 *   Story.call(Payments.refund, { settlementId: "st_1", amount: 500 }),
 *   Story.returned(Payments.refund, { refundId: "re_st_1" }),
 * ).pipe(Effect.provide(StripePayments));
 * ```
 *
 * **Example:** Fail a call with the operation's declared error, or a defect
 * ```typescript
 * Story.call(LockVendor.deleteCode, { codeId: "pc_1" }),
 * Story.fail(LockVendor.deleteCode, new LockVendorRefused({ reason: "gateway-lost" })),
 * Story.call(LockVendor.deleteCode, { codeId: "pc_2" }),
 * Story.die(LockVendor.deleteCode, new Error("socket closed")),
 * ```
 *
 * ### Queries
 * **Example:** Ask a query as a caller, and as one it refuses
 * ```typescript
 * Story.provide(CurrentActor, sam),
 * Story.query(AccountLedger, { account: account.id }, [{ kind: "MoneyDeposited", amount: 100 }]),
 * Story.provide(CurrentActor, alex),
 * Story.query(AccountLedger, { account: account.id }),
 * Story.rejected(new NotOwner()),
 * ```
 *
 * ### Sagas
 * **Example:** Check where a saga run is, and send it a signal
 * ```typescript
 * Story.saga(ExecuteTransfer, transfer, { _tag: "Running" }),
 * Story.signal(ExecuteTransfer, transfer, Decision, "approved"),
 * ```
 *
 * @primitive
 */
// The steps live on this object rather than as module exports: a module that
// exports `then` is "thenable", and loaders that await module namespaces
// would hang on it.
export const Story = {
    make,
    given,
    when,
    // oxlint-disable-next-line unicorn/no-thenable -- `then` is the given/when/then vocabulary
    then,
    anyOrder,
    inOrder,
    rejected,
    replied,
    state,
    view,
    emitted,
    streamed,
    query: queryStep,
    call: callStep,
    succeed,
    fail,
    die,
    returned,
    failed,
    died,
    clock,
    advance,
    provide,
    signal,
    saga,
    /** Marker for "the view key does not exist". */
    none,
};
//# sourceMappingURL=Story.js.map