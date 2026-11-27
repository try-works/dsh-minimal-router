import type { PrimitiveInstance } from "@ui-sdk/core";
import { calendar } from "@ui-sdk/core/calendar";
import type { datePicker } from "@ui-sdk/core/date-picker";
declare function defineCalendarElements(): void;
/**
 * Defines the calendar's parts, which work inside <ui-calendar> and inside
 * <ui-date-picker-content>: with the calendar's primitive and the date
 * picker as `also`, or the other way around, since both have these slots.
 * Whichever runs first defines them.
 */
declare function defineCalendarParts(primitive: typeof calendar | typeof datePicker, also: string): void;
/**
 * Fills `container` with Previous, the heading and Next, and keeps a grid in
 * it for each month `calendar` shows, like a calendar or a date picker's
 * content left empty.
 */
declare function renderDefaultCalendar(container: HTMLElement, calendar: HTMLElement): void;
/**
 * Renders the parts of a calendar or a date picker from its state, now and on
 * every change. Returns the unsubscribe, for the owner's `render` to return.
 */
declare function renderCalendarParts(calendar: HTMLElement, instance: PrimitiveInstance): () => void;
export { defineCalendarElements, defineCalendarParts, renderCalendarParts, renderDefaultCalendar, };
