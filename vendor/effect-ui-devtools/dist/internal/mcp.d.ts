import * as McpServer from "effect/ai/McpServer";
import * as Layer from "effect/Layer";
import * as Tools from "./tools.ts";
export declare const layer: (backend: Tools.Backend) => Layer.Layer<McpServer.McpRequest<"Requires", import("effect/http/HttpServerRequest").HttpServerRequest> | McpServer.McpRequest<"Requires", import("effect/ai/McpSchema").McpServerClient> | McpServer.McpRequest<"Requires", import("effect/Scope").Scope> | McpServer.McpServer, never, import("effect/http/HttpRouter").HttpRouter>;
//# sourceMappingURL=mcp.d.ts.map