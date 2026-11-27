import type * as Html from "../Html.ts";
export declare const isEditable: (target: EventTarget | null) => boolean;
export declare const isDisabled: (target: EventTarget | null) => boolean;
/**
 * Builds the payload a handler gets: plain data, read from the event and the
 * elements involved.
 */
export declare const payloadOf: (name: string, event: Event, target: EventTarget | null, element: globalThis.Element, pointer: Html.PointerType | undefined) => unknown;
export interface FieldState {
    readonly value: string;
    readonly start: number;
    readonly end: number;
    readonly direction: "forward" | "backward" | "none";
}
export declare const fieldStateOf: (target: EventTarget | null) => FieldState | undefined;
export declare const offsetIn: (current: string, next: string, offset: number) => number;
//# sourceMappingURL=payload.d.ts.map