import type * as BrowserHost from "@effect/ui/html/BrowserHost";
import * as MessageLog from "@effect/ui/MessageLog";
type Entry = MessageLog.Entry | MessageLog.WireEntry;
export interface Held {
    readonly path: string;
    readonly model: unknown;
    readonly props: unknown;
    readonly queries: unknown;
    readonly unmounted?: number | undefined;
}
export type State = (path: string) => BrowserHost.Recorded | undefined;
export interface History {
    readonly record: (entry: Entry, excluded?: boolean) => void;
    readonly clear: (session: string, upTo: number) => void;
    readonly drop: (session: string) => void;
    readonly holds: (session: string, seq: number) => boolean;
    readonly at: (session: string, seq: number) => State | undefined;
    readonly instanceAt: (session: string, seq: number, instance: number) => Held | "outside" | undefined;
}
export declare const make: (size: number) => History;
export {};
//# sourceMappingURL=history.d.ts.map