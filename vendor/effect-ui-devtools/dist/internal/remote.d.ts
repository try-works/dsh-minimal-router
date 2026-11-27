import type * as BrowserHost from "@effect/ui/html/BrowserHost";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";
import * as Socket from "effect/socket/Socket";
import * as Stream from "effect/Stream";
import * as Control from "./control.ts";
export interface Controller {
    readonly roots: ReadonlyMap<string, BrowserHost.Controllable>;
    readonly size: number;
    readonly paused: () => Control.Paused | undefined;
    readonly paint: (session: string, seq: number) => Effect.Effect<BrowserHost.Painted | undefined>;
    readonly resume: Effect.Effect<void>;
    readonly changes: Stream.Stream<void>;
}
type Json = Schema.Json;
export declare const makeHandler: (controller: Pick<Controller, "roots" | "size" | "paused" | "paint" | "resume">) => (request: Control.Request) => Effect.Effect<Json, string>;
export declare const connect: (url: string, controller: Controller) => Effect.Effect<void, never, Scope.Scope | Socket.WebSocketConstructor>;
export {};
//# sourceMappingURL=remote.d.ts.map