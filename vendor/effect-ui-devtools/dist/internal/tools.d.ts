import type * as MessageLog from "@effect/ui/MessageLog";
import * as Tool from "effect/ai/Tool";
import * as Toolkit from "effect/ai/Toolkit";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as Inspector from "../Inspector.ts";
import * as Control from "./control.ts";
import type * as History from "./history.ts";
export interface RequestError {
    readonly lost: boolean;
    readonly message: string;
}
export interface Page {
    readonly paused: Control.Paused | null;
    readonly request: (request: Control.Request) => Effect.Effect<Schema.Json, RequestError>;
}
export interface Backend {
    readonly options: {
        readonly size: number;
        readonly dispatch: boolean;
    };
    readonly inspector: Inspector.Inspector;
    readonly history: History.History;
    readonly meta: (session: string) => {
        readonly host: MessageLog.WireHost | undefined;
        readonly connected: boolean;
    } | undefined;
    readonly pageOf: (session: string) => Page | undefined;
    readonly until: <A>(check: () => A | undefined) => Effect.Effect<A>;
    readonly within: number;
    readonly latest: (session: string) => number | undefined;
    readonly gap: "skipped" | "excluded";
}
export declare const makeWaiters: () => {
    notify: () => void;
    until: <A>(check: () => A | undefined) => Effect.Effect<A>;
};
declare const ToolError_base: Schema.Class<ToolError, Schema.TaggedStruct<"ToolError", {
    readonly message: Schema.String;
}>, import("effect/Cause").YieldableError>;
export declare class ToolError extends ToolError_base {
}
export declare const Tools: Toolkit.Toolkit<{
    readonly count_entries: Tool.Tool<"count_entries", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly diff_state: Tool.Tool<"diff_state", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
            readonly from: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly dispatch: Tool.Tool<"dispatch", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.Number;
            readonly messages: Schema.$Array<Schema.Codec<Schema.Json, Schema.Json, never, never>>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_chain: Tool.Tool<"get_chain", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_entry: Tool.Tool<"get_entry", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
            readonly path: Schema.optionalKey<Schema.$Array<Schema.Union<readonly [Schema.String, Schema.Number]>>>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_message_schema: Tool.Tool<"get_message_schema", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.Number;
            readonly tag: Schema.optionalKey<Schema.String>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_state: Tool.Tool<"get_state", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.Number;
            readonly at: Schema.optionalKey<Schema.Number>;
            readonly path: Schema.optionalKey<Schema.$Array<Schema.Union<readonly [Schema.String, Schema.Number]>>>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly list_entries: Tool.Tool<"list_entries", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.optionalKey<Schema.Number>;
            readonly filter: Schema.optionalKey<Schema.Literals<readonly ["messages", "commands", "all"]>>;
            readonly tag: Schema.optionalKey<Schema.String>;
            readonly after: Schema.optionalKey<Schema.Number>;
            readonly limit: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly list_instances: Tool.Tool<"list_instances", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly list_sessions: Tool.Tool<"list_sessions", {
        readonly parameters: Tool.EmptyParams;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly resume: Tool.Tool<"resume", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly show_entry: Tool.Tool<"show_entry", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly wait: Tool.Tool<"wait", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly since: Schema.optionalKey<Schema.Number>;
            readonly instance: Schema.optionalKey<Schema.Number>;
            readonly run: Schema.optionalKey<Schema.Struct<{
                readonly seq: Schema.Number;
                readonly index: Schema.Number;
            }>>;
            readonly timeout: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
}>;
export declare const instructions: string;
export declare const handlers: (server: Backend) => import("effect/Layer").Layer<Tool.HandlersFor<{
    readonly count_entries: Tool.Tool<"count_entries", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly diff_state: Tool.Tool<"diff_state", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
            readonly from: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly dispatch: Tool.Tool<"dispatch", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.Number;
            readonly messages: Schema.$Array<Schema.Codec<Schema.Json, Schema.Json, never, never>>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_chain: Tool.Tool<"get_chain", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_entry: Tool.Tool<"get_entry", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
            readonly path: Schema.optionalKey<Schema.$Array<Schema.Union<readonly [Schema.String, Schema.Number]>>>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_message_schema: Tool.Tool<"get_message_schema", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.Number;
            readonly tag: Schema.optionalKey<Schema.String>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly get_state: Tool.Tool<"get_state", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.Number;
            readonly at: Schema.optionalKey<Schema.Number>;
            readonly path: Schema.optionalKey<Schema.$Array<Schema.Union<readonly [Schema.String, Schema.Number]>>>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly list_entries: Tool.Tool<"list_entries", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly instance: Schema.optionalKey<Schema.Number>;
            readonly filter: Schema.optionalKey<Schema.Literals<readonly ["messages", "commands", "all"]>>;
            readonly tag: Schema.optionalKey<Schema.String>;
            readonly after: Schema.optionalKey<Schema.Number>;
            readonly limit: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly list_instances: Tool.Tool<"list_instances", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly list_sessions: Tool.Tool<"list_sessions", {
        readonly parameters: Tool.EmptyParams;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly resume: Tool.Tool<"resume", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly show_entry: Tool.Tool<"show_entry", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly seq: Schema.Number;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
    readonly wait: Tool.Tool<"wait", {
        readonly parameters: Schema.Struct<{
            readonly session: Schema.optionalKey<Schema.String>;
            readonly since: Schema.optionalKey<Schema.Number>;
            readonly instance: Schema.optionalKey<Schema.Number>;
            readonly run: Schema.optionalKey<Schema.Struct<{
                readonly seq: Schema.Number;
                readonly index: Schema.Number;
            }>>;
            readonly timeout: Schema.optionalKey<Schema.Number>;
        }>;
        readonly success: Schema.Struct<{
            readonly result: Schema.Unknown;
        }>;
        readonly failure: typeof ToolError;
        readonly failureMode: "error";
    }, never, Tool.Execution>;
}>, never, never>;
export {};
//# sourceMappingURL=tools.d.ts.map