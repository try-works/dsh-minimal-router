import * as CliError from "effect/cli/CliError";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";
import * as Console from "effect/Console";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Runtime from "effect/Runtime";
import * as Schema from "effect/Schema";
import * as SchemaAST from "effect/SchemaAST";
import { DefinitionError, DuplicateCommand, DuplicateFlag, ReservedFlag, } from "./DefinitionError.js";
import { exposedOf, isMethod, operationsOf, } from "./ReadRpcs.js";
/**
 * The Api answered with a typed failure: a declared rejection, or the error
 * of the middleware that guards the call. The CLI has already written
 * `error` (its wire JSON) to stderr, so `runMain` exits with code 1 and
 * prints nothing more.
 */
export class CallRejected extends Data.TaggedError("CallRejected") {
    [Runtime.errorReported] = false;
}
// ---------------------------------------------------------------- naming
/**
 * The command-line name of a command, view, stream, operation or field: kebab-case
 * (`AccountSummary` → `account-summary`, `commandId` → `command-id`).
 */
export const kebab = (name) => name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/[\s_.]+/g, "-")
    .toLowerCase();
/** Flags every command has, or that the Effect CLI reads before any command. */
const RESERVED = new Set(["json", "help", "version", "wizard", "completions", "log-level"]);
const membersOf = (ast) => SchemaAST.isUnion(ast) ? ast.types.flatMap(membersOf) : [ast];
/**
 * A string, a number, a boolean or a set of string literals takes a typed
 * flag. Anything else (a struct, an array, a date) takes its JSON.
 */
const kindOf = (ast) => {
    const members = membersOf(ast).filter((member) => !SchemaAST.isUndefined(member));
    if (members.length === 1) {
        const [member] = members;
        if (SchemaAST.isString(member))
            return { _tag: "string" };
        if (SchemaAST.isNumber(member))
            return { _tag: "number" };
        if (SchemaAST.isBoolean(member))
            return { _tag: "boolean" };
    }
    const literals = members.flatMap((member) => SchemaAST.isLiteral(member) && typeof member.literal === "string" ? [member.literal] : []);
    return members.length > 0 && literals.length === members.length
        ? { _tag: "choice", literals }
        : { _tag: "json" };
};
const descriptionOfField = (ast) => SchemaAST.resolveDescription(ast) ??
    membersOf(ast)
        .map((member) => SchemaAST.resolveDescription(member))
        .find((description) => description !== undefined);
/**
 * The fields of a call's payload, as the wire carries them (the encoded
 * side). A command's or a query's `input` is flattened into flags of its
 * own fields (`--amount`), next to `--target` and `--command-id`, or
 * `--after` and `--take`. A field whose flag
 * the CLI reserves, or that another field takes, is a definition problem.
 */
const fieldsOf = (where, payload, flattenInput, problems) => {
    const ast = SchemaAST.toEncoded(payload.ast);
    if (!SchemaAST.isObjects(ast))
        return [];
    const flags = new Map();
    const fieldOf = (property, within) => {
        const name = String(property.name);
        const flag = kebab(name);
        const taken = flags.get(flag);
        if (RESERVED.has(flag) || taken !== undefined) {
            problems.push(new DefinitionError({
                reason: taken === undefined
                    ? new ReservedFlag({ call: where, field: name, flag })
                    : new DuplicateFlag({ call: where, field: name, flag, taken }),
            }));
            return [];
        }
        flags.set(flag, name);
        const field = {
            name,
            flag,
            kind: kindOf(property.type),
            required: !SchemaAST.isOptional(property.type),
            description: descriptionOfField(property.type),
        };
        return [within === undefined ? field : { ...field, within }];
    };
    const outer = new Set(ast.propertySignatures.map((property) => kebab(String(property.name))));
    return ast.propertySignatures.flatMap((property) => {
        const input = flattenInput && property.name === "input" ? property.type : undefined;
        // An input field named like `target` keeps the whole input as `--input`'s JSON.
        const flat = input !== undefined &&
            SchemaAST.isObjects(input) &&
            input.propertySignatures.every((field) => {
                const flag = kebab(String(field.name));
                return flag === "input" || !outer.has(flag);
            });
        return flat
            ? input.propertySignatures.flatMap((field) => fieldOf(field, "input"))
            : fieldOf(property);
    });
};
const sentence = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);
const flagOf = (field) => {
    const { kind, flag } = field;
    const base = kind._tag === "string"
        ? Flag.String(flag)
        : kind._tag === "number"
            ? Flag.Finite(flag)
            : kind._tag === "boolean"
                ? Flag.Boolean(flag)
                : kind._tag === "choice"
                    ? Flag.Literals(flag, kind.literals)
                    : Flag.String(flag).pipe(Flag.withMetavar("json"));
    const help = [
        field.description === undefined ? undefined : sentence(field.description),
        kind._tag === "json" ? "A JSON value." : undefined,
        field.required ? "Required." : undefined,
    ]
        .filter((part) => part !== undefined)
        .join(" ");
    return base.pipe((flag) => (help === "" ? flag : Flag.withDescription(flag, help)), Flag.optional);
};
const JsonFlag = Flag.String("json").pipe(Flag.withMetavar("json"), Flag.withDescription("The flags as one JSON object. Flags given as well override its fields."), Flag.optional);
// ---------------------------------------------------------------- calls
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** A JSON flag's value: its JSON, or the text itself when it is not JSON (a date, an id). */
const parseValue = (text) => {
    try {
        return JSON.parse(text);
    }
    catch {
        return text;
    }
};
/** The first message along an error's causes. */
const messageOf = (error) => {
    for (let at = error, depth = 0; at !== undefined && depth < 5; depth++) {
        const { message, reason, cause } = at;
        const own = [reason?.message, message].find((m) => typeof m === "string" && m.trim() !== "");
        if (own !== undefined && !/^\w+: ?$/.test(own))
            return own;
        at = reason?.cause ?? cause;
    }
    return String(error);
};
const userError = (message, cause) => CliError.UserError.make({ cause: cause ?? message, userMessage: message });
/** Invoke one call through the Api's typed client, with the decoded payload. */
const invoke = (client, op, payload, headers) => {
    const served = client[op.name];
    if (op.operation === "send") {
        const { target, input, commandId } = payload;
        const send = served;
        return send(target, input, { headers, ...(commandId === undefined ? {} : { commandId }) });
    }
    if (op.operation === "ask") {
        const { input, ...options } = payload;
        const ask = served;
        return ask(input, { ...options, headers });
    }
    const { key, ...options } = payload;
    const read = served[op.operation];
    return read(key, { ...options, headers });
};
/**
 * The CLI runs every request/response call. Live reads (`watch`, `events`)
 * are streams, so they stay out.
 */
const published = (op) => !op.stream;
/**
 * A subcommand's help text: the entry's `description`, or what it is
 * (`Send the Deposit command.`, `Read the Balance view.`).
 */
const descriptionOf = (op) => op.description ??
    (op.served.kind === "Command"
        ? `Send the ${op.name} command.`
        : op.served.kind === "Query"
            ? `Ask the ${op.name} query.`
            : `Read the ${op.name} ${op.served.kind.toLowerCase()}.`);
/** What each read prints, for its help. */
const READS = {
    get: "Print the key's current state.",
    peek: "Print the key's latest entry.",
    list: "Print a page of the key's entries.",
    snapshot: "Print the key's current state and the cursor it is valid at.",
};
const commandOf = (api, op, name, options, problems) => {
    const { rpc } = op;
    // A command's and a query's `input` fields are flags of their own.
    const fields = fieldsOf(`${api.apiName} ${rpc._tag}`, rpc.payloadSchema, isMethod(op), problems);
    const decodePayload = Schema.decodeUnknownEffect(Schema.toCodecJson(rpc.payloadSchema));
    const encodeSuccess = Schema.encodeUnknownEffect(Schema.toCodecJson(rpc.successSchema));
    // Errors decode with no services, so they encode with none.
    const failures = [rpc.errorSchema, ...[...rpc.middlewares].map((m) => m.error)].filter((schema) => schema !== undefined && !SchemaAST.isNever(schema.ast));
    const inputFields = new Set(fields.flatMap((field) => (field.within === undefined ? [] : [field.name])));
    const config = { json: JsonFlag };
    for (const field of fields) {
        config[field.within === undefined ? field.name : `input.${field.name}`] = flagOf(field);
    }
    /** A typed failure goes to stderr as its wire JSON; anything else did not reach the Api. */
    const failed = (error) => {
        const schema = failures.find((schema) => Schema.is(schema)(error));
        if (!schema) {
            return Effect.fail(userError(`${rpc._tag} did not reach the Api: ${messageOf(error)}`, error));
        }
        return Schema.encodeUnknownEffect(Schema.toCodecJson(schema))(error).pipe(Effect.orDie, Effect.tap((wire) => Console.error(JSON.stringify(wire, null, 2))), Effect.flatMap((wire) => Effect.fail(new CallRejected({ rpc: rpc._tag, error: wire }))));
    };
    const handler = Effect.fn(function* (parsed) {
        const wire = {};
        // A command's input flags fill `input`, over what `--json` gave it.
        const input = {};
        const json = parsed.json;
        if (Option.isSome(json)) {
            const value = yield* Effect.try({
                try: () => JSON.parse(json.value),
                catch: (cause) => userError(`--json is not valid JSON: ${String(cause)}`, cause),
            });
            if (!isRecord(value))
                return yield* userError("--json must be a JSON object");
            // Its fields are the flags' fields: a command's input fields go to
            // `input`, given flat or as the wire's own `input` object.
            for (const [key, field] of Object.entries(value)) {
                if (inputFields.has(key))
                    input[key] = field;
                else if (key === "input" && inputFields.size > 0 && isRecord(field))
                    Object.assign(input, field);
                else
                    wire[key] = field;
            }
        }
        for (const field of fields) {
            const value = parsed[field.within === undefined ? field.name : `input.${field.name}`];
            if (Option.isNone(value))
                continue;
            const decoded = field.kind._tag === "json" ? parseValue(value.value) : value.value;
            if (field.within === undefined)
                wire[field.name] = decoded;
            else
                input[field.name] = decoded;
        }
        if (fields.some((field) => field.within !== undefined))
            wire.input = input;
        const payload = yield* decodePayload(wire).pipe(Effect.mapError((error) => userError(`Invalid input for ${name}: ${error.message}`, error)));
        const headers = options.headers === undefined
            ? undefined
            : Effect.isEffect(options.headers)
                ? yield* options.headers
                : options.headers;
        const client = yield* api.client;
        const success = yield* invoke(client, op, payload, headers).pipe(Effect.catch(failed));
        const out = yield* encodeSuccess(success).pipe(Effect.orDie);
        yield* Console.log(JSON.stringify(out, null, 2));
    }, Effect.scoped);
    return Command.make(name, config, handler);
};
/**
 * An Effect CLI command for an Api: a client that calls the deployed Api over
 * its HTTP protocol, so a person or an agent in a terminal can run the
 * request/response calls `options.expose` lists. Nothing is exposed by
 * default. The tree is read from those calls:
 *
 * - each command, query, view and stream is a subcommand named in kebab-case (`AccountSummary` →
 *   `account-summary`). A command or a query runs as that subcommand; a view
 *   or a stream has one subcommand per call (`get`, `list`,
 *   `snapshot`, `peek`). Live reads (`watch`, `events`) are left out.
 * - each payload field is a flag in kebab-case (`--target`, `--command-id`,
 *   `--key`), and a command's or a query's input fields are flags of their
 *   own (`--amount`, `--account`). A string, a number, a boolean or a set of string literals
 *   takes a typed flag; any other field takes its JSON (`--at-least
 *   '{"stream":"Account/a-1","version":3}'`). `--json` takes the flags as
 *   one object (`{"target":"a-1","amount":1000}`), and flags override it.
 * - two of them with one command name, or a field whose flag another field
 *   or the CLI takes, fail every run with a `DefinitionError`.
 * - the input is decoded against the call's schema before anything is sent;
 *   an invalid input fails as a `CliError.UserError`.
 * - the result is printed to stdout as JSON (its wire form). A typed
 *   failure (a rejection, or the error of the middleware that guards the
 *   call) is printed to stderr as JSON and fails the run with
 *   {@link CallRejected}, so the process exits with code 1.
 *
 * Provide the protocol to the command (`Domain.protocolHttp(url)` and an
 * `HttpClient`), and the platform's CLI services to run it.
 *
 * **Example:** A CLI for an Api
 * ```typescript
 * import { toCli } from "@alchemy.run/domain/Cli";
 * import * as Domain from "@alchemy.run/domain";
 * import { BunRuntime, BunServices } from "@effect/platform-bun";
 * import * as Command from "effect/cli/Command";
 * import * as Config from "effect/Config";
 * import * as Effect from "effect/Effect";
 * import * as FetchHttpClient from "effect/http/FetchHttpClient";
 * import * as Redacted from "effect/Redacted";
 * import { CustomerApi } from "./CustomerApi.ts";
 *
 * const bank = toCli(CustomerApi, {
 *   name: "bank",
 *   expose: ["DepositMoney", "AccountLedger", "AccountSummary.get"],
 *   headers: Config.redacted("BANK_TOKEN").pipe(
 *     Effect.map((token) => ({ authorization: `Bearer ${Redacted.value(token)}` })),
 *   ),
 * });
 *
 * Command.run(bank, { version: "1.0.0" }).pipe(
 *   Effect.provide(Domain.protocolHttp("https://bank.example.com/api")),
 *   Effect.provide(FetchHttpClient.layer),
 *   Effect.provide(BunServices.layer),
 *   BunRuntime.runMain,
 * );
 * // $ bank deposit-money --target a-1 --amount 1000
 * // $ bank account-ledger --account a-1 --take 20
 * // $ bank account-summary get --key a-1
 * ```
 */
export const toCli = (api, options = {}) => {
    // A name the CLI cannot give fails every run, like the model's own definition problems.
    const problems = [];
    const byName = new Map();
    for (const op of exposedOf(operationsOf(api.serves), options.expose)) {
        const ops = byName.get(op.name) ?? [];
        ops.push(op);
        byName.set(op.name, ops);
    }
    const names = new Map();
    const subcommands = [];
    for (const [served, all] of byName) {
        const name = kebab(served);
        const taken = names.get(name);
        if (taken !== undefined) {
            problems.push(new DefinitionError({
                reason: new DuplicateCommand({
                    api: api.apiName,
                    first: taken,
                    second: served,
                    command: name,
                }),
            }));
            continue;
        }
        names.set(name, served);
        const ops = all.filter(published);
        if (ops.length === 0)
            continue;
        let command;
        if (isMethod(all[0])) {
            command = commandOf(api, ops[0], name, options, problems);
        }
        else {
            command = Command.make(name).pipe(Command.withSubcommands(ops.map((op) => commandOf(api, op, op.operation, options, problems).pipe(Command.withDescription(READS[op.operation] ?? op.operation)))));
        }
        subcommands.push(Command.withDescription(command, descriptionOf(all[0])));
    }
    const rootName = options.name ?? kebab(api.apiName);
    const root = problems.length > 0
        ? Command.make(rootName, {}, () => problems[0].pipe(Effect.die))
        : Command.make(rootName).pipe(Command.withSubcommands(subcommands));
    // The Api's own description, unless the CLI is given one.
    const description = options.description ?? api.annotations.description;
    return (description === undefined ? root : Command.withDescription(root, description));
};
//# sourceMappingURL=Cli.js.map