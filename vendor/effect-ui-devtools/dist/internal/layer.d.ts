import * as Layer from "effect/Layer";
import { type Position } from "./overlay.ts";
export type { Position };
export interface WebMcpOptions {
    readonly dispatch?: boolean | undefined;
}
export interface Options {
    readonly position?: Position | undefined;
    readonly size?: number | undefined;
    readonly exclude?: ReadonlyArray<string> | undefined;
    readonly server?: string | undefined;
    readonly webMcp?: boolean | WebMcpOptions | undefined;
}
export declare const make: (options: Options) => Layer.Layer<never>;
export declare const attach: (options?: Options) => () => void;
//# sourceMappingURL=layer.d.ts.map