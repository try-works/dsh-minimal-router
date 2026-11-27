import type { ActionDetails } from "@ui-sdk/core";
import { canceledAction } from "@ui-sdk/core/renderer";
/**
 * The `detail` of an `action` event: how the part was pressed, and `waitUntil()`.
 * @stable
 */
type UiActionDetail = ActionDetails & {
    /** Keeps the part pending until the Promise settles. A rejection becomes the part's error. */
    waitUntil: (promise: Promise<unknown>) => void;
};
declare function waitList(): {
    waitUntil: (promise: unknown) => void;
    done: () => unknown[];
};
declare const actionOf: (el: HTMLElement) => (_event: Event | undefined, details: ActionDetails) => typeof canceledAction | Promise<unknown[]> | undefined;
export { actionOf, type UiActionDetail, waitList };
