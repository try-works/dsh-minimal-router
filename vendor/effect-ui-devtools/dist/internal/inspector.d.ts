import * as MessageLog from "@effect/ui/MessageLog";
import type * as Schema from "effect/Schema";
import type * as Inspector from "../Inspector.ts";
type Entry = MessageLog.WireEntry;
export declare const diff: (before: Schema.Json, after: Schema.Json) => ReadonlyArray<Inspector.Change>;
export declare const matchTags: (tags: ReadonlySet<string>) => (entry: MessageLog.Entry | Entry) => boolean;
export declare const make: (options: {
    readonly size?: number | undefined;
    readonly isExcluded: (entry: Entry) => boolean;
}) => Inspector.Inspector;
export {};
//# sourceMappingURL=inspector.d.ts.map