import { createToaster as createCoreToaster, type Toaster } from "@ui-sdk/core/toast";
/**
 * What toasts can say on the web: text, or a node.
 * @stable
 */
type ToastContent = string | Node;
declare function defineToastElements(): void;
/**
 * Shows a toast from anywhere: `toast("Saved")`, `toast.success(...)`,
 * `toast.promise(save(), { loading, success, error })`. Content is text or a node.
 * @stable
 */
declare const toast: Toaster<ToastContent>;
/**
 * Creates a queue of toasts and the function that adds to it, for a second
 * region with its own toasts. Pass it to that region as `toaster`.
 * @stable
 */
declare const createToaster: <Content = ToastContent>(options?: Parameters<typeof createCoreToaster>[0]) => Toaster<Content>;
export { createToaster, defineToastElements, toast, type ToastContent };
