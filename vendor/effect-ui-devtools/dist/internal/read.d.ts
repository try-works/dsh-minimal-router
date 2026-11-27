import * as MessageLog from "@effect/ui/MessageLog";
import type * as Schema from "effect/Schema";
import type * as Inspector from "../Inspector.ts";
export type Entry = MessageLog.WireEntry;
type UpdateEntry = Extract<Entry, {
    readonly _tag: "Update";
}>;
export type Source = UpdateEntry["source"];
type IssuingEntry = Extract<Entry, {
    readonly _tag: "Update" | "Mounted";
}>;
type RunEntry = Extract<Entry, {
    readonly _tag: "CommandStarted" | "CommandEnded" | "CommandInterrupted" | "CommandAwaiting" | "CommandDropped";
}>;
export type Tone = "bad" | "open";
export type Filter = "messages" | "commands" | "all";
export declare const matches: (entry: Entry, filter: Filter) => boolean;
export declare const isIssuing: (entry: Entry | Inspector.Outside) => entry is IssuingEntry;
export declare const isRun: (entry: Entry | Inspector.Outside) => entry is RunEntry;
export declare const issuedOf: (entry: Entry | Inspector.Outside) => MessageLog.Issued | undefined;
export declare const tagOf: (value: unknown) => string | undefined;
export declare const nameOf: (path: string) => string;
export interface Label {
    readonly text: string;
    readonly detail?: string | undefined;
    readonly tone?: Tone | undefined;
}
export declare const labelOf: (entry: Entry) => Label;
export declare const rowOf: (session: Inspector.Session, entry: Entry) => Label;
export declare const subscriptionText: (subscription: {
    readonly name: string;
    readonly deps: ReadonlyArray<Schema.Json> | null;
}) => string;
export declare const instanceOf: (entry: Entry | Inspector.Outside) => number | undefined;
export interface Status {
    readonly text: string;
    readonly tone?: Tone | undefined;
}
export declare const statusesOf: (summary: Inspector.Summary) => ReadonlyArray<Status>;
export declare const toneOf: (summary: Inspector.Summary) => Tone | undefined;
export declare const duration: (ms: number) => string;
export declare const position: (ms: number) => string;
export type Mark = "message" | "issue" | "start" | "end" | "bad" | "mount" | "unmount" | "ring";
export declare const markOf: (entry: Entry | Inspector.Outside) => Mark;
export declare const isFailure: (entry: MessageLog.Entry | Entry) => boolean;
export interface Ref {
    readonly seq: number;
    readonly entry: Entry | Inspector.Outside;
}
export declare const refOf: (session: Inspector.Session, seq: number) => Ref;
export declare const summaryOf: (entry: Entry | Inspector.Outside) => string;
export type Step = {
    readonly _tag: "Source";
    readonly source: Source;
    readonly link: Ref | undefined;
} | {
    readonly _tag: "Link";
    readonly rel: Inspector.Link["rel"];
    readonly ref: Ref;
} | {
    readonly _tag: "Entry";
    readonly ref: Ref;
    readonly selected: boolean;
    readonly stopped?: ReadonlyArray<Ref> | undefined;
} | {
    readonly _tag: "Command";
    readonly index: number;
    readonly command: IssuingEntry["commands"][number];
    readonly stopped: ReadonlyArray<Ref>;
} | {
    readonly _tag: "Started";
    readonly ref: Ref;
    readonly selected: boolean;
} | {
    readonly _tag: "NotStarted";
    readonly ended: boolean;
} | {
    readonly _tag: "End";
    readonly ref: Ref;
    readonly selected: boolean;
    readonly after: number | undefined;
} | {
    readonly _tag: "Running";
    readonly since: Ref | undefined;
} | {
    readonly _tag: "Result";
    readonly ref: Ref;
} | {
    readonly _tag: "CausedBy";
    readonly ref: Ref;
} | {
    readonly _tag: "Names";
    readonly links: ReadonlyArray<Inspector.Link & {
        readonly entry: Entry | Inspector.Outside;
    }>;
};
export declare const chainOf: (session: Inspector.Session, entry: Entry) => ReadonlyArray<Step>;
export declare const inRun: (step: Step) => boolean;
export declare const chainSeqs: (steps: ReadonlyArray<Step>) => ReadonlySet<number>;
export interface Row {
    readonly id: string;
    readonly depth: number;
    readonly key: string | number | undefined;
    readonly value: Schema.Json | undefined;
    readonly open?: "{" | "[" | undefined;
    readonly close?: "}" | "]" | undefined;
    readonly change?: Inspector.Change | undefined;
    readonly branch?: Branch | undefined;
}
export interface Branch {
    readonly path: string;
    readonly expanded: boolean;
    readonly preview: string;
    readonly changes: number;
}
export declare const treeOf: (value: Schema.Json, changes: ReadonlyArray<Inspector.Change>, expanded?: ReadonlySet<string>) => ReadonlyArray<Row>;
export declare const statusOf: (changes: ReadonlyArray<Inspector.Change>) => "same" | "changed" | "unknown";
export declare const reasonText: {
    readonly [R in Inspector.Reason]: string;
};
export declare const reasonTone: {
    readonly [R in Inspector.Reason]: "ok" | "bad";
};
export {};
//# sourceMappingURL=read.d.ts.map