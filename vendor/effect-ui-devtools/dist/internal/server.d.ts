import * as HttpRouter from "effect/http/HttpRouter";
import * as Layer from "effect/Layer";
import * as Tools from "./tools.ts";
export interface Options {
    readonly size: number;
    readonly dispatch: boolean;
    readonly keep: number;
    readonly timeout?: number | undefined;
}
export declare const make: (options: Options) => {
    server: Tools.Backend;
    routes: Layer.Layer<never, never, HttpRouter.HttpRouter | HttpRouter.Request<"Error", import("effect/http/HttpServerError").HttpServerError>>;
};
//# sourceMappingURL=server.d.ts.map