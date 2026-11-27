import * as Mount from "@effect/ui/Mount";
import * as Effect from "effect/Effect";
type Provider = {
    readonly direction: string;
} | undefined;
export interface Directed {
    readonly reads: {
        readonly provider?: Provider;
    };
}
export declare const isRtl: (node: Element) => boolean;
export declare const provided: (provider: Provider) => boolean | null;
export declare const rightToLeft: (provider: Provider, css: boolean) => boolean;
export declare const watchDirection: (node: Element, send: (rtl: boolean) => void, signal: AbortSignal) => () => void;
export declare const watchDirectionScoped: (node: Element, send: (rtl: boolean) => void) => Effect.Effect<() => void, never, import("effect/Scope").Scope>;
export declare const TrackDirection: Mount.Factory<{}, boolean, unknown, never>;
export {};
//# sourceMappingURL=direction.d.ts.map