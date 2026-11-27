import { McpServer, Tool, Toolkit } from "effect/ai";
import * as Effect from "effect/Effect";
import { HttpServerRequest } from "effect/http/HttpServerRequest";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as SchemaAST from "effect/SchemaAST";
import { DefinitionError, DuplicateTool, ToolNameTooLong } from "./DefinitionError.js";
import { exposedOf, operationsOf, outsideClient, } from "./ReadRpcs.js";
/** One schema for several failures, without repeats or `Never`. */
const failures = (schemas) => {
    const members = new Set();
    const add = (schema) => {
        const union = schema;
        if (SchemaAST.isUnion(schema.ast) && union.members)
            union.members.forEach(add);
        else if (!SchemaAST.isNever(schema.ast))
            members.add(schema);
    };
    schemas.forEach(add);
    const list = [...members];
    return list.length === 0 ? Schema.Never : list.length === 1 ? list[0] : Schema.Union(list);
};
/** Characters every MCP client and model provider accepts in a tool name. */
const unsafe = /[^A-Za-z0-9_-]/g;
/** The longest tool name model providers accept. */
const MAX_NAME = 64;
/**
 * The tool's name: `<api>_<name>_<operation>`, with any other character
 * than a letter, digit, `_` or `-` replaced by `_`.
 */
export const toolName = (op) => `${op.api}_${op.name}_${op.operation}`.replace(unsafe, "_");
/**
 * What the model reads about the tool: a command's `description`, or a
 * sentence for the call; a read follows its sentence with its entry's
 * `description` (`Get the current AccountSummary of a key. An account's
 * balance and owner.`).
 */
const toolDescription = (op) => {
    if (op.operation === "send")
        return op.description ?? `Send the ${op.name} command.`;
    const call = op.operation === "ask"
        ? op.served.kind === "Query" && op.served.definition.paged
            ? `Ask the ${op.name} query for a page of entries.`
            : `Ask the ${op.name} query.`
        : op.operation === "peek"
            ? `Get the latest entry of the ${op.name} stream for a key.`
            : op.operation === "list"
                ? `List a page of the ${op.name} entries of a key.`
                : op.operation === "snapshot"
                    ? `Get the current ${op.name} of a key, with the cursor it is valid at.`
                    : `Get the current ${op.name} of a key.`;
    return op.description === undefined ? call : `${call} ${op.description}`;
};
/**
 * A call that returns once. A stream (`watch`, `events`) is not one tool
 * result: it stays on the Api's own clients.
 */
const isToolCall = (op) => !op.stream;
/** Whether values of the schema are JSON objects, as an MCP tool's output must be. */
const isObject = (schema) => {
    const document = Schema.toJsonSchemaDocument(schema);
    const ref = document.schema.$ref;
    const root = typeof ref === "string"
        ? (document.definitions[ref.slice(ref.lastIndexOf("/") + 1)] ?? document.schema)
        : document.schema;
    return root.type === "object";
};
/** The tool for one call, and how to call it with the in-process client. */
const toolOf = (api) => (op) => {
    const { rpc } = op;
    const success = rpc.successSchema;
    // MCP clients reject a tool whose output is not an object (`State | null`),
    // so such a value is returned as `{ value }`.
    const wrapped = !isObject(success);
    const write = op.operation === "send";
    const tool = Tool.make(toolName({ api, name: op.name, operation: op.operation }), {
        description: toolDescription(op),
        // JSON codecs, as the Api's HTTP server uses: the tool decodes the
        // call's JSON once, and the in-process call does not decode it again.
        parameters: Schema.toCodecJson(rpc.payloadSchema),
        success: Schema.toCodecJson(wrapped ? Schema.Struct({ value: success }) : success),
        failure: Schema.toCodecJson(failures([rpc.errorSchema, ...[...rpc.middlewares].map((middleware) => middleware.error)])),
        // A rejection is a result the model can act on, not a failed generation.
        failureMode: "return",
    })
        .annotate(Tool.Readonly, !write)
        .annotate(Tool.Destructive, write)
        .annotate(Tool.Idempotent, !write);
    return { tool, op, wrapped };
};
/**
 * Send one call through the Api's client: a command takes its target, input
 * and command id; a query its input and options; a read its key and options.
 */
const invoke = (client, op, payload, headers) => {
    if (op.operation === "send") {
        const send = client[op.name];
        const { target, input, commandId } = payload;
        return send(target, input, { headers, ...(commandId === undefined ? {} : { commandId }) });
    }
    if (op.operation === "ask") {
        const ask = client[op.name];
        const { input, ...options } = payload;
        return ask(input, { ...options, headers });
    }
    const { key, ...options } = payload;
    const read = client[op.name][op.operation];
    return read(key, { ...options, headers });
};
const requestHeaders = Effect.map(Effect.serviceOption(HttpServerRequest), Option.match({ onNone: () => undefined, onSome: (request) => request.headers }));
/**
 * An Effect AI `Toolkit` with one tool per call `options.expose` lists: a
 * command (a write), a query, or a `get`, `peek`, `list` or `snapshot` (reads). No
 * tool is given unless it is listed. `watch` and `events` are streams, not
 * one tool result, so they stay on the Api's own clients. Convenient for
 * internal tools and agents working on your own data.
 *
 * A tool is named `<api>_<name>_<operation>` (`BankApi_DepositMoney_send`),
 * with every character other than a letter, digit, `_` or `-` replaced by
 * `_`. Its parameters, success and failure are the call's own schemas, as the
 * Api's RPC server decodes them. A query or a read is marked read-only and
 * a command destructive. A query's tool is `<api>_<Query>_ask`. A success that is not a JSON object
 * (a view's `state | null`) comes back as `{ value }`, since MCP requires an
 * object.
 *
 * Each handler calls the Api in process, through the same RPC server as
 * `clientInProcess`: the call's middleware runs against the headers from
 * `options.headers`, and a rejection or a middleware error comes back as the
 * tool's typed failure, for the model to act on. Any other error is a
 * defect, and never reaches the model. Two calls that make the same tool
 * name, or a name longer than 64 characters, fail the Layer with a
 * `DefinitionError`.
 *
 * **Example:** Tools for an in-app agent
 * ```typescript
 * import * as DomainAi from "@alchemy.run/domain/Ai";
 * import { LanguageModel } from "effect/ai";
 *
 * const { toolkit, layer } = DomainAi.toToolkit(CustomerApi, {
 *   expose: ["TransferMoney", "AccountLedger", "AccountSummary.get"],
 *   // The signed-in customer's session, for the Api's session middleware.
 *   headers: Effect.map(CurrentSession, (s) => ({ authorization: `Bearer ${s.token}` })),
 * });
 *
 * const answer = LanguageModel.generateText({
 *   prompt: "Move 20 dollars to savings",
 *   toolkit,
 * }).pipe(Effect.provide(layer));
 * ```
 */
export const toToolkit = (api, options = {}) => {
    // A tool name a model provider would refuse fails the Layer, like the model's own definition problems.
    const problems = [];
    const names = new Set();
    const tools = exposedOf(operationsOf(api.serves), options.expose)
        .filter(isToolCall)
        .map(toolOf(api.apiName))
        .filter(({ tool }) => {
        if (tool.name.length > MAX_NAME) {
            problems.push(new DefinitionError({
                reason: new ToolNameTooLong({ tool: tool.name, max: MAX_NAME }),
            }));
        }
        else if (names.has(tool.name)) {
            problems.push(new DefinitionError({
                reason: new DuplicateTool({ api: api.apiName, tool: tool.name }),
            }));
        }
        else {
            names.add(tool.name);
            return true;
        }
        return false;
    });
    const toolkit = Toolkit.make(...tools.map(({ tool }) => tool));
    const headers = (options.headers ?? requestHeaders);
    const layer = toolkit.toLayer(Effect.gen(function* () {
        if (problems.length > 0)
            return yield* Effect.die(problems[0]);
        // Without the client half of any middleware (see `outsideClient`).
        const client = (yield* outsideClient(api));
        return Object.fromEntries(tools.map(({ tool, op, wrapped }) => [
            tool.name,
            (payload) => headers.pipe(Effect.flatMap((headers) => invoke(client, op, payload, headers)), Effect.map((value) => (wrapped ? { value } : value))),
        ]));
    }));
    return { toolkit, layer };
};
/**
 * Serve an Api's tools ({@link toToolkit}) from Effect's `McpServer`. Only
 * the calls `options.expose` lists are served; nothing is by default. Provide
 * an `McpServer` transport, such as `McpServer.layerHttp`. Over HTTP, each
 * call carries the headers of the MCP request to the Api's middleware, so
 * the Api authenticates an MCP client as it does any other.
 *
 * **Example:** An MCP server for an Api
 * ```typescript
 * import * as DomainAi from "@alchemy.run/domain/Ai";
 * import { McpProtocol, McpServer } from "effect/ai";
 * import * as HttpRouter from "effect/http/HttpRouter";
 *
 * const Mcp = DomainAi.toMcp(CustomerApi, {
 *   expose: ["DepositMoney", "AccountSummary.get"],
 * }).pipe(
 *   Layer.provide(
 *     McpServer.layerHttp({
 *       name: "bank",
 *       version: "1.0.0",
 *       path: "/mcp",
 *       protocols: [McpProtocol.v2025_11_25],
 *     }),
 *   ),
 *   Layer.provide(BankLive),
 * );
 *
 * const { handler } = HttpRouter.toWebHandler(Mcp);
 * ```
 */
export const toMcp = (api, options = {}) => {
    const { toolkit, layer } = toToolkit(api, options);
    return McpServer.toolkit(toolkit).pipe(Layer.provide(layer));
};
//# sourceMappingURL=Ai.js.map