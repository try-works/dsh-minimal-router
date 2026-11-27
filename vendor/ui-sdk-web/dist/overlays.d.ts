/**
 * What `<ui-overlay-host>`'s `toast` property sets on the toast regions it renders.
 * @stable
 */
type OverlayHostToastOptions = {
    /** Attributes for the region, like `side`, `align`, `max` and `class`. */
    attributes?: Record<string, string>;
    /** What each toast renders, like a `<template>` inside `<ui-toast-region>`. */
    template?: HTMLTemplateElement;
};
declare function defineOverlayHostElements(): void;
export { createOverlays, overlays } from "@ui-sdk/core/overlays";
export { defineOverlayHostElements, type OverlayHostToastOptions };
