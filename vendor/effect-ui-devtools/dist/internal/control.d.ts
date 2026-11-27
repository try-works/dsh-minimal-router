import * as Schema from "effect/Schema";
export declare const Request: Schema.Union<readonly [Schema.TaggedStruct<"Show", {
    readonly session: Schema.String;
    readonly seq: Schema.Number;
}>, Schema.TaggedStruct<"Resume", {}>, Schema.TaggedStruct<"MessageSchema", {
    readonly session: Schema.String;
    readonly instance: Schema.Number;
    readonly tag: Schema.optionalKey<Schema.String>;
}>, Schema.TaggedStruct<"Dispatch", {
    readonly session: Schema.String;
    readonly instance: Schema.Number;
    readonly messages: Schema.$Array<Schema.Codec<Schema.Json, Schema.Json, never, never>>;
    readonly within: Schema.Number;
}>]>;
export type Request = typeof Request.Type;
export declare const ToPage: Schema.Struct<{
    readonly id: Schema.Number;
    readonly request: Schema.Union<readonly [Schema.TaggedStruct<"Show", {
        readonly session: Schema.String;
        readonly seq: Schema.Number;
    }>, Schema.TaggedStruct<"Resume", {}>, Schema.TaggedStruct<"MessageSchema", {
        readonly session: Schema.String;
        readonly instance: Schema.Number;
        readonly tag: Schema.optionalKey<Schema.String>;
    }>, Schema.TaggedStruct<"Dispatch", {
        readonly session: Schema.String;
        readonly instance: Schema.Number;
        readonly messages: Schema.$Array<Schema.Codec<Schema.Json, Schema.Json, never, never>>;
        readonly within: Schema.Number;
    }>]>;
}>;
export type ToPage = typeof ToPage.Type;
export declare const Paused: Schema.Struct<{
    readonly session: Schema.String;
    readonly seq: Schema.Number;
    readonly fellBack: Schema.$Array<Schema.String>;
    readonly fallbacks: Schema.$Array<Schema.String>;
    readonly skipped: Schema.withDecodingDefaultKey<Schema.$Array<Schema.String>, never>;
}>;
export type Paused = typeof Paused.Type;
export declare const ToServer: Schema.Union<readonly [Schema.TaggedStruct<"State", {
    readonly sessions: Schema.$Array<Schema.String>;
    readonly paused: Schema.NullOr<Schema.Struct<{
        readonly session: Schema.String;
        readonly seq: Schema.Number;
        readonly fellBack: Schema.$Array<Schema.String>;
        readonly fallbacks: Schema.$Array<Schema.String>;
        readonly skipped: Schema.withDecodingDefaultKey<Schema.$Array<Schema.String>, never>;
    }>>;
}>, Schema.TaggedStruct<"Reply", {
    readonly id: Schema.Number;
    readonly ok: Schema.Boolean;
    readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
}>]>;
export type ToServer = typeof ToServer.Type;
export declare const Outcome: Schema.Union<readonly [Schema.TaggedStruct<"Updated", {
    readonly seq: Schema.Number;
}>, Schema.TaggedStruct<"Failed", {
    readonly seq: Schema.Number;
}>, Schema.TaggedStruct<"Ignored", {
    readonly reason: Schema.String;
}>, Schema.TaggedStruct<"Unknown", {}>]>;
export type Outcome = typeof Outcome.Type;
export declare const Dispatched: Schema.Struct<{
    readonly outcomes: Schema.$Array<Schema.Union<readonly [Schema.TaggedStruct<"Updated", {
        readonly seq: Schema.Number;
    }>, Schema.TaggedStruct<"Failed", {
        readonly seq: Schema.Number;
    }>, Schema.TaggedStruct<"Ignored", {
        readonly reason: Schema.String;
    }>, Schema.TaggedStruct<"Unknown", {}>]>>;
    readonly paused: Schema.NullOr<Schema.Number>;
}>;
export declare const encodeToPage: (input: {
    readonly id: number;
    readonly request: {
        readonly _tag: "Show";
        readonly session: string;
        readonly seq: number;
    } | {
        readonly _tag: "Resume";
    } | {
        readonly _tag: "MessageSchema";
        readonly session: string;
        readonly instance: number;
        readonly tag?: string;
    } | {
        readonly _tag: "Dispatch";
        readonly session: string;
        readonly instance: number;
        readonly messages: readonly Schema.Json[];
        readonly within: number;
    };
}, options?: import("effect/SchemaAST").ParseOptions) => string;
export declare const decodeToPage: (input: unknown, options?: import("effect/SchemaAST").ParseOptions) => import("effect/Option").Option<{
    readonly id: number;
    readonly request: {
        readonly _tag: "Show";
        readonly session: string;
        readonly seq: number;
    } | {
        readonly _tag: "Resume";
    } | {
        readonly _tag: "MessageSchema";
        readonly session: string;
        readonly instance: number;
        readonly tag?: string;
    } | {
        readonly _tag: "Dispatch";
        readonly session: string;
        readonly instance: number;
        readonly messages: readonly Schema.Json[];
        readonly within: number;
    };
}>;
export declare const encodeToServer: (input: {
    readonly _tag: "State";
    readonly sessions: readonly string[];
    readonly paused: {
        readonly session: string;
        readonly seq: number;
        readonly fellBack: readonly string[];
        readonly fallbacks: readonly string[];
        readonly skipped: readonly string[];
    } | null;
} | {
    readonly _tag: "Reply";
    readonly id: number;
    readonly ok: boolean;
    readonly value: Schema.Json;
}, options?: import("effect/SchemaAST").ParseOptions) => string;
export declare const decodeToServer: (input: unknown, options?: import("effect/SchemaAST").ParseOptions) => import("effect/Option").Option<{
    readonly _tag: "State";
    readonly sessions: readonly string[];
    readonly paused: {
        readonly session: string;
        readonly seq: number;
        readonly fellBack: readonly string[];
        readonly fallbacks: readonly string[];
        readonly skipped: readonly string[];
    } | null;
} | {
    readonly _tag: "Reply";
    readonly id: number;
    readonly ok: boolean;
    readonly value: Schema.Json;
}>;
export declare const metaName = "effect-ui-devtools";
export declare const fromPage: () => {
    readonly url?: unknown;
    readonly size?: unknown;
};
export declare const Held: Schema.TaggedStruct<"Held", {
    readonly sessions: Schema.$Array<Schema.String>;
}>;
export declare const encodeHeld: (input: {
    readonly _tag: "Held";
    readonly sessions: readonly string[];
}, options?: import("effect/SchemaAST").ParseOptions) => string;
export declare const decodeWatched: (input: unknown, options?: import("effect/SchemaAST").ParseOptions) => import("effect/Option").Option<{
    readonly _tag: "Hello";
    readonly version: number;
    readonly host: "browser" | "server" | "terminal" | "test";
} | {
    readonly _tag: "SessionStarted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly app: string;
} | {
    readonly _tag: "FetchStarted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly query: string;
    readonly logKey: string;
    readonly trigger: "connectivity" | "get" | "interval" | "invalidation" | "loadMore" | "prefetch" | "reset" | "visibility" | "watch";
    readonly restart: boolean;
    readonly inWindow: boolean;
    readonly stored: boolean;
    readonly page?: number;
    readonly cursor?: Schema.Json;
} | {
    readonly _tag: "Waiting";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly props: Schema.Json;
    readonly model: Schema.Json;
    readonly queries?: Schema.Json;
    readonly boundary?: number;
} | {
    readonly _tag: "Mounted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly props: Schema.Json;
    readonly model: Schema.Json;
    readonly queries?: Schema.Json;
    readonly commands: readonly {
        readonly _tag: "Effect" | "Interrupt" | "Stream";
        readonly name: string;
        readonly group: string | null;
        readonly args: Schema.Json;
    }[];
    readonly events: readonly Schema.Json[];
    readonly adopted: boolean;
    readonly boundary?: number;
} | {
    readonly _tag: "Update";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly source: {
        readonly _tag: "DomEvent";
        readonly name: string;
    } | {
        readonly _tag: "Command";
        readonly name: string;
        readonly issued: {
            readonly seq: number;
            readonly index: number;
        };
        readonly spanId: string | null;
        readonly traceId: string | null;
    } | {
        readonly _tag: "Subscription";
        readonly key: string;
        readonly name: string;
        readonly deps: readonly Schema.Json[] | null;
    } | {
        readonly _tag: "Query";
        readonly name: string;
        readonly seq: number;
    } | {
        readonly _tag: "Emit";
        readonly path: string;
        readonly seq: number;
    } | {
        readonly _tag: "Failure";
        readonly path: string;
        readonly seq: number;
    } | {
        readonly _tag: "Send";
        readonly path: string;
        readonly seq: number;
    } | {
        readonly _tag: "Shared";
        readonly name: string;
        readonly path: string;
        readonly seq: number;
    } | {
        readonly _tag: "Collected";
    } | {
        readonly _tag: "Mount";
        readonly name: string;
        readonly seq: number;
        readonly args: Schema.Json;
    } | {
        readonly _tag: "Dispatch";
    };
    readonly message: Schema.Json;
    readonly props: Schema.Json;
    readonly model: Schema.Json;
    readonly queries?: Schema.Json;
    readonly shared?: Schema.Json;
    readonly commands: readonly {
        readonly _tag: "Effect" | "Interrupt" | "Stream";
        readonly name: string;
        readonly group: string | null;
        readonly args: Schema.Json;
    }[];
    readonly events: readonly Schema.Json[];
    readonly lists: readonly {
        readonly name: string;
        readonly op: "loadMore" | "reset";
    }[];
    readonly sends: readonly {
        readonly owner: string;
        readonly message: Schema.Json;
    }[];
    readonly viewTransition?: readonly string[];
    readonly boundary?: number;
} | {
    readonly _tag: "PropsChanged";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly props: Schema.Json;
} | {
    readonly _tag: "QueryChanged";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly result: Schema.Json;
} | {
    readonly _tag: "LayerPending";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly status?: "Awaiting" | "Pending" | "Rebuilding";
} | {
    readonly _tag: "LayerReady";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
} | {
    readonly _tag: "LayerFailed";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly cause: {
        readonly pretty: string;
        readonly reasons: readonly Schema.Json[];
    };
    readonly redacted?: boolean;
} | {
    readonly _tag: "Failed";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly props: Schema.Json;
    readonly in: string;
    readonly name: string | null;
    readonly cause: {
        readonly pretty: string;
        readonly reasons: readonly Schema.Json[];
    };
    readonly update?: {
        readonly message: Schema.Json;
        readonly source: {
            readonly _tag: "Collected";
        } | {
            readonly _tag: "Dispatch";
        } | {
            readonly _tag: "DomEvent";
            readonly name: string;
        } | {
            readonly _tag: "Command";
            readonly name: string;
            readonly issued: {
                readonly seq: number;
                readonly index: number;
            };
            readonly spanId: string | null;
            readonly traceId: string | null;
        } | {
            readonly _tag: "Subscription";
            readonly key: string;
            readonly name: string;
            readonly deps: readonly Schema.Json[] | null;
        } | {
            readonly _tag: "Query";
            readonly name: string;
            readonly seq: number;
        } | {
            readonly _tag: "Emit";
            readonly path: string;
            readonly seq: number;
        } | {
            readonly _tag: "Failure";
            readonly path: string;
            readonly seq: number;
        } | {
            readonly _tag: "Send";
            readonly path: string;
            readonly seq: number;
        } | {
            readonly _tag: "Shared";
            readonly name: string;
            readonly path: string;
            readonly seq: number;
        } | {
            readonly _tag: "Mount";
            readonly name: string;
            readonly seq: number;
            readonly args: Schema.Json;
        };
    };
    readonly issued?: {
        readonly seq: number;
        readonly index: number;
    };
} | {
    readonly _tag: "Unmounted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
} | {
    readonly _tag: "Kept";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
} | {
    readonly _tag: "Drawn";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
} | {
    readonly _tag: "MountStarted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly args: Schema.Json;
} | {
    readonly _tag: "MountEnded";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly started: number;
    readonly reason: "closed" | "completed" | "failed";
    readonly silent: boolean;
} | {
    readonly _tag: "CommandStarted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly issued: {
        readonly seq: number;
        readonly index: number;
    };
    readonly spanId: string;
    readonly traceId: string;
} | {
    readonly _tag: "CommandAwaiting";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly issued: {
        readonly seq: number;
        readonly index: number;
    };
    readonly entries: readonly {
        readonly query: string;
        readonly logKey: string;
    }[];
} | {
    readonly _tag: "CommandEnded";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly issued: {
        readonly seq: number;
        readonly index: number;
    };
    readonly spanId: string | null;
    readonly traceId: string | null;
    readonly silent: boolean;
    readonly waitEnded?: "budget" | "closed" | "interrupt" | "nothing" | "settled" | "switch";
    readonly outstanding?: readonly {
        readonly query: string;
        readonly logKey: string;
    }[];
} | {
    readonly _tag: "CommandInterrupted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly issued: {
        readonly seq: number;
        readonly index: number;
    };
    readonly spanId: string | null;
    readonly traceId: string | null;
    readonly reason: "interrupt" | "layer" | "self" | "switch" | "unmount";
} | {
    readonly _tag: "CommandDropped";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly name: string;
    readonly issued: {
        readonly seq: number;
        readonly index: number;
    };
    readonly reason: "server";
} | {
    readonly _tag: "SendDropped";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly owner: string;
    readonly issued: {
        readonly seq: number;
        readonly index: number;
    };
} | {
    readonly _tag: "SubscriptionStarted";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly key: string;
    readonly name: string;
    readonly deps: readonly Schema.Json[] | null;
} | {
    readonly _tag: "SubscriptionStopped";
    readonly seq: number;
    readonly at: number;
    readonly session: string;
    readonly causedBy?: number;
    readonly path: string;
    readonly instance: number;
    readonly component: string;
    readonly key: string;
    readonly name: string;
    readonly deps: readonly Schema.Json[] | null;
} | {
    readonly _tag: "Held";
    readonly sessions: readonly string[];
}>;
export declare const defaultPort = 4774;
export declare const serverUrl: (port?: number) => string;
export declare const socketUrl: (server: string, path: string) => string;
//# sourceMappingURL=control.d.ts.map