import * as Effect from "effect/Effect";
import * as Tools from "./tools.ts";
interface ModelContextTool {
    readonly name: string;
    readonly description: string;
    readonly inputSchema?: object | undefined;
    readonly annotations?: {
        readonly readOnlyHint?: boolean | undefined;
        readonly consequentialHint?: boolean | undefined;
        readonly debugging?: boolean | undefined;
    } | undefined;
    readonly execute: (input: unknown, client?: {
        readonly signal?: AbortSignal | undefined;
    }) => Promise<unknown>;
}
export interface ModelContext {
    readonly registerTool: (tool: ModelContextTool, options?: {
        readonly signal?: AbortSignal | undefined;
    }) => unknown;
    readonly waitForToolsUntil?: ((promise: Promise<unknown>) => void) | undefined;
}
export declare const modelContext: () => ModelContext | undefined;
export declare const register: (context: ModelContext, backend: Tools.Backend) => Effect.Effect<void, never, import("effect/Scope").Scope>;
export {};
//# sourceMappingURL=webmcp.d.ts.map