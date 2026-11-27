import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as BrowserHost from "@effect/ui/html/BrowserHost";
import * as Html from "@effect/ui/html/Html";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as Inspector from "../Inspector.ts";
import { Paused } from "./control.ts";
export declare const Position: Schema.Literals<readonly ["TopLeft", "TopRight", "BottomLeft", "BottomRight"]>;
export type Position = typeof Position.Type;
export interface Feed {
    readonly inspector: Inspector.Inspector;
    readonly origin: (session: string) => number | undefined;
    readonly changes: Stream.Stream<void>;
    readonly paintable: (session: string, seq: number) => boolean;
    readonly paused: () => typeof Paused.Type | undefined;
    readonly failures: () => number;
    readonly open: boolean;
    readonly position: () => Position;
}
declare const Pages_base: Context.ServiceClass<Pages, "@effect/ui-devtools/Pages", {
    readonly paint: (session: string, seq: number) => Effect.Effect<BrowserHost.Painted | undefined>;
    readonly resume: Effect.Effect<void>;
    readonly clear: (session: string) => Effect.Effect<void>;
    readonly setOpen: (open: boolean) => Effect.Effect<void>;
    readonly setPosition: (position: Position) => Effect.Effect<void>;
}>;
export declare class Pages extends Pages_base {
}
declare const Paint_base: Command.Service<Paint, "devtools/Paint", {
    readonly session: string;
    readonly seq: number | null;
}, Schema.Union<readonly [UiSchema.TaggedEnum<{
    readonly ChosePosition: Schema.TaggedStruct<"ChosePosition", {
        readonly position: Schema.Literals<readonly ["TopLeft", "TopRight", "BottomLeft", "BottomRight"]>;
    }>;
    readonly Cleared: Schema.TaggedStruct<"Cleared", {}>;
    readonly ClickedBack: Schema.TaggedStruct<"ClickedBack", {}>;
    readonly ClickedBrowse: Schema.TaggedStruct<"ClickedBrowse", {
        readonly browse: Schema.Boolean;
        readonly branches: Schema.$Array<Schema.Number>;
    }>;
    readonly ClickedClear: Schema.TaggedStruct<"ClickedClear", {}>;
    readonly ClickedClose: Schema.TaggedStruct<"ClickedClose", {}>;
    readonly ClickedCopyFrame: Schema.TaggedStruct<"ClickedCopyFrame", {
        readonly seq: Schema.Number;
        readonly text: Schema.String;
    }>;
    readonly ClickedCornerPicker: Schema.TaggedStruct<"ClickedCornerPicker", {}>;
    readonly ClickedEntry: Schema.TaggedStruct<"ClickedEntry", {
        readonly seq: Schema.Number;
    }>;
    readonly ClickedFilter: Schema.TaggedStruct<"ClickedFilter", {
        readonly filter: Schema.Literals<readonly ["messages", "commands", "all"]>;
    }>;
    readonly ClickedFollowLatest: Schema.TaggedStruct<"ClickedFollowLatest", {}>;
    readonly ClickedLink: Schema.TaggedStruct<"ClickedLink", {
        readonly seq: Schema.Number;
    }>;
    readonly ClickedOpen: Schema.TaggedStruct<"ClickedOpen", {}>;
    readonly ClickedResume: Schema.TaggedStruct<"ClickedResume", {}>;
    readonly ClickedScope: Schema.TaggedStruct<"ClickedScope", {
        readonly instance: Schema.Number;
    }>;
    readonly ClickedTimeTravel: Schema.TaggedStruct<"ClickedTimeTravel", {
        readonly session: Schema.String;
        readonly seq: Schema.Number;
    }>;
    readonly ClosedCornerPicker: Schema.TaggedStruct<"ClosedCornerPicker", {}>;
    readonly FailedCopyFrame: Schema.TaggedStruct<"FailedCopyFrame", {}>;
    readonly FailedPaint: Schema.TaggedStruct<"FailedPaint", {
        readonly session: Schema.String;
        readonly seq: Schema.Number;
    }>;
    readonly Painted: Schema.TaggedStruct<"Painted", {
        readonly session: Schema.String;
        readonly seq: Schema.Number;
        readonly fellBack: Schema.$Array<Schema.String>;
        readonly fallbacks: Schema.$Array<Schema.String>;
        readonly skipped: Schema.withDecodingDefaultKey<Schema.$Array<Schema.String>, never>;
    }>;
    readonly ReceivedFrames: Schema.TaggedStruct<"ReceivedFrames", {}>;
    readonly ScrolledTimeline: Schema.TaggedStruct<"ScrolledTimeline", {
        readonly atStart: Schema.Boolean;
    }>;
    readonly ScrubbedPage: Schema.TaggedStruct<"ScrubbedPage", {
        readonly seq: Schema.Number;
    }>;
    readonly SelectedTab: Schema.TaggedStruct<"SelectedTab", {
        readonly value: Schema.String;
    }>;
    readonly SucceededCopyFrame: Schema.TaggedStruct<"SucceededCopyFrame", {
        readonly seq: Schema.Number;
    }>;
    readonly ToggledBranch: Schema.TaggedStruct<"ToggledBranch", {
        readonly instance: Schema.Number;
    }>;
    readonly ToggledModelPath: Schema.TaggedStruct<"ToggledModelPath", {
        readonly path: Schema.String;
    }>;
    readonly TypedFind: Schema.TaggedStruct<"TypedFind", {
        readonly text: Schema.String;
    }>;
}>, Schema.declare<Component.Noop, Component.Noop>]>, false, Schema.Never, never>;
export declare class Paint extends Paint_base {
    static readonly layer: Layer.Layer<Paint, never, Pages>;
}
declare const Clear_base: Command.Service<Clear, "devtools/Clear", {
    readonly session: string;
}, UiSchema.TaggedEnum<{
    readonly ChosePosition: Schema.TaggedStruct<"ChosePosition", {
        readonly position: Schema.Literals<readonly ["TopLeft", "TopRight", "BottomLeft", "BottomRight"]>;
    }>;
    readonly Cleared: Schema.TaggedStruct<"Cleared", {}>;
    readonly ClickedBack: Schema.TaggedStruct<"ClickedBack", {}>;
    readonly ClickedBrowse: Schema.TaggedStruct<"ClickedBrowse", {
        readonly browse: Schema.Boolean;
        readonly branches: Schema.$Array<Schema.Number>;
    }>;
    readonly ClickedClear: Schema.TaggedStruct<"ClickedClear", {}>;
    readonly ClickedClose: Schema.TaggedStruct<"ClickedClose", {}>;
    readonly ClickedCopyFrame: Schema.TaggedStruct<"ClickedCopyFrame", {
        readonly seq: Schema.Number;
        readonly text: Schema.String;
    }>;
    readonly ClickedCornerPicker: Schema.TaggedStruct<"ClickedCornerPicker", {}>;
    readonly ClickedEntry: Schema.TaggedStruct<"ClickedEntry", {
        readonly seq: Schema.Number;
    }>;
    readonly ClickedFilter: Schema.TaggedStruct<"ClickedFilter", {
        readonly filter: Schema.Literals<readonly ["messages", "commands", "all"]>;
    }>;
    readonly ClickedFollowLatest: Schema.TaggedStruct<"ClickedFollowLatest", {}>;
    readonly ClickedLink: Schema.TaggedStruct<"ClickedLink", {
        readonly seq: Schema.Number;
    }>;
    readonly ClickedOpen: Schema.TaggedStruct<"ClickedOpen", {}>;
    readonly ClickedResume: Schema.TaggedStruct<"ClickedResume", {}>;
    readonly ClickedScope: Schema.TaggedStruct<"ClickedScope", {
        readonly instance: Schema.Number;
    }>;
    readonly ClickedTimeTravel: Schema.TaggedStruct<"ClickedTimeTravel", {
        readonly session: Schema.String;
        readonly seq: Schema.Number;
    }>;
    readonly ClosedCornerPicker: Schema.TaggedStruct<"ClosedCornerPicker", {}>;
    readonly FailedCopyFrame: Schema.TaggedStruct<"FailedCopyFrame", {}>;
    readonly FailedPaint: Schema.TaggedStruct<"FailedPaint", {
        readonly session: Schema.String;
        readonly seq: Schema.Number;
    }>;
    readonly Painted: Schema.TaggedStruct<"Painted", {
        readonly session: Schema.String;
        readonly seq: Schema.Number;
        readonly fellBack: Schema.$Array<Schema.String>;
        readonly fallbacks: Schema.$Array<Schema.String>;
        readonly skipped: Schema.withDecodingDefaultKey<Schema.$Array<Schema.String>, never>;
    }>;
    readonly ReceivedFrames: Schema.TaggedStruct<"ReceivedFrames", {}>;
    readonly ScrolledTimeline: Schema.TaggedStruct<"ScrolledTimeline", {
        readonly atStart: Schema.Boolean;
    }>;
    readonly ScrubbedPage: Schema.TaggedStruct<"ScrubbedPage", {
        readonly seq: Schema.Number;
    }>;
    readonly SelectedTab: Schema.TaggedStruct<"SelectedTab", {
        readonly value: Schema.String;
    }>;
    readonly SucceededCopyFrame: Schema.TaggedStruct<"SucceededCopyFrame", {
        readonly seq: Schema.Number;
    }>;
    readonly ToggledBranch: Schema.TaggedStruct<"ToggledBranch", {
        readonly instance: Schema.Number;
    }>;
    readonly ToggledModelPath: Schema.TaggedStruct<"ToggledModelPath", {
        readonly path: Schema.String;
    }>;
    readonly TypedFind: Schema.TaggedStruct<"TypedFind", {
        readonly text: Schema.String;
    }>;
}>, false, Schema.Never, never>;
export declare class Clear extends Clear_base {
    static readonly layer: Layer.Layer<Clear, never, Pages>;
}
declare const SaveOpen_base: Command.Service<SaveOpen, "devtools/SaveOpen", {
    readonly open: boolean;
}, Schema.declare<Component.Noop, Component.Noop>, false, Schema.Never, never>;
export declare class SaveOpen extends SaveOpen_base {
    static readonly layer: Layer.Layer<SaveOpen, never, Pages>;
}
declare const SavePosition_base: Command.Service<SavePosition, "devtools/SavePosition", {
    readonly position: "BottomLeft" | "BottomRight" | "TopLeft" | "TopRight";
}, Schema.declare<Component.Noop, Component.Noop>, false, Schema.Never, never>;
export declare class SavePosition extends SavePosition_base {
    static readonly layer: Layer.Layer<SavePosition, never, Pages>;
}
export declare const Overlay: Component.Component<"DevToolsOverlay", {
    readonly feed: Feed;
}, {
    readonly open: boolean;
    readonly revision: number;
    readonly selected: number | null;
    readonly filter: "all" | "commands" | "messages";
    readonly scope: number | null;
    readonly browse: boolean;
    readonly find: string;
    readonly branches: readonly number[];
    readonly failures: number;
    readonly tab: string;
    readonly copied: number | null;
    readonly pinned: boolean;
    readonly atStart: boolean;
    readonly reveal: number | null;
    readonly pins: number;
    readonly pane: "entry" | "timeline";
    readonly paused: {
        readonly session: string;
        readonly seq: number;
        readonly fellBack: readonly string[];
        readonly fallbacks: readonly string[];
        readonly skipped: readonly string[];
    } | null;
    readonly painting: {
        readonly session: string;
        readonly seq: number;
    } | null;
    readonly expanded: readonly string[];
    readonly position: "BottomLeft" | "BottomRight" | "TopLeft" | "TopRight";
    readonly pickingCorner: boolean;
    readonly announced: string | null;
}, {
    readonly _tag: "ChosePosition";
    readonly position: "BottomLeft" | "BottomRight" | "TopLeft" | "TopRight";
} | {
    readonly _tag: "Cleared";
} | {
    readonly _tag: "ClickedBack";
} | {
    readonly _tag: "ClickedBrowse";
    readonly browse: boolean;
    readonly branches: readonly number[];
} | {
    readonly _tag: "ClickedClear";
} | {
    readonly _tag: "ClickedClose";
} | {
    readonly _tag: "ClickedCopyFrame";
    readonly seq: number;
    readonly text: string;
} | {
    readonly _tag: "ClickedCornerPicker";
} | {
    readonly _tag: "ClickedEntry";
    readonly seq: number;
} | {
    readonly _tag: "ClickedFilter";
    readonly filter: "all" | "commands" | "messages";
} | {
    readonly _tag: "ClickedFollowLatest";
} | {
    readonly _tag: "ClickedLink";
    readonly seq: number;
} | {
    readonly _tag: "ClickedOpen";
} | {
    readonly _tag: "ClickedResume";
} | {
    readonly _tag: "ClickedScope";
    readonly instance: number;
} | {
    readonly _tag: "ClickedTimeTravel";
    readonly session: string;
    readonly seq: number;
} | {
    readonly _tag: "ClosedCornerPicker";
} | {
    readonly _tag: "FailedCopyFrame";
} | {
    readonly _tag: "FailedPaint";
    readonly session: string;
    readonly seq: number;
} | {
    readonly _tag: "Painted";
    readonly session: string;
    readonly seq: number;
    readonly fellBack: readonly string[];
    readonly fallbacks: readonly string[];
    readonly skipped: readonly string[];
} | {
    readonly _tag: "ReceivedFrames";
} | {
    readonly _tag: "ScrolledTimeline";
    readonly atStart: boolean;
} | {
    readonly _tag: "ScrubbedPage";
    readonly seq: number;
} | {
    readonly _tag: "SelectedTab";
    readonly value: string;
} | {
    readonly _tag: "SucceededCopyFrame";
    readonly seq: number;
} | {
    readonly _tag: "ToggledBranch";
    readonly instance: number;
} | {
    readonly _tag: "ToggledModelPath";
    readonly path: string;
} | {
    readonly _tag: "TypedFind";
    readonly text: string;
}, never, Clear | Paint | SaveOpen | SavePosition, Html.Elements, {}, never>;
export declare const mountOverlay: (container: HTMLElement, feed: Feed, pages: Pages["Service"]) => Effect.Effect<void, never, Scope.Scope>;
export {};
//# sourceMappingURL=overlay.d.ts.map